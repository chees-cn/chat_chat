/**
 * Authentication Types
 * 
 * Defines types for JWT tokens, user roles, and authentication contexts.
 */

// ============================================================================
// User Roles
// ============================================================================

/** Standard end user role */
export const USER_ROLE = 'user' as const;
export type UserRole = typeof USER_ROLE;

/** Admin role - can manage characters and view users */
export const ADMIN_ROLE = 'admin' as const;

/** Moderator role - can review content and moderate memories */
export const MODERATOR_ROLE = 'moderator' as const;

/** Super admin role - can delete data and access audit logs */
export const SUPER_ROLE = 'super' as const;

/** All admin roles */
export const ADMIN_ROLES = [ADMIN_ROLE, MODERATOR_ROLE, SUPER_ROLE] as const;
export type AdminRole = typeof ADMIN_ROLES[number];

/** All valid roles */
export const ALL_ROLES = [USER_ROLE, ...ADMIN_ROLES] as const;
export type Role = typeof ALL_ROLES[number];

// ============================================================================
// Token Types
// ============================================================================

/** Token types for JWT */
export const TOKEN_TYPE_ACCESS = 'access' as const;
export const TOKEN_TYPE_REFRESH = 'refresh' as const;

export type TokenType = typeof TOKEN_TYPE_ACCESS | typeof TOKEN_TYPE_REFRESH;

// ============================================================================
// JWT Payloads
// ============================================================================

/**
 * Base JWT payload structure
 */
export interface BaseJwtPayload {
  /** Subject - user ID */
  sub: string;
  
  /** Issued at timestamp (seconds) */
  iat: number;
  
  /** Expiration timestamp (seconds) */
  exp: number;
  
  /** JWT ID - unique token identifier for revocation */
  jti: string;
  
  /** Token issuer */
  iss?: string;
  
  /** Token audience */
  aud?: string;
}

/**
 * Access token payload (15 minute expiry)
 */
export interface AccessTokenPayload extends BaseJwtPayload {
  /** Token type */
  type: typeof TOKEN_TYPE_ACCESS;
  
  /** Tenant ID for multi-tenancy */
  tenantId: string;
  
  /** User role */
  role: Role;
}

/**
 * Refresh token payload (7 day expiry)
 */
export interface RefreshTokenPayload extends BaseJwtPayload {
  /** Token type */
  type: typeof TOKEN_TYPE_REFRESH;
}

/**
 * Combined token payload type
 */
export type TokenPayload = AccessTokenPayload | RefreshTokenPayload;

// ============================================================================
// Token Pair
// ============================================================================

/**
 * Token pair returned on login/refresh
 */
export interface TokenPair {
  /** Access token (JWT string) */
  accessToken: string;
  
  /** Refresh token (JWT string) */
  refreshToken: string;
  
  /** Access token expiry in seconds */
  accessTokenExpiresIn: number;
  
  /** Refresh token expiry in seconds */
  refreshTokenExpiresIn: number;
}

// ============================================================================
// Authentication Context
// ============================================================================

/**
 * Authenticated user context attached to requests
 */
export interface AuthContext {
  /** User ID */
  userId: string;
  
  /** Tenant ID */
  tenantId: string;
  
  /** User role */
  role: Role;
  
  /** JWT ID - used for token revocation */
  tokenId: string;
  
  /** Raw token for revocation purposes */
  token: string;
}

/**
 * Admin authentication context
 * Enforces that the user has an admin role
 */
export interface AdminAuthContext extends AuthContext {
  /** Must be an admin role */
  role: AdminRole;
}

// ============================================================================
// Request Types
// ============================================================================

/**
 * Login request body
 */
export interface LoginRequest {
  email: string;
  password: string;
}

/**
 * Admin login request body
 */
export interface AdminLoginRequest {
  username: string;
  password: string;
}

/**
 * Refresh token request body
 */
export interface RefreshTokenRequest {
  refreshToken: string;
}

/**
 * Logout request body (optional - can use Authorization header)
 */
export interface LogoutRequest {
  refreshToken?: string;
}

// ============================================================================
// Response Types
// ============================================================================

/**
 * Login response
 */
export interface LoginResponse {
  success: boolean;
  data: TokenPair & {
    user: {
      id: string;
      email: string;
      role: Role;
      tenantId: string;
    };
  };
}

/**
 * Refresh response
 */
export interface RefreshResponse {
  success: boolean;
  data: TokenPair;
}

/**
 * Logout response
 */
export interface LogoutResponse {
  success: boolean;
  message: string;
}

// ============================================================================
// Rate Limiting Types
// ============================================================================

/**
 * Rate limit entry for tracking login attempts
 */
export interface RateLimitEntry {
  /** IP address */
  ip: string;
  
  /** Number of attempts */
  attempts: number;
  
  /** First attempt timestamp */
  firstAttempt: number;
  
  /** Last attempt timestamp */
  lastAttempt: number;
  
  /** Whether the IP is blocked */
  blocked: boolean;
  
  /** Block expiry timestamp (if blocked) */
  blockedUntil?: number;
}

// ============================================================================
// Revocation Store Types
// ============================================================================

/**
 * Revoked token entry
 */
export interface RevokedTokenEntry {
  /** JWT ID */
  jti: string;
  
  /** User ID */
  userId: string;
  
  /** Token type */
  type: TokenType;
  
  /** Revoked at timestamp */
  revokedAt: number;
  
  /** Expiry timestamp (for cleanup) */
  expiresAt: number;
}
