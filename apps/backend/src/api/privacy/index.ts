/**
 * Privacy API Routes
 * 
 * Endpoints for data export and deletion workflows:
 * - POST /api/v1/privacy/export - Request data export
 * - GET /api/v1/privacy/export/:jobId - Check export status/download
 * - POST /api/v1/privacy/delete - Request account deletion
 * - POST /api/v1/privacy/delete/:jobId/cancel - Cancel deletion request
 * - GET /api/v1/privacy/jobs - List privacy jobs
 * - GET /api/v1/privacy/data-overview - Get data overview
 */

import { Router, Request, Response } from 'express';
import { authenticateToken } from '../../middleware/auth.js';
import { getPrivacyService } from '../../privacy/service.js';
import { getAuditService } from '../../audit/service.js';
import { Actor, AuditContext, PrivacyJob } from '../../audit/types.js';
import { logger } from '../../logger.js';

const router = Router();

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Create audit context from request
 */
function createAuditContext(req: Request): AuditContext {
  const auth = req.auth!;
  return {
    actor: {
      id: auth.userId,
      type: auth.role === 'user' ? 'user' : 'admin',
      tenantId: auth.tenantId,
      roles: [auth.role],
    } as Actor,
    ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
    userAgent: req.headers['user-agent'] || 'unknown',
    requestId: req.headers['x-request-id'] as string || `req_${Date.now()}`,
    sessionId: req.cookies?.sessionId,
    endpoint: req.path,
  };
}

/**
 * Generate idempotency key from request
 */
function generateIdempotencyKey(userId: string, tenantId: string, jobType: string, scope?: string): string {
  // Create a deterministic key based on user, tenant, type, and optional scope
  const scopePart = scope ? `:${scope}` : '';
  return `${tenantId}:${userId}:${jobType}${scopePart}`;
}

/**
 * Extract idempotency key from request headers or generate one
 */
function getIdempotencyKey(req: Request, userId: string, tenantId: string, jobType: string): string {
  const headerKey = req.headers['idempotency-key'] as string;
  if (headerKey) {
    return `${tenantId}:${userId}:${jobType}:${headerKey}`;
  }
  return generateIdempotencyKey(userId, tenantId, jobType);
}

// ============================================================================
// Export Endpoints
// ============================================================================

/**
 * POST /api/v1/privacy/export
 * 
 * Request a data export for the authenticated user.
 * Supports idempotency - duplicate requests return the same job.
 */
router.post(
  '/export',
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const privacyService = getPrivacyService();
      const auditContext = createAuditContext(req);
      
      // Get idempotency key
      const idempotencyKey = getIdempotencyKey(req, auth.userId, auth.tenantId, 'export');
      
      // Check for existing job with this idempotency key
      const existingJob = await privacyService.getJobByIdempotencyKey(
        idempotencyKey,
        auth.tenantId
      );
      
      if (existingJob) {
        // Return existing job with 200 (idempotent behavior)
        return res.status(200).json({
          success: true,
          data: {
            jobId: existingJob.id,
            status: existingJob.status,
            type: existingJob.type,
            createdAt: existingJob.createdAt,
            idempotent: true,
            message: 'Export request already exists',
          },
        });
      }

      // Create new export request
      const job = await privacyService.requestExport(
        auth.userId,
        auth.tenantId,
        auditContext,
        idempotencyKey
      );

      res.status(202).json({
        success: true,
        data: {
          jobId: job.id,
          status: job.status,
          type: job.type,
          createdAt: job.createdAt,
          message: 'Export request accepted. Processing will begin shortly.',
        },
      });
    } catch (err) {
      console.error('[PrivacyAPI] Export request failed:', err);
      res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Export request failed',
          code: 'EXPORT_REQUEST_FAILED',
        },
      });
    }
  }
);

/**
 * GET /api/v1/privacy/export/:jobId
 * 
 * Get export job status and download URL if completed.
 */
router.get(
  '/export/:jobId',
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const { jobId } = req.params;
      const privacyService = getPrivacyService();

      const job = await privacyService.getJob(jobId, auth.userId, auth.tenantId);

      if (!job) {
        return res.status(404).json({
          success: false,
          error: {
            message: 'Export job not found',
            code: 'JOB_NOT_FOUND',
          },
        });
      }

      // Build response based on status
      const response: any = {
        jobId: job.id,
        status: job.status,
        type: job.type,
        createdAt: job.createdAt,
        startedAt: job.startedAt,
        completedAt: job.completedAt,
      };

      // Include download info if completed
      if (job.status === 'completed') {
        response.downloadUrl = job.downloadUrl;
        response.downloadExpiresAt = job.downloadExpiresAt;
        response.fileSize = job.fileSize;
        response.recordCounts = job.result?.recordCounts;
        
        // Check if download has expired
        if (job.downloadExpiresAt && new Date() > job.downloadExpiresAt) {
          response.downloadExpired = true;
          response.downloadUrl = null;
        }
      }

      // Include error info if failed
      if (job.status === 'failed' && job.error) {
        response.error = {
          code: job.error.code,
          message: job.error.message,
        };
      }

      res.json({
        success: true,
        data: response,
      });
    } catch (err) {
      console.error('[PrivacyAPI] Get export status failed:', err);
      res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to get export status',
          code: 'STATUS_CHECK_FAILED',
        },
      });
    }
  }
);

/**
 * GET /api/v1/privacy/export/:jobId/download
 * 
 * Download the export file (if completed and not expired).
 */
router.get(
  '/export/:jobId/download',
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const { jobId } = req.params;
      const privacyService = getPrivacyService();

      const result = await privacyService.getExportDownload(
        jobId,
        auth.userId,
        auth.tenantId
      );

      if (!result) {
        return res.status(404).json({
          success: false,
          error: {
            message: 'Export file not found or expired',
            code: 'DOWNLOAD_NOT_AVAILABLE',
          },
        });
      }

      // Log access for audit
      const auditService = getAuditService();
      await auditService.create({
        tenantId: auth.tenantId,
        actorId: auth.userId,
        actorType: 'user',
        action: 'privacy.export_download',
        resourceType: 'PrivacyJob',
        resourceId: jobId,
        after: { fileSize: result.fileSize },
        metadata: { source: 'privacy_center' },
        ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
        userAgent: req.headers['user-agent'] || 'unknown',
      });

      // Return file data
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="export-${jobId}.json"`);
      res.send(result.data);
    } catch (err) {
      console.error('[PrivacyAPI] Download failed:', err);
      res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Download failed',
          code: 'DOWNLOAD_FAILED',
        },
      });
    }
  }
);

// ============================================================================
// Deletion Endpoints
// ============================================================================

/**
 * POST /api/v1/privacy/delete
 * 
 * Request account deletion with 30-day grace period.
 * Supports idempotency - duplicate requests return the same job.
 */
router.post(
  '/delete',
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const { reason, confirmation } = req.body;
      const privacyService = getPrivacyService();
      const auditContext = createAuditContext(req);

      // Require explicit confirmation
      if (confirmation !== 'DELETE_MY_ACCOUNT') {
        return res.status(400).json({
          success: false,
          error: {
            message: 'Confirmation required. Set confirmation to "DELETE_MY_ACCOUNT"',
            code: 'CONFIRMATION_REQUIRED',
          },
        });
      }

      // Get idempotency key
      const idempotencyKey = getIdempotencyKey(req, auth.userId, auth.tenantId, 'delete');
      
      // Check for existing job with this idempotency key
      const existingJob = await privacyService.getJobByIdempotencyKey(
        idempotencyKey,
        auth.tenantId
      );
      
      if (existingJob) {
        // If job is already completed (deleted), return error
        if (existingJob.status === 'deleted') {
          return res.status(410).json({
            success: false,
            error: {
              message: 'Account has been permanently deleted',
              code: 'ACCOUNT_DELETED',
            },
          });
        }
        
        // Return existing job with 200 (idempotent behavior)
        return res.status(200).json({
          success: true,
          data: {
            jobId: existingJob.id,
            status: existingJob.status,
            type: existingJob.type,
            createdAt: existingJob.createdAt,
            gracePeriodEndsAt: existingJob.gracePeriodEndsAt,
            idempotent: true,
            message: 'Deletion request already exists',
          },
        });
      }

      // Create new deletion request
      const job = await privacyService.requestDeletion(
        auth.userId,
        auth.tenantId,
        reason,
        auditContext,
        idempotencyKey
      );

      res.status(202).json({
        success: true,
        data: {
          jobId: job.id,
          status: job.status,
          type: job.type,
          createdAt: job.createdAt,
          gracePeriodEndsAt: job.gracePeriodEndsAt,
          daysUntilDeletion: 30,
          message: 'Deletion request accepted. You have 30 days to cancel.',
          cancelUrl: `/api/v1/privacy/delete/${job.id}/cancel`,
        },
      });
    } catch (err) {
      console.error('[PrivacyAPI] Deletion request failed:', err);
      res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Deletion request failed',
          code: 'DELETION_REQUEST_FAILED',
        },
      });
    }
  }
);

/**
 * POST /api/v1/privacy/delete/:jobId/cancel
 * 
 * Cancel a pending deletion request during grace period.
 */
router.post(
  '/delete/:jobId/cancel',
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const { jobId } = req.params;
      const privacyService = getPrivacyService();

      const job = await privacyService.cancelDeletion(
        jobId,
        auth.userId,
        auth.tenantId
      );

      // Log cancellation for audit
      const auditService = getAuditService();
      await auditService.create({
        tenantId: auth.tenantId,
        actorId: auth.userId,
        actorType: 'user',
        action: 'privacy.delete_cancel',
        resourceType: 'PrivacyJob',
        resourceId: jobId,
        after: { cancelledAt: new Date() },
        metadata: { source: 'privacy_center' },
        ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
        userAgent: req.headers['user-agent'] || 'unknown',
      });

      res.json({
        success: true,
        data: {
          jobId: job.id,
          status: job.status,
          cancelledAt: job.cancelledAt,
          message: 'Deletion request cancelled successfully. Your account is now active.',
        },
      });
    } catch (err) {
      console.error('[PrivacyAPI] Cancel deletion failed:', err);
      
      // Check for specific error types
      const message = err instanceof Error ? err.message : 'Cancel deletion failed';
      const statusCode = message.includes('not found') ? 404 
        : message.includes('Cannot cancel') ? 409 
        : 500;
      
      res.status(statusCode).json({
        success: false,
        error: {
          message,
          code: statusCode === 409 ? 'CANCEL_NOT_ALLOWED' : 'CANCEL_FAILED',
        },
      });
    }
  }
);

/**
 * GET /api/v1/privacy/delete/:jobId
 * 
 * Get deletion job status.
 */
router.get(
  '/delete/:jobId',
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const { jobId } = req.params;
      const privacyService = getPrivacyService();

      const job = await privacyService.getJob(jobId, auth.userId, auth.tenantId);

      if (!job) {
        return res.status(404).json({
          success: false,
          error: {
            message: 'Deletion job not found',
            code: 'JOB_NOT_FOUND',
          },
        });
      }

      const response: any = {
        jobId: job.id,
        status: job.status,
        type: job.type,
        createdAt: job.createdAt,
        startedAt: job.startedAt,
        completedAt: job.completedAt,
      };

      // Include grace period info for pending deletions
      if (job.status === 'pending_deletion' && job.gracePeriodEndsAt) {
        response.gracePeriodEndsAt = job.gracePeriodEndsAt;
        const daysRemaining = Math.ceil(
          (job.gracePeriodEndsAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
        );
        response.daysUntilDeletion = Math.max(0, daysRemaining);
        response.canCancel = true;
      }

      // Include error info if failed
      if (job.status === 'failed' && job.error) {
        response.error = {
          code: job.error.code,
          message: job.error.message,
        };
      }

      res.json({
        success: true,
        data: response,
      });
    } catch (err) {
      console.error('[PrivacyAPI] Get deletion status failed:', err);
      res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to get deletion status',
          code: 'STATUS_CHECK_FAILED',
        },
      });
    }
  }
);

// ============================================================================
// Job Management Endpoints
// ============================================================================

/**
 * GET /api/v1/privacy/jobs
 * 
 * List all privacy jobs for the authenticated user.
 */
router.get(
  '/jobs',
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const { type, status, limit = '10', offset = '0' } = req.query;
      const privacyService = getPrivacyService();

      const jobs = await privacyService.listJobs(
        auth.userId,
        auth.tenantId,
        type as 'export' | 'delete' | undefined
      );

      // Filter by status if provided
      let filteredJobs = jobs;
      if (status) {
        filteredJobs = jobs.filter((j: PrivacyJob) => j.status === status);
      }

      // Apply pagination
      const limitNum = parseInt(limit as string, 10);
      const offsetNum = parseInt(offset as string, 10);
      const paginatedJobs = filteredJobs.slice(offsetNum, offsetNum + limitNum);

      res.json({
        success: true,
        data: {
          jobs: paginatedJobs.map((job: PrivacyJob) => ({
            jobId: job.id,
            type: job.type,
            status: job.status,
            createdAt: job.createdAt,
            completedAt: job.completedAt,
            gracePeriodEndsAt: job.gracePeriodEndsAt,
          })),
          total: filteredJobs.length,
          hasMore: offsetNum + limitNum < filteredJobs.length,
        },
      });
    } catch (err) {
      console.error('[PrivacyAPI] List jobs failed:', err);
      res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to list jobs',
          code: 'LIST_JOBS_FAILED',
        },
      });
    }
  }
);

// ============================================================================
// Data Overview Endpoints
// ============================================================================

/**
 * GET /api/v1/privacy/data-overview
 * 
 * Get an overview of data stored for the authenticated user.
 */
router.get(
  '/data-overview',
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const auth = req.auth!;
      const privacyService = getPrivacyService();

      const overview = await privacyService.getDataOverview(
        auth.userId,
        auth.tenantId
      );

      res.json({
        success: true,
        data: overview,
      });
    } catch (err) {
      console.error('[PrivacyAPI] Data overview failed:', err);
      res.status(500).json({
        success: false,
        error: {
          message: err instanceof Error ? err.message : 'Failed to get data overview',
          code: 'DATA_OVERVIEW_FAILED',
        },
      });
    }
  }
);

export default router;
