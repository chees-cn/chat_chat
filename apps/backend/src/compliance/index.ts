/**
 * Compliance Module - Main Export
 * 
 * Compliance, retention, and privacy utilities:
 * - PII redaction
 * - Data retention policies
 * - Legal holds
 */

// Types
export {
  PII_FIELDS,
  ALL_PII_FIELDS,
  type PIICategory,
  type PIIField,
  // Re-exported from audit/types.ts (canonical source)
  type LegalHold,
  type LegalHoldType,
  type RetentionPolicy,
  type RetentionEnforcementResult,
  type RedactionStrategy,
  type RedactionRule,
  type RedactionConfig,
} from './types.js';

// Redaction
export {
  redactPII,
  redactFields,
  redactForLogging,
  redactForError,
  redactForAudit,
  containsPII,
  maskEmail,
  maskPhone,
  maskIPAddress,
  redactRequest,
  safeErrorMessage,
} from './redaction.js';

// Retention
export {
  RetentionService,
  InMemoryRetentionStorage,
  initializeRetentionService,
  getRetentionService,
  validateRetentionPolicy,
  mergeWithDefaults,
  type RetentionStorage,
} from './retention.js';
