/**
 * Audit API Routes
 * 
 * Endpoints for audit log access with role-based permissions:
 * - GET /api/v1/admin/audit/logs - Query audit logs (admin/super only)
 * - GET /api/v1/admin/audit/logs/:id - Get specific audit log (admin/super only)
 * - GET /api/v1/admin/audit/stats - Get audit statistics (admin/super only)
 * - POST /api/v1/admin/audit/export - Export audit logs (super only)
 * - GET /api/v1/admin/audit/verify - Verify audit chain integrity (super only)
 */

import { Router, Request, Response } from 'express';
import { authenticateToken, requireAdmin, requireSuper } from '../../middleware/auth.js';
import { getAuditService } from '../../audit/service.js';
import { AuditLogQuery, AuditLog } from '../../audit/types.js';
import { logger } from '../../logger.js';

const router = Router();

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Build audit query from request parameters
 */
function buildAuditQuery(req: Request): AuditLogQuery {
  const {
    tenantId,
    actorId,
    actorType,
    action,
    resourceType,
    resourceId,
    startTime,
    endTime,
    searchQuery,
    limit,
    offset,
    cursor,
    sortBy,
    sortOrder,
  } = req.query;

  const query: AuditLogQuery = {};

  if (tenantId) query.tenantId = tenantId as string;
  if (actorId) query.actorId = actorId as string;
  if (actorType) query.actorType = actorType as any;
  if (action) {
    // Handle single action or array of actions
    const actions = (action as string).split(',');
    query.action = actions.length === 1 ? actions[0] as any : actions as any;
  }
  if (resourceType) query.resourceType = resourceType as any;
  if (resourceId) query.resourceId = resourceId as string;
  if (startTime) query.startTime = new Date(startTime as string);
  if (endTime) query.endTime = new Date(endTime as string);
  if (searchQuery) query.searchQuery = searchQuery as string;
  if (limit) query.limit = parseInt(limit as string, 10);
  if (offset) query.offset = parseInt(offset as string, 10);
  if (cursor) query.cursor = cursor as string;
  if (sortBy) query.sortBy = sortBy as any;
  if (sortOrder) query.sortOrder = sortOrder as 'asc' | 'desc';

  return query;
}

/**
 * Check if user can access tenant's audit logs
 */
function canAccessTenantAudit(auth: any, targetTenantId?: string): boolean {
  // Super admins can access all tenants
  if (auth.role === 'super') {
    return true;
  }

  // Admins can access their own tenant
  if (targetTenantId && auth.tenantId !== targetTenantId) {
    return false;
  }

  return true;
}

// ============================================================================
// Audit Log Query Endpoints
// ============================================================================

/**
 * GET /api/v1/admin/audit/logs
 * 
 * Query audit logs with filters.
 * Requires admin role or higher.
 */
router.get(
  '/logs',
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const auditService = getAuditService();

      // Build query from request
      const query = buildAuditQuery(req);

      // Non-super admins can only query their own tenant
      if (auth.role !== 'super') {
        query.tenantId = auth.tenantId;
      }

      // Check tenant access
      if (!canAccessTenantAudit(auth, query.tenantId)) {
        return res.status(403).json({
          success: false,
          error: {
            message: 'Access denied to this tenant\'s audit logs',
            code: 'TENANT_ACCESS_DENIED',
          },
        });
      }

      // Set default limit
      if (!query.limit || query.limit > 100) {
        query.limit = 100;
      }

      const result = await auditService.query(query);

      return res.json({
        success: true,
        data: {
          logs: result.logs.map((log: AuditLog) => ({
            id: log.id,
            timestamp: log.timestamp,
            actorId: log.actorId,
            actorType: log.actorType,
            action: log.action,
            resourceType: log.resourceType,
            resourceId: log.resourceId,
            changeSummary: log.metadata?.fieldsChanged || [],
            metadata: {
              reason: log.metadata?.reason,
              source: log.metadata?.source,
              endpoint: log.metadata?.endpoint,
            },
          })),
          total: result.total,
          hasMore: result.hasMore,
          nextCursor: result.nextCursor,
        },
      });
    } catch (err) {
      logger.error('[AuditAPI] Query failed:', err);
      return res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to query audit logs',
          code: 'QUERY_FAILED',
        },
      });
    }
  }
);

/**
 * GET /api/v1/admin/audit/logs/:id
 * 
 * Get a specific audit log by ID.
 * Requires admin role or higher.
 */
router.get(
  '/logs/:id',
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const { id } = req.params;
      const auditService = getAuditService();

      const log = await auditService.getById(id);

      if (!log) {
        return res.status(404).json({
          success: false,
          error: {
            message: 'Audit log not found',
            code: 'LOG_NOT_FOUND',
          },
        });
      }

      // Check tenant access
      if (auth.role !== 'super' && log.tenantId !== auth.tenantId) {
        return res.status(403).json({
          success: false,
          error: {
            message: 'Access denied to this audit log',
            code: 'ACCESS_DENIED',
          },
        });
      }

      return res.json({
        success: true,
        data: {
          id: log.id,
          tenantId: log.tenantId,
          timestamp: log.timestamp,
          actorId: log.actorId,
          actorType: log.actorType,
          action: log.action,
          resourceType: log.resourceType,
          resourceId: log.resourceId,
          before: log.before,
          after: log.after,
          metadata: log.metadata,
          ipAddress: log.ipAddress,
          userAgent: log.userAgent,
          retentionUntil: log.retentionUntil,
          integrityHash: log.integrityHash,
          previousLogId: log.previousLogId,
        },
      });
    } catch (err) {
      logger.error('[AuditAPI] Get log failed:', err);
      return res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to get audit log',
          code: 'GET_LOG_FAILED',
        },
      });
    }
  }
);

// ============================================================================
// Audit Statistics Endpoints
// ============================================================================

/**
 * GET /api/v1/admin/audit/stats
 * 
 * Get audit log statistics.
 * Requires admin role or higher.
 */
router.get(
  '/stats',
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const { startTime, endTime } = req.query;
      const auditService = getAuditService();

      // Non-super admins can only get stats for their own tenant
      const tenantId = auth.role === 'super' 
        ? (req.query.tenantId as string) || auth.tenantId
        : auth.tenantId;

      const stats = await auditService.getStats(
        tenantId,
        startTime ? new Date(startTime as string) : undefined,
        endTime ? new Date(endTime as string) : undefined
      );

      return res.json({
        success: true,
        data: stats,
      });
    } catch (err) {
      logger.error('[AuditAPI] Stats failed:', err);
      return res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to get audit statistics',
          code: 'STATS_FAILED',
        },
      });
    }
  }
);

// ============================================================================
// Audit Export Endpoints (Super Only)
// ============================================================================

/**
 * POST /api/v1/admin/audit/export
 * 
 * Export audit logs to a file.
 * Requires super admin role.
 */
router.post(
  '/export',
  authenticateToken,
  requireSuper,
  async (req: Request, res: Response) => {
    try {
      const auditService = getAuditService();
      const { fileName = `audit-export-${Date.now()}.json` } = req.body;

      // Build query from request body
      const query: AuditLogQuery = req.body.query || {};

      // Set a high limit for exports
      query.limit = 10000;

      const result = await auditService.export(query, fileName);

      return res.json({
        success: true,
        data: {
          filePath: result.filePath,
          recordCount: result.recordCount,
          message: `Successfully exported ${result.recordCount} audit logs`,
        },
      });
    } catch (err) {
      logger.error('[AuditAPI] Export failed:', err);
      return res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to export audit logs',
          code: 'EXPORT_FAILED',
        },
      });
    }
  }
);

// ============================================================================
// Audit Integrity Endpoints (Super Only)
// ============================================================================

/**
 * GET /api/v1/admin/audit/verify
 * 
 * Verify the integrity of the audit log chain.
 * Requires super admin role.
 */
router.get(
  '/verify',
  authenticateToken,
  requireSuper,
  async (req: Request, res: Response) => {
    try {
      const auditService = getAuditService();
      const result = await auditService.verifyChain();

      return res.json({
        success: true,
        data: {
          valid: result.valid,
          errors: result.errors,
          message: result.valid 
            ? 'Audit chain integrity verified'
            : `Found ${result.errors.length} integrity issues`,
        },
      });
    } catch (err) {
      logger.error('[AuditAPI] Verify failed:', err);
      return res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to verify audit chain',
          code: 'VERIFY_FAILED',
        },
      });
    }
  }
);

/**
 * GET /api/v1/admin/audit/verify/:id
 * 
 * Verify the integrity of a specific audit log.
 * Requires admin role or higher.
 */
router.get(
  '/verify/:id',
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const { id } = req.params;
      const auditService = getAuditService();

      const log = await auditService.getById(id);

      if (!log) {
        return res.status(404).json({
          success: false,
          error: {
            message: 'Audit log not found',
            code: 'LOG_NOT_FOUND',
          },
        });
      }

      // Check tenant access
      if (auth.role !== 'super' && log.tenantId !== auth.tenantId) {
        return res.status(403).json({
          success: false,
          error: {
            message: 'Access denied to this audit log',
            code: 'ACCESS_DENIED',
          },
        });
      }

      const isValid = auditService.verifyIntegrity(log);

      return res.json({
        success: true,
        data: {
          logId: id,
          valid: isValid,
          integrityHash: log.integrityHash,
          previousLogId: log.previousLogId,
          message: isValid 
            ? 'Audit log integrity verified'
            : 'Audit log integrity check FAILED',
        },
      });
    } catch (err) {
      logger.error('[AuditAPI] Verify log failed:', err);
      return res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to verify audit log',
          code: 'VERIFY_FAILED',
        },
      });
    }
  }
);

// ============================================================================
// Privacy Job Audit Endpoints
// ============================================================================

/**
 * GET /api/v1/admin/audit/privacy-jobs
 * 
 * Get audit trail for privacy jobs (exports/deletions).
 * Requires admin role or higher.
 */
router.get(
  '/privacy-jobs',
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const auditService = getAuditService();

      // Build query focused on privacy actions
      const query: AuditLogQuery = {
        action: [
          'privacy.export_request',
          'privacy.export_complete',
          'privacy.delete_request',
          'privacy.delete_cancel',
          'privacy.delete_complete',
          'user.export',
        ],
        limit: 100,
        sortBy: 'timestamp',
        sortOrder: 'desc',
      };

      // Non-super admins can only see their own tenant
      if (auth.role !== 'super') {
        query.tenantId = auth.tenantId;
      } else if (req.query.tenantId) {
        query.tenantId = req.query.tenantId as string;
      }

      const result = await auditService.query(query);

      return res.json({
        success: true,
        data: {
          jobs: result.logs.map((log: AuditLog) => ({
            logId: log.id,
            timestamp: log.timestamp,
            action: log.action,
            actorId: log.actorId,
            actorType: log.actorType,
            userId: log.resourceId,
            metadata: log.metadata,
          })),
          total: result.total,
          hasMore: result.hasMore,
        },
      });
    } catch (err) {
      logger.error('[AuditAPI] Privacy jobs audit failed:', err);
      return res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to get privacy job audit',
          code: 'QUERY_FAILED',
        },
      });
    }
  }
);

export default router;
