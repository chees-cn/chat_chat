/**
 * Mock LLM Provider
 * 
 * A mock implementation of LLMProvider for testing purposes.
 * Simulates streaming responses without calling external APIs.
 * 
 * @module chat/providers/mock
 */

import {
  LLMProvider,
  LLMProviderConfig,
  LLMCompletionOptions,
  LLMCompletionResponse,
  LLMStreamChunk,
  ProviderHealthStatus,
} from '../provider.js';

// ============================================================================
// Mock Provider Implementation
// ============================================================================

export class MockLLMProvider implements LLMProvider {
  readonly name = 'mock';
  readonly config: LLMProviderConfig;
  
  private responses: string[] = [
    "Hello! I'm your virtual character assistant. How can I help you today?",
    "That's interesting! Tell me more about that.",
    "I understand. Let me think about that for a moment...",
    "Thanks for sharing! I appreciate you talking with me.",
    "That's a great question! Here's what I think...",
  ];
  
  private responseIndex = 0;
  
  constructor(config: LLMProviderConfig) {
    this.config = config;
  }
  
  validateConfig(): boolean {
    return true;
  }
  
  async complete(options: LLMCompletionOptions): Promise<LLMCompletionResponse> {
    // Simulate network delay
    await this.delay(100 + Math.random() * 200);
    
    const response = this.getNextResponse();
    const tokens = response.split(' ').length;
    
    return {
      id: `mock-${Date.now()}`,
      model: options.model || 'mock-model',
      content: response,
      usage: {
        promptTokens: options.messages.reduce((sum, m) => sum + m.content.split(' ').length, 0),
        completionTokens: tokens,
        totalTokens: tokens + options.messages.length * 5,
      },
      finishReason: 'stop',
    };
  }
  
  async *stream(options: LLMCompletionOptions): AsyncGenerator<LLMStreamChunk, void, unknown> {
    const response = this.getNextResponse();
    const tokens = response.split(/\s+/);
    const id = `mock-${Date.now()}`;
    
    // Simulate streaming with delays between tokens
    for (let i = 0; i < tokens.length; i++) {
      await this.delay(20 + Math.random() * 50);
      
      const isLast = i === tokens.length - 1;
      yield {
        id,
        index: i,
        token: tokens[i] + (isLast ? '' : ' '),
        finishReason: isLast ? 'stop' : null,
      };
    }
    
    // Final chunk with usage info
    yield {
      id,
      index: tokens.length,
      token: '',
      finishReason: 'stop',
      usage: {
        promptTokens: options.messages.reduce((sum, m) => sum + m.content.split(' ').length, 0),
        completionTokens: tokens.length,
        totalTokens: tokens.length + options.messages.length * 5,
      },
    };
  }
  
  async healthCheck(): Promise<ProviderHealthStatus> {
    return {
      status: 'healthy',
      latencyMs: 10,
      lastCheckedAt: new Date(),
    };
  }
  
  async getAvailableModels(): Promise<string[]> {
    return ['mock-model', 'mock-model-fast', 'mock-model-creative'];
  }
  
  // ============================================================================
  // Helpers
  // ============================================================================
  
  private getNextResponse(): string {
    const response = this.responses[this.responseIndex % this.responses.length];
    this.responseIndex++;
    return response;
  }
  
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export function createMockProvider(config?: Partial<LLMProviderConfig>): MockLLMProvider {
  return new MockLLMProvider({
    apiKey: 'mock-key',
    defaultModel: 'mock-model',
    ...config,
  });
}
