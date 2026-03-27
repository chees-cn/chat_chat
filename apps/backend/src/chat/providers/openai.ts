/**
 * OpenAI Provider Adapter
 * 
 * Implementation of the LLMProvider interface for OpenAI API.
 * Supports both streaming and non-streaming completions.
 * 
 * @module chat/providers/openai
 */

import {
  LLMProvider,
  LLMProviderConfig,
  LLMCompletionOptions,
  LLMCompletionResponse,
  LLMStreamChunk,
  ProviderHealthStatus,
  LLMProviderError,
  LLMRateLimitError,
  LLMAuthenticationError,
  LLMContextLengthError,
  LLMMessage,
} from '../provider.js';

// ============================================================================
// OpenAI Types
// ============================================================================

interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenAICompletionRequest {
  model: string;
  messages: OpenAIMessage[];
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  stop?: string[];
  stream?: boolean;
}

interface OpenAIUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

interface OpenAICompletionChoice {
  index: number;
  message: {
    role: string;
    content: string;
  };
  finish_reason: string | null;
}

interface OpenAICompletionResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: OpenAICompletionChoice[];
  usage: OpenAIUsage;
}

interface OpenAIStreamChoice {
  index: number;
  delta: {
    role?: string;
    content?: string;
  };
  finish_reason: string | null;
}

interface OpenAIStreamResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: OpenAIStreamChoice[];
  usage?: OpenAIUsage;
}

interface OpenAIErrorResponse {
  error: {
    message: string;
    type: string;
    code: string;
  };
}

// ============================================================================
// OpenAI Provider Implementation
// ============================================================================

const DEFAULT_TIMEOUT_MS = 30000;
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_DELAY_MS = 1000;
const DEFAULT_BASE_URL = 'https://api.openai.com/v1';

export class OpenAIProvider implements LLMProvider {
  readonly name = 'openai';
  readonly config: LLMProviderConfig;
  
  private baseUrl: string;
  private headers: Record<string, string>;
  
  constructor(config: LLMProviderConfig) {
    this.config = {
      timeoutMs: DEFAULT_TIMEOUT_MS,
      maxRetries: DEFAULT_MAX_RETRIES,
      retryDelayMs: DEFAULT_RETRY_DELAY_MS,
      defaultTemperature: 0.7,
      defaultMaxTokens: 2048,
      ...config,
    };
    
    this.baseUrl = config.baseUrl || DEFAULT_BASE_URL;
    this.headers = {
      'Authorization': `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    };
    
    this.validateConfig();
  }
  
  validateConfig(): boolean {
    if (!this.config.apiKey) {
      throw new LLMAuthenticationError('OpenAI API key is required', this.name);
    }
    if (!this.config.defaultModel) {
      throw new LLMProviderError(
        'Default model is required',
        'CONFIG_MISSING_MODEL',
        false,
        this.name
      );
    }
    return true;
  }
  
  async complete(options: LLMCompletionOptions): Promise<LLMCompletionResponse> {
    const requestBody = this.buildRequestBody({ ...options, stream: false });
    
    const response = await this.makeRequestWithRetry(
      `${this.baseUrl}/chat/completions`,
      requestBody
    );
    
    const data = await response.json() as OpenAICompletionResponse;
    
    return {
      id: data.id,
      model: data.model,
      content: data.choices[0]?.message?.content || '',
      usage: {
        promptTokens: data.usage.prompt_tokens,
        completionTokens: data.usage.completion_tokens,
        totalTokens: data.usage.total_tokens,
      },
      finishReason: this.mapFinishReason(data.choices[0]?.finish_reason),
    };
  }
  
  async *stream(options: LLMCompletionOptions): AsyncGenerator<LLMStreamChunk, void, unknown> {
    const requestBody = this.buildRequestBody({ ...options, stream: true });
    
    const response = await this.makeRequestWithRetry(
      `${this.baseUrl}/chat/completions`,
      requestBody
    );
    
    const reader = response.body?.getReader();
    if (!reader) {
      throw new LLMProviderError(
        'Failed to get response reader',
        'STREAM_ERROR',
        false,
        this.name
      );
    }
    
    let index = 0;
    const decoder = new TextDecoder();
    let buffer = '';
    
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        
        for (const line of lines) {
          const trimmedLine = line.trim();
          if (!trimmedLine || trimmedLine === 'data: [DONE]') continue;
          
          if (trimmedLine.startsWith('data: ')) {
            const jsonStr = trimmedLine.slice(6);
            try {
              const chunk: OpenAIStreamResponse = JSON.parse(jsonStr);
              const choice = chunk.choices[0];
              
              if (choice?.delta?.content) {
                yield {
                  id: chunk.id,
                  index: index++,
                  token: choice.delta.content,
                  finishReason: null,
                };
              }
              
              if (choice?.finish_reason) {
                yield {
                  id: chunk.id,
                  index: index,
                  token: '',
                  finishReason: this.mapFinishReason(choice.finish_reason),
                  usage: chunk.usage ? {
                    promptTokens: chunk.usage.prompt_tokens,
                    completionTokens: chunk.usage.completion_tokens,
                    totalTokens: chunk.usage.total_tokens,
                  } : undefined,
                };
              }
            } catch (e) {
              // Skip malformed JSON lines
              continue;
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }
  
  async healthCheck(): Promise<ProviderHealthStatus> {
    const startTime = Date.now();
    
    try {
      // Use models endpoint as health check
      const response = await fetch(`${this.baseUrl}/models`, {
        method: 'GET',
        headers: this.headers,
      });
      
      const latencyMs = Date.now() - startTime;
      
      if (response.ok) {
        return {
          status: 'healthy',
          latencyMs,
          lastCheckedAt: new Date(),
        };
      } else if (response.status === 429 || response.status >= 500) {
        return {
          status: 'degraded',
          latencyMs,
          lastCheckedAt: new Date(),
          error: `HTTP ${response.status}`,
        };
      } else {
        return {
          status: 'unhealthy',
          latencyMs,
          lastCheckedAt: new Date(),
          error: `HTTP ${response.status}`,
        };
      }
    } catch (error) {
      return {
        status: 'unhealthy',
        latencyMs: Date.now() - startTime,
        lastCheckedAt: new Date(),
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
  
  async getAvailableModels(): Promise<string[]> {
    const response = await fetch(`${this.baseUrl}/models`, {
      method: 'GET',
      headers: this.headers,
    });
    
    if (!response.ok) {
      throw this.handleErrorResponse(response, 'Failed to fetch models');
    }
    
    const data = await response.json() as { data: Array<{ id: string }> };
    return data.data.map(m => m.id).filter(id => id.includes('gpt'));
  }
  
  // ============================================================================
  // Private Helpers
  // ============================================================================
  
  private buildRequestBody(options: LLMCompletionOptions): OpenAICompletionRequest {
    return {
      model: options.model || this.config.defaultModel,
      messages: options.messages.map(this.mapMessage),
      temperature: options.temperature ?? this.config.defaultTemperature,
      max_tokens: options.maxTokens ?? this.config.defaultMaxTokens,
      top_p: options.topP,
      frequency_penalty: options.frequencyPenalty,
      presence_penalty: options.presencePenalty,
      stop: options.stopSequences,
      stream: options.stream,
    };
  }
  
  private mapMessage(msg: LLMMessage): OpenAIMessage {
    return {
      role: msg.role,
      content: msg.content,
    };
  }
  
  private mapFinishReason(reason: string | null): LLMCompletionResponse['finishReason'] {
    switch (reason) {
      case 'stop': return 'stop';
      case 'length': return 'length';
      case 'content_filter': return 'content_filter';
      case 'tool_calls': return 'tool_calls';
      default: return null;
    }
  }
  
  private async makeRequestWithRetry(url: string, body: unknown): Promise<Response> {
    let lastError: Error | undefined;
    
    for (let attempt = 0; attempt < this.config.maxRetries!; attempt++) {
      try {
        const response = await this.makeRequest(url, body);
        
        if (response.ok) {
          return response;
        }
        
        // Handle specific error cases
        if (response.status === 429) {
          const retryAfter = response.headers.get('retry-after');
          const retryAfterMs = retryAfter ? parseInt(retryAfter, 10) * 1000 : undefined;
          throw new LLMRateLimitError(
            'Rate limit exceeded',
            retryAfterMs,
            this.name
          );
        }
        
        if (response.status === 401) {
          throw new LLMAuthenticationError('Invalid API key', this.name);
        }
        
        if (response.status === 413 || response.status === 400) {
          const errorData = await response.json().catch(() => ({})) as OpenAIErrorResponse;
          if (errorData.error?.message?.includes('context length')) {
            throw new LLMContextLengthError(errorData.error.message, this.name);
          }
        }
        
        // For server errors, retry
        if (response.status >= 500) {
          throw new LLMProviderError(
            `Server error: ${response.status}`,
            'SERVER_ERROR',
            true,
            this.name
          );
        }
        
        // For other errors, don't retry
        throw this.handleErrorResponse(response, `HTTP ${response.status}`);
        
      } catch (error) {
        lastError = error as Error;
        
        if (error instanceof LLMProviderError && !error.retryable) {
          throw error;
        }
        
        if (attempt < this.config.maxRetries! - 1) {
          const delay = this.config.retryDelayMs! * Math.pow(2, attempt);
          await this.sleep(delay);
        }
      }
    }
    
    throw lastError || new LLMProviderError(
      'Max retries exceeded',
      'MAX_RETRIES',
      false,
      this.name
    );
  }
  
  private async makeRequest(url: string, body: unknown): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeoutMs);
    
    try {
      return await fetch(url, {
        method: 'POST',
        headers: this.headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  }
  
  private handleErrorResponse(response: Response, defaultMessage: string): LLMProviderError {
    return new LLMProviderError(
      defaultMessage,
      `HTTP_${response.status}`,
      response.status >= 500,
      this.name
    );
  }
  
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// ============================================================================
// Factory Function
// ============================================================================

export function createOpenAIProvider(config: LLMProviderConfig): OpenAIProvider {
  return new OpenAIProvider(config);
}
