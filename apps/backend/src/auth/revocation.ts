/**
 * Token Revocation Store
 * 
 * In-memory store for revoked tokens with automatic cleanup.
 * In production, this should be backed by Redis or a database.
 */

import type { RevokedTokenEntry, TokenType } from './types.js';
import { REVOCATION_CLEANUP_INTERVAL_MS, REVOCATION_MAX_AGE_MS } from './config.js';
import { logger } from '../logger.js';

// In-memory revocation store
// Key: JWT ID (jti), Value: RevokedTokenEntry
const revokedTokens = new Map<string, RevokedTokenEntry>();

// Track revoked tokens by user for efficient user-level revocation
// Key: User ID, Value: Set of JWT IDs
const revokedTokensByUser = new Map<string, Set<string>>();

// Cleanup interval reference
let cleanupInterval: NodeJS.Timeout | null = null;

/**
 * Start the cleanup interval for expired revoked tokens
 */
export function startRevocationCleanup(): void {
  if (cleanupInterval) {
    return;
  }
  
  cleanupInterval = setInterval(() => {
    cleanupExpiredTokens();
  }, REVOCATION_CLEANUP_INTERVAL_MS);
  
  logger.info('[Auth] Token revocation cleanup started');
}

/**
 * Stop the cleanup interval
 */
export function stopRevocationCleanup(): void {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
    logger.info('[Auth] Token revocation cleanup stopped');
  }
}

/**
 * Revoke a specific token
 */
export function revokeToken(
  jti: string,
  userId: string,
  type: TokenType,
  expiresAt: number
): void {
  const now = Math.floor(Date.now() / 1000);
  
  const entry: RevokedTokenEntry = {
    jti,
    userId,
    type,
    revokedAt: now,
    expiresAt,
  };
  
  revokedTokens.set(jti, entry);
  
  // Track by user
  if (!revokedTokensByUser.has(userId)) {
    revokedTokensByUser.set(userId, new Set());
  }
  revokedTokensByUser.get(userId)!.add(jti);
  
  logger.info(`[Auth] Token revoked: ${jti} (user: ${userId}, type: ${type})`);
}

/**
 * Check if a token has been revoked
 */
export function isTokenRevoked(jti: string): boolean {
  return revokedTokens.has(jti);
}

/**
 * Revoke all tokens for a user
 */
export function revokeUserTokens(userId: string): void {
  const userTokens = revokedTokensByUser.get(userId);
  
  if (!userTokens) {
    logger.info(`[Auth] No active tokens found for user: ${userId}`);
    return;
  }
  
  const now = Math.floor(Date.now() / 1000);
  let revokedCount = 0;
  
  userTokens.forEach((jti) => {
    const entry = revokedTokens.get(jti);
    if (entry) {
      // Mark as revoked if not already
      if (entry.revokedAt === 0) {
        entry.revokedAt = now;
        revokedCount++;
      }
    }
  });
  
  logger.info(`[Auth] Revoked ${revokedCount} tokens for user: ${userId}`);
}

/**
 * Cleanup expired tokens from the revocation store
 */
function cleanupExpiredTokens(): void {
  const now = Math.floor(Date.now() / 1000);
  let cleanedCount = 0;
  
  for (const [jti, entry] of revokedTokens.entries()) {
    // Remove if token has expired and is older than max age
    if (entry.expiresAt < now && 
        (entry.revokedAt * 1000) < (Date.now() - REVOCATION_MAX_AGE_MS)) {
      revokedTokens.delete(jti);
      
      // Remove from user index
      const userTokens = revokedTokensByUser.get(entry.userId);
      if (userTokens) {
        userTokens.delete(jti);
        if (userTokens.size === 0) {
          revokedTokensByUser.delete(entry.userId);
        }
      }
      
      cleanedCount++;
    }
  }
  
  if (cleanedCount > 0) {
    logger.info(`[Auth] Cleaned up ${cleanedCount} expired revoked tokens`);
  }
}

/**
 * Get revocation statistics (for monitoring)
 */
export function getRevocationStats(): {
  totalRevokedTokens: number;
  usersWithRevokedTokens: number;
} {
  return {
    totalRevokedTokens: revokedTokens.size,
    usersWithRevokedTokens: revokedTokensByUser.size,
  };
}

/**
 * Clear all revoked tokens (useful for testing)
 */
export function clearRevokedTokens(): void {
  revokedTokens.clear();
  revokedTokensByUser.clear();
  logger.info('[Auth] All revoked tokens cleared');
}
