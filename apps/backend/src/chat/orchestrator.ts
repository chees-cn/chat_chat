/**
 * Chat Orchestration Service
 * 
 * Main service for orchestrating chat interactions with virtual characters.
 * Integrates all AI subsystem components:
 * - Prompt assembly (Task 7)
 * - Memory retrieval and storage (Task 8)
 * - Emotion state management (Task 9)
 * - LLM provider (OpenAI/DeepSeek)
 * - Message persistence
 * - Audit logging
 * 
 * @module chat/orchestrator
 */

import { LLMProvider, LLMMessage, LLMStreamChunk } from './provider.js';
import {
  ChatContext,
  ChatMessage,
  SendMessageRequest,
  SendMessageResponse,
  ChatStreamCallbacks,
  StreamCompleteResult,
  ChatOrchestrationConfig,
  ChatOrchestrationError,
  ConversationNotFoundError,
  InvalidMessageError,
  StreamingError,
  PromptAssembly,
  EmotionState,
  MemoryItem,
  TagState,
} from './types.js';

// ============================================================================
// Orchestration Service
// ============================================================================

export class ChatOrchestrator {
  private config: ChatOrchestrationConfig;
  private heartbeatIntervals: Map<string, NodeJS.Timeout> = new Map();
  private activeStreams: Map<string, AbortController> = new Map();
  
  constructor(config: ChatOrchestrationConfig) {
    this.config = {
      heartbeatIntervalMs: 30000, // 30 seconds
      maxStreamDurationMs: 120000, // 2 minutes
      enableHeartbeat: true,
      maxMemoryItems: 10,
      maxConversationHistory: 20,
      ...config,
    };
  }
  
  /**
   * Send a message and get a complete (non-streaming) response
   * 
   * Orchestration Flow:
   * 1. Load conversation context
   * 2. Retrieve relevant memories
   * 3. Get current emotion state
   * 4. Get active tags
   * 5. Assemble prompt
   * 6. Call LLM provider
   * 7. Persist assistant message
   * 8. Update memory with new interaction
   * 9. Update emotion state
   * 10. Log audit entry
   */
  async sendMessage(
    context: ChatContext,
    request: SendMessageRequest
  ): Promise<SendMessageResponse> {
    const startTime = Date.now();
    
    try {
      // Step 1: Validate and setup
      this.validateRequest(request);
      
      // Get or create conversation
      let conversationId = context.conversationId;
      if (!conversationId) {
        const conversation = await this.config.messageService.createConversation(
          context,
          request.content.slice(0, 50) // Use first 50 chars as title
        );
        conversationId = conversation.conversationId;
        context = { ...context, conversationId };
      } else {
        // Verify conversation exists
        const conversation = await this.config.messageService.getConversation(
          conversationId,
          context.tenantId
        );
        if (!conversation) {
          throw new ConversationNotFoundError(conversationId, context.tenantId);
        }
      }
      
      // Step 2: Parallel data fetching
      const [
        conversationHistory,
        memories,
        emotionState,
        activeTags,
      ] = await Promise.all([
        this.config.messageService.getMessages(
          conversationId,
          context.tenantId,
          this.config.maxConversationHistory
        ),
        this.config.memoryService.retrieveRelevantMemories(
          context,
          request.content,
          this.config.maxMemoryItems
        ),
        this.config.emotionService.getCurrentState(context),
        this.config.tagService.getActiveTags(context),
      ]);
      
      // Step 3: Save user message
      const userMessage = await this.config.messageService.saveMessage(
        conversationId,
        context.tenantId,
        {
          role: 'user',
          content: request.content,
          contentType: request.contentType || 'text',
          metadata: request.metadata || {},
        }
      );
      
      // Step 4: Assemble prompt
      const promptAssembly = await this.config.promptService.assemblePrompt(
        context,
        conversationHistory,
        memories,
        emotionState,
        activeTags,
        request.content
      );
      
      // Step 5: Call LLM provider
      const llmMessages = this.buildLLMMessages(promptAssembly);
      const completion = await this.config.provider.complete({
        model: 'gpt-4', // TODO: Make configurable
        messages: llmMessages,
        temperature: 0.7,
        maxTokens: 2048,
      });
      
      // Step 6: Create emotion snapshot
      const emotionSnapshotId = await this.config.emotionService.createSnapshot(
        context,
        emotionState
      );
      
      // Step 7: Save assistant message
      const assistantMessage = await this.config.messageService.saveMessage(
        conversationId,
        context.tenantId,
        {
          role: 'assistant',
          content: completion.content,
          contentType: 'text',
          metadata: {
            tokensUsed: completion.usage.totalTokens,
            finishReason: completion.finishReason,
            emotionSnapshotId,
          },
        }
      );
      
      // Step 8: Update state asynchronously (don't block response)
      this.updateDownstreamState(context, request.content, completion.content, emotionState)
        .catch(error => {
          console.error('[ChatOrchestrator] Failed to update downstream state:', error);
        });
      
      // Step 9: Log audit entry
      await this.config.auditService.logChatOperation(context, 'message:send', {
        targetType: 'message',
        targetId: assistantMessage.id,
        beforeState: { messageCount: conversationHistory.length },
        afterState: { messageCount: conversationHistory.length + 2 },
        changeSummary: `User sent message, assistant responded (${completion.usage.totalTokens} tokens)`,
        metadata: {
          durationMs: Date.now() - startTime,
          tokenCount: completion.usage.totalTokens,
          emotionSnapshotId,
        },
      });
      
      return {
        messageId: assistantMessage.id,
        conversationId,
        content: completion.content,
        role: 'assistant',
        metadata: {
          emotionSnapshotId,
          tokensUsed: completion.usage.totalTokens,
          finishReason: completion.finishReason || 'unknown',
        },
        createdAt: assistantMessage.createdAt,
      };
      
    } catch (error) {
      // Log error to audit
      await this.config.auditService.logChatOperation(context, 'message:error', {
        targetType: 'conversation',
        targetId: context.conversationId || 'unknown',
        changeSummary: `Error sending message: ${error instanceof Error ? error.message : 'Unknown error'}`,
        metadata: {
          durationMs: Date.now() - startTime,
          error: error instanceof Error ? error.message : 'Unknown error',
        },
      });
      
      throw error;
    }
  }
  
  /**
   * Send a message and stream the response via callbacks
   * 
   * Same orchestration flow as sendMessage, but with streaming response.
   */
  async streamMessage(
    context: ChatContext,
    request: SendMessageRequest,
    callbacks: ChatStreamCallbacks
  ): Promise<void> {
    const startTime = Date.now();
    const streamId = `${context.tenantId}:${context.userId}:${Date.now()}`;
    
    try {
      // Validate request
      this.validateRequest(request);
      
      // Get or create conversation
      let conversationId = context.conversationId;
      if (!conversationId) {
        const conversation = await this.config.messageService.createConversation(
          context,
          request.content.slice(0, 50)
        );
        conversationId = conversation.conversationId;
        context = { ...context, conversationId };
      } else {
        const conversation = await this.config.messageService.getConversation(
          conversationId,
          context.tenantId
        );
        if (!conversation) {
          throw new ConversationNotFoundError(conversationId, context.tenantId);
        }
      }
      
      // Generate message ID for the response
      const messageId = this.generateId();
      
      // Notify start
      await callbacks.onStart(conversationId, messageId);
      
      // Parallel data fetching
      const [
        conversationHistory,
        memories,
        emotionState,
        activeTags,
      ] = await Promise.all([
        this.config.messageService.getMessages(
          conversationId,
          context.tenantId,
          this.config.maxConversationHistory
        ),
        this.config.memoryService.retrieveRelevantMemories(
          context,
          request.content,
          this.config.maxMemoryItems
        ),
        this.config.emotionService.getCurrentState(context),
        this.config.tagService.getActiveTags(context),
      ]);
      
      // Save user message
      await this.config.messageService.saveMessage(
        conversationId,
        context.tenantId,
        {
          role: 'user',
          content: request.content,
          contentType: request.contentType || 'text',
          metadata: request.metadata || {},
        }
      );
      
      // Assemble prompt
      const promptAssembly = await this.config.promptService.assemblePrompt(
        context,
        conversationHistory,
        memories,
        emotionState,
        activeTags,
        request.content
      );
      
      // Start streaming
      const llmMessages = this.buildLLMMessages(promptAssembly);
      const stream = this.config.provider.stream({
        model: 'gpt-4', // TODO: Make configurable
        messages: llmMessages,
        temperature: 0.7,
        maxTokens: 2048,
      });
      
      // Process stream
      let fullContent = '';
      let tokenCount = 0;
      let finishReason = 'unknown';
      
      const abortController = new AbortController();
      this.activeStreams.set(streamId, abortController);
      
      try {
        for await (const chunk of stream) {
          // Check if aborted
          if (abortController.signal.aborted) {
            throw new StreamingError('Stream aborted by client');
          }
          
          if (chunk.token) {
            fullContent += chunk.token;
            tokenCount++;
            await callbacks.onToken(chunk.token, chunk.index);
          }
          
          if (chunk.finishReason) {
            finishReason = chunk.finishReason || 'unknown';
          }
        }
      } finally {
        this.activeStreams.delete(streamId);
      }
      
      // Create emotion snapshot
      const emotionSnapshotId = await this.config.emotionService.createSnapshot(
        context,
        emotionState
      );
      
      // Save assistant message
      const assistantMessage = await this.config.messageService.saveMessage(
        conversationId,
        context.tenantId,
        {
          role: 'assistant',
          content: fullContent,
          contentType: 'text',
          metadata: {
            tokensUsed: tokenCount,
            finishReason,
            emotionSnapshotId,
            streamed: true,
          },
        }
      );
      
      // Notify complete
      await callbacks.onComplete({
        messageId: assistantMessage.id,
        content: fullContent,
        totalTokens: tokenCount,
        finishReason,
        emotionSnapshotId,
      });
      
      // Update downstream state asynchronously
      this.updateDownstreamState(context, request.content, fullContent, emotionState)
        .catch(error => {
          console.error('[ChatOrchestrator] Failed to update downstream state:', error);
        });
      
      // Log audit entry
      await this.config.auditService.logChatOperation(context, 'message:stream', {
        targetType: 'message',
        targetId: assistantMessage.id,
        changeSummary: `User streamed message, assistant responded (${tokenCount} tokens)`,
        metadata: {
          durationMs: Date.now() - startTime,
          tokenCount,
          emotionSnapshotId,
          streamed: true,
        },
      });
      
    } catch (error) {
      this.activeStreams.delete(streamId);
      
      const chatError = error instanceof ChatOrchestrationError
        ? error
        : new StreamingError(
            error instanceof Error ? error.message : 'Unknown streaming error',
            error instanceof Error ? error : undefined
          );
      
      // Notify error
      await callbacks.onError(chatError);
      
      // Log error to audit
      await this.config.auditService.logChatOperation(context, 'message:error', {
        targetType: 'conversation',
        targetId: context.conversationId || 'unknown',
        changeSummary: `Error streaming message: ${chatError.message}`,
        metadata: {
          durationMs: Date.now() - startTime,
          error: chatError.message,
          code: chatError.code,
        },
      });
      
      throw chatError;
    }
  }
  
  /**
   * Abort an active stream
   */
  abortStream(streamId: string): void {
    const controller = this.activeStreams.get(streamId);
    if (controller) {
      controller.abort();
      this.activeStreams.delete(streamId);
    }
  }
  
  /**
   * Start a heartbeat for an SSE connection
   */
  startHeartbeat(
    streamId: string,
    onHeartbeat: () => void,
    intervalMs?: number
  ): void {
    if (!this.config.enableHeartbeat) return;
    
    // Clear existing heartbeat if any
    this.stopHeartbeat(streamId);
    
    const interval = setInterval(() => {
      onHeartbeat();
    }, intervalMs || this.config.heartbeatIntervalMs);
    
    this.heartbeatIntervals.set(streamId, interval);
  }
  
  /**
   * Stop a heartbeat
   */
  stopHeartbeat(streamId: string): void {
    const interval = this.heartbeatIntervals.get(streamId);
    if (interval) {
      clearInterval(interval);
      this.heartbeatIntervals.delete(streamId);
    }
  }
  
  /**
   * Cleanup all resources for a stream
   */
  cleanupStream(streamId: string): void {
    this.stopHeartbeat(streamId);
    this.abortStream(streamId);
  }
  
  // ============================================================================
  // Private Helpers
  // ============================================================================
  
  private validateRequest(request: SendMessageRequest): void {
    if (!request.content || request.content.trim().length === 0) {
      throw new InvalidMessageError('Message content cannot be empty');
    }
    
    if (request.content.length > 10000) {
      throw new InvalidMessageError('Message content exceeds maximum length of 10000 characters');
    }
  }
  
  private buildLLMMessages(assembly: PromptAssembly): LLMMessage[] {
    const messages: LLMMessage[] = [];
    
    // System prompt
    if (assembly.systemPrompt) {
      messages.push({
        role: 'system',
        content: assembly.systemPrompt,
      });
    }
    
    // Context blocks as system messages
    for (const block of assembly.contextBlocks) {
      if (block.trim()) {
        messages.push({
          role: 'system',
          content: block,
        });
      }
    }
    
    // Conversation messages
    for (const msg of assembly.messages) {
      messages.push({
        role: msg.role,
        content: msg.content,
      });
    }
    
    return messages;
  }
  
  private async updateDownstreamState(
    context: ChatContext,
    userMessage: string,
    assistantResponse: string,
    previousEmotionState: EmotionState
  ): Promise<void> {
    try {
      // Store memory of this interaction
      await this.config.memoryService.storeMemory(
        context,
        {
          type: 'message',
          category: 'conversation',
          content: `User: ${userMessage}\nAssistant: ${assistantResponse}`,
          importance: 0.7,
          weight: 1.0,
          effectiveDate: new Date(),
        }
      );
      
      // Update emotion state
      await this.config.emotionService.updateState(
        context,
        userMessage,
        assistantResponse
      );
      
      // Update tags
      await this.config.tagService.updateTagsFromInteraction(
        context,
        userMessage,
        assistantResponse
      );
      
    } catch (error) {
      // Log but don't throw - downstream updates are best-effort
      console.error('[ChatOrchestrator] Downstream state update failed:', error);
    }
  }
  
  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}

// ============================================================================
// Factory
// ============================================================================

export function createChatOrchestrator(config: ChatOrchestrationConfig): ChatOrchestrator {
  return new ChatOrchestrator(config);
}
