/**
 * Retention API Routes
 * 
 * Endpoints for retention policy management and enforcement:
 * - GET /api/v1/admin/retention/policy - Get retention policy
 * - PUT /api/v1/admin/retention/policy - Update retention policy
 * - POST /api/v1/admin/retention/enforce - Run retention enforcement
 * - GET /api/v1/admin/retention/legal-holds - List legal holds
 * - POST /api/v1/admin/retention/legal-holds - Create legal hold
 * - DELETE /api/v1/admin/retention/legal-holds/:id - Lift legal hold
 */

import { Router, Request, Response } from 'express';
import { authenticateToken, requireAdmin, requireSuper } from '../../middleware/auth.js';
import { getRetentionService } from '../../compliance/retention.js';
import { getAuditService } from '../../audit/service.js';
import type { LegalHold, LegalHoldType } from '../../audit/types.js';
import { logger } from '../../logger.js';

const router = Router();

// ============================================================================
// Retention Policy Endpoints
// ============================================================================

/**
 * GET /api/v1/admin/retention/policy
 * 
 * Get retention policy for a tenant.
 * Requires admin role or higher.
 */
router.get(
  '/policy',
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const retentionService = getRetentionService();

      // Non-super admins can only get their own tenant's policy
      const tenantId = auth.role === 'super' 
        ? (req.query.tenantId as string) || auth.tenantId
        : auth.tenantId;

      // Check access
      if (auth.role !== 'super' && tenantId !== auth.tenantId) {
        return res.status(403).json({
          success: false,
          error: {
            message: 'Access denied to this tenant',
            code: 'TENANT_ACCESS_DENIED',
          },
        });
      }

      const policy = await retentionService.getPolicy(tenantId);

      return res.json({
        success: true,
        data: policy,
      });
    } catch (err) {
      logger.error('[RetentionAPI] Get policy failed:', err);
      return res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to get retention policy',
          code: 'GET_POLICY_FAILED',
        },
      });
    }
  }
);

/**
 * PUT /api/v1/admin/retention/policy
 * 
 * Update retention policy for a tenant.
 * Requires super admin role (only owners can change retention).
 */
router.put(
  '/policy',
  authenticateToken,
  requireSuper,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const { 
        tenantId,
        conversationHistory,
        memoryEvents,
        userSessionData,
        deletedUserGracePeriod,
        exportFileLifetime,
        auditLogs,
        privacyJobHistory,
        systemLogs,
        errorReports,
        effectiveDate,
      } = req.body;

      const retentionService = getRetentionService();
      const auditService = getAuditService();

      // Use provided tenantId or default to current
      const targetTenantId = tenantId || auth.tenantId;

      // Build updates
      const updates: any = {};
      if (conversationHistory !== undefined) updates.conversationHistory = conversationHistory;
      if (memoryEvents !== undefined) updates.memoryEvents = memoryEvents;
      if (userSessionData !== undefined) updates.userSessionData = userSessionData;
      if (deletedUserGracePeriod !== undefined) updates.deletedUserGracePeriod = deletedUserGracePeriod;
      if (exportFileLifetime !== undefined) updates.exportFileLifetime = exportFileLifetime;
      if (auditLogs !== undefined) updates.auditLogs = auditLogs;
      if (privacyJobHistory !== undefined) updates.privacyJobHistory = privacyJobHistory;
      if (systemLogs !== undefined) updates.systemLogs = systemLogs;
      if (errorReports !== undefined) updates.errorReports = errorReports;
      if (effectiveDate !== undefined) updates.effectiveDate = new Date(effectiveDate);

      const policy = await retentionService.updatePolicy(
        targetTenantId,
        updates,
        auth.userId
      );

      // Log policy change
      await auditService.create({
        tenantId: targetTenantId,
        actorId: auth.userId,
        actorType: 'admin',
        action: 'retention.policy_update',
        resourceType: 'RetentionPolicy',
        resourceId: targetTenantId,
        after: updates,
        metadata: {
          source: 'admin_console',
          updatedBy: auth.userId,
        },
        ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
        userAgent: req.headers['user-agent'] || 'unknown',
      });

      return res.json({
        success: true,
        data: policy,
        message: 'Retention policy updated successfully',
      });
    } catch (err) {
      logger.error('[RetentionAPI] Update policy failed:', err);
      
      const message = err instanceof Error ? err.message : 'Failed to update retention policy';
      const statusCode = message.includes('Invalid retention policy') ? 400 : 500;
      
      return res.status(statusCode).json({
        success: false,
        error: {
          message,
          code: statusCode === 400 ? 'VALIDATION_ERROR' : 'UPDATE_FAILED',
        },
      });
    }
  }
);

// ============================================================================
// Retention Enforcement Endpoints
// ============================================================================

/**
 * POST /api/v1/admin/retention/enforce
 * 
 * Run retention enforcement for a tenant or all tenants.
 * Requires super admin role.
 */
router.post(
  '/enforce',
  authenticateToken,
  requireSuper,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const { tenantId, all = false } = req.body;
      const retentionService = getRetentionService();
      const auditService = getAuditService();

      let results;

      if (all) {
        // Enforce for all tenants
        results = await retentionService.enforceAll();
      } else {
        // Enforce for specific tenant
        const targetTenantId = tenantId || auth.tenantId;
        const result = await retentionService.enforceTenant(targetTenantId);
        results = [result];
      }

      // Log enforcement
      await auditService.create({
        tenantId: auth.tenantId,
        actorId: auth.userId,
        actorType: 'admin',
        action: 'retention.enforcement_run',
        resourceType: 'RetentionPolicy',
        resourceId: tenantId || 'all',
        after: { results },
        metadata: {
          source: 'admin_console',
          targetTenant: tenantId || 'all',
        },
        ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
        userAgent: req.headers['user-agent'] || 'unknown',
      });

      return res.json({
        success: true,
        data: {
          results,
          message: `Retention enforcement completed for ${results.length} tenant(s)`,
        },
      });
    } catch (err) {
      logger.error('[RetentionAPI] Enforcement failed:', err);
      return res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Retention enforcement failed',
          code: 'ENFORCEMENT_FAILED',
        },
      });
    }
  }
);

// ============================================================================
// Legal Hold Endpoints
// ============================================================================

/**
 * GET /api/v1/admin/retention/legal-holds
 * 
 * List legal holds for a tenant.
 * Requires admin role or higher.
 */
router.get(
  '/legal-holds',
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const { activeOnly = 'true' } = req.query;
      const retentionService = getRetentionService();

      // Non-super admins can only see their own tenant
      const tenantId = auth.role === 'super' 
        ? (req.query.tenantId as string) || auth.tenantId
        : auth.tenantId;

      // Check access
      if (auth.role !== 'super' && tenantId !== auth.tenantId) {
        return res.status(403).json({
          success: false,
          error: {
            message: 'Access denied to this tenant',
            code: 'TENANT_ACCESS_DENIED',
          },
        });
      }

      const holds = await retentionService.getLegalHolds(tenantId);
      const activeOnlyBool = activeOnly === 'true';

      const filteredHolds = activeOnlyBool 
        ? holds.filter((h: LegalHold) => h.active)
        : holds;

      return res.json({
        success: true,
        data: {
          holds: filteredHolds.map((hold: LegalHold) => ({
            id: hold.id,
            type: hold.type,
            description: hold.description,
            scope: hold.scope,
            issuedBy: hold.issuedBy,
            issuedAt: hold.issuedAt,
            expiresAt: hold.expiresAt,
            active: hold.active,
            externalReference: hold.externalReference,
          })),
          total: filteredHolds.length,
        },
      });
    } catch (err) {
      logger.error('[RetentionAPI] List legal holds failed:', err);
      return res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to list legal holds',
          code: 'LIST_HOLDS_FAILED',
        },
      });
    }
  }
);

/**
 * POST /api/v1/admin/retention/legal-holds
 * 
 * Create a new legal hold.
 * Requires super admin role.
 */
router.post(
  '/legal-holds',
  authenticateToken,
  requireSuper,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const {
        tenantId,
        type,
        description,
        scope,
        expiresAt,
        externalReference,
      } = req.body;

      const retentionService = getRetentionService();
      const auditService = getAuditService();

      // Validate type
      const validTypes: LegalHoldType[] = ['litigation', 'regulatory', 'investigation', 'audit'];
      if (!validTypes.includes(type)) {
        return res.status(400).json({
          success: false,
          error: {
            message: `Invalid legal hold type. Must be one of: ${validTypes.join(', ')}`,
            code: 'INVALID_TYPE',
          },
        });
      }

      const targetTenantId = tenantId || auth.tenantId;

      const hold = await retentionService.createLegalHold(
        targetTenantId,
        type,
        description,
        scope,
        auth.userId,
        expiresAt ? new Date(expiresAt) : undefined,
        externalReference
      );

      // Log legal hold creation
      await auditService.create({
        tenantId: targetTenantId,
        actorId: auth.userId,
        actorType: 'admin',
        action: 'system.legal_hold_create',
        resourceType: 'LegalHold',
        resourceId: hold.id,
        after: hold as unknown as Record<string, unknown>,
        metadata: {
          source: 'admin_console',
          holdType: type,
        },
        ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
        userAgent: req.headers['user-agent'] || 'unknown',
      });

      return res.status(201).json({
        success: true,
        data: hold,
        message: 'Legal hold created successfully',
      });
    } catch (err) {
      logger.error('[RetentionAPI] Create legal hold failed:', err);
      return res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to create legal hold',
          code: 'CREATE_HOLD_FAILED',
        },
      });
    }
  }
);

/**
 * DELETE /api/v1/admin/retention/legal-holds/:id
 * 
 * Lift (deactivate) a legal hold.
 * Requires super admin role.
 */
router.delete(
  '/legal-holds/:id',
  authenticateToken,
  requireSuper,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const { id } = req.params;
      const { tenantId } = req.query;

      const retentionService = getRetentionService();
      const auditService = getAuditService();

      const targetTenantId = (tenantId as string) || auth.tenantId;

      const hold = await retentionService.liftLegalHold(
        id,
        targetTenantId,
        auth.userId
      );

      // Log legal hold lift
      await auditService.create({
        tenantId: targetTenantId,
        actorId: auth.userId,
        actorType: 'admin',
        action: 'system.legal_hold_remove',
        resourceType: 'LegalHold',
        resourceId: id,
        after: { liftedAt: hold.liftedAt, liftedBy: hold.liftedBy },
        metadata: {
          source: 'admin_console',
        },
        ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
        userAgent: req.headers['user-agent'] || 'unknown',
      });

      return res.json({
        success: true,
        data: hold,
        message: 'Legal hold lifted successfully',
      });
    } catch (err) {
      logger.error('[RetentionAPI] Lift legal hold failed:', err);
      
      const message = err instanceof Error ? err.message : 'Failed to lift legal hold';
      const statusCode = message.includes('not found') ? 404 : 500;
      
      return res.status(statusCode).json({
        success: false,
        error: {
          message,
          code: statusCode === 404 ? 'HOLD_NOT_FOUND' : 'LIFT_HOLD_FAILED',
        },
      });
    }
  }
);

/**
 * GET /api/v1/admin/retention/legal-holds/:id/check
 * 
 * Check if a resource is under legal hold.
 * Requires admin role or higher.
 */
router.get(
  '/legal-holds/:id/check',
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const { resourceType, resourceId, userId } = req.query;
      const retentionService = getRetentionService();

      // Non-super admins can only check their own tenant
      const tenantId = auth.role === 'super' 
        ? (req.query.tenantId as string) || auth.tenantId
        : auth.tenantId;

      // Check access
      if (auth.role !== 'super' && tenantId !== auth.tenantId) {
        return res.status(403).json({
          success: false,
          error: {
            message: 'Access denied to this tenant',
            code: 'TENANT_ACCESS_DENIED',
          },
        });
      }

      const isUnderHold = await retentionService.isUnderLegalHold(
        tenantId,
        resourceType as any,
        resourceId as string,
        userId as string
      );

      return res.json({
        success: true,
        data: {
          isUnderLegalHold: isUnderHold,
          resourceType,
          resourceId,
          userId,
          tenantId,
        },
      });
    } catch (err) {
      logger.error('[RetentionAPI] Check legal hold failed:', err);
      return res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to check legal hold',
          code: 'CHECK_HOLD_FAILED',
        },
      });
    }
  }
);

export default router;
