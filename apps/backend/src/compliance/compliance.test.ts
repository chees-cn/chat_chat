/**
 * Compliance System Tests
 * 
 * Comprehensive test suite for audit, privacy, retention, and permissions.
 */

import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import {
  AuditService,
  InMemoryAuditStorage,
  initializeAuditService,
  createAuditMiddleware,
} from '../audit/index.js';
import {
  PrivacyService,
  InMemoryPrivacyStorage,
  initializePrivacyService,
} from '../privacy/index.js';
import {
  RetentionService,
  InMemoryRetentionStorage,
  initializeRetentionService,
  validateRetentionPolicy,
} from '../compliance/index.js';
import {
  checkPermission,
  assertPermission,
  isAdmin,
  isOwner,
  PERMISSION_MATRIX,
} from '../permissions/index.js';
import {
  redactPII,
  redactForLogging,
  redactForError,
  redactForAudit,
  containsPII,
  maskEmail,
  maskPhone,
  maskIPAddress,
  PII_FIELDS,
} from '../compliance/index.js';
import type {
  Actor,
  PrivacyJob,
  RetentionPolicy,
  ResourceType,
  Action,
} from '../audit/types.js';

// ============================================================================
// PII Redaction Tests
// ============================================================================

describe('PII Redaction', () => {
  describe('redactPII', () => {
    it('should fully redact password fields', () => {
      const input = {
        username: 'john_doe',
        password: 'super_secret_123',
        email: 'john@example.com',
      };
      const result = redactPII(input);
      expect(result.password).toBe('[REDACTED]');
      expect(result.username).toBe('john_doe');
    });

    it('should partially redact email addresses', () => {
      const input = { email: 'john.doe@example.com' };
      const result = redactPII(input);
      expect(result.email).toMatch(/j.*@example\.com/);
      expect(result.email).not.toBe('john.doe@example.com');
    });

    it('should partially redact phone numbers', () => {
      const input = { phone: '+1-555-123-4567' };
      const result = redactPII(input);
      expect(result.phone).toBe('***-***-4567');
    });

    it('should handle nested objects', () => {
      const input = {
        user: {
          name: 'John',
          password: 'secret',
          contact: {
            email: 'john@example.com',
          },
        },
      };
      const result = redactPII(input);
      expect(result.user.password).toBe('[REDACTED]');
      expect(result.user.contact.email).not.toBe('john@example.com');
    });

    it('should handle arrays', () => {
      const input = {
        users: [
          { name: 'John', email: 'john@example.com' },
          { name: 'Jane', email: 'jane@example.com' },
        ],
      };
      const result = redactPII(input);
      expect(result.users[0].email).not.toBe('john@example.com');
      expect(result.users[1].email).not.toBe('jane@example.com');
    });
  });

  describe('containsPII', () => {
    it('should detect PII fields', () => {
      expect(containsPII({ email: 'test@test.com' })).toBe(true);
      expect(containsPII({ password: 'secret' })).toBe(true);
      expect(containsPII({ ssn: '123-45-6789' })).toBe(true);
    });

    it('should return false for safe objects', () => {
      expect(containsPII({ id: '123', name: 'John' })).toBe(false);
      expect(containsPII({ status: 'active' })).toBe(false);
    });
  });

  describe('maskEmail', () => {
    it('should mask email correctly', () => {
      // 4-char local: keep first and last, mask middle (2 chars)
      expect(maskEmail('john@example.com')).toBe('j**n@example.com');
      // 2-char local: mask first, keep last
      expect(maskEmail('ab@example.com')).toBe('*b@example.com');
    });

    it('should handle invalid emails', () => {
      expect(maskEmail('not-an-email')).toBe('[REDACTED]');
    });
  });

  describe('maskPhone', () => {
    it('should mask phone correctly', () => {
      expect(maskPhone('+1-555-123-4567')).toBe('***-***-4567');
      expect(maskPhone('555-123-4567')).toBe('***-***-4567');
    });
  });

  describe('maskIPAddress', () => {
    it('should mask IPv4 correctly', () => {
      expect(maskIPAddress('192.168.1.100')).toBe('192.***.***.100');
    });

    it('should mask IPv6', () => {
      expect(maskIPAddress('2001:0db8:85a3::8a2e:0370:7334')).toMatch(/\[IPv6:.*\]/);
    });
  });

  describe('PII_FIELDS', () => {
    it('should contain authentication fields', () => {
      expect(PII_FIELDS.AUTH).toContain('password');
      expect(PII_FIELDS.AUTH).toContain('apiKey');
      expect(PII_FIELDS.AUTH).toContain('secret');
    });

    it('should contain contact fields', () => {
      expect(PII_FIELDS.CONTACT).toContain('email');
      expect(PII_FIELDS.CONTACT).toContain('phone');
    });

    it('should contain identity fields', () => {
      expect(PII_FIELDS.IDENTITY).toContain('ssn');
      expect(PII_FIELDS.IDENTITY).toContain('passportNumber');
    });
  });
});

// ============================================================================
// Audit Service Tests
// ============================================================================

describe('AuditService', () => {
  let auditService: AuditService;

  beforeEach(() => {
    auditService = new AuditService({ defaultRetentionDays: 365 });
  });

  describe('create', () => {
    it('should create an audit log with all required fields', async () => {
      const log = await auditService.create({
        tenantId: 'tenant-123',
        actorId: 'admin-456',
        actorType: 'admin',
        action: 'character.update',
        resourceType: 'Character',
        resourceId: 'char-789',
        before: { name: 'Old Name' },
        after: { name: 'New Name' },
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
      });

      expect(log.id).toBeDefined();
      expect(log.tenantId).toBe('tenant-123');
      expect(log.actorId).toBe('admin-456');
      expect(log.action).toBe('character.update');
      expect(log.timestamp).toBeInstanceOf(Date);
      expect(log.retentionUntil).toBeInstanceOf(Date);
      expect(log.integrityHash).toBeDefined();
    });

    it('should redact PII in before/after states', async () => {
      const log = await auditService.create({
        tenantId: 'tenant-123',
        actorId: 'user-789',
        actorType: 'user',
        action: 'user.update',
        resourceType: 'User',
        resourceId: 'user-789',
        after: { email: 'test@example.com', name: 'Test' },
        ipAddress: '192.168.1.1',
        userAgent: 'Test',
      });

      expect((log.after as { email: string }).email).not.toBe('test@example.com');
    });
  });

  describe('query', () => {
    it('should filter by tenant', async () => {
      await auditService.create({
        tenantId: 'tenant-1',
        actorId: 'admin-1',
        actorType: 'admin',
        action: 'character.create',
        resourceType: 'Character',
        resourceId: 'char-1',
        ipAddress: '1.1.1.1',
        userAgent: 'Test',
      });

      await auditService.create({
        tenantId: 'tenant-2',
        actorId: 'admin-2',
        actorType: 'admin',
        action: 'character.create',
        resourceType: 'Character',
        resourceId: 'char-2',
        ipAddress: '2.2.2.2',
        userAgent: 'Test',
      });

      const result = await auditService.query({ tenantId: 'tenant-1' });
      expect(result.logs).toHaveLength(1);
      expect(result.logs[0].tenantId).toBe('tenant-1');
    });

    it('should filter by action', async () => {
      await auditService.create({
        tenantId: 'tenant-1',
        actorId: 'admin-1',
        actorType: 'admin',
        action: 'character.create',
        resourceType: 'Character',
        resourceId: 'char-1',
        ipAddress: '1.1.1.1',
        userAgent: 'Test',
      });

      await auditService.create({
        tenantId: 'tenant-1',
        actorId: 'admin-1',
        actorType: 'admin',
        action: 'character.update',
        resourceType: 'Character',
        resourceId: 'char-1',
        ipAddress: '1.1.1.1',
        userAgent: 'Test',
      });

      const result = await auditService.query({ action: 'character.create' });
      expect(result.logs).toHaveLength(1);
      expect(result.logs[0].action).toBe('character.create');
    });
  });

  describe('integrity', () => {
    it('should generate unique integrity hashes', async () => {
      const log1 = await auditService.create({
        tenantId: 'tenant-1',
        actorId: 'admin-1',
        actorType: 'admin',
        action: 'character.create',
        resourceType: 'Character',
        resourceId: 'char-1',
        ipAddress: '1.1.1.1',
        userAgent: 'Test',
      });

      const log2 = await auditService.create({
        tenantId: 'tenant-1',
        actorId: 'admin-1',
        actorType: 'admin',
        action: 'character.update',
        resourceType: 'Character',
        resourceId: 'char-1',
        ipAddress: '1.1.1.1',
        userAgent: 'Test',
      });

      expect(log1.integrityHash).not.toBe(log2.integrityHash);
    });

    it('should verify chain integrity', async () => {
      await auditService.create({
        tenantId: 'tenant-1',
        actorId: 'admin-1',
        actorType: 'admin',
        action: 'character.create',
        resourceType: 'Character',
        resourceId: 'char-1',
        ipAddress: '1.1.1.1',
        userAgent: 'Test',
      });

      const verification = await auditService.verifyChain();
      expect(verification.valid).toBe(true);
      expect(verification.errors).toHaveLength(0);
    });
  });
});

// ============================================================================
// Privacy Service Tests
// ============================================================================

describe('PrivacyService', () => {
  let privacyService: PrivacyService;
  let privacyStorage: InMemoryPrivacyStorage;
  let auditService: AuditService;

  beforeEach(() => {
    privacyStorage = new InMemoryPrivacyStorage();
    auditService = new AuditService();
    privacyService = new PrivacyService(privacyStorage, auditService, 30);

    // Seed test data
    privacyStorage.seedUserData('user-789', 'tenant-123', {
      profile: {
        userId: 'user-789',
        username: 'testuser',
        displayName: 'Test User',
      },
      conversations: [
        {
          conversationId: 'conv-1',
          characterId: 'char-1',
          characterName: 'Alice',
          startedAt: '2026-03-01T10:00:00Z',
          messages: [
            { messageId: 'msg-1', role: 'user', content: 'Hello!', timestamp: '2026-03-01T10:00:00Z' },
          ],
        },
      ],
      memories: [
        {
          memoryId: 'mem-1',
          type: 'preference',
          content: 'User likes science fiction',
          createdAt: '2026-03-01T10:00:00Z',
          importance: 0.8,
        },
      ],
      auditLog: [
        { timestamp: '2026-03-01T10:00:00Z', action: 'user.login', resourceType: 'User' },
      ],
    });
  });

  describe('requestExport', () => {
    it('should create an export job', async () => {
      const context = {
        actor: { id: 'user-789', type: 'user' as const, tenantId: 'tenant-123', roles: ['user'] },
        ipAddress: '1.1.1.1',
        userAgent: 'Test',
        requestId: 'req-1',
      };

      const job = await privacyService.requestExport('user-789', 'tenant-123', context);

      expect(job.type).toBe('export');
      expect(job.status).toBe('pending');
      expect(job.userId).toBe('user-789');
      expect(job.tenantId).toBe('tenant-123');
    });

    it('should return existing pending job', async () => {
      const context = {
        actor: { id: 'user-789', type: 'user' as const, tenantId: 'tenant-123', roles: ['user'] },
        ipAddress: '1.1.1.1',
        userAgent: 'Test',
        requestId: 'req-1',
      };

      const job1 = await privacyService.requestExport('user-789', 'tenant-123', context);
      const job2 = await privacyService.requestExport('user-789', 'tenant-123', context);

      expect(job1.id).toBe(job2.id);
    });

    it('should throw for non-existent user', async () => {
      const context = {
        actor: { id: 'user-999', type: 'user' as const, tenantId: 'tenant-123', roles: ['user'] },
        ipAddress: '1.1.1.1',
        userAgent: 'Test',
        requestId: 'req-1',
      };

      await expect(
        privacyService.requestExport('user-999', 'tenant-123', context)
      ).rejects.toThrow('User not found');
    });
  });

  describe('requestDeletion', () => {
    it('should create a deletion job with grace period', async () => {
      const job = await privacyService.requestDeletion('user-789', 'tenant-123', 'No longer needed');

      expect(job.type).toBe('delete');
      expect(job.status).toBe('pending_deletion');
      expect(job.gracePeriodEndsAt).toBeInstanceOf(Date);
      expect(job.deletionReason).toBe('No longer needed');

      // Verify grace period is ~30 days
      const daysUntil = Math.ceil(
        (job.gracePeriodEndsAt!.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      );
      expect(daysUntil).toBeGreaterThanOrEqual(29);
      expect(daysUntil).toBeLessThanOrEqual(31);
    });

    it('should allow cancellation during grace period', async () => {
      const job = await privacyService.requestDeletion('user-789', 'tenant-123');
      const cancelled = await privacyService.cancelDeletion(job.id, 'user-789', 'tenant-123');

      expect(cancelled.status).toBe('cancelled');
      expect(cancelled.cancelledAt).toBeInstanceOf(Date);
    });

    it('should throw for unauthorized cancellation', async () => {
      const job = await privacyService.requestDeletion('user-789', 'tenant-123');

      await expect(
        privacyService.cancelDeletion(job.id, 'user-999', 'tenant-123')
      ).rejects.toThrow('Unauthorized');
    });
  });

  describe('processExportJobs', () => {
    it('should process pending export jobs', async () => {
      const context = {
        actor: { id: 'user-789', type: 'user' as const, tenantId: 'tenant-123', roles: ['user'] },
        ipAddress: '1.1.1.1',
        userAgent: 'Test',
        requestId: 'req-1',
      };

      const job = await privacyService.requestExport('user-789', 'tenant-123', context);
      const processed = await privacyService.processExportJobs();

      expect(processed).toBe(1);

      const completed = await privacyService.getJob(job.id, 'user-789', 'tenant-123');
      expect(completed?.status).toBe('completed');
      expect(completed?.filePath).toBeDefined();
      expect(completed?.fileSize).toBeGreaterThan(0);
      expect(completed?.result?.recordCounts).toBeDefined();
    });
  });

  describe('getDataOverview', () => {
    it('should return data overview for user', async () => {
      const overview = await privacyService.getDataOverview('user-789', 'tenant-123');

      expect(overview.categories).toHaveLength(4);
      expect(overview.totalSizeEstimate).toBeGreaterThan(0);

      const profile = overview.categories.find(c => c.name === 'profile');
      expect(profile?.recordCount).toBe(1);

      const conversations = overview.categories.find(c => c.name === 'conversations');
      expect(conversations?.recordCount).toBe(1);
    });
  });
});

// ============================================================================
// Retention Service Tests
// ============================================================================

describe('RetentionService', () => {
  let retentionService: RetentionService;

  beforeEach(() => {
    retentionService = new RetentionService();
  });

  describe('getPolicy', () => {
    it('should return default policy for new tenant', async () => {
      const policy = await retentionService.getPolicy('tenant-123');

      expect(policy.tenantId).toBe('tenant-123');
      expect(policy.conversationHistory).toBe(365);
      expect(policy.auditLogs).toBe(2555);
      expect(policy.deletedUserGracePeriod).toBe(30);
    });
  });

  describe('updatePolicy', () => {
    it('should update policy values', async () => {
      const policy = await retentionService.updatePolicy('tenant-123', {
        conversationHistory: 180,
      }, 'admin-1');

      expect(policy.conversationHistory).toBe(180);
      expect(policy.auditLogs).toBe(2555); // Unchanged
      expect(policy.updatedBy).toBe('admin-1');
    });

    it('should validate minimum values', async () => {
      await expect(
        retentionService.updatePolicy('tenant-123', {
          conversationHistory: 1, // Below minimum of 30
        }, 'admin-1')
      ).rejects.toThrow('Invalid retention policy');
    });

    it('should validate maximum values', async () => {
      await expect(
        retentionService.updatePolicy('tenant-123', {
          auditLogs: 5000, // Above maximum of 3650
        }, 'admin-1')
      ).rejects.toThrow('Invalid retention policy');
    });
  });

  describe('legal holds', () => {
    it('should create legal hold', async () => {
      const hold = await retentionService.createLegalHold(
        'tenant-123',
        'litigation',
        'Investigation of incident #12345',
        { userIds: ['user-1', 'user-2'] },
        'legal-1',
        new Date('2027-01-01'),
        'CASE-2026-001'
      );

      expect(hold.type).toBe('litigation');
      expect(hold.active).toBe(true);
      expect(hold.scope.userIds).toContain('user-1');
    });

    it('should detect active legal hold', async () => {
      await retentionService.createLegalHold(
        'tenant-123',
        'investigation',
        'Internal investigation',
        { userIds: ['user-1'] },
        'admin-1'
      );

      const isUnderHold = await retentionService.isUnderLegalHold(
        'tenant-123',
        'User',
        undefined,
        'user-1'
      );

      expect(isUnderHold).toBe(true);
    });

    it('should lift legal hold', async () => {
      const hold = await retentionService.createLegalHold(
        'tenant-123',
        'audit',
        'Annual audit',
        {},
        'admin-1'
      );

      const lifted = await retentionService.liftLegalHold(hold.id, 'tenant-123', 'admin-1');

      expect(lifted.active).toBe(false);
      expect(lifted.liftedAt).toBeInstanceOf(Date);
      expect(lifted.liftedBy).toBe('admin-1');
    });
  });
});

// ============================================================================
// Permission Tests
// ============================================================================

describe('Permissions', () => {
  describe('checkPermission', () => {
    it('should allow owner full access', () => {
      const actor: Actor = {
        id: 'owner-1',
        type: 'admin',
        tenantId: 'tenant-1',
        roles: ['owner'],
      };

      const result = checkPermission(actor, 'Character', 'create');
      expect(result.allowed).toBe(true);
    });

    it('should allow admin character creation', () => {
      const actor: Actor = {
        id: 'admin-1',
        type: 'admin',
        tenantId: 'tenant-1',
        roles: ['admin'],
      };

      const result = checkPermission(actor, 'Character', 'create');
      expect(result.allowed).toBe(true);
    });

    it('should deny moderator character creation', () => {
      const actor: Actor = {
        id: 'mod-1',
        type: 'admin',
        tenantId: 'tenant-1',
        roles: ['moderator'],
      };

      const result = checkPermission(actor, 'Character', 'create');
      expect(result.allowed).toBe(false);
    });

    it('should allow user to read own data', () => {
      const actor: Actor = {
        id: 'user-1',
        type: 'user',
        tenantId: 'tenant-1',
        roles: ['user'],
      };

      const result = checkPermission(actor, 'User', 'read', {
        resource: { userId: 'user-1', tenantId: 'tenant-1' },
      });
      expect(result.allowed).toBe(true);
    });

    it('should deny user reading other user data', () => {
      const actor: Actor = {
        id: 'user-1',
        type: 'user',
        tenantId: 'tenant-1',
        roles: ['user'],
      };

      const result = checkPermission(actor, 'User', 'read', {
        resource: { userId: 'user-2', tenantId: 'tenant-1' },
      });
      expect(result.allowed).toBe(false);
      expect(result.conditionsFailed).toContain('own_resource');
    });

    it('should enforce tenant isolation', () => {
      const actor: Actor = {
        id: 'admin-1',
        type: 'admin',
        tenantId: 'tenant-1',
        roles: ['admin'],
      };

      const result = checkPermission(actor, 'Character', 'read', {
        resource: { tenantId: 'tenant-2' },
      });
      expect(result.allowed).toBe(false);
      expect(result.conditionsFailed).toContain('tenant_match');
    });
  });

  describe('assertPermission', () => {
    it('should throw on denied permission', () => {
      const actor: Actor = {
        id: 'user-1',
        type: 'user',
        tenantId: 'tenant-1',
        roles: ['user'],
      };

      expect(() => {
        assertPermission(actor, 'Character', 'create');
      }).toThrow('Permission denied');
    });

    it('should not throw on allowed permission', () => {
      const actor: Actor = {
        id: 'owner-1',
        type: 'admin',
        tenantId: 'tenant-1',
        roles: ['owner'],
      };

      expect(() => {
        assertPermission(actor, 'Character', 'create');
      }).not.toThrow();
    });
  });

  describe('role helpers', () => {
    it('isOwner should identify owners', () => {
      expect(isOwner({ id: '1', type: 'admin', tenantId: 't', roles: ['owner'] })).toBe(true);
      expect(isOwner({ id: '1', type: 'admin', tenantId: 't', roles: ['admin'] })).toBe(false);
    });

    it('isAdmin should identify admins and owners', () => {
      expect(isAdmin({ id: '1', type: 'admin', tenantId: 't', roles: ['admin'] })).toBe(true);
      expect(isAdmin({ id: '1', type: 'admin', tenantId: 't', roles: ['owner'] })).toBe(true);
      expect(isAdmin({ id: '1', type: 'user', tenantId: 't', roles: ['user'] })).toBe(false);
    });
  });
});

// ============================================================================
// Integration Tests
// ============================================================================

describe('Compliance Integration', () => {
  it('should handle complete privacy workflow', async () => {
    // Setup services
    const auditService = new AuditService();
    const privacyStorage = new InMemoryPrivacyStorage();
    const privacyService = new PrivacyService(privacyStorage, auditService, 30);

    // Seed user data
    privacyStorage.seedUserData('user-1', 'tenant-1', {
      profile: { userId: 'user-1', username: 'test' },
      conversations: [],
      memories: [],
      auditLog: [],
    });

    // Request export
    const context = {
      actor: { id: 'user-1', type: 'user' as const, tenantId: 'tenant-1', roles: ['user'] },
      ipAddress: '1.1.1.1',
      userAgent: 'Test',
      requestId: 'req-1',
    };
    const exportJob = await privacyService.requestExport('user-1', 'tenant-1', context);
    expect(exportJob.status).toBe('pending');

    // Process export
    const processed = await privacyService.processExportJobs();
    expect(processed).toBe(1);

    // Verify job completed
    const completedJob = await privacyService.getJob(exportJob.id, 'user-1', 'tenant-1');
    expect(completedJob?.status).toBe('completed');

    // Verify audit log created
    const auditLogs = await auditService.query({ tenantId: 'tenant-1' });
    expect(auditLogs.logs.some(l => l.action === 'user.export')).toBe(true);
  });

  it('should enforce retention policies', async () => {
    const retentionService = new RetentionService();
    const auditService = new AuditService();

    // Create retention policy
    const policy = await retentionService.getPolicy('tenant-1');
    expect(policy.conversationHistory).toBe(365);

    // Create audit log
    await auditService.create({
      tenantId: 'tenant-1',
      actorId: 'admin-1',
      actorType: 'admin',
      action: 'character.create',
      resourceType: 'Character',
      resourceId: 'char-1',
      ipAddress: '1.1.1.1',
      userAgent: 'Test',
    });

    // Verify log exists
    const logs = await auditService.query({ tenantId: 'tenant-1' });
    expect(logs.logs).toHaveLength(1);

    // Calculate retention date
    const retentionDate = retentionService.calculateRetentionDate(policy, 'AuditLog');
    expect(retentionDate).toBeInstanceOf(Date);
  });

  it('should prevent cross-tenant access', async () => {
    const auditService = new AuditService();

    // Create logs for different tenants
    await auditService.create({
      tenantId: 'tenant-1',
      actorId: 'user-1',
      actorType: 'user',
      action: 'user.login',
      resourceType: 'User',
      resourceId: 'user-1',
      ipAddress: '1.1.1.1',
      userAgent: 'Test',
    });

    await auditService.create({
      tenantId: 'tenant-2',
      actorId: 'user-2',
      actorType: 'user',
      action: 'user.login',
      resourceType: 'User',
      resourceId: 'user-2',
      ipAddress: '2.2.2.2',
      userAgent: 'Test',
    });

    // Query tenant-1
    const tenant1Logs = await auditService.query({ tenantId: 'tenant-1' });
    expect(tenant1Logs.logs).toHaveLength(1);
    expect(tenant1Logs.logs[0].tenantId).toBe('tenant-1');

    // Query tenant-2
    const tenant2Logs = await auditService.query({ tenantId: 'tenant-2' });
    expect(tenant2Logs.logs).toHaveLength(1);
    expect(tenant2Logs.logs[0].tenantId).toBe('tenant-2');
  });
});

console.log('Compliance tests loaded successfully');
