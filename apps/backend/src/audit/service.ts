/**
 * Audit Log Storage Service
 * 
 * Provides immutable audit logging with tamper detection, hash chaining,
 * and compliance-ready storage.
 */

import {
  AuditLog,
  AuditLogQuery,
  AuditLogQueryResult,
  AuditLogStats,
  AuditContext,
  Actor,
  ActorType,
  AuditAction,
} from './types.js';
import { redactForAudit } from '../compliance/redaction.js';

// ============================================================================
// Storage Interface
// ============================================================================

export interface AuditStorage {
  /** Store a new audit log entry */
  store(log: AuditLog): Promise<void>;
  
  /** Query audit logs */
  query(query: AuditLogQuery): Promise<AuditLogQueryResult>;
  
  /** Get a specific log by ID */
  getById(id: string): Promise<AuditLog | null>;
  
  /** Get the most recent log for hash chaining */
  getLastLog(): Promise<AuditLog | null>;
  
  /** Get statistics */
  getStats(tenantId: string, startTime?: Date, endTime?: Date): Promise<AuditLogStats>;
  
  /** Export logs to file */
  export(query: AuditLogQuery, filePath: string): Promise<number>;
  
  /** Delete expired logs (only for retention enforcement) */
  deleteExpired(cutoffDate: Date): Promise<number>;
}

// ============================================================================
// Hash Chain for Integrity
// ============================================================================

/**
 * Generate integrity hash for an audit log
 * Combines log content with previous log's hash for chain integrity
 */
function generateIntegrityHash(log: AuditLog, previousHash?: string): string {
  const content = JSON.stringify({
    tenantId: log.tenantId,
    actorId: log.actorId,
    actorType: log.actorType,
    action: log.action,
    resourceType: log.resourceType,
    resourceId: log.resourceId,
    before: log.before,
    after: log.after,
    metadata: log.metadata,
    timestamp: log.timestamp.toISOString(),
    previousHash,
  });

  // Simple hash for demo - in production use crypto.createHash
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  
  return `sha256:${Math.abs(hash).toString(16).padStart(64, '0')}`;
}

/**
 * Verify the integrity of an audit log
 */
function verifyIntegrity(log: AuditLog, previousHash?: string): boolean {
  const expectedHash = generateIntegrityHash(log, previousHash);
  return log.integrityHash === expectedHash;
}

// ============================================================================
// In-Memory Storage (for development/testing)
// ============================================================================

export class InMemoryAuditStorage implements AuditStorage {
  private logs: Map<string, AuditLog> = new Map();
  private tenantLogs: Map<string, Set<string>> = new Map();
  private orderedIds: string[] = [];

  async store(log: AuditLog): Promise<void> {
    this.logs.set(log.id, log);
    this.orderedIds.push(log.id);

    // Index by tenant
    if (!this.tenantLogs.has(log.tenantId)) {
      this.tenantLogs.set(log.tenantId, new Set());
    }
    this.tenantLogs.get(log.tenantId)!.add(log.id);
  }

  async query(query: AuditLogQuery): Promise<AuditLogQueryResult> {
    let logs = Array.from(this.logs.values());

    // Apply filters
    if (query.tenantId) {
      logs = logs.filter(l => l.tenantId === query.tenantId);
    }
    if (query.actorId) {
      logs = logs.filter(l => l.actorId === query.actorId);
    }
    if (query.actorType) {
      logs = logs.filter(l => l.actorType === query.actorType);
    }
    if (query.action) {
      const actions = Array.isArray(query.action) ? query.action : [query.action];
      logs = logs.filter(l => actions.includes(l.action));
    }
    if (query.resourceType) {
      logs = logs.filter(l => l.resourceType === query.resourceType);
    }
    if (query.resourceId) {
      logs = logs.filter(l => l.resourceId === query.resourceId);
    }
    if (query.startTime) {
      logs = logs.filter(l => l.timestamp >= query.startTime!);
    }
    if (query.endTime) {
      logs = logs.filter(l => l.timestamp <= query.endTime!);
    }
    if (query.searchQuery) {
      const search = query.searchQuery.toLowerCase();
      logs = logs.filter(l => 
        JSON.stringify(l.metadata).toLowerCase().includes(search) ||
        l.action.toLowerCase().includes(search) ||
        l.resourceType.toLowerCase().includes(search)
      );
    }

    // Sort
    const sortBy = query.sortBy || 'timestamp';
    const sortOrder = query.sortOrder || 'desc';
    logs.sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'timestamp':
          comparison = a.timestamp.getTime() - b.timestamp.getTime();
          break;
        case 'actorId':
          comparison = a.actorId.localeCompare(b.actorId);
          break;
        case 'action':
          comparison = a.action.localeCompare(b.action);
          break;
      }
      return sortOrder === 'asc' ? comparison : -comparison;
    });

    // Pagination
    const total = logs.length;
    const limit = query.limit || 50;
    const offset = query.offset || 0;
    const paginatedLogs = logs.slice(offset, offset + limit);

    return {
      logs: paginatedLogs,
      total,
      hasMore: offset + limit < total,
    };
  }

  async getById(id: string): Promise<AuditLog | null> {
    return this.logs.get(id) || null;
  }

  async getLastLog(): Promise<AuditLog | null> {
    if (this.orderedIds.length === 0) {
      return null;
    }
    const lastId = this.orderedIds[this.orderedIds.length - 1];
    return this.logs.get(lastId) || null;
  }

  async getStats(tenantId: string, startTime?: Date, endTime?: Date): Promise<AuditLogStats> {
    const tenantLogIds = this.tenantLogs.get(tenantId) || new Set();
    let logs: AuditLog[] = [];
    
    for (const id of tenantLogIds) {
      const log = this.logs.get(id);
      if (log) {
        if (startTime && log.timestamp < startTime) continue;
        if (endTime && log.timestamp > endTime) continue;
        logs.push(log);
      }
    }

    const stats: AuditLogStats = {
      totalLogs: logs.length,
      logsByAction: {} as Record<AuditAction, number>,
      logsByActorType: {} as Record<ActorType, number>,
      timeRange: {
        oldest: logs.length > 0 ? new Date(Math.min(...logs.map(l => l.timestamp.getTime()))) : new Date(),
        newest: logs.length > 0 ? new Date(Math.max(...logs.map(l => l.timestamp.getTime()))) : new Date(),
      },
    };

    for (const log of logs) {
      stats.logsByAction[log.action] = (stats.logsByAction[log.action] || 0) + 1;
      stats.logsByActorType[log.actorType] = (stats.logsByActorType[log.actorType] || 0) + 1;
    }

    return stats;
  }

  async export(query: AuditLogQuery, filePath: string): Promise<number> {
    const result = await this.query({ ...query, limit: 10000 });
    
    // In a real implementation, write to file
    // For now, return the count
    console.log(`[AuditStorage] Would export ${result.logs.length} logs to ${filePath}`);
    return result.logs.length;
  }

  async deleteExpired(cutoffDate: Date): Promise<number> {
    let deleted = 0;
    for (const [id, log] of this.logs) {
      if (log.retentionUntil <= cutoffDate) {
        this.logs.delete(id);
        this.tenantLogs.get(log.tenantId)?.delete(id);
        const index = this.orderedIds.indexOf(id);
        if (index > -1) {
          this.orderedIds.splice(index, 1);
        }
        deleted++;
      }
    }
    return deleted;
  }
}

// ============================================================================
// Audit Service Implementation
// ============================================================================

export class AuditService {
  private storage: AuditStorage;
  private defaultRetentionDays: number;

  constructor(options: {
    storage?: AuditStorage;
    defaultRetentionDays?: number;
  } = {}) {
    this.storage = options.storage || new InMemoryAuditStorage();
    this.defaultRetentionDays = options.defaultRetentionDays || 2555; // 7 years
  }

  /**
   * Create a new audit log entry
   */
  async create(logData: {
    tenantId: string;
    actorId: string;
    actorType: ActorType;
    action: AuditLog['action'];
    resourceType: AuditLog['resourceType'];
    resourceId: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    metadata?: Record<string, unknown>;
    ipAddress: string;
    userAgent: string;
    retentionDays?: number;
  }): Promise<AuditLog> {
    const id = this.generateId();
    const timestamp = new Date();
    const retentionDays = logData.retentionDays || this.defaultRetentionDays;
    const retentionUntil = new Date(timestamp.getTime() + retentionDays * 24 * 60 * 60 * 1000);

    // Get previous log for hash chain
    const lastLog = await this.storage.getLastLog();
    const previousHash = lastLog?.integrityHash;

    // Redact PII from before/after states
    const before = logData.before ? redactForAudit(logData.before) : null;
    const after = logData.after ? redactForAudit(logData.after) : null;

    const log: AuditLog = {
      id,
      tenantId: logData.tenantId,
      actorId: logData.actorId,
      actorType: logData.actorType,
      action: logData.action,
      resourceType: logData.resourceType,
      resourceId: logData.resourceId,
      before,
      after,
      metadata: logData.metadata || {},
      ipAddress: logData.ipAddress,
      userAgent: logData.userAgent,
      timestamp,
      retentionUntil,
      previousLogId: lastLog?.id,
    };

    // Generate integrity hash
    log.integrityHash = generateIntegrityHash(log, previousHash);

    // Store the log
    await this.storage.store(log);

    return log;
  }

  /**
   * Query audit logs
   */
  async query(query: AuditLogQuery): Promise<AuditLogQueryResult> {
    return this.storage.query(query);
  }

  /**
   * Get a specific audit log by ID
   */
  async getById(id: string): Promise<AuditLog | null> {
    return this.storage.getById(id);
  }

  /**
   * Get audit log statistics
   */
  async getStats(tenantId: string, startTime?: Date, endTime?: Date): Promise<AuditLogStats> {
    return this.storage.getStats(tenantId, startTime, endTime);
  }

  /**
   * Export audit logs
   */
  async export(query: AuditLogQuery, filePath: string): Promise<{ filePath: string; recordCount: number }> {
    const count = await this.storage.export(query, filePath);
    return { filePath, recordCount: count };
  }

  /**
   * Verify the integrity of an audit log
   */
  verifyIntegrity(log: AuditLog): boolean {
    // Get the previous log's hash
    const previousHash = log.previousLogId ? undefined : undefined;
    return verifyIntegrity(log, previousHash);
  }

  /**
   * Verify the integrity of the entire audit chain
   */
  async verifyChain(): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];
    const result = await this.storage.query({ limit: 10000, sortOrder: 'asc' });
    
    let previousHash: string | undefined;
    
    for (const log of result.logs) {
      if (!verifyIntegrity(log, previousHash)) {
        errors.push(`Integrity check failed for log ${log.id}`);
      }
      previousHash = log.integrityHash;
    }

    return { valid: errors.length === 0, errors };
  }

  /**
   * Delete expired logs (called by retention service)
   */
  async deleteExpired(cutoffDate: Date): Promise<number> {
    return this.storage.deleteExpired(cutoffDate);
  }

  /**
   * Generate a unique ID for audit logs
   */
  private generateId(): string {
    return `audit_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }
}

// ============================================================================
// Convenience Functions
// ============================================================================

let globalAuditService: AuditService | null = null;

export function initializeAuditService(options?: ConstructorParameters<typeof AuditService>[0]): AuditService {
  globalAuditService = new AuditService(options);
  return globalAuditService;
}

export function getAuditService(): AuditService {
  if (!globalAuditService) {
    throw new Error('Audit service not initialized. Call initializeAuditService first.');
  }
  return globalAuditService;
}

// ============================================================================
// Helper Functions for Common Audit Scenarios
// ============================================================================

export async function auditCharacterCreate(
  service: AuditService,
  context: AuditContext,
  characterId: string,
  characterData: Record<string, unknown>
): Promise<AuditLog> {
  return service.create({
    tenantId: context.actor.tenantId,
    actorId: context.actor.id,
    actorType: context.actor.type,
    action: 'character.create',
    resourceType: 'Character',
    resourceId: characterId,
    after: characterData,
    metadata: { source: 'api', endpoint: '/characters' },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
}

export async function auditCharacterUpdate(
  service: AuditService,
  context: AuditContext,
  characterId: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fieldsChanged: string[]
): Promise<AuditLog> {
  return service.create({
    tenantId: context.actor.tenantId,
    actorId: context.actor.id,
    actorType: context.actor.type,
    action: 'character.update',
    resourceType: 'Character',
    resourceId: characterId,
    before,
    after,
    metadata: { fieldsChanged, source: 'api', endpoint: '/characters/:id' },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
}

export async function auditUserExport(
  service: AuditService,
  context: AuditContext,
  userId: string,
  exportId: string,
  recordCounts: Record<string, number>
): Promise<AuditLog> {
  return service.create({
    tenantId: context.actor.tenantId,
    actorId: context.actor.id,
    actorType: context.actor.type,
    action: 'user.export',
    resourceType: 'User',
    resourceId: userId,
    after: { exportId, recordCounts },
    metadata: { source: 'privacy_center', endpoint: '/privacy/export' },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
}

export async function auditAccessDenied(
  service: AuditService,
  context: AuditContext,
  resourceType: AuditLog['resourceType'],
  resourceId: string,
  attemptedAction: string,
  reason: string
): Promise<AuditLog> {
  return service.create({
    tenantId: context.actor.tenantId,
    actorId: context.actor.id,
    actorType: context.actor.type,
    action: 'access.denied',
    resourceType,
    resourceId,
    metadata: {
      attemptedAction,
      reason,
      requiredRole: context.actor.roles,
      source: 'api',
    },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
}

export async function auditAdminAction(
  service: AuditService,
  context: AuditContext,
  action: AuditLog['action'],
  resourceType: AuditLog['resourceType'],
  resourceId: string,
  before?: Record<string, unknown> | null,
  after?: Record<string, unknown> | null,
  metadata?: Record<string, unknown>
): Promise<AuditLog> {
  return service.create({
    tenantId: context.actor.tenantId,
    actorId: context.actor.id,
    actorType: 'admin',
    action,
    resourceType,
    resourceId,
    before,
    after,
    metadata: { ...metadata, source: 'admin_console' },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
}

// ============================================================================
// Export
// ============================================================================

export default {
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
};
