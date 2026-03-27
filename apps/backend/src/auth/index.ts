/**
 * Authentication Module
 * 
 * Central export for all authentication-related functionality.
 */

// Types
export * from './types.js';

// Configuration
export * from './config.js';

// Token Service
export {
  createAccessToken,
  createRefreshToken,
  createTokenPair,
  verifyAccessToken,
  verifyRefreshToken,
  rotateTokens,
  revokeAllUserTokens,
  decodeToken,
  getTokenExpiry,
  isTokenExpiringSoon,
  generateTokenId,
} from './token-service.js';

// RBAC
export {
  hasRolePrivilege,
  isAdminRole,
  isSuperRole,
  hasPermission,
  getRolePermissions,
  canAccessTenant,
  canPerformAction,
  hasRequiredRole,
  hasRequiredRoleOrHigher,
  assertAdminRole,
  assertSuperRole,
  ForbiddenError,
  UnauthorizedError,
  createRoleChecker,
  createPermissionChecker,
  getRoleDisplayName,
  isValidRole,
} from './rbac.js';

// Token Revocation
export {
  startRevocationCleanup,
  stopRevocationCleanup,
  revokeToken,
  isTokenRevoked,
  revokeUserTokens,
  getRevocationStats,
  clearRevokedTokens,
} from './revocation.js';

// Rate Limiting
export {
  startRateLimitCleanup,
  stopRateLimitCleanup,
  getClientIp,
  isRateLimited,
  recordAttempt,
  recordSuccess,
  getRateLimitStatus,
  getRateLimitStats,
  clearRateLimits,
} from './rate-limit.js';
