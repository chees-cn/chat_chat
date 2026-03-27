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
  LegalHold,
  LegalHoldType,
  LegalHoldScope,
  type PIICategory,
  type PIIField,
  type RedactionStrategy,
  type RedactionConfig,
  type RedactionRule,
  type RetentionPolicy,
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
