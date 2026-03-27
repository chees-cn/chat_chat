/**
 * Compliance Types
 * 
 * Type definitions for PII redaction, retention policies, and legal holds.
 * 
 * Note: LegalHold, RetentionPolicy, and Redaction types are re-exported from
 * audit/types.ts to ensure consistency across the codebase.
 */

// Re-export shared types from audit (canonical source)
export type {
  LegalHold,
  LegalHoldType,
  RetentionPolicy,
  RetentionEnforcementResult,
  RedactionStrategy,
  RedactionRule,
  RedactionConfig,
} from '../audit/types.js';

// ============================================================================
// PII Field Definitions (Compliance-Specific)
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

/**
 * PII field categories for redaction and compliance
 * Organized by category for maintainability
 */
export const PII_FIELDS = {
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
    'token',
    'authToken',
    'auth_token',
  ],
  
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
  
  LOCATION: [
    'ipAddress',
    'ip_address',
    'ip',
    'gpsCoordinates',
    'gps_coordinates',
    'coordinates',
    'latitude',
    'longitude',
    'preciseLocation',
    'precise_location',
    'homeAddress',
    'home_address',
    'location',
  ],
  
  BIOMETRIC: [
    'fingerprint',
    'faceData',
    'face_data',
    'faceId',
    'voicePrint',
    'voice_print',
    'biometricData',
    'biometric_data',
    'retinaScan',
  ],
  
  HEALTH: [
    'medicalRecord',
    'medical_record',
    'medicalRecordNumber',
    'healthCondition',
    'health_condition',
    'diagnosis',
    'medication',
    'prescription',
    'healthId',
    'insuranceNumber',
  ],

  BEHAVIORAL: [
    'browsingHistory',
    'searchHistory',
    'clickStream',
    'preferences',
    'behavior',
  ],
};

/** All PII fields as a flat array */
export const ALL_PII_FIELDS: string[] = Object.values(PII_FIELDS).flat();
