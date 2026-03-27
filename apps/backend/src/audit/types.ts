/**
 * Audit Log Types and Core Interfaces
 * 
 * Defines the complete type system for audit logging, privacy workflows,
 * and compliance tracking.
 */

// ============================================================================
// Core Actor Types
// ============================================================================

export type ActorType = 'user' | 'admin' | 'system' | 'service';

export interface Actor {
  id: string;
  type: ActorType;
  tenantId: string;
  roles: string[];
  metadata?: Record<string, unknown>;
}

// ============================================================================
// Audit Log Core Types
// ============================================================================

export type AuditAction = 
  // Character actions
  | 'character.create'
  | 'character.update'
  | 'character.delete'
  | 'character.publish'
  | 'character.unpublish'
  // User actions
  | 'user.create'
  | 'user.update'
  | 'user.delete'
  | 'user.login'
  | 'user.logout'
  | 'user.export'
  | 'user.password_change'
  // Admin actions
  | 'admin.login'
  | 'admin.logout'
  | 'admin.user_create'
  | 'admin.user_update'
  | 'admin.user_delete'
  | 'admin.settings_update'
  // Prompt actions
  | 'prompt.create'
  | 'prompt.update'
  | 'prompt.publish'
  | 'prompt.rollback'
  // Memory actions
  | 'memory.create'
  | 'memory.update'
  | 'memory.delete'
  | 'memory.moderate'
  // Tag actions
  | 'tag.create'
  | 'tag.update'
  | 'tag.delete'
  // Conversation actions
  | 'conversation.create'
  | 'conversation.delete'
  | 'conversation.export'
  // Privacy actions
  | 'privacy.export_request'
  | 'privacy.export_complete'
  | 'privacy.export_download'
  | 'privacy.delete_request'
  | 'privacy.delete_cancel'
  | 'privacy.delete_complete'
  // Retention actions
  | 'retention.policy_update'
  | 'retention.enforcement_run'
  // Access control
  | 'access.authorized'
  | 'access.denied'
  | 'access.forbidden'
  // System actions
  | 'system.legal_hold_create'
  | 'system.legal_hold_remove';

export type ResourceType =
  | 'Character'
  | 'User'
  | 'Admin'
  | 'Prompt'
  | 'Memory'
  | 'Tag'
  | 'Conversation'
  | 'Message'
  | 'TenantSettings'
  | 'RetentionPolicy'
  | 'LegalHold'
  | 'PrivacyJob'
  | 'AuditLog'
  | 'AdminEndpoint'
  | 'System';

export interface AuditLog {
  /** Unique identifier (UUID v4) */
  id: string;
  
  /** Tenant scope - ensures isolation */
  tenantId: string;
  
  /** Who performed the action */
  actorId: string;
  
  /** Type of actor */
  actorType: ActorType;
  
  /** Namespaced action identifier */
  action: AuditAction;
  
  /** Type of resource affected */
  resourceType: ResourceType;
  
  /** Identifier of the affected resource */
  resourceId: string;
  
  /** State before the change (PII redacted) */
  before: Record<string, unknown> | null;
  
  /** State after the change (PII redacted) */
  after: Record<string, unknown> | null;
  
  /** Additional contextual information */
  metadata: AuditMetadata;
  
  /** Client IP address */
  ipAddress: string;
  
  /** Client user agent */
  userAgent: string;
  
  /** When the action occurred (UTC) */
  timestamp: Date;
  
  /** When this log can be purged per retention policy */
  retentionUntil: Date;
  
  /** Integrity hash for tamper detection */
  integrityHash?: string;
  
  /** Previous log ID for hash chain (optional) */
  previousLogId?: string;
}

export interface AuditMetadata {
  /** Reason for the change */
  reason?: string;
  
  /** Fields that were modified */
  fieldsChanged?: string[];
  
  /** Source of the request */
  source?: 'api' | 'web' | 'mobile' | 'admin_console' | 'system' | 'privacy_center';
  
  /** API endpoint or UI location */
  endpoint?: string;
  
  /** Request ID for correlation */
  requestId?: string;
  
  /** Session identifier */
  sessionId?: string;
  
  /** Processing time in milliseconds */
  processingTimeMs?: number;
  
  /** Whether the action was successful */
  success?: boolean;
  
  /** Error code if action failed */
  errorCode?: string;
  
  /** Custom key-value pairs */
  [key: string]: unknown;
}

// ============================================================================
// Audit Log Query Types
// ============================================================================

export interface AuditLogQuery {
  /** Filter by tenant */
  tenantId?: string;
  
  /** Filter by actor */
  actorId?: string;
  actorType?: ActorType;
  
  /** Filter by action */
  action?: AuditAction | AuditAction[];
  
  /** Filter by resource */
  resourceType?: ResourceType;
  resourceId?: string;
  
  /** Time range */
  startTime?: Date;
  endTime?: Date;
  
  /** Free-text search in metadata */
  searchQuery?: string;
  
  /** Pagination */
  limit?: number;
  offset?: number;
  cursor?: string;
  
  /** Sorting */
  sortBy?: 'timestamp' | 'actorId' | 'action';
  sortOrder?: 'asc' | 'desc';
}

export interface AuditLogQueryResult {
  logs: AuditLog[];
  total: number;
  hasMore: boolean;
  nextCursor?: string;
}

export interface AuditLogStats {
  totalLogs: number;
  logsByAction: Record<AuditAction, number>;
  logsByActorType: Record<ActorType, number>;
  timeRange: {
    oldest: Date;
    newest: Date;
  };
}

// ============================================================================
// Privacy Job Types
// ============================================================================

export type PrivacyJobType = 'export' | 'delete';

export type PrivacyJobStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'pending_deletion'
  | 'deleting'
  | 'deleted';

export interface PrivacyJob {
  /** Unique identifier */
  id: string;
  
  /** Tenant scope */
  tenantId: string;
  
  /** User who owns the data */
  userId: string;
  
  /** Type of privacy operation */
  type: PrivacyJobType;
  
  /** Current status */
  status: PrivacyJobStatus;
  
  /** When the job was created */
  createdAt: Date;
  
  /** When processing started */
  startedAt?: Date;
  
  /** When the job completed/failed */
  completedAt?: Date;
  
  /** For deletion: when grace period expires */
  gracePeriodEndsAt?: Date;
  
  /** For export: download URL (temporary) */
  downloadUrl?: string;
  
  /** For export: when download link expires */
  downloadExpiresAt?: Date;
  
  /** For export: path to stored file */
  filePath?: string;
  
  /** For export: size of exported data in bytes */
  fileSize?: number;
  
  /** Error information if failed */
  error?: {
    code: string;
    message: string;
    stack?: string;
  };
  
  /** Summary of processed data */
  result?: {
    recordCounts: Record<string, number>;
    fileChecksum?: string;
    processingTimeMs: number;
  };
  
  /** User's reason for deletion (optional) */
  deletionReason?: string;
  
  /** Whether user cancelled the deletion */
  cancelledAt?: Date;
  
  /** Audit log reference */
  auditLogId?: string;
}

export interface PrivacyExportData {
  exportVersion: string;
  exportDate: string;
  userId: string;
  tenantId: string;
  dataCategories: {
    profile?: UserProfileExport;
    conversations?: ConversationExport[];
    memories?: MemoryExport[];
    auditLog?: AuditExport[];
    settings?: UserSettingsExport;
  };
}

export interface UserProfileExport {
  userId: string;
  username: string;
  displayName?: string;
  email?: string;
  createdAt: string;
  lastActiveAt?: string;
  preferences?: Record<string, unknown>;
}

export interface ConversationExport {
  conversationId: string;
  characterId: string;
  characterName?: string;
  startedAt: string;
  endedAt?: string;
  messages: MessageExport[];
}

export interface MessageExport {
  messageId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

export interface MemoryExport {
  memoryId: string;
  type: string;
  content: string;
  createdAt: string;
  importance?: number;
  metadata?: Record<string, unknown>;
}

export interface AuditExport {
  timestamp: string;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata?: Record<string, unknown>;
}

export interface UserSettingsExport {
  theme?: string;
  language?: string;
  notifications?: Record<string, boolean>;
  privacy?: Record<string, unknown>;
}

// ============================================================================
// Retention Policy Types
// ============================================================================

export interface RetentionPolicy {
  /** Tenant this policy applies to */
  tenantId: string;
  
  /** User data retention - conversations */
  conversationHistory: number;  // Days
  
  /** User data retention - memory events */
  memoryEvents: number;  // Days
  
  /** User data retention - session metadata */
  userSessionData: number;  // Days
  
  /** Privacy - grace period before hard delete */
  deletedUserGracePeriod: number;  // Days
  
  /** Privacy - export file availability */
  exportFileLifetime: number;  // Days
  
  /** Compliance - audit log retention */
  auditLogs: number;  // Days
  
  /** Compliance - privacy job history */
  privacyJobHistory: number;  // Days
  
  /** Operational - application logs */
  systemLogs: number;  // Days
  
  /** Operational - error reports */
  errorReports: number;  // Days
  
  /** When policy was created */
  createdAt: Date;
  
  /** When policy was last updated */
  updatedAt: Date;
  
  /** When this policy takes effect */
  effectiveDate: Date;
  
  /** Who last updated the policy */
  updatedBy?: string;
}

/** Default retention policy values */
export const DEFAULT_RETENTION_POLICY: Omit<RetentionPolicy, 'tenantId' | 'createdAt' | 'updatedAt' | 'effectiveDate'> = {
  conversationHistory: 365,
  memoryEvents: 730,
  userSessionData: 90,
  deletedUserGracePeriod: 30,
  exportFileLifetime: 7,
  auditLogs: 2555,  // 7 years
  privacyJobHistory: 2555,
  systemLogs: 30,
  errorReports: 90,
};

/** Minimum allowed values for retention periods */
export const MIN_RETENTION_DAYS = {
  conversationHistory: 30,
  memoryEvents: 90,
  userSessionData: 7,
  deletedUserGracePeriod: 7,
  exportFileLifetime: 1,
  auditLogs: 365,
  privacyJobHistory: 365,
  systemLogs: 7,
  errorReports: 30,
};

/** Maximum allowed values for retention periods */
export const MAX_RETENTION_DAYS = {
  conversationHistory: 2555,
  memoryEvents: 2555,
  userSessionData: 365,
  deletedUserGracePeriod: 90,
  exportFileLifetime: 30,
  auditLogs: 3650,  // 10 years
  privacyJobHistory: 3650,
  systemLogs: 90,
  errorReports: 365,
};

// ============================================================================
// Legal Hold Types
// ============================================================================

export type LegalHoldType = 'litigation' | 'regulatory' | 'investigation' | 'audit';

export interface LegalHold {
  /** Unique identifier */
  id: string;
  
  /** Tenant scope */
  tenantId: string;
  
  /** Type of hold */
  type: LegalHoldType;
  
  /** Description of the hold */
  description: string;
  
  /** Scope of the hold */
  scope: {
    /** Specific user IDs under hold */
    userIds?: string[];
    
    /** Resource types under hold */
    resourceTypes?: ResourceType[];
    
    /** Date range for affected data */
    dateRange?: {
      start: Date;
      end: Date;
    };
  };
  
  /** Who issued the hold */
  issuedBy: string;
  
  /** When the hold was issued */
  issuedAt: Date;
  
  /** When the hold expires (null = indefinite) */
  expiresAt: Date | null;
  
  /** Whether the hold is currently active */
  active: boolean;
  
  /** External reference (case number, etc.) */
  externalReference?: string;
  
  /** When the hold was lifted */
  liftedAt?: Date;
  
  /** Who lifted the hold */
  liftedBy?: string;
}

// ============================================================================
// PII and Redaction Types
// ============================================================================

export type RedactionStrategy = 'full' | 'partial' | 'hash' | 'none';

export interface RedactionRule {
  /** Field name pattern (string or regex) */
  fieldPattern: string | RegExp;
  
  /** Redaction strategy */
  strategy: RedactionStrategy;
  
  /** Custom redaction function (optional) */
  customRedactor?: (value: unknown) => unknown;
}

export interface RedactionConfig {
  /** Default strategy for unknown fields */
  defaultStrategy: RedactionStrategy;
  
  /** Field-specific rules */
  rules: RedactionRule[];
  
  /** Fields to always exclude from redaction */
  allowedFields: string[];
  
  /** Whether to redact nested objects */
  deep: boolean;
  
  /** Maximum depth for nested redaction */
  maxDepth: number;
}

/** PII field classification */
export const PII_FIELDS = {
  // Authentication
  AUTH: [
    'password',
    'passwordHash',
    'password_hash',
    'otpCode',
    'otp_code',
    'refreshToken',
    'refresh_token',
    'accessToken',
    'access_token',
    'authToken',
    'auth_token',
    'secret',
    'apiKey',
    'api_key',
    'apiSecret',
    'api_secret',
    'privateKey',
    'private_key',
  ],
  
  // Contact
  CONTACT: [
    'email',
    'emailAddress',
    'email_address',
    'phone',
    'phoneNumber',
    'phone_number',
    'mobile',
    'mobileNumber',
    'mobile_number',
    'address',
    'streetAddress',
    'street_address',
    'postalCode',
    'postal_code',
    'zipCode',
    'zip_code',
  ],
  
  // Identity
  IDENTITY: [
    'ssn',
    'socialSecurityNumber',
    'social_security_number',
    'taxId',
    'tax_id',
    'nationalId',
    'national_id',
    'passportNumber',
    'passport_number',
    'driverLicense',
    'driver_license',
    'driversLicense',
    'drivers_license',
    'idNumber',
    'id_number',
  ],
  
  // Financial
  FINANCIAL: [
    'creditCard',
    'credit_card',
    'cardNumber',
    'card_number',
    'cvv',
    'bankAccount',
    'bank_account',
    'accountNumber',
    'account_number',
    'iban',
    'routingNumber',
    'routing_number',
  ],
  
  // Location
  LOCATION: [
    'gpsCoordinates',
    'gps_coordinates',
    'coordinates',
    'latitude',
    'longitude',
    'preciseLocation',
    'precise_location',
    'homeAddress',
    'home_address',
  ],
  
  // Biometric (if applicable)
  BIOMETRIC: [
    'fingerprint',
    'faceData',
    'face_data',
    'voicePrint',
    'voice_print',
    'biometricData',
    'biometric_data',
  ],
  
  // Health (if applicable)
  HEALTH: [
    'medicalRecord',
    'medical_record',
    'healthCondition',
    'health_condition',
    'diagnosis',
    'medication',
  ],
};

/** All PII fields as a flat array */
export const ALL_PII_FIELDS = Object.values(PII_FIELDS).flat();

// ============================================================================
// Permission Types
// ============================================================================

export type Role = 'owner' | 'admin' | 'moderator' | 'viewer' | 'user';

export type Action = 'create' | 'read' | 'update' | 'delete' | 'list' | 'export' | 'moderate' | 'publish';

export interface Permission {
  resource: ResourceType;
  action: Action;
  role: Role;
  conditions?: PermissionCondition[];
}

export type PermissionCondition = 
  | { type: 'own_resource' }
  | { type: 'tenant_match' }
  | { type: 'active_legal_hold'; inverted?: boolean }
  | { type: 'custom'; checker: (actor: Actor, resource: unknown) => boolean };

export interface PermissionCheckResult {
  allowed: boolean;
  reason?: string;
  requiredRole?: Role;
  actualRole?: Role;
  conditionsFailed?: string[];
}

// ============================================================================
// Audit Service Interfaces
// ============================================================================

export interface AuditService {
  /** Create a new audit log entry */
  create(log: Omit<AuditLog, 'id' | 'timestamp' | 'retentionUntil'>): Promise<AuditLog>;
  
  /** Query audit logs with filters */
  query(query: AuditLogQuery): Promise<AuditLogQueryResult>;
  
  /** Get a specific audit log by ID */
  getById(id: string): Promise<AuditLog | null>;
  
  /** Get statistics for audit logs */
  getStats(tenantId: string, startTime?: Date, endTime?: Date): Promise<AuditLogStats>;
  
  /** Export audit logs (admin only) */
  export(query: AuditLogQuery): Promise<{ filePath: string; recordCount: number }>;
}

export interface AuditContext {
  actor: Actor;
  ipAddress: string;
  userAgent: string;
  requestId: string;
  sessionId?: string;
  endpoint?: string;
}

// ============================================================================
// Privacy Service Interfaces
// ============================================================================

export interface PrivacyService {
  /** Request a data export for a user */
  requestExport(userId: string, tenantId: string, context: AuditContext): Promise<PrivacyJob>;
  
  /** Request account deletion */
  requestDeletion(userId: string, tenantId: string, reason?: string, context?: AuditContext): Promise<PrivacyJob>;
  
  /** Cancel a pending deletion */
  cancelDeletion(jobId: string, userId: string, tenantId: string): Promise<PrivacyJob>;
  
  /** Get job status */
  getJob(jobId: string, userId: string, tenantId: string): Promise<PrivacyJob | null>;
  
  /** List jobs for a user */
  listJobs(userId: string, tenantId: string, type?: PrivacyJobType): Promise<PrivacyJob[]>;
  
  /** Process pending export jobs (called by background worker) */
  processExportJobs(): Promise<number>;
  
  /** Process pending deletion jobs (called by background worker) */
  processDeletionJobs(): Promise<number>;
  
  /** Clean up expired export files */
  cleanupExpiredExports(): Promise<number>;
}

// ============================================================================
// Retention Service Interfaces
// ============================================================================

export interface RetentionService {
  /** Get retention policy for a tenant */
  getPolicy(tenantId: string): Promise<RetentionPolicy>;
  
  /** Update retention policy (owner only) */
  updatePolicy(tenantId: string, policy: Partial<RetentionPolicy>, actorId: string): Promise<RetentionPolicy>;
  
  /** Run retention enforcement for all tenants */
  enforceAll(): Promise<RetentionEnforcementResult[]>;
  
  /** Run retention enforcement for a specific tenant */
  enforceTenant(tenantId: string): Promise<RetentionEnforcementResult>;
  
  /** Check if data is under legal hold */
  isUnderLegalHold(tenantId: string, resourceType: ResourceType, resourceId?: string): Promise<boolean>;
}

export interface RetentionEnforcementResult {
  tenantId: string;
  success: boolean;
  recordsProcessed: {
    conversations: number;
    memories: number;
    sessions: number;
    expiredExports: number;
    auditLogs: number;
  };
  errors: string[];
  executionTimeMs: number;
}
