/**
 * Audit Module - Main Export
 * 
 * Comprehensive audit logging system with:
 * - Immutable audit trail
 * - PII redaction
 * - Hash chain integrity
 * - Privacy workflows
 */

// Types
export * from './types.js';

// Services
export {
  AuditService,
  InMemoryAuditStorage,
  initializeAuditService,
  getAuditService,
  type AuditStorage,
} from './service.js';

// Middleware
export {
  createAuditMiddleware,
  createAdminAuditMiddleware,
  createAccessAuditMiddleware,
  withAudit,
  type AuditMiddlewareOptions,
  type RequestLike,
  type ResponseLike,
  type NextFunction,
  type MiddlewareFunction,
} from './middleware.js';
