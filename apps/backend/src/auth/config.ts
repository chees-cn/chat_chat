/**
 * Authentication Configuration
 * 
 * Central configuration for JWT tokens, expiry times, and security settings.
 */

// ============================================================================
// Token Configuration
// ============================================================================

/** Access token expiry time in seconds (15 minutes) */
export const ACCESS_TOKEN_EXPIRY_SECONDS = 15 * 60;

/** Access token expiry time in milliseconds */
export const ACCESS_TOKEN_EXPIRY_MS = ACCESS_TOKEN_EXPIRY_SECONDS * 1000;

/** Refresh token expiry time in seconds (7 days) */
export const REFRESH_TOKEN_EXPIRY_SECONDS = 7 * 24 * 60 * 60;

/** Refresh token expiry time in milliseconds */
export const REFRESH_TOKEN_EXPIRY_MS = REFRESH_TOKEN_EXPIRY_SECONDS * 1000;

// ============================================================================
// Rate Limiting Configuration
// ============================================================================

/** Maximum login attempts per IP per window */
export const RATE_LIMIT_MAX_ATTEMPTS = 5;

/** Rate limit window in milliseconds (15 minutes) */
export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

/** Block duration in milliseconds (1 hour) */
export const RATE_LIMIT_BLOCK_DURATION_MS = 60 * 60 * 1000;

// ============================================================================
// Security Configuration
// ============================================================================

/** JWT secret for signing tokens (must be set via env var in production) */
export const JWT_SECRET = (() => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET environment variable must be set in production');
    }
    // In development, use a temporary secret with a warning
    console.warn('[SECURITY] Using temporary development JWT secret. Set JWT_SECRET env var for proper security.');
    return 'dev-temp-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  }
  return secret;
})();

/** JWT issuer */
export const JWT_ISSUER = process.env.JWT_ISSUER || 'virtual-character-chat';

/** JWT audience */
export const JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'virtual-character-chat-api';

/** Cookie name for refresh token (if using cookies) */
export const REFRESH_TOKEN_COOKIE_NAME = 'refresh_token';

/** Access token header name */
export const ACCESS_TOKEN_HEADER = 'authorization';

/** Bearer token prefix */
export const BEARER_PREFIX = 'Bearer ';

// ============================================================================
// Token Rotation Configuration
// ============================================================================

/** Whether to rotate refresh tokens on each use */
export const ROTATE_REFRESH_TOKENS = true;

/** Grace period for old refresh tokens in milliseconds (5 minutes) */
export const REFRESH_TOKEN_GRACE_PERIOD_MS = 5 * 60 * 1000;

// ============================================================================
// Revocation Store Configuration
// ============================================================================

/** Cleanup interval for revoked tokens in milliseconds (1 hour) */
export const REVOCATION_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

/** Maximum age of revoked token entries to keep (14 days) */
export const REVOCATION_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

// ============================================================================
// CORS Configuration
// ============================================================================

/** Allowed origins for PWA */
export const PWA_ALLOWED_ORIGINS = [
  process.env.PWA_ORIGIN || 'https://chat.example.com',
  'http://localhost:3000',
  'http://localhost:5173',
];

/** Allowed origins for Admin */
export const ADMIN_ALLOWED_ORIGINS = [
  process.env.ADMIN_ORIGIN || 'https://admin.example.com',
  'http://localhost:3001',
  'http://localhost:5174',
];

/** Combined allowed origins */
export const ALLOWED_ORIGINS = [...PWA_ALLOWED_ORIGINS, ...ADMIN_ALLOWED_ORIGINS];

// ============================================================================
// Security Headers
// ============================================================================

/**
 * Security headers to be applied to all responses
 */
export const SECURITY_HEADERS = {
  /** Prevent MIME type sniffing */
  'X-Content-Type-Options': 'nosniff',
  
  /** Prevent clickjacking */
  'X-Frame-Options': 'DENY',
  
  /** Enable XSS filter */
  'X-XSS-Protection': '1; mode=block',
  
  /** Enforce HTTPS */
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  
  /** Content Security Policy */
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' wss: https:;",
  
  /** Referrer policy */
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  
  /** Permissions policy */
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
} as const;

// ============================================================================
// CSRF Configuration
// ============================================================================

/** CSRF token header name */
export const CSRF_HEADER_NAME = 'X-CSRF-Token';

/** CSRF cookie name */
export const CSRF_COOKIE_NAME = 'csrf_token';
