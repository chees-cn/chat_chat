/**
 * Stub Service Implementations
 * 
 * Placeholder implementations for dependent services.
 * These will be replaced by actual implementations from:
 * - Task 7: Prompt Assembly Service
 * - Task 8: Memory Service
 * - Task 9: Emotion Service
 * 
 * @module chat/stubs
 */

import {
  PromptAssemblyService,
  MemoryService,
  EmotionService,
  TagService,
  MessagePersistenceService,
  AuditService,
  ChatContext,
  ChatMessage,
  ConversationState,
  EmotionState,
  MemoryItem,
  TagState,
  PromptAssembly,
} from '../types.js';

// ============================================================================
// Stub Prompt Assembly Service
// ============================================================================

export function createStubPromptService(): PromptAssemblyService {
  return {
    async assemblePrompt(
      context: ChatContext,
      conversationHistory: ChatMessage[],
      memories: MemoryItem[],
      emotionState: EmotionState,
      tagStates: TagState[],
      userMessage: string
    ): Promise<PromptAssembly> {
      // Simple stub - just returns a basic prompt structure
      const memoryContext = memories.length > 0
        ? `Relevant memories:\n${memories.map(m => `- ${m.content}`).join('\n')}`
        : '';
      
      const emotionContext = `Current emotional state: trust=${emotionState.trust.toFixed(2)}, ` +
        `affection=${emotionState.affection.toFixed(2)}, ` +
        `relationship=${emotionState.relationshipStage}`;
      
      const tagContext = tagStates.length > 0
        ? `Active tags:\n${tagStates.map(t => `- ${t.key}: ${t.value}`).join('\n')}`
        : '';
      
      const contextBlocks: string[] = [];
      if (memoryContext) contextBlocks.push(memoryContext);
      if (emotionContext) contextBlocks.push(emotionContext);
      if (tagContext) contextBlocks.push(tagContext);
      
      return {
        systemPrompt: 'You are a helpful virtual character assistant. Respond naturally and empathetically.',
        contextBlocks,
        messages: [
          ...conversationHistory.map(m => ({
            role: m.role as 'user' | 'assistant' | 'system',
            content: m.content,
          })),
          { role: 'user' as const, content: userMessage },
        ],
      };
    },
  };
}

// ============================================================================
// Stub Memory Service
// ============================================================================

const memoryStore: Map<string, MemoryItem[]> = new Map();

export function createStubMemoryService(): MemoryService {
  return {
    async retrieveRelevantMemories(
      context: ChatContext,
      query: string,
      limit: number = 10
    ): Promise<MemoryItem[]> {
      const key = `${context.tenantId}:${context.userId}:${context.characterId}`;
      const memories = memoryStore.get(key) || [];
      
      // Simple stub - just return the most recent memories
      return memories
        .filter(m => !m.expirationDate || m.expirationDate > new Date())
        .sort((a, b) => b.weight - a.weight)
        .slice(0, limit);
    },
    
    async storeMemory(
      context: ChatContext,
      memory: Omit<MemoryItem, 'id'>,
      sourceMessageId?: string
    ): Promise<MemoryItem> {
      const key = `${context.tenantId}:${context.userId}:${context.characterId}`;
      const memories = memoryStore.get(key) || [];
      
      const newMemory: MemoryItem = {
        id: `mem-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        ...memory,
      };
      
      memories.push(newMemory);
      memoryStore.set(key, memories);
      
      return newMemory;
    },
  };
}

// ============================================================================
// Stub Emotion Service
// ============================================================================

const emotionStore: Map<string, EmotionState> = new Map();
const snapshotStore: Map<string, EmotionState> = new Map();

export function createStubEmotionService(): EmotionService {
  return {
    async getCurrentState(context: ChatContext): Promise<EmotionState> {
      const key = `${context.tenantId}:${context.userId}:${context.characterId}`;
      
      // Return existing state or default
      return emotionStore.get(key) || {
        trust: 0.5,
        affection: 0.3,
        valence: 0.0,
        arousal: 0.5,
        intensity: 0.4,
        relationshipStage: 'acquaintance',
        stabilityScore: 0.8,
      };
    },
    
    async updateState(
      context: ChatContext,
      userMessage: string,
      assistantResponse: string
    ): Promise<EmotionState> {
      const key = `${context.tenantId}:${context.userId}:${context.characterId}`;
      const current = await this.getCurrentState(context);
      
      // Simple stub - slightly adjust based on message sentiment
      // In reality, this would use NLP/sentiment analysis
      const positiveWords = ['good', 'great', 'happy', 'love', 'thanks', 'nice'];
      const negativeWords = ['bad', 'hate', 'angry', 'sad', 'terrible', 'awful'];
      
      const sentiment = positiveWords.some(w => userMessage.toLowerCase().includes(w)) ? 0.1 :
                       negativeWords.some(w => userMessage.toLowerCase().includes(w)) ? -0.1 :
                       0;
      
      const newState: EmotionState = {
        ...current,
        trust: Math.min(1, Math.max(0, current.trust + sentiment * 0.05)),
        affection: Math.min(1, Math.max(0, current.affection + sentiment * 0.08)),
        valence: Math.min(1, Math.max(-1, current.valence + sentiment)),
      };
      
      // Update relationship stage based on trust/affection
      const avgScore = (newState.trust + newState.affection) / 2;
      if (avgScore > 0.9) newState.relationshipStage = 'intimate';
      else if (avgScore > 0.7) newState.relationshipStage = 'close';
      else if (avgScore > 0.5) newState.relationshipStage = 'friend';
      else if (avgScore > 0.3) newState.relationshipStage = 'acquaintance';
      else newState.relationshipStage = 'stranger';
      
      emotionStore.set(key, newState);
      return newState;
    },
    
    async createSnapshot(context: ChatContext, state: EmotionState): Promise<string> {
      const snapshotId = `snap-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      snapshotStore.set(snapshotId, { ...state });
      return snapshotId;
    },
  };
}

// ============================================================================
// Stub Tag Service
// ============================================================================

const tagStore: Map<string, TagState[]> = new Map();

export function createStubTagService(): TagService {
  return {
    async getActiveTags(context: ChatContext): Promise<TagState[]> {
      const key = `${context.tenantId}:${context.userId}:${context.characterId}`;
      return tagStore.get(key) || [];
    },
    
    async updateTagsFromInteraction(
      context: ChatContext,
      userMessage: string,
      assistantResponse: string
    ): Promise<TagState[]> {
      const key = `${context.tenantId}:${context.userId}:${context.characterId}`;
      const currentTags = await this.getActiveTags(context);
      
      // Simple stub - could extract tags from conversation
      // In reality, this would use NLP entity extraction
      const messageCount = parseInt(currentTags.find(t => t.key === 'message_count')?.value as string || '0');
      
      const updatedTags = currentTags.filter(t => t.key !== 'message_count');
      updatedTags.push({
        tagDefinitionId: 'msg-count',
        key: 'message_count',
        value: (messageCount + 2).toString(),
        version: 1,
      });
      
      tagStore.set(key, updatedTags);
      return updatedTags;
    },
  };
}

// ============================================================================
// Stub Message Persistence Service
// ============================================================================

const conversationStore: Map<string, ConversationState> = new Map();
const messageStore: Map<string, ChatMessage[]> = new Map();

export function createStubMessageService(): MessagePersistenceService {
  return {
    async createConversation(
      context: ChatContext,
      title?: string
    ): Promise<ConversationState> {
      const conversationId = `conv-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      
      const conversation: ConversationState = {
        conversationId,
        messageCount: 0,
        lastMessageAt: null,
        contextSnapshot: {
          title: title || 'New Conversation',
          characterId: context.characterId,
          userId: context.userId,
        },
      };
      
      conversationStore.set(`${context.tenantId}:${conversationId}`, conversation);
      messageStore.set(`${context.tenantId}:${conversationId}`, []);
      
      return conversation;
    },
    
    async getConversation(
      conversationId: string,
      tenantId: string
    ): Promise<ConversationState | null> {
      return conversationStore.get(`${tenantId}:${conversationId}`) || null;
    },
    
    async getMessages(
      conversationId: string,
      tenantId: string,
      limit: number = 50
    ): Promise<ChatMessage[]> {
      const messages = messageStore.get(`${tenantId}:${conversationId}`) || [];
      return messages.slice(-limit);
    },
    
    async saveMessage(
      conversationId: string,
      tenantId: string,
      message: Omit<ChatMessage, 'id' | 'createdAt'>
    ): Promise<ChatMessage> {
      const key = `${tenantId}:${conversationId}`;
      const messages = messageStore.get(key) || [];
      
      const newMessage: ChatMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        ...message,
        createdAt: new Date(),
      };
      
      messages.push(newMessage);
      messageStore.set(key, messages);
      
      // Update conversation state
      const conversation = conversationStore.get(key);
      if (conversation) {
        conversation.messageCount = messages.length;
        conversation.lastMessageAt = new Date();
      }
      
      return newMessage;
    },
  };
}

// ============================================================================
// Stub Audit Service
// ============================================================================

export function createStubAuditService(): AuditService {
  return {
    async logChatOperation(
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
    ): Promise<void> {
      // Simple stub - just log to console
      // In reality, this would persist to audit log
      console.log('[Audit]', {
        timestamp: new Date().toISOString(),
        tenantId: context.tenantId,
        userId: context.userId,
        operation,
        ...details,
      });
    },
  };
}
