/**
 * Data Retention Policy Service
 * 
 * Manages retention policies, enforces data expiration, and handles
 * legal holds that may override standard retention periods.
 */

import {
  RetentionPolicy,
  DEFAULT_RETENTION_POLICY,
  MIN_RETENTION_DAYS,
  MAX_RETENTION_DAYS,
  LegalHold,
  LegalHoldType,
  ResourceType,
  RetentionEnforcementResult,
} from '../audit/types.js';

// ============================================================================
// Storage Interface
// ============================================================================

export interface RetentionStorage {
  /** Get policy for tenant */
  getPolicy(tenantId: string): Promise<RetentionPolicy | null>;
  
  /** Store/update policy */
  storePolicy(policy: RetentionPolicy): Promise<void>;
  
  /** Get all policies */
  getAllPolicies(): Promise<RetentionPolicy[]>;
  
  /** Create legal hold */
  createLegalHold(hold: LegalHold): Promise<void>;
  
  /** Get legal holds for tenant */
  getLegalHolds(tenantId: string, activeOnly?: boolean): Promise<LegalHold[]>;
  
  /** Update legal hold */
  updateLegalHold(hold: LegalHold): Promise<void>;
  
  /** Delete data of specific type before date */
  deleteBefore(tenantId: string, resourceType: ResourceType, beforeDate: Date): Promise<number>;
  
  /** Soft delete user (start grace period) */
  softDeleteUser(userId: string, tenantId: string, gracePeriodEnd: Date): Promise<void>;
  
  /** Hard delete user after grace period */
  hardDeleteUser(userId: string, tenantId: string): Promise<void>;
  
  /** Get users whose grace period has expired */
  getExpiredGracePeriodUsers(tenantId: string): Promise<Array<{ userId: string; tenantId: string; gracePeriodEnd: Date }>>;
  
  /** Delete expired export files */
  deleteExpiredExports(cutoffDate: Date): Promise<number>;
  
  /** Delete expired audit logs */
  deleteExpiredAuditLogs(tenantId: string, cutoffDate: Date): Promise<number>;
}

// ============================================================================
// In-Memory Storage (for development/testing)
// ============================================================================

export class InMemoryRetentionStorage implements RetentionStorage {
  private policies: Map<string, RetentionPolicy> = new Map();
  private legalHolds: Map<string, LegalHold[]> = new Map();
  private softDeletedUsers: Map<string, { tenantId: string; gracePeriodEnd: Date }> = new Map();

  async getPolicy(tenantId: string): Promise<RetentionPolicy | null> {
    return this.policies.get(tenantId) || null;
  }

  async storePolicy(policy: RetentionPolicy): Promise<void> {
    this.policies.set(policy.tenantId, policy);
  }

  async getAllPolicies(): Promise<RetentionPolicy[]> {
    return Array.from(this.policies.values());
  }

  async createLegalHold(hold: LegalHold): Promise<void> {
    if (!this.legalHolds.has(hold.tenantId)) {
      this.legalHolds.set(hold.tenantId, []);
    }
    this.legalHolds.get(hold.tenantId)!.push(hold);
  }

  async getLegalHolds(tenantId: string, activeOnly = true): Promise<LegalHold[]> {
    const holds = this.legalHolds.get(tenantId) || [];
    if (activeOnly) {
      return holds.filter(h => h.active && (!h.expiresAt || h.expiresAt > new Date()));
    }
    return holds;
  }

  async updateLegalHold(hold: LegalHold): Promise<void> {
    const holds = this.legalHolds.get(hold.tenantId) || [];
    const index = holds.findIndex(h => h.id === hold.id);
    if (index >= 0) {
      holds[index] = hold;
    }
  }

  async deleteBefore(tenantId: string, resourceType: ResourceType, beforeDate: Date): Promise<number> {
    // In-memory implementation - just log
    console.log(`[Retention] Would delete ${resourceType} for tenant ${tenantId} before ${beforeDate}`);
    return 0;
  }

  async softDeleteUser(userId: string, tenantId: string, gracePeriodEnd: Date): Promise<void> {
    this.softDeletedUsers.set(userId, { tenantId, gracePeriodEnd });
  }

  async hardDeleteUser(userId: string, tenantId: string): Promise<void> {
    this.softDeletedUsers.delete(userId);
    console.log(`[Retention] Hard deleted user ${userId} from tenant ${tenantId}`);
  }

  async getExpiredGracePeriodUsers(tenantId: string): Promise<Array<{ userId: string; tenantId: string; gracePeriodEnd: Date }>> {
    const now = new Date();
    const result: Array<{ userId: string; tenantId: string; gracePeriodEnd: Date }> = [];
    
    for (const [userId, data] of this.softDeletedUsers) {
      if (data.tenantId === tenantId && data.gracePeriodEnd <= now) {
        result.push({ userId, tenantId, gracePeriodEnd: data.gracePeriodEnd });
      }
    }
    
    return result;
  }

  async deleteExpiredExports(cutoffDate: Date): Promise<number> {
    console.log(`[Retention] Would delete expired exports before ${cutoffDate}`);
    return 0;
  }

  async deleteExpiredAuditLogs(tenantId: string, cutoffDate: Date): Promise<number> {
    console.log(`[Retention] Would delete expired audit logs for tenant ${tenantId} before ${cutoffDate}`);
    return 0;
  }
}

// ============================================================================
// Validation Functions
// ============================================================================

/**
 * Validate retention policy values
 */
export function validateRetentionPolicy(
  policy: Partial<RetentionPolicy>
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  // Check each field against min/max
  const fields: Array<keyof typeof MIN_RETENTION_DAYS> = [
    'conversationHistory',
    'memoryEvents',
    'userSessionData',
    'deletedUserGracePeriod',
    'exportFileLifetime',
    'auditLogs',
    'privacyJobHistory',
    'systemLogs',
    'errorReports',
  ];

  for (const field of fields) {
    const value = policy[field];
    if (value !== undefined) {
      const min = MIN_RETENTION_DAYS[field];
      const max = MAX_RETENTION_DAYS[field];
      
      if (value < min) {
        errors.push(`${field} must be at least ${min} days`);
      }
      if (value > max) {
        errors.push(`${field} must be at most ${max} days`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Merge policy updates with defaults
 */
export function mergeWithDefaults(
  tenantId: string,
  updates: Partial<RetentionPolicy>,
  existing?: RetentionPolicy
): RetentionPolicy {
  const now = new Date();
  
  if (existing) {
    return {
      ...existing,
      ...updates,
      tenantId,
      updatedAt: now,
    };
  }

  return {
    ...DEFAULT_RETENTION_POLICY,
    ...updates,
    tenantId,
    createdAt: now,
    updatedAt: now,
    effectiveDate: updates.effectiveDate || now,
  };
}

// ============================================================================
// Retention Service
// ============================================================================

export class RetentionService {
  private storage: RetentionStorage;

  constructor(storage?: RetentionStorage) {
    this.storage = storage || new InMemoryRetentionStorage();
  }

  /**
   * Get retention policy for a tenant
   */
  async getPolicy(tenantId: string): Promise<RetentionPolicy> {
    let policy = await this.storage.getPolicy(tenantId);
    
    if (!policy) {
      // Create default policy
      const now = new Date();
      policy = {
        ...DEFAULT_RETENTION_POLICY,
        tenantId,
        createdAt: now,
        updatedAt: now,
        effectiveDate: now,
      };
      await this.storage.storePolicy(policy);
    }
    
    return policy;
  }

  /**
   * Update retention policy (owner only)
   */
  async updatePolicy(
    tenantId: string,
    updates: Partial<RetentionPolicy>,
    actorId: string
  ): Promise<RetentionPolicy> {
    // Validate updates
    const validation = validateRetentionPolicy(updates);
    if (!validation.valid) {
      throw new Error(`Invalid retention policy: ${validation.errors.join(', ')}`);
    }

    // Get existing or create new
    const existing = await this.storage.getPolicy(tenantId);
    const policy = mergeWithDefaults(tenantId, updates, existing || undefined);
    policy.updatedBy = actorId;

    await this.storage.storePolicy(policy);
    return policy;
  }

  /**
   * Create a legal hold
   */
  async createLegalHold(
    tenantId: string,
    type: LegalHoldType,
    description: string,
    scope: LegalHold['scope'],
    issuedBy: string,
    expiresAt?: Date,
    externalReference?: string
  ): Promise<LegalHold> {
    const hold: LegalHold = {
      id: `hold_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      tenantId,
      type,
      description,
      scope,
      issuedBy,
      issuedAt: new Date(),
      expiresAt: expiresAt || null,
      active: true,
      externalReference,
    };

    await this.storage.createLegalHold(hold);
    return hold;
  }

  /**
   * Lift a legal hold
   */
  async liftLegalHold(holdId: string, tenantId: string, liftedBy: string): Promise<LegalHold> {
    const holds = await this.storage.getLegalHolds(tenantId, false);
    const hold = holds.find(h => h.id === holdId);
    
    if (!hold) {
      throw new Error(`Legal hold ${holdId} not found`);
    }

    hold.active = false;
    hold.liftedAt = new Date();
    hold.liftedBy = liftedBy;

    await this.storage.updateLegalHold(hold);
    return hold;
  }

  /**
   * Get active legal holds for tenant
   */
  async getLegalHolds(tenantId: string): Promise<LegalHold[]> {
    return this.storage.getLegalHolds(tenantId, true);
  }

  /**
   * Check if data is under legal hold
   */
  async isUnderLegalHold(
    tenantId: string,
    resourceType: ResourceType,
    resourceId?: string,
    userId?: string
  ): Promise<boolean> {
    const holds = await this.storage.getLegalHolds(tenantId, true);
    
    return holds.some(hold => {
      // Check resource type scope
      if (hold.scope.resourceTypes && !hold.scope.resourceTypes.includes(resourceType)) {
        return false;
      }
      
      // Check user scope
      if (userId && hold.scope.userIds && !hold.scope.userIds.includes(userId)) {
        return false;
      }
      
      // Check resource ID scope
      if (resourceId) {
        // If userIds is specified and resource is user-scoped, check match
        if (hold.scope.userIds && userId) {
          return hold.scope.userIds.includes(userId);
        }
      }
      
      return true;
    });
  }

  /**
   * Enforce retention for all tenants
   */
  async enforceAll(): Promise<RetentionEnforcementResult[]> {
    const policies = await this.storage.getAllPolicies();
    const results: RetentionEnforcementResult[] = [];

    for (const policy of policies) {
      const result = await this.enforceTenant(policy.tenantId);
      results.push(result);
    }

    return results;
  }

  /**
   * Enforce retention for a specific tenant
   */
  async enforceTenant(tenantId: string): Promise<RetentionEnforcementResult> {
    const startTime = Date.now();
    const policy = await this.getPolicy(tenantId);
    const errors: string[] = [];
    const now = new Date();

    const recordsProcessed = {
      conversations: 0,
      memories: 0,
      sessions: 0,
      expiredExports: 0,
      auditLogs: 0,
    };

    try {
      // Check for legal holds
      const holds = await this.storage.getLegalHolds(tenantId, true);
      const hasGlobalHold = holds.some(h => 
        !h.scope.userIds && !h.scope.resourceTypes
      );

      if (hasGlobalHold) {
        errors.push('Global legal hold active - skipping enforcement');
        return {
          tenantId,
          success: false,
          recordsProcessed,
          errors,
          executionTimeMs: Date.now() - startTime,
        };
      }

      // Enforce conversation retention
      const conversationCutoff = new Date(now.getTime() - policy.conversationHistory * 24 * 60 * 60 * 1000);
      recordsProcessed.conversations = await this.storage.deleteBefore(
        tenantId,
        'Conversation',
        conversationCutoff
      );

      // Enforce memory retention
      const memoryCutoff = new Date(now.getTime() - policy.memoryEvents * 24 * 60 * 60 * 1000);
      recordsProcessed.memories = await this.storage.deleteBefore(
        tenantId,
        'Memory',
        memoryCutoff
      );

      // Process grace period expirations
      const expiredUsers = await this.storage.getExpiredGracePeriodUsers(tenantId);
      for (const user of expiredUsers) {
        // Check if user is under legal hold
        const userUnderHold = await this.isUnderLegalHold(tenantId, 'User', undefined, user.userId);
        if (!userUnderHold) {
          try {
            await this.storage.hardDeleteUser(user.userId, tenantId);
          } catch (err) {
            errors.push(`Failed to hard delete user ${user.userId}: ${err}`);
          }
        }
      }

      // Clean up expired exports
      const exportCutoff = new Date(now.getTime() - policy.exportFileLifetime * 24 * 60 * 60 * 1000);
      recordsProcessed.expiredExports = await this.storage.deleteExpiredExports(exportCutoff);

      // Clean up expired audit logs (compliance retention)
      const auditCutoff = new Date(now.getTime() - policy.auditLogs * 24 * 60 * 60 * 1000);
      recordsProcessed.auditLogs = await this.storage.deleteExpiredAuditLogs(tenantId, auditCutoff);

    } catch (err) {
      errors.push(`Enforcement error: ${err}`);
    }

    return {
      tenantId,
      success: errors.length === 0,
      recordsProcessed,
      errors,
      executionTimeMs: Date.now() - startTime,
    };
  }

  /**
   * Calculate retention date for a resource type
   */
  calculateRetentionDate(policy: RetentionPolicy, resourceType: ResourceType): Date {
    const now = new Date();
    let days = 0;

    switch (resourceType) {
      case 'Conversation':
        days = policy.conversationHistory;
        break;
      case 'Memory':
        days = policy.memoryEvents;
        break;
      case 'AuditLog':
        days = policy.auditLogs;
        break;
      default:
        days = 365;
    }

    return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  }

  /**
   * Get days until expiration for a resource
   */
  getDaysUntilExpiration(policy: RetentionPolicy, resourceType: ResourceType, createdAt: Date): number {
    const retentionDays = this.getRetentionDays(policy, resourceType);
    const expirationDate = new Date(createdAt.getTime() + retentionDays * 24 * 60 * 60 * 1000);
    const now = new Date();
    const diffMs = expirationDate.getTime() - now.getTime();
    return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  }

  private getRetentionDays(policy: RetentionPolicy, resourceType: ResourceType): number {
    switch (resourceType) {
      case 'Conversation':
        return policy.conversationHistory;
      case 'Memory':
        return policy.memoryEvents;
      case 'AuditLog':
        return policy.auditLogs;
      case 'PrivacyJob':
        return policy.privacyJobHistory;
      default:
        return 365;
    }
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let globalRetentionService: RetentionService | null = null;

export function initializeRetentionService(storage?: RetentionStorage): RetentionService {
  globalRetentionService = new RetentionService(storage);
  return globalRetentionService;
}

export function getRetentionService(): RetentionService {
  if (!globalRetentionService) {
    throw new Error('Retention service not initialized. Call initializeRetentionService first.');
  }
  return globalRetentionService;
}

// ============================================================================
// Export
// ============================================================================

export default {
  RetentionService,
  InMemoryRetentionStorage,
  initializeRetentionService,
  getRetentionService,
  validateRetentionPolicy,
  mergeWithDefaults,
};
