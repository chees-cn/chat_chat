/**
 * LLM Provider Adapter Interface
 * 
 * Abstraction layer for different LLM providers (OpenAI, DeepSeek, etc.)
 * Provides a unified interface for streaming and non-streaming completions.
 * 
 * @module chat/provider
 */

// ============================================================================
// Types
// ============================================================================

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMCompletionOptions {
  model: string;
  messages: LLMMessage[];
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  stopSequences?: string[];
  stream?: boolean;
}

export interface LLMCompletionResponse {
  id: string;
  model: string;
  content: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  finishReason: 'stop' | 'length' | 'content_filter' | 'tool_calls' | null;
}

export interface LLMStreamChunk {
  id: string;
  index: number;
  token: string;
  finishReason?: 'stop' | 'length' | 'content_filter' | 'tool_calls' | null;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface LLMProviderConfig {
  apiKey: string;
  baseUrl?: string;
  defaultModel: string;
  defaultTemperature?: number;
  defaultMaxTokens?: number;
  timeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
}

export interface ProviderHealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  latencyMs: number;
  lastCheckedAt: Date;
  error?: string;
}

// ============================================================================
// Provider Interface
// ============================================================================

/**
 * LLM Provider Adapter Interface
 * 
 * All LLM provider implementations must conform to this interface.
 * This abstraction allows swapping providers without changing orchestration logic.
 */
export interface LLMProvider {
  /** Provider name/identifier */
  readonly name: string;
  
  /** Current provider configuration */
  readonly config: LLMProviderConfig;
  
  /**
   * Generate a non-streaming completion
   * @param options Completion options
   * @returns Promise resolving to the completion response
   * @throws LLMProviderError on failure
   */
  complete(options: LLMCompletionOptions): Promise<LLMCompletionResponse>;
  
  /**
   * Generate a streaming completion
   * @param options Completion options (stream will be forced to true)
   * @returns Async generator yielding stream chunks
   * @throws LLMProviderError on failure
   */
  stream(options: LLMCompletionOptions): AsyncGenerator<LLMStreamChunk, void, unknown>;
  
  /**
   * Check provider health
   * @returns Health status with latency information
   */
  healthCheck(): Promise<ProviderHealthStatus>;
  
  /**
   * Get available models from provider
   * @returns Array of available model IDs
   */
  getAvailableModels(): Promise<string[]>;
  
  /**
   * Validate configuration
   * @returns true if config is valid
   * @throws LLMProviderError with details if invalid
   */
  validateConfig(): boolean;
}

// ============================================================================
// Error Types
// ============================================================================

export class LLMProviderError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly retryable: boolean = false,
    public readonly providerName?: string,
    public readonly originalError?: Error
  ) {
    super(message);
    this.name = 'LLMProviderError';
  }
}

export class LLMRateLimitError extends LLMProviderError {
  constructor(
    message: string,
    public readonly retryAfterMs?: number,
    providerName?: string
  ) {
    super(message, 'RATE_LIMIT', true, providerName);
    this.name = 'LLMRateLimitError';
  }
}

export class LLMAuthenticationError extends LLMProviderError {
  constructor(message: string, providerName?: string) {
    super(message, 'AUTHENTICATION', false, providerName);
    this.name = 'LLMAuthenticationError';
  }
}

export class LLMContextLengthError extends LLMProviderError {
  constructor(message: string, providerName?: string) {
    super(message, 'CONTEXT_LENGTH', false, providerName);
    this.name = 'LLMContextLengthError';
  }
}

// ============================================================================
// Provider Factory
// ============================================================================

export type ProviderType = 'openai' | 'deepseek' | 'anthropic' | 'google';

export interface ProviderFactory {
  createProvider(type: ProviderType, config: LLMProviderConfig): LLMProvider;
}

/**
 * Create a provider instance based on type
 * This is a placeholder - actual implementations will be in separate files
 */
export function createProvider(type: ProviderType, config: LLMProviderConfig): LLMProvider {
  // This will be implemented after the provider adapters are created
  throw new LLMProviderError(
    `Provider type '${type}' not yet implemented. Import the specific provider adapter.`,
    'PROVIDER_NOT_IMPLEMENTED',
    false
  );
}
