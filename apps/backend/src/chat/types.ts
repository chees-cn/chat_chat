/**
 * Chat Orchestration Types
 * 
 * Type definitions for the chat orchestration service.
 * 
 * @module chat/types
 */

import { LLMProvider, LLMStreamChunk } from './provider.js';

// ============================================================================
// Domain Types
// ============================================================================

export interface ChatContext {
  tenantId: string;
  userId: string;
  characterId: string;
  conversationId?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  contentType: 'text' | 'image' | 'action';
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export interface ConversationState {
  conversationId: string;
  messageCount: number;
  lastMessageAt: Date | null;
  contextSnapshot: Record<string, unknown>;
}

export interface TagState {
  tagDefinitionId: string;
  key: string;
  value: string | number | boolean;
  version: number;
}

export interface EmotionState {
  trust: number;
  affection: number;
  valence: number;
  arousal: number;
  intensity: number;
  relationshipStage: 'stranger' | 'acquaintance' | 'friend' | 'close' | 'intimate';
  stabilityScore: number;
}

export interface MemoryItem {
  id: string;
  type: 'message' | 'behavior' | 'derived' | 'explicit';
  category: string;
  content: string;
  importance: number;
  weight: number;
  decayRate?: number;
  effectiveDate: Date;
  expirationDate?: Date;
}

export interface PromptAssembly {
  systemPrompt: string;
  contextBlocks: string[];
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
}

// ============================================================================
// Request/Response Types
// ============================================================================

export interface SendMessageRequest {
  content: string;
  contentType?: 'text' | 'image' | 'action';
  metadata?: Record<string, unknown>;
  streaming?: boolean;
}

export interface SendMessageResponse {
  messageId: string;
  conversationId: string;
  content: string;
  role: 'assistant';
  metadata: {
    promptVersionId?: string;
    emotionSnapshotId?: string;
    tokensUsed?: number;
    finishReason?: string;
  };
  createdAt: Date;
}

// ============================================================================
// SSE Event Types
// ============================================================================

export interface SSEStartEvent {
  event: 'start';
  data: {
    conversationId: string;
    messageId: string;
    timestamp: string;
  };
}

export interface SSETokenEvent {
  event: 'token';
  data: {
    token: string;
    index: number;
  };
}

export interface SSECompleteEvent {
  event: 'complete';
  data: {
    messageId: string;
    totalTokens: number;
    finishReason: string;
  };
}

export interface SSEErrorEvent {
  event: 'error';
  data: {
    code: string;
    message: string;
    retryable: boolean;
  };
}

export interface SSEHeartbeatEvent {
  event: 'heartbeat';
  data: {
    timestamp: string;
  };
}

export type SSEEvent = 
  | SSEStartEvent 
  | SSETokenEvent 
  | SSECompleteEvent 
  | SSEErrorEvent 
  | SSEHeartbeatEvent;

// ============================================================================
// Stream Types
// ============================================================================

export interface ChatStreamCallbacks {
  onStart: (conversationId: string, messageId: string) => void | Promise<void>;
  onToken: (token: string, index: number) => void | Promise<void>;
  onComplete: (result: StreamCompleteResult) => void | Promise<void>;
  onError: (error: ChatOrchestrationError) => void | Promise<void>;
}

export interface StreamCompleteResult {
  messageId: string;
  content: string;
  totalTokens: number;
  finishReason: string;
  promptVersionId?: string;
  emotionSnapshotId?: string;
}

// ============================================================================
// Service Interfaces
// ============================================================================

export interface PromptAssemblyService {
  assemblePrompt(
    context: ChatContext,
    conversationHistory: ChatMessage[],
    memories: MemoryItem[],
    emotionState: EmotionState,
    tagStates: TagState[],
    userMessage: string
  ): Promise<PromptAssembly>;
}

export interface MemoryService {
  retrieveRelevantMemories(
    context: ChatContext,
    query: string,
    limit?: number
  ): Promise<MemoryItem[]>;
  
  storeMemory(
    context: ChatContext,
    memory: Omit<MemoryItem, 'id'>,
    sourceMessageId?: string
  ): Promise<MemoryItem>;
}

export interface EmotionService {
  getCurrentState(context: ChatContext): Promise<EmotionState>;
  updateState(
    context: ChatContext,
    userMessage: string,
    assistantResponse: string
  ): Promise<EmotionState>;
  createSnapshot(context: ChatContext, state: EmotionState): Promise<string>;
}

export interface TagService {
  getActiveTags(context: ChatContext): Promise<TagState[]>;
  updateTagsFromInteraction(
    context: ChatContext,
    userMessage: string,
    assistantResponse: string
  ): Promise<TagState[]>;
}

export interface MessagePersistenceService {
  createConversation(context: ChatContext, title?: string): Promise<ConversationState>;
  getConversation(conversationId: string, tenantId: string): Promise<ConversationState | null>;
  getMessages(conversationId: string, tenantId: string, limit?: number): Promise<ChatMessage[]>;
  saveMessage(
    conversationId: string,
    tenantId: string,
    message: Omit<ChatMessage, 'id' | 'createdAt'>
  ): Promise<ChatMessage>;
}

export interface AuditService {
  logChatOperation(
    context: ChatContext,
    operation: string,
    details: {
      targetType: string;
      targetId: string;
      beforeState?: Record<string, unknown>;
      afterState?: Record<string, unknown>;
      changeSummary: string;
      metadata?: Record<string, unknown>;
    }
  ): Promise<void>;
}

// ============================================================================
// Configuration Types
// ============================================================================

export interface ChatOrchestrationConfig {
  provider: LLMProvider;
  promptService: PromptAssemblyService;
  memoryService: MemoryService;
  emotionService: EmotionService;
  tagService: TagService;
  messageService: MessagePersistenceService;
  auditService: AuditService;
  
  // Streaming options
  heartbeatIntervalMs?: number;
  maxStreamDurationMs?: number;
  enableHeartbeat?: boolean;
  
  // Orchestration options
  maxMemoryItems?: number;
  maxConversationHistory?: number;
}

// ============================================================================
// Error Types
// ============================================================================

export class ChatOrchestrationError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly retryable: boolean = false,
    public readonly context?: ChatContext,
    public readonly originalError?: Error
  ) {
    super(message);
    this.name = 'ChatOrchestrationError';
  }
}

export class ConversationNotFoundError extends ChatOrchestrationError {
  constructor(conversationId: string, tenantId: string) {
    super(
      `Conversation ${conversationId} not found`,
      'CONVERSATION_NOT_FOUND',
      false
    );
  }
}

export class InvalidMessageError extends ChatOrchestrationError {
  constructor(message: string) {
    super(message, 'INVALID_MESSAGE', false);
  }
}

export class StreamingError extends ChatOrchestrationError {
  constructor(message: string, originalError?: Error) {
    super(message, 'STREAMING_ERROR', false, undefined, originalError);
  }
}
