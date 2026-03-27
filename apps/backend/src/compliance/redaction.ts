/**
 * PII Redaction Utilities
 * 
 * Provides comprehensive redaction of Personally Identifiable Information (PII)
 * from logs, error messages, and API responses.
 */

import { ALL_PII_FIELDS, PII_FIELDS, RedactionConfig, RedactionStrategy } from './types.js';

// ============================================================================
// Default Configuration
// ============================================================================

const DEFAULT_REDACTION_CONFIG: RedactionConfig = {
  defaultStrategy: 'full',
  rules: [
    { fieldPattern: /^password/i, strategy: 'full' },
    { fieldPattern: /^token/i, strategy: 'full' },
    { fieldPattern: /^secret/i, strategy: 'full' },
    { fieldPattern: /^apiKey/i, strategy: 'full' },
    { fieldPattern: /^privateKey/i, strategy: 'full' },
    { fieldPattern: /^ssn$/i, strategy: 'full' },
    { fieldPattern: /^socialSecurity/i, strategy: 'full' },
    { fieldPattern: /^creditCard/i, strategy: 'full' },
    { fieldPattern: /^cardNumber/i, strategy: 'full' },
    { fieldPattern: /^cvv/i, strategy: 'full' },
    { fieldPattern: /^email/i, strategy: 'partial' },
    { fieldPattern: /^phone/i, strategy: 'partial' },
    { fieldPattern: /^ipAddress$/i, strategy: 'partial' },
    { fieldPattern: /^ip_address$/i, strategy: 'partial' },
    { fieldPattern: /^gps/i, strategy: 'hash' },
    { fieldPattern: /^coordinates/i, strategy: 'hash' },
    { fieldPattern: /^fingerprint/i, strategy: 'full' },
    { fieldPattern: /^faceData/i, strategy: 'full' },
    { fieldPattern: /^voicePrint/i, strategy: 'full' },
  ],
  allowedFields: ['id', 'type', 'status', 'createdAt', 'updatedAt', 'timestamp'],
  deep: true,
  maxDepth: 10,
};

// ============================================================================
// Redaction Functions
// ============================================================================

/**
 * Full redaction - replace with [REDACTED]
 */
function redactFull(_value: unknown): string {
  return '[REDACTED]';
}

/**
 * Partial redaction - mask parts of the value
 */
function redactPartial(value: unknown): string {
  if (typeof value !== 'string') {
    return '[REDACTED]';
  }

  // Email redaction: u***@example.com
  if (value.includes('@')) {
    const [local, domain] = value.split('@');
    if (local.length <= 2) {
      return `*${local.slice(-1)}@${domain}`;
    }
    return `${local[0]}${'*'.repeat(local.length - 2)}${local.slice(-1)}@${domain}`;
  }

  // Phone redaction: ***-***-1234
  const digits = value.replace(/\D/g, '');
  if (digits.length >= 7) {
    return `***-***-${digits.slice(-4)}`;
  }

  // IP address redaction: 192.***.***.1
  if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(value)) {
    const parts = value.split('.');
    return `${parts[0]}.***.***.${parts[3]}`;
  }

  // General: show first and last character only
  if (value.length <= 4) {
    return '*'.repeat(value.length);
  }
  return `${value[0]}${'*'.repeat(value.length - 2)}${value.slice(-1)}`;
}

/**
 * Hash redaction - replace with hash (for correlation without exposing value)
 */
function redactHash(value: unknown): string {
  if (typeof value !== 'string') {
    return '[HASHED]';
  }
  // Simple hash for redaction purposes (not cryptographic security)
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    const char = value.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return `[HASH:${Math.abs(hash).toString(16).toUpperCase().padStart(8, '0')}]`;
}

/**
 * Apply redaction strategy to a value
 */
function applyRedaction(value: unknown, strategy: RedactionStrategy): unknown {
  switch (strategy) {
    case 'full':
      return redactFull(value);
    case 'partial':
      return redactPartial(value);
    case 'hash':
      return redactHash(value);
    case 'none':
    default:
      return value;
  }
}

/**
 * Check if a field name matches a pattern
 */
function fieldMatches(fieldName: string, pattern: string | RegExp): boolean {
  if (typeof pattern === 'string') {
    // Case-insensitive string match
    return fieldName.toLowerCase() === pattern.toLowerCase();
  }
  return pattern.test(fieldName);
}

/**
 * Determine redaction strategy for a field
 */
function getRedactionStrategy(
  fieldName: string,
  config: RedactionConfig
): RedactionStrategy {
  // Check if field is explicitly allowed
  if (config.allowedFields.includes(fieldName)) {
    return 'none';
  }

  // Check against PII field list
  const isPII = ALL_PII_FIELDS.some(pii => 
    fieldName.toLowerCase() === pii.toLowerCase() ||
    fieldName.toLowerCase().includes(pii.toLowerCase())
  );
  
  if (isPII) {
    return config.defaultStrategy;
  }

  // Check custom rules
  for (const rule of config.rules) {
    if (fieldMatches(fieldName, rule.fieldPattern)) {
      return rule.strategy;
    }
  }

  return config.defaultStrategy;
}

// ============================================================================
// Main Redaction Function
// ============================================================================

/**
 * Recursively redact PII from an object
 * 
 * @param obj - Object to redact
 * @param config - Redaction configuration (optional)
 * @param depth - Current recursion depth (internal)
 * @returns Redacted object
 */
export function redactPII<T>(
  obj: T,
  config: Partial<RedactionConfig> = {},
  depth = 0
): T {
  const fullConfig: RedactionConfig = {
    ...DEFAULT_REDACTION_CONFIG,
    ...config,
    rules: [...(config.rules || []), ...DEFAULT_REDACTION_CONFIG.rules],
    allowedFields: [...(config.allowedFields || []), ...DEFAULT_REDACTION_CONFIG.allowedFields],
  };

  // Check depth limit
  if (depth >= fullConfig.maxDepth) {
    return '[MAX_DEPTH_REACHED]' as unknown as T;
  }

  // Handle null/undefined
  if (obj === null || obj === undefined) {
    return obj;
  }

  // Handle primitive types
  if (typeof obj !== 'object') {
    return obj;
  }

  // Handle Date
  if (obj instanceof Date) {
    return obj;
  }

  // Handle Array
  if (Array.isArray(obj)) {
    if (!fullConfig.deep) {
      return obj;
    }
    return obj.map(item => redactPII(item, config, depth + 1)) as unknown as T;
  }

  // Handle Object
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    const strategy = getRedactionStrategy(key, fullConfig);
    
    if (strategy === 'none') {
      // No redaction, but still recurse if it's an object
      result[key] = fullConfig.deep && typeof value === 'object' && value !== null
        ? redactPII(value, config, depth + 1)
        : value;
    } else {
      // Apply redaction
      if (value !== null && typeof value === 'object' && fullConfig.deep) {
        // Recurse into objects even when redacting parent
        result[key] = applyRedaction(redactPII(value, config, depth + 1), strategy);
      } else {
        result[key] = applyRedaction(value, strategy);
      }
    }
  }

  return result as T;
}

/**
 * Redact specific fields from an object
 * 
 * @param obj - Object to redact
 * @param fields - Field names to redact
 * @param strategy - Redaction strategy
 * @returns Redacted object
 */
export function redactFields<T>(
  obj: T,
  fields: string[],
  strategy: RedactionStrategy = 'full'
): T {
  const config: RedactionConfig = {
    defaultStrategy: 'none',
    rules: fields.map(field => ({ fieldPattern: field, strategy })),
    allowedFields: [],
    deep: true,
    maxDepth: 10,
  };
  return redactPII(obj, config);
}

/**
 * Create a safe version of an object for logging
 * 
 * @param obj - Object to prepare for logging
 * @returns Safe object with PII redacted
 */
export function redactForLogging<T>(obj: T): T {
  return redactPII(obj, {
    defaultStrategy: 'full',
    rules: [
      { fieldPattern: /^id$/, strategy: 'none' },
      { fieldPattern: /^userId$/, strategy: 'none' },
      { fieldPattern: /^tenantId$/, strategy: 'none' },
      { fieldPattern: /^timestamp$/, strategy: 'none' },
      { fieldPattern: /^createdAt$/, strategy: 'none' },
      { fieldPattern: /^updatedAt$/, strategy: 'none' },
    ],
  });
}

/**
 * Create a safe version of an object for error messages
 * 
 * @param obj - Object to prepare for error messages
 * @returns Safe object with all sensitive data redacted
 */
export function redactForError<T>(obj: T): T {
  return redactPII(obj, {
    defaultStrategy: 'full',
    rules: [],
    allowedFields: ['type', 'code', 'status', 'message'],
    deep: true,
    maxDepth: 5,
  });
}

/**
 * Create a safe version for audit logs
 * 
 * @param obj - Object to prepare for audit logs
 * @returns Safe object with PII partially redacted
 */
export function redactForAudit<T>(obj: T): T {
  return redactPII(obj, {
    defaultStrategy: 'partial',
    rules: [
      { fieldPattern: /^password/i, strategy: 'full' },
      { fieldPattern: /^token/i, strategy: 'full' },
      { fieldPattern: /^secret/i, strategy: 'full' },
      { fieldPattern: /^content$/i, strategy: 'partial' },
    ],
    allowedFields: [
      'id', 'type', 'status', 'createdAt', 'updatedAt', 'timestamp',
      'userId', 'tenantId', 'actorId', 'resourceId', 'resourceType',
      'action', 'actorType',
    ],
  });
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Check if an object contains PII
 * 
 * @param obj - Object to check
 * @returns True if PII fields are detected
 */
export function containsPII(obj: unknown): boolean {
  if (obj === null || obj === undefined) {
    return false;
  }

  if (typeof obj !== 'object') {
    return false;
  }

  if (Array.isArray(obj)) {
    return obj.some(item => containsPII(item));
  }

  for (const key of Object.keys(obj as Record<string, unknown>)) {
    const isPII = ALL_PII_FIELDS.some(pii => 
      key.toLowerCase() === pii.toLowerCase() ||
      key.toLowerCase().includes(pii.toLowerCase())
    );
    
    if (isPII) {
      return true;
    }

    // Recursively check nested objects
    const value = (obj as Record<string, unknown>)[key];
    if (typeof value === 'object' && value !== null && containsPII(value)) {
      return true;
    }
  }

  return false;
}

/**
 * Mask an email address
 * 
 * @param email - Email to mask
 * @returns Masked email
 */
export function maskEmail(email: string): string {
  if (!email || !email.includes('@')) {
    return '[REDACTED]';
  }
  const [local, domain] = email.split('@');
  if (local.length <= 2) {
    return `*${local.slice(-1)}@${domain}`;
  }
  return `${local[0]}${'*'.repeat(Math.min(local.length - 2, 5))}${local.slice(-1)}@${domain}`;
}

/**
 * Mask a phone number
 * 
 * @param phone - Phone number to mask
 * @returns Masked phone number
 */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) {
    return '[REDACTED]';
  }
  return `***-***-${digits.slice(-4)}`;
}

/**
 * Mask an IP address
 * 
 * @param ip - IP address to mask
 * @returns Masked IP address
 */
export function maskIPAddress(ip: string): string {
  if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(ip)) {
    const parts = ip.split('.');
    return `${parts[0]}.***.***.${parts[3]}`;
  }
  // IPv6
  if (ip.includes(':')) {
    return `[IPv6: ${ip.slice(0, 4)}...${ip.slice(-4)}]`;
  }
  return '[REDACTED]';
}

// ============================================================================
// Express/HTTP Specific Utilities
// ============================================================================

interface RequestLike {
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
  query?: unknown;
  params?: Record<string, string>;
  ip?: string;
  user?: Record<string, unknown>;
}

/**
 * Redact sensitive data from HTTP request for logging
 * 
 * @param req - Request object
 * @returns Safe request object
 */
export function redactRequest(req: RequestLike): Record<string, unknown> {
  const redacted: Record<string, unknown> = {};

  if (req.headers) {
    redacted.headers = redactFields(req.headers, [
      'authorization',
      'cookie',
      'x-api-key',
      'x-api-secret',
    ]);
  }

  if (req.body) {
    redacted.body = redactPII(req.body);
  }

  if (req.query) {
    redacted.query = redactPII(req.query);
  }

  if (req.params) {
    redacted.params = req.params;
  }

  if (req.ip) {
    redacted.ip = maskIPAddress(req.ip);
  }

  if (req.user) {
    redacted.user = redactFields(req.user, ['email', 'phone'], 'partial');
  }

  return redacted;
}

/**
 * Create a safe error message that never exposes PII
 * 
 * @param error - Error object or message
 * @returns Safe error message
 */
export function safeErrorMessage(error: unknown): string {
  if (typeof error === 'string') {
    // Check if the string might contain PII
    const piiPatterns = [
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/, // Email
      /\b\d{3}-\d{2}-\d{4}\b/, // SSN
      /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, // Credit card
    ];
    
    let sanitized = error;
    for (const pattern of piiPatterns) {
      sanitized = sanitized.replace(pattern, '[REDACTED]');
    }
    return sanitized;
  }

  if (error instanceof Error) {
    // Redact the error message
    const redactedMessage = safeErrorMessage(error.message);
    return `${error.name}: ${redactedMessage}`;
  }

  return '[Error details redacted]';
}

// ============================================================================
// Export
// ============================================================================

export default {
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
};
