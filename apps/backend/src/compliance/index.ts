/**
 * Compliance Module - Main Export
 * 
 * Compliance, retention, and privacy utilities:
 * - PII redaction
 * - Data retention policies
 * - Legal holds
 */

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
  PII_FIELDS,
  ALL_PII_FIELDS,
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
