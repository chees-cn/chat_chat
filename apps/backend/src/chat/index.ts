/**
 * Chat Module
 * 
 * Main exports for the chat orchestration module.
 * 
 * @module chat
 */

// Provider exports
export {
  LLMProviderError,
  LLMRateLimitError,
  LLMAuthenticationError,
  LLMContextLengthError,
  createProvider,
} from './provider.js';

export type {
  LLMProvider,
  LLMProviderConfig,
  LLMCompletionOptions,
  LLMCompletionResponse,
  LLMStreamChunk,
  ProviderHealthStatus,
  LLMMessage,
  ProviderType,
} from './provider.js';

export {
  OpenAIProvider,
  createOpenAIProvider,
} from './providers/openai.js';

export {
  DeepSeekProvider,
  createDeepSeekProvider,
} from './providers/deepseek.js';

// Type exports
export type {
  ChatContext,
  ChatMessage,
  ConversationState,
  TagState,
  EmotionState,
  MemoryItem,
  PromptAssembly,
  SendMessageRequest,
  SendMessageResponse,
  SSEStartEvent,
  SSETokenEvent,
  SSECompleteEvent,
  SSEErrorEvent,
  SSEHeartbeatEvent,
  SSEEvent,
  ChatStreamCallbacks,
  StreamCompleteResult,
  PromptAssemblyService,
  MemoryService,
  EmotionService,
  TagService,
  MessagePersistenceService,
  AuditService,
  ChatOrchestrationConfig,
  ChatOrchestrationError,
  ConversationNotFoundError,
  InvalidMessageError,
  StreamingError,
} from './types.js';

// Orchestrator exports
export {
  ChatOrchestrator,
  createChatOrchestrator,
} from './orchestrator.js';

// Route exports
export {
  createChatRoutes,
} from './routes.js';
export type { ChatRoutesConfig } from './routes.js';

// Stub service implementations (fallback for development/testing)
export {
  createStubPromptService,
  createStubMemoryService,
  createStubEmotionService,
  createStubTagService,
  createStubMessageService,
  createStubAuditService,
} from './stubs/index.js';

// Real service implementations using Drizzle ORM
export {
  DatabasePromptAssemblyService,
  createPromptAssemblyService,
  createPromptService,
  type PromptAssemblyConfig,
} from './services/prompt-assembly.js';

export {
  DatabaseMemoryService,
  createMemoryService,
  type MemoryServiceConfig,
} from './services/memory.js';

export {
  DatabaseEmotionService,
  createEmotionService,
  type EmotionServiceConfig,
} from './services/emotion.js';

export {
  MockLLMProvider,
  createMockProvider,
} from './providers/mock.js';
