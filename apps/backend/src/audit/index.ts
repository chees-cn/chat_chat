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
  auditCharacterCreate,
  auditCharacterUpdate,
  auditUserExport,
  auditAccessDenied,
  auditAdminAction,
  generateIntegrityHash,
  verifyIntegrity,
  type AuditStorage,
} from './service.js';

// Middleware
export {
  createAuditMiddleware,
  createAdminAuditMiddleware,
  createAccessAuditMiddleware,
  withAudit,
  getRouteMapping,
  createAuditContext,
  type AuditMiddlewareOptions,
  type RequestLike,
  type ResponseLike,
  type NextFunction,
  type MiddlewareFunction,
} from './middleware.js';
