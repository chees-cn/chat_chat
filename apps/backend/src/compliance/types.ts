/**
 * Compliance Types
 * 
 * Type definitions for PII redaction, retention policies, and legal holds.
 */

// ============================================================================
// PII Field Definitions
// ============================================================================

export type PIICategory = 
  | 'personal'      // Name, DOB, SSN
  | 'contact'       // Email, phone, address
  | 'financial'     // Credit cards, bank accounts
  | 'health'        // Medical info
  | 'biometric'     // Fingerprints, facial data
  | 'location'      // GPS, IP addresses
  | 'behavioral'    // Usage patterns, preferences
  | 'authentication'; // Passwords, tokens, keys

export interface PIIField {
  field: string;
  category: PIICategory;
  sensitivity: 1 | 2 | 3 | 4 | 5;  // 1=low, 5=critical
  patterns?: RegExp[];
  validators?: ((value: unknown) => boolean)[];
}

export const PII_FIELDS = {
  AUTH: ['password', 'token', 'secret', 'apiKey', 'apiSecret', 'privateKey', 'authToken', 'refreshToken'],
  CONTACT: ['email', 'phone', 'phoneNumber', 'mobile', 'address', 'street', 'city', 'zipCode', 'postalCode'],
  IDENTITY: ['ssn', 'socialSecurityNumber', 'passportNumber', 'driverLicense', 'nationalId', 'taxId'],
  FINANCIAL: ['creditCard', 'cardNumber', 'cvv', 'bankAccount', 'routingNumber', 'iban', 'swift'],
  LOCATION: ['ipAddress', 'ip', 'gps', 'coordinates', 'latitude', 'longitude', 'location'],
  BIOMETRIC: ['fingerprint', 'faceData', 'faceId', 'voicePrint', 'retinaScan', 'dna'],
  HEALTH: ['medicalRecord', 'diagnosis', 'prescription', 'healthId', 'insuranceNumber'],
  BEHAVIORAL: ['browsingHistory', 'searchHistory', 'clickStream', 'preferences'],
};

export const ALL_PII_FIELDS: string[] = Object.values(PII_FIELDS).flat();

// ============================================================================
// Redaction Types
// ============================================================================

export type RedactionStrategy = 
  | 'full'      // Replace with [REDACTED]
  | 'partial'   // Mask parts of the value
  | 'hash'      // One-way hash
  | 'none';     // No redaction

export interface RedactionRule {
  fieldPattern: RegExp;
  strategy: RedactionStrategy;
}

export interface RedactionConfig {
  defaultStrategy: RedactionStrategy;
  rules: RedactionRule[];
  allowedFields: string[];
  deep: boolean;
  maxDepth: number;
}

// ============================================================================
// Retention Policy Types
// ============================================================================

export interface RetentionPolicy {
  /** Default retention period in days */
  defaultRetentionDays: number;
  
  /** Maximum retention period in days */
  maximumRetentionDays: number;
  
  /** Minimum retention period (legal requirement) in days */
  minimumRetentionDays: number;
  
  /** Category-specific retention rules */
  categoryRules: Record<string, number>;
  
  /** Purge schedule (cron expression) */
  purgeSchedule: string;
  
  /** Whether to archive before purge */
  archiveBeforePurge: boolean;
  
  /** Archive retention period in days */
  archiveRetentionDays: number;
}

// ============================================================================
// Legal Hold Types
// ============================================================================

export type LegalHoldType = 
  | 'litigation'
  | 'investigation' 
  | 'regulatory'
  | 'audit'
  | 'custom';

export type LegalHoldScope = 
  | 'user'
  | 'tenant'
  | 'resource'
  | 'global';

export interface LegalHold {
  /** Unique identifier */
  id: string;
  
  /** Tenant ID (null for global holds) */
  tenantId: string | null;
  
  /** Type of legal hold */
  type: LegalHoldType;
  
  /** Description of the hold */
  description: string;
  
  /** Scope of the hold */
  scope: LegalHoldScope;
  
  /** Target resource IDs (if scope is resource) */
  resourceIds?: string[];
  
  /** Target user IDs (if scope is user) */
  userIds?: string[];
  
  /** Who issued the hold */
  issuedBy: string;
  
  /** When the hold was issued */
  issuedAt: Date;
  
  /** When the hold expires (null for indefinite) */
  expiresAt: Date | null;
  
  /** Whether the hold is currently active */
  active: boolean;
  
  /** External reference (case number, etc.) */
  externalReference?: string;
  
  /** Metadata about the hold */
  metadata?: Record<string, unknown>;
}
