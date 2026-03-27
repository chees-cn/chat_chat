/**
 * Privacy Service
 * 
 * Handles data export and deletion workflows, including:
 * - Async data export with packaging
 * - Account deletion with grace period
 * - Job status tracking with idempotency
 * - Tenant-scoped operations
 */

import {
  PrivacyJob,
  PrivacyJobType,
  PrivacyJobStatus,
  PrivacyExportData,
  AuditContext,
  PrivacyService as IPrivacyService,
  ConversationExport,
  MemoryExport,
  UserProfileExport,
} from '../audit/types.js';
import { AuditService, auditUserExport } from '../audit/service.js';
import { redactPII } from '../compliance/redaction.js';

// ============================================================================
// Storage Interface
// ============================================================================

export interface PrivacyStorage {
  /** Create a new privacy job */
  createJob(job: PrivacyJob): Promise<void>;
  
  /** Get job by ID */
  getJob(jobId: string): Promise<PrivacyJob | null>;
  
  /** Get job by idempotency key */
  getJobByIdempotencyKey(idempotencyKey: string, tenantId: string): Promise<PrivacyJob | null>;
  
  /** Update job status */
  updateJob(job: PrivacyJob): Promise<void>;
  
  /** List jobs for a user */
  listJobs(userId: string, tenantId: string, type?: PrivacyJobType): Promise<PrivacyJob[]>;
  
  /** Get pending jobs */
  getPendingJobs(type: PrivacyJobType, limit?: number): Promise<PrivacyJob[]>;
  
  /** Get user data for export */
  getUserProfile(userId: string, tenantId: string): Promise<UserProfileExport | null>;
  getUserConversations(userId: string, tenantId: string): Promise<ConversationExport[]>;
  getUserMemories(userId: string, tenantId: string): Promise<MemoryExport[]>;
  getUserAuditLog(userId: string, tenantId: string): Promise<Array<{ timestamp: string; action: string; resourceType: string; resourceId: string }>>;
  
  /** Store export file */
  storeExportFile(jobId: string, data: PrivacyExportData): Promise<{ filePath: string; fileSize: number; checksum: string }>;
  
  /** Get export file */
  getExportFile(jobId: string): Promise<{ filePath: string; expiresAt: Date; data?: string } | null>;
  
  /** Delete export file */
  deleteExportFile(jobId: string): Promise<void>;
  
  /** Mark user for deletion (soft delete) */
  markUserForDeletion(userId: string, tenantId: string, gracePeriodEnd: Date): Promise<void>;
  
  /** Cancel user deletion */
  cancelUserDeletion(userId: string, tenantId: string): Promise<void>;
  
  /** Hard delete user data */
  hardDeleteUserData(userId: string, tenantId: string): Promise<void>;
  
  /** Get user deletion status */
  getUserDeletionStatus(userId: string, tenantId: string): Promise<{ pending: boolean; gracePeriodEnd?: Date }>;
}

// ============================================================================
// In-Memory Storage (for development/testing)
// ============================================================================

export class InMemoryPrivacyStorage implements PrivacyStorage {
  private jobs: Map<string, PrivacyJob> = new Map();
  private idempotencyIndex: Map<string, string> = new Map(); // Maps idempotencyKey -> jobId
  private exportFiles: Map<string, { data: PrivacyExportData; filePath: string; fileSize: number; checksum: string; expiresAt: Date; content?: string }> = new Map();
  private userData: Map<string, {
    profile: UserProfileExport | null;
    conversations: ConversationExport[];
    memories: MemoryExport[];
    auditLog: Array<{ timestamp: string; action: string; resourceType: string }>;
  }> = new Map();
  private deletionMarks: Map<string, { tenantId: string; gracePeriodEnd: Date }> = new Map();

  async createJob(job: PrivacyJob): Promise<void> {
    this.jobs.set(job.id, job);
    // Index by idempotency key if present
    if ((job as any).idempotencyKey) {
      this.idempotencyIndex.set((job as any).idempotencyKey, job.id);
    }
  }

  async getJob(jobId: string): Promise<PrivacyJob | null> {
    return this.jobs.get(jobId) || null;
  }

  async getJobByIdempotencyKey(idempotencyKey: string, tenantId: string): Promise<PrivacyJob | null> {
    const jobId = this.idempotencyIndex.get(idempotencyKey);
    if (!jobId) return null;
    
    const job = this.jobs.get(jobId);
    // Verify tenant matches for security
    if (job && job.tenantId === tenantId) {
      return job;
    }
    return null;
  }

  async updateJob(job: PrivacyJob): Promise<void> {
    this.jobs.set(job.id, job);
  }

  async listJobs(userId: string, tenantId: string, type?: PrivacyJobType): Promise<PrivacyJob[]> {
    return Array.from(this.jobs.values()).filter(job => 
      job.userId === userId && 
      job.tenantId === tenantId &&
      (!type || job.type === type)
    );
  }

  async getPendingJobs(type: PrivacyJobType, limit = 100): Promise<PrivacyJob[]> {
    return Array.from(this.jobs.values())
      .filter(job => job.type === type && job.status === 'pending')
      .slice(0, limit);
  }

  async getUserProfile(userId: string, tenantId: string): Promise<UserProfileExport | null> {
    const key = `${tenantId}:${userId}`;
    return this.userData.get(key)?.profile || null;
  }

  async getUserConversations(userId: string, tenantId: string): Promise<ConversationExport[]> {
    const key = `${tenantId}:${userId}`;
    return this.userData.get(key)?.conversations || [];
  }

  async getUserMemories(userId: string, tenantId: string): Promise<MemoryExport[]> {
    const key = `${tenantId}:${userId}`;
    return this.userData.get(key)?.memories || [];
  }

  async getUserAuditLog(userId: string, tenantId: string): Promise<Array<{ timestamp: string; action: string; resourceType: string; resourceId: string }>> {
    const key = `${tenantId}:${userId}`;
    const auditLog = this.userData.get(key)?.auditLog || [];
    // Map to ensure resourceId is present (defaults to empty string if missing)
    return auditLog.map(entry => ({
      ...entry,
      resourceId: (entry as { resourceId?: string }).resourceId || '',
    }));
  }

  async storeExportFile(jobId: string, data: PrivacyExportData): Promise<{ filePath: string; fileSize: number; checksum: string }> {
    const filePath = `/exports/${jobId}.json`;
    const content = JSON.stringify(data, null, 2);
    const fileSize = Buffer.byteLength(content, 'utf8');
    const checksum = this.simpleHash(content);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    this.exportFiles.set(jobId, { data, filePath, fileSize, checksum, expiresAt, content });

    return { filePath, fileSize, checksum };
  }

  async getExportFile(jobId: string): Promise<{ filePath: string; expiresAt: Date; data?: string } | null> {
    const file = this.exportFiles.get(jobId);
    if (!file) return null;
    return { filePath: file.filePath, expiresAt: file.expiresAt, data: file.content };
  }

  async deleteExportFile(jobId: string): Promise<void> {
    this.exportFiles.delete(jobId);
  }

  async markUserForDeletion(userId: string, tenantId: string, gracePeriodEnd: Date): Promise<void> {
    this.deletionMarks.set(userId, { tenantId, gracePeriodEnd });
  }

  async cancelUserDeletion(userId: string, tenantId: string): Promise<void> {
    this.deletionMarks.delete(userId);
  }

  async hardDeleteUserData(userId: string, tenantId: string): Promise<void> {
    const key = `${tenantId}:${userId}`;
    this.userData.delete(key);
    this.deletionMarks.delete(userId);
    // In real implementation, delete from all data stores
  }

  async getUserDeletionStatus(userId: string, tenantId: string): Promise<{ pending: boolean; gracePeriodEnd?: Date }> {
    const mark = this.deletionMarks.get(userId);
    if (mark && mark.tenantId === tenantId) {
      return { pending: true, gracePeriodEnd: mark.gracePeriodEnd };
    }
    return { pending: false };
  }

  // Helper to seed test data
  seedUserData(userId: string, tenantId: string, data: {
    profile: UserProfileExport;
    conversations: ConversationExport[];
    memories: MemoryExport[];
    auditLog: Array<{ timestamp: string; action: string; resourceType: string }>;
  }): void {
    const key = `${tenantId}:${userId}`;
    this.userData.set(key, data);
  }

  private simpleHash(content: string): string {
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(16).padStart(8, '0');
  }
}

// ============================================================================
// Privacy Service
// ============================================================================

export class PrivacyService implements IPrivacyService {
  private storage: PrivacyStorage;
  private auditService: AuditService;
  private gracePeriodDays: number;

  constructor(
    storage: PrivacyStorage,
    auditService: AuditService,
    gracePeriodDays = 30
  ) {
    this.storage = storage;
    this.auditService = auditService;
    this.gracePeriodDays = gracePeriodDays;
  }

  /**
   * Get job by idempotency key
   */
  async getJobByIdempotencyKey(idempotencyKey: string, tenantId: string): Promise<PrivacyJob | null> {
    return this.storage.getJobByIdempotencyKey(idempotencyKey, tenantId);
  }

  /**
   * Get export download
   */
  async getExportDownload(
    jobId: string,
    userId: string,
    tenantId: string
  ): Promise<{ data: string; fileSize: number } | null> {
    const job = await this.storage.getJob(jobId);
    
    if (!job) {
      return null;
    }

    // Verify ownership
    if (job.userId !== userId || job.tenantId !== tenantId) {
      throw new Error('Unauthorized');
    }

    // Check if job is completed
    if (job.status !== 'completed') {
      return null;
    }

    const file = await this.storage.getExportFile(jobId);
    
    if (!file || !file.data) {
      return null;
    }

    // Check if download has expired
    if (file.expiresAt && new Date() > file.expiresAt) {
      return null;
    }

    return { data: file.data, fileSize: Buffer.byteLength(file.data, 'utf8') };
  }

  /**
   * Request a data export for a user
   */
  async requestExport(
    userId: string,
    tenantId: string,
    context: AuditContext,
    idempotencyKey?: string
  ): Promise<PrivacyJob> {
    // Check if user exists and belongs to tenant
    const profile = await this.storage.getUserProfile(userId, tenantId);
    if (!profile) {
      throw new Error('User not found or not in tenant');
    }

    // Check for existing pending export
    const existingJobs = await this.storage.listJobs(userId, tenantId, 'export');
    const pendingJob = existingJobs.find(j => j.status === 'pending' || j.status === 'processing');
    if (pendingJob) {
      return pendingJob;
    }

    // Create new export job
    const job: PrivacyJob = {
      id: `export_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      tenantId,
      userId,
      type: 'export',
      status: 'pending',
      createdAt: new Date(),
    };

    // Store idempotency key
    if (idempotencyKey) {
      (job as any).idempotencyKey = idempotencyKey;
    }

    await this.storage.createJob(job);

    // Create audit log entry
    await auditUserExport(this.auditService, context, userId, job.id, {});

    return job;
  }

  /**
   * Request account deletion
   */
  async requestDeletion(
    userId: string,
    tenantId: string,
    reason?: string,
    context?: AuditContext,
    idempotencyKey?: string
  ): Promise<PrivacyJob> {
    // Check if user exists
    const profile = await this.storage.getUserProfile(userId, tenantId);
    if (!profile) {
      throw new Error('User not found or not in tenant');
    }

    // Check for existing deletion request
    const existingJobs = await this.storage.listJobs(userId, tenantId, 'delete');
    const pendingJob = existingJobs.find(j => 
      j.status === 'pending' || 
      j.status === 'pending_deletion' ||
      j.status === 'deleting'
    );
    if (pendingJob) {
      return pendingJob;
    }

    // Calculate grace period
    const gracePeriodEnd = new Date();
    gracePeriodEnd.setDate(gracePeriodEnd.getDate() + this.gracePeriodDays);

    // Create deletion job
    const job: PrivacyJob = {
      id: `delete_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      tenantId,
      userId,
      type: 'delete',
      status: 'pending_deletion',
      createdAt: new Date(),
      gracePeriodEndsAt: gracePeriodEnd,
      deletionReason: reason,
    };

    // Store idempotency key
    if (idempotencyKey) {
      (job as any).idempotencyKey = idempotencyKey;
    }

    await this.storage.createJob(job);
    await this.storage.markUserForDeletion(userId, tenantId, gracePeriodEnd);

    // Audit log
    if (context) {
      await this.auditService.create({
        tenantId,
        actorId: context.actor.id,
        actorType: context.actor.type,
        action: 'privacy.delete_request',
        resourceType: 'User',
        resourceId: userId,
        before: null,
        after: { jobId: job.id, gracePeriodEnd, reason },
        metadata: {
          jobId: job.id,
          gracePeriodEnd,
          reason,
          source: 'privacy_center',
        },
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
    }

    return job;
  }

  /**
   * Cancel a pending deletion
   */
  async cancelDeletion(jobId: string, userId: string, tenantId: string): Promise<PrivacyJob> {
    const job = await this.storage.getJob(jobId);
    
    if (!job) {
      throw new Error('Job not found');
    }

    if (job.userId !== userId || job.tenantId !== tenantId) {
      throw new Error('Unauthorized');
    }

    if (job.status !== 'pending_deletion') {
      throw new Error(`Cannot cancel deletion in status: ${job.status}`);
    }

    // Update job
    job.status = 'cancelled';
    job.cancelledAt = new Date();
    await this.storage.updateJob(job);

    // Cancel deletion mark
    await this.storage.cancelUserDeletion(userId, tenantId);

    return job;
  }

  /**
   * Get job status
   */
  async getJob(jobId: string, userId: string, tenantId: string): Promise<PrivacyJob | null> {
    const job = await this.storage.getJob(jobId);
    
    if (!job) {
      return null;
    }

    // Verify ownership
    if (job.userId !== userId || job.tenantId !== tenantId) {
      throw new Error('Unauthorized');
    }

    return job;
  }

  /**
   * List jobs for a user
   */
  async listJobs(userId: string, tenantId: string, type?: PrivacyJobType): Promise<PrivacyJob[]> {
    return this.storage.listJobs(userId, tenantId, type);
  }

  /**
   * Process pending export jobs (called by background worker)
   */
  async processExportJobs(): Promise<number> {
    const pendingJobs = await this.storage.getPendingJobs('export', 10);
    let processed = 0;

    for (const job of pendingJobs) {
      try {
        await this.processExportJob(job);
        processed++;
      } catch (err) {
        console.error(`Failed to process export job ${job.id}:`, err);
        job.status = 'failed';
        job.error = {
          code: 'PROCESSING_ERROR',
          message: err instanceof Error ? err.message : 'Unknown error',
        };
        await this.storage.updateJob(job);
      }
    }

    return processed;
  }

  /**
   * Process a single export job
   */
  private async processExportJob(job: PrivacyJob): Promise<void> {
    // Mark as processing
    job.status = 'processing';
    job.startedAt = new Date();
    await this.storage.updateJob(job);

    const startTime = Date.now();

    // Collect user data
    const [profile, conversations, memories, auditLog] = await Promise.all([
      this.storage.getUserProfile(job.userId, job.tenantId),
      this.storage.getUserConversations(job.userId, job.tenantId),
      this.storage.getUserMemories(job.userId, job.tenantId),
      this.storage.getUserAuditLog(job.userId, job.tenantId),
    ]);

    // Build export data
    const exportData: PrivacyExportData = {
      exportVersion: '1.0',
      exportDate: new Date().toISOString(),
      userId: job.userId,
      tenantId: job.tenantId,
      dataCategories: {
        profile: profile || undefined,
        conversations: conversations.length > 0 ? conversations : undefined,
        memories: memories.length > 0 ? memories : undefined,
        auditLog: auditLog.length > 0 ? auditLog : undefined,
      },
    };

    // Store file
    const { filePath, fileSize, checksum } = await this.storage.storeExportFile(job.id, exportData);

    // Calculate download expiration
    const downloadExpiresAt = new Date();
    downloadExpiresAt.setDate(downloadExpiresAt.getDate() + 7); // 7 days

    // Update job
    job.status = 'completed';
    job.completedAt = new Date();
    job.filePath = filePath;
    job.fileSize = fileSize;
    job.downloadExpiresAt = downloadExpiresAt;
    job.downloadUrl = `/api/v1/privacy/export/${job.id}/download`;
    job.result = {
      recordCounts: {
        profile: profile ? 1 : 0,
        conversations: conversations.length,
        memories: memories.length,
        auditLog: auditLog.length,
      },
      fileChecksum: checksum,
      processingTimeMs: Date.now() - startTime,
    };

    await this.storage.updateJob(job);
  }

  /**
   * Process pending deletion jobs (called by background worker)
   */
  async processDeletionJobs(): Promise<number> {
    // Find jobs where grace period has expired
    const now = new Date();
    const allJobs = await this.storage.listJobs('', '', 'delete');
    const expiredJobs = allJobs.filter(job => 
      job.status === 'pending_deletion' &&
      job.gracePeriodEndsAt &&
      job.gracePeriodEndsAt <= now
    );

    let processed = 0;

    for (const job of expiredJobs) {
      try {
        await this.processDeletionJob(job);
        processed++;
      } catch (err) {
        console.error(`Failed to process deletion job ${job.id}:`, err);
        job.status = 'failed';
        job.error = {
          code: 'DELETION_ERROR',
          message: err instanceof Error ? err.message : 'Unknown error',
        };
        await this.storage.updateJob(job);
      }
    }

    return processed;
  }

  /**
   * Process a single deletion job
   */
  private async processDeletionJob(job: PrivacyJob): Promise<void> {
    // Mark as deleting
    job.status = 'deleting';
    job.startedAt = new Date();
    await this.storage.updateJob(job);

    // Hard delete user data
    await this.storage.hardDeleteUserData(job.userId, job.tenantId);

    // Mark as deleted
    job.status = 'deleted';
    job.completedAt = new Date();
    await this.storage.updateJob(job);

    // Note: Audit trail is preserved and anonymized separately
  }

  /**
   * Clean up expired export files
   */
  async cleanupExpiredExports(): Promise<number> {
    const now = new Date();
    const allJobs = await this.storage.listJobs('', '', 'export');
    const expiredJobs = allJobs.filter(job => 
      job.status === 'completed' &&
      job.downloadExpiresAt &&
      job.downloadExpiresAt <= now
    );

    for (const job of expiredJobs) {
      await this.storage.deleteExportFile(job.id);
      // Job remains in completed state but file is gone
    }

    return expiredJobs.length;
  }

  /**
   * Get data overview for a user
   */
  async getDataOverview(userId: string, tenantId: string): Promise<{
    categories: Array<{
      name: string;
      recordCount: number;
      sizeEstimate: number;
    }>;
    totalSizeEstimate: number;
  }> {
    const [profile, conversations, memories, auditLog] = await Promise.all([
      this.storage.getUserProfile(userId, tenantId),
      this.storage.getUserConversations(userId, tenantId),
      this.storage.getUserMemories(userId, tenantId),
      this.storage.getUserAuditLog(userId, tenantId),
    ]);

    const categories = [
      {
        name: 'profile',
        recordCount: profile ? 1 : 0,
        sizeEstimate: profile ? JSON.stringify(profile).length : 0,
      },
      {
        name: 'conversations',
        recordCount: conversations.length,
        sizeEstimate: conversations.reduce((sum, c) => sum + JSON.stringify(c).length, 0),
      },
      {
        name: 'memories',
        recordCount: memories.length,
        sizeEstimate: memories.reduce((sum, m) => sum + JSON.stringify(m).length, 0),
      },
      {
        name: 'auditLog',
        recordCount: auditLog.length,
        sizeEstimate: auditLog.reduce((sum, a) => sum + JSON.stringify(a).length, 0),
      },
    ];

    return {
      categories,
      totalSizeEstimate: categories.reduce((sum, c) => sum + c.sizeEstimate, 0),
    };
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let globalPrivacyService: PrivacyService | null = null;

export function initializePrivacyService(
  storage?: PrivacyStorage,
  auditService?: AuditService,
  gracePeriodDays?: number
): PrivacyService {
  if (!storage) {
    storage = new InMemoryPrivacyStorage();
  }
  let resolvedAuditService = auditService;
  if (!resolvedAuditService) {
    const { initializeAuditService } = require('../audit/service.js');
    resolvedAuditService = initializeAuditService();
  }
  if (!resolvedAuditService) {
    throw new Error('Failed to initialize audit service');
  }
  globalPrivacyService = new PrivacyService(storage, resolvedAuditService, gracePeriodDays);
  return globalPrivacyService;
}

export function getPrivacyService(): PrivacyService {
  if (!globalPrivacyService) {
    throw new Error('Privacy service not initialized. Call initializePrivacyService first.');
  }
  return globalPrivacyService;
}

// ============================================================================
// Export
// ============================================================================

export default {
  PrivacyService,
  InMemoryPrivacyStorage,
  initializePrivacyService,
  getPrivacyService,
};
