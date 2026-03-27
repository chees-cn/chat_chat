/**
 * Virtual Character Chat Platform - Database Schema
 * 
 * Tenant-aware schema with append-only memory design.
 * Compatible with Drizzle ORM + SQLite (MVP) / PostgreSQL (production)
 * 
 * @module db/schema
 */

import type { SQLiteTableWithColumns } from 'drizzle-orm/sqlite-core';
import { 
  sqliteTable, 
  text, 
  integer, 
  real, 
  blob,
  primaryKey,
  index,
  uniqueIndex,
  foreignKey
} from 'drizzle-orm/sqlite-core';
import { relations, sql } from 'drizzle-orm';

// ============================================================================
// Helper Types and Constants
// ============================================================================

export const TenantStatus = {
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  PENDING_DELETION: 'pending_deletion',
} as const;

export const UserStatus = {
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  PENDING_DELETION: 'pending_deletion',
} as const;

export const AdminRole = {
  SUPER: 'super',
  ADMIN: 'admin',
  MODERATOR: 'moderator',
  VIEWER: 'viewer',
} as const;

export const CharacterStatus = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  ARCHIVED: 'archived',
} as const;

export const ConversationStatus = {
  ACTIVE: 'active',
  ARCHIVED: 'archived',
  DELETED: 'deleted',
} as const;

export const MessageRole = {
  USER: 'user',
  ASSISTANT: 'assistant',
  SYSTEM: 'system',
} as const;

export const MessageContentType = {
  TEXT: 'text',
  IMAGE: 'image',
  ACTION: 'action',
} as const;

export const MemoryEventType = {
  MESSAGE: 'message',
  BEHAVIOR: 'behavior',
  DERIVED: 'derived',
  EXPLICIT: 'explicit',
} as const;

export const MemorySummaryType = {
  DAILY: 'daily',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
  TOPIC: 'topic',
} as const;

export const TagType = {
  STRING: 'string',
  NUMBER: 'number',
  BOOLEAN: 'boolean',
  ENUM: 'enum',
  RANGE: 'range',
} as const;

export const TagStatus = {
  ACTIVE: 'active',
  DEPRECATED: 'deprecated',
} as const;

export const RelationshipStage = {
  STRANGER: 'stranger',
  ACQUAINTANCE: 'acquaintance',
  FRIEND: 'friend',
  CLOSE: 'close',
  INTIMATE: 'intimate',
} as const;

export const EmotionTriggerType = {
  USER_INPUT: 'user_input',
  TIME_DECAY: 'time_decay',
  MEMORY_RECALL: 'memory_recall',
  STRATEGY_RULE: 'strategy_rule',
} as const;

export const ActorType = {
  ADMIN: 'admin',
  USER: 'user',
  SYSTEM: 'system',
} as const;

export const ActionCategory = {
  GOVERNANCE: 'governance',
  PRIVACY: 'privacy',
  AUTH: 'auth',
  CHAT: 'chat',
  SYSTEM: 'system',
} as const;

export const PrivacyJobType = {
  EXPORT: 'export',
  DELETION: 'deletion',
} as const;

export const PrivacyJobStatus = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
} as const;

// ============================================================================
// 1. Tenant (Multi-tenancy Root)
// ============================================================================

export const tenants = sqliteTable('tenants', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  status: text('status', { enum: ['active', 'suspended', 'pending_deletion'] })
    .notNull()
    .default('active'),
  config: text('config', { mode: 'json' }).notNull().default('{}'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  deletedAt: integer('deleted_at', { mode: 'timestamp' }),
}, (table) => ({
  statusIdx: index('idx_tenants_status').on(table.status),
}));

// ============================================================================
// 2. User (End Users)
// ============================================================================

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'restrict' }),
  
  // Authentication
  email: text('email').notNull(),
  emailHash: text('email_hash').notNull(),
  passwordHash: text('password_hash').notNull(),
  
  // Profile
  nickname: text('nickname').notNull(),
  avatarUrl: text('avatar_url'),
  preferences: text('preferences', { mode: 'json' }).notNull().default('{}'),
  
  // Compliance
  dataRetentionDays: integer('data_retention_days').default(90),
  lastExportAt: integer('last_export_at', { mode: 'timestamp' }),
  deletionRequestedAt: integer('deletion_requested_at', { mode: 'timestamp' }),
  
  // Timestamps
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  lastActiveAt: integer('last_active_at', { mode: 'timestamp' }),
}, (table) => ({
  tenantIdx: index('idx_users_tenant_id').on(table.tenantId),
  emailHashIdx: uniqueIndex('idx_users_email_hash')
    .on(table.tenantId, table.emailHash),
  deletionIdx: index('idx_users_deletion_requested_at')
    .on(table.deletionRequestedAt),
}));

// ============================================================================
// 3. AdminUser (Administrators with RBAC)
// ============================================================================

export const adminUsers = sqliteTable('admin_users', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'restrict' }),
  
  // Authentication
  email: text('email').notNull(),
  emailHash: text('email_hash').notNull(),
  passwordHash: text('password_hash').notNull(),
  
  // Profile
  name: text('name').notNull(),
  role: text('role', { enum: ['super', 'admin', 'moderator', 'viewer'] })
    .notNull()
    .default('viewer'),
  permissions: text('permissions', { mode: 'json' }).notNull().default('{}'),
  
  // Security
  lastLoginAt: integer('last_login_at', { mode: 'timestamp' }),
  failedLoginCount: integer('failed_login_count').notNull().default(0),
  lockedUntil: integer('locked_until', { mode: 'timestamp' }),
  mfaEnabled: integer('mfa_enabled', { mode: 'boolean' }).notNull().default(false),
  
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (table) => ({
  tenantIdx: index('idx_admin_users_tenant_id').on(table.tenantId),
  emailHashIdx: uniqueIndex('idx_admin_users_email_hash')
    .on(table.tenantId, table.emailHash),
  roleIdx: index('idx_admin_users_role').on(table.role),
}));

// ============================================================================
// 4. Character (Virtual Characters)
// ============================================================================

export const characters = sqliteTable('characters', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  
  // Identity
  name: text('name').notNull(),
  avatarUrl: text('avatar_url'),
  description: text('description').notNull().default(''),
  
  // Persona and config
  persona: text('persona', { mode: 'json' }).notNull().default('{}'),
  emotionConfig: text('emotion_config', { mode: 'json' }).notNull().default('{}'),
  
  // Active prompt reference
  activePromptVersionId: text('active_prompt_version_id'),
  
  // Status
  status: text('status', { enum: ['draft', 'active', 'archived'] })
    .notNull()
    .default('draft'),
  
  // Governance
  createdBy: text('created_by')
    .notNull()
    .references(() => adminUsers.id, { onDelete: 'restrict' }),
  updatedBy: text('updated_by')
    .notNull()
    .references(() => adminUsers.id, { onDelete: 'restrict' }),
  
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  archivedAt: integer('archived_at', { mode: 'timestamp' }),
}, (table) => ({
  tenantIdx: index('idx_characters_tenant_id').on(table.tenantId),
  statusIdx: index('idx_characters_status').on(table.status),
  activePromptIdx: index('idx_characters_active_prompt_version_id')
    .on(table.activePromptVersionId),
  tenantStatusIdx: index('idx_characters_tenant_status')
    .on(table.tenantId, table.status),
}));

// ============================================================================
// 5. PromptVersion (Versioned Prompts)
// ============================================================================

export const promptVersions = sqliteTable('prompt_versions', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  characterId: text('character_id')
    .notNull()
    .references(() => characters.id, { onDelete: 'restrict' }),
  
  // Versioning
  version: integer('version').notNull(),
  parentVersionId: text('parent_version_id'),
  // Note: Foreign key to promptVersions (self) is defined via relations() to avoid circular reference
  
  // Content blocks
  systemPrompt: text('system_prompt').notNull().default(''),
  contextTemplate: text('context_template').notNull().default(''),
  memoryTemplate: text('memory_template').notNull().default(''),
  emotionTemplate: text('emotion_template').notNull().default(''),
  taskInstructions: text('task_instructions').notNull().default(''),
  
  // Constraints
  maxTokens: integer('max_tokens').notNull().default(2048),
  temperature: real('temperature').notNull().default(0.7),
  
  // Governance
  createdBy: text('created_by')
    .notNull()
    .references(() => adminUsers.id, { onDelete: 'restrict' }),
  changeSummary: text('change_summary').notNull().default(''),
  
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (table) => ({
  tenantIdx: index('idx_prompt_versions_tenant_id').on(table.tenantId),
  characterIdx: index('idx_prompt_versions_character_id').on(table.characterId),
  characterVersionIdx: uniqueIndex('idx_prompt_versions_character_version')
    .on(table.characterId, table.version),
  parentIdx: index('idx_prompt_versions_parent_version_id')
    .on(table.parentVersionId),
}));

// ============================================================================
// 6. Conversation (Chat Sessions)
// ============================================================================

export const conversations = sqliteTable('conversations', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  
  // Participants
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  characterId: text('character_id')
    .notNull()
    .references(() => characters.id, { onDelete: 'restrict' }),
  
  // State
  title: text('title'),
  status: text('status', { enum: ['active', 'archived', 'deleted'] })
    .notNull()
    .default('active'),
  messageCount: integer('message_count').notNull().default(0),
  
  // Context
  contextSnapshot: text('context_snapshot', { mode: 'json' }).notNull().default('{}'),
  
  // Retention
  retentionUntil: integer('retention_until', { mode: 'timestamp' }),
  
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  lastMessageAt: integer('last_message_at', { mode: 'timestamp' }),
}, (table) => ({
  tenantIdx: index('idx_conversations_tenant_id').on(table.tenantId),
  userIdx: index('idx_conversations_user_id').on(table.userId),
  characterIdx: index('idx_conversations_character_id').on(table.characterId),
  tenantUserIdx: index('idx_conversations_tenant_user')
    .on(table.tenantId, table.userId),
  tenantCharacterIdx: index('idx_conversations_tenant_character')
    .on(table.tenantId, table.characterId),
  lastMessageIdx: index('idx_conversations_last_message_at')
    .on(table.lastMessageAt),
  retentionIdx: index('idx_conversations_retention_until')
    .on(table.retentionUntil),
}));

// ============================================================================
// 7. Message (Chat Messages)
// ============================================================================

export const messages = sqliteTable('messages', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  conversationId: text('conversation_id')
    .notNull()
    .references(() => conversations.id, { onDelete: 'cascade' }),
  
  // Content
  role: text('role', { enum: ['user', 'assistant', 'system'] })
    .notNull(),
  content: text('content').notNull(),
  contentType: text('content_type', { enum: ['text', 'image', 'action'] })
    .notNull()
    .default('text'),
  
  // Metadata
  metadata: text('metadata', { mode: 'json' }).notNull().default('{}'),
  
  // References for assistant messages
  promptVersionId: text('prompt_version_id')
    .references(() => promptVersions.id, { onDelete: 'set null' }),
  emotionSnapshotId: text('emotion_snapshot_id'),
  // Note: Foreign key to emotionSnapshots is defined via relations() to avoid circular reference
  
  // Ordering
  sequence: integer('sequence').notNull(),
  
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (table) => ({
  tenantIdx: index('idx_messages_tenant_id').on(table.tenantId),
  conversationIdx: index('idx_messages_conversation_id').on(table.conversationId),
  conversationSequenceIdx: uniqueIndex('idx_messages_conversation_sequence')
    .on(table.conversationId, table.sequence),
  createdAtIdx: index('idx_messages_created_at').on(table.createdAt),
  roleIdx: index('idx_messages_role').on(table.role),
}));

// ============================================================================
// 8. MemoryEvent (Append-Only Memory)
// ============================================================================

export const memoryEvents = sqliteTable('memory_events', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  
  // Scope
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  characterId: text('character_id')
    .notNull()
    .references(() => characters.id, { onDelete: 'cascade' }),
  
  // Classification
  type: text('type', { enum: ['message', 'behavior', 'derived', 'explicit'] })
    .notNull(),
  category: text('category').notNull().default('general'),
  
  // Content
  content: text('content').notNull(),
  contentEmbedding: blob('content_embedding'), // Vector embedding
  
  // Importance and decay
  importance: real('importance').notNull(),
  weight: real('weight').notNull(),
  decayRate: real('decay_rate').notNull().default(0.95),
  
  // Source tracking
  sourceMessageId: text('source_message_id')
    .references(() => messages.id, { onDelete: 'set null' }),
  sourceEventIds: text('source_event_ids', { mode: 'json' })
    .notNull()
    .default('[]'),
  
  // Temporal
  effectiveDate: integer('effective_date', { mode: 'timestamp' }).notNull(),
  expirationDate: integer('expiration_date', { mode: 'timestamp' }),
  
  // Immutable
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (table) => ({
  // Core indexes
  tenantIdx: index('idx_memory_events_tenant_id').on(table.tenantId),
  userIdx: index('idx_memory_events_user_id').on(table.userId),
  characterIdx: index('idx_memory_events_character_id').on(table.characterId),
  
  // Composite scope index (critical for retrieval)
  tenantUserCharacterIdx: index('idx_memory_events_tenant_user_character')
    .on(table.tenantId, table.userId, table.characterId),
  
  // Query indexes
  typeIdx: index('idx_memory_events_type').on(table.type),
  categoryIdx: index('idx_memory_events_category').on(table.category),
  weightIdx: index('idx_memory_events_weight').on(table.weight),
  effectiveDateIdx: index('idx_memory_events_effective_date').on(table.effectiveDate),
  expirationDateIdx: index('idx_memory_events_expiration_date').on(table.expirationDate),
  sourceMessageIdx: index('idx_memory_events_source_message_id').on(table.sourceMessageId),
}));

// ============================================================================
// 9. MemorySummary (Compacted Memories)
// ============================================================================

export const memorySummaries = sqliteTable('memory_summaries', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  
  // Scope
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  characterId: text('character_id')
    .notNull()
    .references(() => characters.id, { onDelete: 'cascade' }),
  
  // Content
  summaryType: text('summary_type', { 
    enum: ['daily', 'weekly', 'monthly', 'topic'] 
  }).notNull(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  
  // Source tracking
  coveredEventIds: text('covered_event_ids', { mode: 'json' })
    .notNull()
    .default('[]'),
  eventCount: integer('event_count').notNull().default(0),
  
  // Temporal coverage
  periodStart: integer('period_start', { mode: 'timestamp' }).notNull(),
  periodEnd: integer('period_end', { mode: 'timestamp' }).notNull(),
  
  // Validity
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  replacedById: text('replaced_by_id'),
  // Note: Foreign key to memorySummaries (self) is defined via relations() to avoid circular reference
  
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (table) => ({
  tenantIdx: index('idx_memory_summaries_tenant_id').on(table.tenantId),
  userIdx: index('idx_memory_summaries_user_id').on(table.userId),
  characterIdx: index('idx_memory_summaries_character_id').on(table.characterId),
  tenantUserCharacterIdx: index('idx_memory_summaries_tenant_user_character')
    .on(table.tenantId, table.userId, table.characterId),
  summaryTypeIdx: index('idx_memory_summaries_summary_type').on(table.summaryType),
  periodStartIdx: index('idx_memory_summaries_period_start').on(table.periodStart),
  periodEndIdx: index('idx_memory_summaries_period_end').on(table.periodEnd),
  isActiveIdx: index('idx_memory_summaries_is_active').on(table.isActive),
}));

// ============================================================================
// 10. TagDefinition (Tag Library)
// ============================================================================

export const tagDefinitions = sqliteTable('tag_definitions', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'restrict' }),
  
  // Identification
  key: text('key').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  
  // Type configuration
  tagType: text('tag_type', { 
    enum: ['string', 'number', 'boolean', 'enum', 'range'] 
  }).notNull(),
  allowedValues: text('allowed_values', { mode: 'json' }),
  minValue: real('min_value'),
  maxValue: real('max_value'),
  
  // Default value
  defaultValue: text('default_value'),
  
  // Behavior
  isDynamic: integer('is_dynamic', { mode: 'boolean' })
    .notNull()
    .default(true),
  isVisibleToUser: integer('is_visible_to_user', { mode: 'boolean' })
    .notNull()
    .default(true),
  affectsPrompt: integer('affects_prompt', { mode: 'boolean' })
    .notNull()
    .default(true),
  
  // Lifecycle
  status: text('status', { enum: ['active', 'deprecated'] })
    .notNull()
    .default('active'),
  
  createdBy: text('created_by')
    .notNull()
    .references(() => adminUsers.id, { onDelete: 'restrict' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  deprecatedAt: integer('deprecated_at', { mode: 'timestamp' }),
  deprecatedBy: text('deprecated_by')
    .references(() => adminUsers.id, { onDelete: 'set null' }),
}, (table) => ({
  tenantIdx: index('idx_tag_definitions_tenant_id').on(table.tenantId),
  keyIdx: uniqueIndex('idx_tag_definitions_key')
    .on(table.tenantId, table.key),
  statusIdx: index('idx_tag_definitions_status').on(table.status),
  tagTypeIdx: index('idx_tag_definitions_tag_type').on(table.tagType),
}));

// ============================================================================
// 11. ActiveTagState (User-Character Tag State)
// ============================================================================

export const activeTagStates = sqliteTable('active_tag_states', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  
  // Scope
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  characterId: text('character_id')
    .notNull()
    .references(() => characters.id, { onDelete: 'cascade' }),
  tagDefinitionId: text('tag_definition_id')
    .notNull()
    .references(() => tagDefinitions.id, { onDelete: 'cascade' }),
  
  // Current value (stored as string, parsed based on tag type)
  value: text('value').notNull(),
  
  // Change tracking
  previousValue: text('previous_value'),
  changedAt: integer('changed_at', { mode: 'timestamp' }).notNull(),
  changeReason: text('change_reason'),
  
  // Source
  sourceMessageId: text('source_message_id')
    .references(() => messages.id, { onDelete: 'set null' }),
  sourceConversationId: text('source_conversation_id')
    .references(() => conversations.id, { onDelete: 'set null' }),
  
  // Versioning
  version: integer('version').notNull().default(1),
  
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (table) => ({
  tenantIdx: index('idx_active_tag_states_tenant_id').on(table.tenantId),
  userIdx: index('idx_active_tag_states_user_id').on(table.userId),
  characterIdx: index('idx_active_tag_states_character_id').on(table.characterId),
  tagDefIdx: index('idx_active_tag_states_tag_definition_id').on(table.tagDefinitionId),
  userCharacterTagIdx: uniqueIndex('idx_active_tag_states_user_character_tag')
    .on(table.userId, table.characterId, table.tagDefinitionId),
  changedAtIdx: index('idx_active_tag_states_changed_at').on(table.changedAt),
}));

// ============================================================================
// 12. EmotionSnapshot (Emotion State History)
// ============================================================================

export const emotionSnapshots = sqliteTable('emotion_snapshots', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  
  // Scope
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  characterId: text('character_id')
    .notNull()
    .references(() => characters.id, { onDelete: 'cascade' }),
  
  // Emotion dimensions (0.0 - 1.0, except valence: -1.0 to 1.0)
  trust: real('trust').notNull(),
  affection: real('affection').notNull(),
  valence: real('valence').notNull(),
  arousal: real('arousal').notNull(),
  intensity: real('intensity').notNull(),
  
  // Relationship stage
  relationshipStage: text('relationship_stage', {
    enum: ['stranger', 'acquaintance', 'friend', 'close', 'intimate']
  }).notNull(),
  
  // Transition metadata
  triggerType: text('trigger_type', {
    enum: ['user_input', 'time_decay', 'memory_recall', 'strategy_rule']
  }).notNull(),
  triggerMessageId: text('trigger_message_id'),
  // Note: Foreign key to messages is defined via relations() to avoid circular reference
  
  // Computed metrics
  stabilityScore: real('stability_score').notNull(),
  transitionVelocity: real('transition_velocity').notNull(),
  
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (table) => ({
  tenantIdx: index('idx_emotion_snapshots_tenant_id').on(table.tenantId),
  userIdx: index('idx_emotion_snapshots_user_id').on(table.userId),
  characterIdx: index('idx_emotion_snapshots_character_id').on(table.characterId),
  tenantUserCharacterIdx: index('idx_emotion_snapshots_tenant_user_character')
    .on(table.tenantId, table.userId, table.characterId),
  relationshipStageIdx: index('idx_emotion_snapshots_relationship_stage')
    .on(table.relationshipStage),
  createdAtIdx: index('idx_emotion_snapshots_created_at').on(table.createdAt),
}));

// ============================================================================
// 13. AuditLog (Immutable Audit Trail)
// ============================================================================

export const auditLogs = sqliteTable('audit_logs', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  
  // Actor
  actorType: text('actor_type', { enum: ['admin', 'user', 'system'] })
    .notNull(),
  actorId: text('actor_id').notNull(),
  actorRole: text('actor_role'),
  
  // Action
  action: text('action').notNull(),
  actionCategory: text('action_category', {
    enum: ['governance', 'privacy', 'auth', 'chat', 'system']
  }).notNull(),
  
  // Target
  targetType: text('target_type').notNull(),
  targetId: text('target_id').notNull(),
  
  // Details
  beforeState: text('before_state', { mode: 'json' }),
  afterState: text('after_state', { mode: 'json' }),
  changeSummary: text('change_summary').notNull(),
  
  // Context
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  requestId: text('request_id'),
  
  // Immutable
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (table) => ({
  tenantIdx: index('idx_audit_logs_tenant_id').on(table.tenantId),
  actorIdx: index('idx_audit_logs_actor_id').on(table.actorId),
  actionIdx: index('idx_audit_logs_action').on(table.action),
  actionCategoryIdx: index('idx_audit_logs_action_category').on(table.actionCategory),
  targetIdx: index('idx_audit_logs_target_type_target_id')
    .on(table.targetType, table.targetId),
  createdAtIdx: index('idx_audit_logs_created_at').on(table.createdAt),
  tenantCreatedIdx: index('idx_audit_logs_tenant_created')
    .on(table.tenantId, table.createdAt),
}));

// ============================================================================
// 14. PrivacyJob (Export/Delete Job Tracking)
// ============================================================================

export const privacyJobs = sqliteTable('privacy_jobs', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  
  // Job identification
  jobType: text('job_type', { enum: ['export', 'deletion'] }).notNull(),
  jobStatus: text('job_status', {
    enum: ['pending', 'processing', 'completed', 'failed', 'cancelled']
  }).notNull().default('pending'),
  
  // Subject
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  requestedBy: text('requested_by').notNull(),
  
  // Scope
  scope: text('scope', { mode: 'json' }).notNull().default('{}'),
  filters: text('filters', { mode: 'json' }).notNull().default('{}'),
  
  // Processing
  startedAt: integer('started_at', { mode: 'timestamp' }),
  completedAt: integer('completed_at', { mode: 'timestamp' }),
  expiresAt: integer('expires_at', { mode: 'timestamp' }),
  
  // Results
  resultUrl: text('result_url'),
  resultSizeBytes: integer('result_size_bytes'),
  resultChecksum: text('result_checksum'),
  
  // Error handling
  errorMessage: text('error_message'),
  retryCount: integer('retry_count').notNull().default(0),
  lastErrorAt: integer('last_error_at', { mode: 'timestamp' }),
  
  // Idempotency
  idempotencyKey: text('idempotency_key').notNull(),
  
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (table) => ({
  tenantIdx: index('idx_privacy_jobs_tenant_id').on(table.tenantId),
  userIdx: index('idx_privacy_jobs_user_id').on(table.userId),
  jobTypeIdx: index('idx_privacy_jobs_job_type').on(table.jobType),
  jobStatusIdx: index('idx_privacy_jobs_job_status').on(table.jobStatus),
  idempotencyIdx: uniqueIndex('idx_privacy_jobs_idempotency_key')
    .on(table.tenantId, table.idempotencyKey),
  expiresAtIdx: index('idx_privacy_jobs_expires_at').on(table.expiresAt),
  createdAtIdx: index('idx_privacy_jobs_created_at').on(table.createdAt),
}));

// ============================================================================
// Type Exports (for TypeScript inference)
// ============================================================================

export type Tenant = typeof tenants.$inferSelect;
export type NewTenant = typeof tenants.$inferInsert;

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type AdminUser = typeof adminUsers.$inferSelect;
export type NewAdminUser = typeof adminUsers.$inferInsert;

export type Character = typeof characters.$inferSelect;
export type NewCharacter = typeof characters.$inferInsert;

export type PromptVersion = typeof promptVersions.$inferSelect;
export type NewPromptVersion = typeof promptVersions.$inferInsert;

export type Conversation = typeof conversations.$inferSelect;
export type NewConversation = typeof conversations.$inferInsert;

export type Message = typeof messages.$inferSelect;
export type NewMessage = typeof messages.$inferInsert;

export type MemoryEvent = typeof memoryEvents.$inferSelect;
export type NewMemoryEvent = typeof memoryEvents.$inferInsert;

export type MemorySummary = typeof memorySummaries.$inferSelect;
export type NewMemorySummary = typeof memorySummaries.$inferInsert;

export type TagDefinition = typeof tagDefinitions.$inferSelect;
export type NewTagDefinition = typeof tagDefinitions.$inferInsert;

export type ActiveTagState = typeof activeTagStates.$inferSelect;
export type NewActiveTagState = typeof activeTagStates.$inferInsert;

export type EmotionSnapshot = typeof emotionSnapshots.$inferSelect;
export type NewEmotionSnapshot = typeof emotionSnapshots.$inferInsert;

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;

export type PrivacyJob = typeof privacyJobs.$inferSelect;
export type NewPrivacyJob = typeof privacyJobs.$inferInsert;

// ============================================================================
// Relations (for circular references)
// ============================================================================

/**
 * Define relations separately to avoid circular reference issues
 */

// Relations for messages <-> emotionSnapshots circular reference
export const messagesRelations = relations(messages, ({ one }) => ({
  emotionSnapshot: one(emotionSnapshots, {
    fields: [messages.emotionSnapshotId],
    references: [emotionSnapshots.id],
  }),
}));

export const emotionSnapshotsRelations = relations(emotionSnapshots, ({ one }) => ({
  triggerMessage: one(messages, {
    fields: [emotionSnapshots.triggerMessageId],
    references: [messages.id],
  }),
}));

// Relations for self-referencing tables
export const promptVersionsRelations = relations(promptVersions, ({ one }) => ({
  parentVersion: one(promptVersions, {
    fields: [promptVersions.parentVersionId],
    references: [promptVersions.id],
  }),
}));

export const memorySummariesRelations = relations(memorySummaries, ({ one }) => ({
  replacedBy: one(memorySummaries, {
    fields: [memorySummaries.replacedById],
    references: [memorySummaries.id],
  }),
}));
