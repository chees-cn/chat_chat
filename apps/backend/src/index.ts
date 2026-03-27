/**
 * Main Server Entry Point
 * 
 * Express server with JWT authentication, RBAC, and security middleware.
 * Includes compliance APIs for privacy, audit, and retention.
 */

import express, { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import userAuthRoutes from './api/user/auth.js';
import adminAuthRoutes from './api/admin/auth.js';
import privacyRoutes from './api/privacy/index.js';
import auditRoutes from './api/admin/audit.js';
import retentionRoutes from './api/admin/retention.js';
import { securityHeaders, corsHeaders, hidePoweredBy } from './middleware/security.js';
import { startRevocationCleanup, stopRevocationCleanup } from './auth/revocation.js';
import { startRateLimitCleanup, stopRateLimitCleanup } from './auth/rate-limit.js';
import { ALLOWED_ORIGINS } from './auth/config.js';
import { initializePrivacyService } from './privacy/service.js';
import { initializeAuditService } from './audit/service.js';
import { initializeRetentionService } from './compliance/retention.js';
import {
  createChatRoutes,
  createChatOrchestrator,
  createMockProvider,
  createPromptService,
  createMemoryService,
  createEmotionService,
  createStubTagService,
  createStubMessageService,
  createStubAuditService,
} from './chat/index.js';
import { authenticateToken } from './middleware/auth.js';
import { correlationIdMiddleware, logger } from './logger.js';

// Initialize Express app
const app = express();
const PORT = process.env.PORT || 3000;

// ============================================================================
// Service Initialization
// ============================================================================

// Initialize audit service first (used by other services)
const auditService = initializeAuditService({
  defaultRetentionDays: 2555, // 7 years
});

// Initialize privacy service
const privacyService = initializePrivacyService(undefined, auditService, 30);

// Initialize retention service
const retentionService = initializeRetentionService();

// Initialize real AI services with Drizzle ORM
const promptService = createPromptService({
  maxTokens: 4096,
});

const memoryService = createMemoryService({
  defaultLimit: 10,
  dailyDecayRate: 0.05,
});

const emotionService = createEmotionService({
  dailyDecayRate: 0.02,
});

// Initialize chat orchestrator with real services
const chatOrchestrator = createChatOrchestrator({
  provider: createMockProvider(),
  promptService,
  memoryService,
  emotionService,
  tagService: createStubTagService(),
  messageService: createStubMessageService(),
  auditService: createStubAuditService(),
  heartbeatIntervalMs: 30000,
  maxStreamDurationMs: 120000,
  enableHeartbeat: true,
  maxMemoryItems: 10,
  maxConversationHistory: 20,
});

// Create chat routes
const chatRoutes = createChatRoutes({
  orchestrator: chatOrchestrator,
  authenticate: authenticateToken,
});

// ============================================================================
// Middleware
// ============================================================================

// Security headers
app.use(hidePoweredBy);
app.use(securityHeaders);
app.use(corsHeaders(ALLOWED_ORIGINS));

// Body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Correlation ID middleware - adds request tracking context
app.use(correlationIdMiddleware);

// ============================================================================
// Routes
// ============================================================================

// Health check
app.get('/health', (req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      services: {
        privacy: true,
        audit: true,
        retention: true,
        chat: true,
      },
    },
  });
});

// User authentication routes
app.use('/api/v1/auth', userAuthRoutes);

// Admin authentication routes
app.use('/api/v1/admin/auth', adminAuthRoutes);

// Privacy routes (user-facing compliance)
app.use('/api/v1/privacy', privacyRoutes);

// Admin audit routes
app.use('/api/v1/admin/audit', auditRoutes);

// Admin retention routes
app.use('/api/v1/admin/retention', retentionRoutes);

// Chat routes
app.use('/api/v1/chat', chatRoutes);

// ============================================================================
// Protected Route Examples (for testing)
// ============================================================================

import { requireAdmin, requireSuper, requireRole } from './middleware/auth.js';

// Protected user endpoint
app.get(
  '/api/v1/protected',
  authenticateToken,
  (req: Request, res: Response) => {
    res.json({
      success: true,
      data: {
        message: 'This is a protected endpoint',
        user: req.auth,
      },
    });
  }
);

// Admin-only endpoint
app.get(
  '/api/v1/admin/dashboard',
  authenticateToken,
  requireAdmin,
  (req: Request, res: Response) => {
    res.json({
      success: true,
      data: {
        message: 'Admin dashboard data',
        stats: {
          totalUsers: 150,
          totalCharacters: 25,
          activeSessions: 42,
        },
      },
    });
  }
);

// Super admin only endpoint
app.delete(
  '/api/v1/admin/users/:id',
  authenticateToken,
  requireSuper,
  (req: Request, res: Response) => {
    res.json({
      success: true,
      data: {
        message: `User ${req.params.id} deleted`,
      },
    });
  }
);

// Role-based endpoint
app.get(
  '/api/v1/moderator/content',
  authenticateToken,
  requireRole('moderator', 'admin', 'super'),
  (req: Request, res: Response) => {
    res.json({
      success: true,
      data: {
        message: 'Content moderation queue',
        pendingReviews: 5,
      },
    });
  }
);

// ============================================================================
// Error Handling
// ============================================================================

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: {
      message: 'Endpoint not found',
      code: 'NOT_FOUND',
      path: req.path,
    },
  });
});

// Error handler
app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
  logger.error('Server error occurred', {
    error: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
  });

  res.status(500).json({
    success: false,
    error: {
      message: process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err.message,
      code: 'INTERNAL_ERROR',
    },
  });
});

// ============================================================================
// Server Startup
// ============================================================================

// Start cleanup services
startRevocationCleanup();
startRateLimitCleanup();

// Start server
const server = app.listen(PORT, () => {
  logger.info('Server started', {
    port: PORT,
    environment: process.env.NODE_ENV || 'development',
    healthCheck: `http://localhost:${PORT}/health`,
    apis: {
      privacy: '/api/v1/privacy/*',
      audit: '/api/v1/admin/audit/*',
      retention: '/api/v1/admin/retention/*',
      chat: '/api/v1/chat/*',
    },
  });
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');

  stopRevocationCleanup();
  stopRateLimitCleanup();

  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');

  stopRevocationCleanup();
  stopRateLimitCleanup();

  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

export default app;
