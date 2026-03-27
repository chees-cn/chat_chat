/**
 * Chat API Routes
 * 
 * Express routes for chat endpoints including SSE streaming.
 * 
 * @module chat/routes
 */

import { Router, Request, Response } from 'express';
import { ChatOrchestrator } from './orchestrator.js';
import {
  ChatContext,
  SendMessageRequest,
  SSEEvent,
  ChatOrchestrationError,
  ChatStreamCallbacks,
} from './types.js';

// ============================================================================
// Route Factory
// ============================================================================

export interface ChatRoutesConfig {
  orchestrator: ChatOrchestrator;
  authenticate: (req: Request, res: Response, next: (...args: unknown[]) => void) => void;
}

/**
 * Create chat API routes
 */
export function createChatRoutes(config: ChatRoutesConfig): Router {
  const router = Router();
  
  // ============================================================================
  // POST /api/v1/chat/conversations/:conversationId/messages
  // Non-streaming message endpoint
  // ============================================================================
  router.post(
    '/conversations/:conversationId/messages',
    config.authenticate,
    async (req: Request, res: Response) => {
      try {
        const context = extractContext(req);
        const request: SendMessageRequest = {
          content: req.body.content,
          contentType: req.body.contentType || 'text',
          metadata: req.body.metadata,
          streaming: false,
        };
        
        const response = await config.orchestrator.sendMessage(context, request);
        
        res.json({
          success: true,
          data: response,
        });
      } catch (error) {
        handleError(res, error);
      }
    }
  );
  
  // ============================================================================
  // POST /api/v1/chat/conversations/:conversationId/stream
  // SSE streaming message endpoint
  // ============================================================================
  router.post(
    '/conversations/:conversationId/stream',
    config.authenticate,
    async (req: Request, res: Response) => {
      const streamId = `${req.params.conversationId}:${Date.now()}`;
      
      try {
        // Set up SSE headers
        setupSSEHeaders(res);
        
        const context = extractContext(req);
        const request: SendMessageRequest = {
          content: req.body.content,
          contentType: req.body.contentType || 'text',
          metadata: req.body.metadata,
          streaming: true,
        };
        
        // Track connection state
        let isConnected = true;
        let heartbeatInterval: NodeJS.Timeout | null = null;
        
        // Handle client disconnect
        req.on('close', () => {
          isConnected = false;
          config.orchestrator.cleanupStream(streamId);
          if (heartbeatInterval) {
            clearInterval(heartbeatInterval);
          }
        });
        
        req.on('error', () => {
          isConnected = false;
          config.orchestrator.cleanupStream(streamId);
          if (heartbeatInterval) {
            clearInterval(heartbeatInterval);
          }
        });
        
        // Set up heartbeat
        const heartbeatIntervalMs = parseInt(req.body.heartbeatIntervalMs) || 30000;
        if (heartbeatIntervalMs > 0) {
          heartbeatInterval = setInterval(() => {
            if (isConnected) {
              sendSSEEvent(res, {
                event: 'heartbeat',
                data: {
                  timestamp: new Date().toISOString(),
                },
              });
            }
          }, heartbeatIntervalMs);
        }
        
        // Stream callbacks
        const callbacks: ChatStreamCallbacks = {
          onStart: async (conversationId: string, messageId: string) => {
            if (isConnected) {
              sendSSEEvent(res, {
                event: 'start',
                data: {
                  conversationId,
                  messageId,
                  timestamp: new Date().toISOString(),
                },
              });
            }
          },
          
          onToken: async (token: string, index: number) => {
            if (isConnected) {
              sendSSEEvent(res, {
                event: 'token',
                data: {
                  token,
                  index,
                },
              });
            }
          },
          
          onComplete: async (result) => {
            if (isConnected) {
              sendSSEEvent(res, {
                event: 'complete',
                data: {
                  messageId: result.messageId,
                  totalTokens: result.totalTokens,
                  finishReason: result.finishReason,
                },
              });
            }
            
            // Clean up
            if (heartbeatInterval) {
              clearInterval(heartbeatInterval);
            }
            config.orchestrator.cleanupStream(streamId);
            
            // End the response
            if (isConnected) {
              res.end();
            }
          },
          
          onError: async (error) => {
            if (isConnected) {
              sendSSEEvent(res, {
                event: 'error',
                data: {
                  code: error.code,
                  message: error.message,
                  retryable: error.retryable,
                },
              });
            }
            
            // Clean up
            if (heartbeatInterval) {
              clearInterval(heartbeatInterval);
            }
            config.orchestrator.cleanupStream(streamId);
            
            // End the response
            if (isConnected) {
              res.end();
            }
          },
        };
        
        // Start streaming
        await config.orchestrator.streamMessage(context, request, callbacks);
        
      } catch (error) {
        // Clean up
        config.orchestrator.cleanupStream(streamId);
        
        // Send error event if still connected
        if (!res.writableEnded) {
          const chatError = error instanceof ChatOrchestrationError
            ? error
            : new ChatOrchestrationError(
                error instanceof Error ? error.message : 'Unknown error',
                'INTERNAL_ERROR',
                false
              );
          
          sendSSEEvent(res, {
            event: 'error',
            data: {
              code: chatError.code,
              message: chatError.message,
              retryable: chatError.retryable,
            },
          });
          
          res.end();
        }
      }
    }
  );
  
  // ============================================================================
  // POST /api/v1/chat/conversations
  // Create a new conversation
  // ============================================================================
  router.post(
    '/conversations',
    config.authenticate,
    async (req: Request, res: Response) => {
      try {
        const context = extractContext(req);
        
        // Extract character ID from request
        const characterId = req.body.characterId;
        if (!characterId) {
          res.status(400).json({
            success: false,
            error: {
              code: 'MISSING_CHARACTER_ID',
              message: 'Character ID is required',
            },
          });
          return;
        }
        
        // Get message service from orchestrator config
        // We'll create a conversation through the orchestrator by sending an initial message
        // or we could expose a direct method - for now, return a placeholder
        res.status(201).json({
          success: true,
          data: {
            conversationId: `conv-${Date.now()}`,
            characterId,
            status: 'active',
            createdAt: new Date().toISOString(),
            message: 'Conversation will be created on first message send',
          },
        });
      } catch (error) {
        handleError(res, error);
      }
    }
  );
  
  // ============================================================================
  // GET /api/v1/chat/conversations/:conversationId/messages
  // Get conversation messages
  // ============================================================================
  router.get(
    '/conversations/:conversationId/messages',
    config.authenticate,
    async (req: Request, res: Response) => {
      try {
        const context = extractContext(req);
        const limit = parseInt(req.query.limit as string) || 50;
        
        // This would need to be exposed through the orchestrator or we access the service directly
        // For now, return a placeholder
        res.json({
          success: true,
          data: {
            conversationId: context.conversationId,
            messages: [],
            total: 0,
          },
        });
      } catch (error) {
        handleError(res, error);
      }
    }
  );
  
  return router;
}

// ============================================================================
// Helpers
// ============================================================================

/**
 * Extract chat context from request
 */
function extractContext(req: Request): ChatContext {
  const auth = (req as unknown as { auth?: { userId: string; tenantId: string } }).auth;
  
  if (!auth) {
    throw new Error('Authentication required');
  }
  
  return {
    tenantId: auth.tenantId,
    userId: auth.userId,
    characterId: req.body.characterId || req.params.characterId || '',
    conversationId: req.params.conversationId,
  };
}

/**
 * Set up SSE response headers
 */
function setupSSEHeaders(res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable Nginx buffering
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Cache-Control');
  res.flushHeaders();
}

/**
 * Send an SSE event
 */
function sendSSEEvent(res: Response, event: SSEEvent): void {
  const data = JSON.stringify(event.data);
  res.write(`event: ${event.event}\n`);
  res.write(`data: ${data}\n\n`);
  
  // Flush to ensure the event is sent immediately
  if (typeof (res as unknown as { flush?: () => void }).flush === 'function') {
    (res as unknown as { flush: () => void }).flush();
  }
}

/**
 * Handle errors and send appropriate response
 */
function handleError(res: Response, error: unknown): void {
  console.error('[Chat API Error]', error);
  
  if (error instanceof ChatOrchestrationError) {
    const statusCode = error.code === 'CONVERSATION_NOT_FOUND' ? 404 :
                       error.code === 'INVALID_MESSAGE' ? 400 :
                       error.code === 'AUTHENTICATION' ? 401 :
                       500;
    
    res.status(statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        retryable: error.retryable,
      },
    });
  } else {
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : 'Internal server error',
        retryable: false,
      },
    });
  }
}

export default createChatRoutes;
