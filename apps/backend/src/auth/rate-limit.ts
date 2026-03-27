/**
 * Rate Limiting for Authentication
 * 
 * Implements IP-based rate limiting for auth endpoints.
 */

import type { RateLimitEntry } from './types.js';
import {
  RATE_LIMIT_MAX_ATTEMPTS,
  RATE_LIMIT_WINDOW_MS,
  RATE_LIMIT_BLOCK_DURATION_MS,
} from './config.js';

// In-memory rate limit store
// Key: IP address, Value: RateLimitEntry
const rateLimitStore = new Map<string, RateLimitEntry>();

// Cleanup interval reference
let cleanupInterval: NodeJS.Timeout | null = null;

/**
 * Start the rate limit cleanup interval
 */
export function startRateLimitCleanup(): void {
  if (cleanupInterval) {
    return;
  }
  
  cleanupInterval = setInterval(() => {
    cleanupExpiredEntries();
  }, RATE_LIMIT_WINDOW_MS);
  
  console.log('[Auth] Rate limit cleanup started');
}

/**
 * Stop the rate limit cleanup interval
 */
export function stopRateLimitCleanup(): void {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
    console.log('[Auth] Rate limit cleanup stopped');
  }
}

/**
 * Get client IP from request
 */
export function getClientIp(req: { headers: Record<string, string | string[] | undefined>; socket: { remoteAddress?: string } }): string {
  // Check for X-Forwarded-For header (for proxies)
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    const ips = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    return ips.split(',')[0].trim();
  }
  
  // Check for X-Real-IP header
  const realIp = req.headers['x-real-ip'];
  if (realIp) {
    return Array.isArray(realIp) ? realIp[0] : realIp;
  }
  
  // Fall back to remote address
  return req.socket.remoteAddress || 'unknown';
}

/**
 * Check if IP is rate limited
 */
export function isRateLimited(ip: string): {
  limited: boolean;
  remaining: number;
  resetTime: number;
  blockDuration?: number;
} {
  const now = Date.now();
  const entry = rateLimitStore.get(ip);
  
  // If no entry exists, not limited
  if (!entry) {
    return {
      limited: false,
      remaining: RATE_LIMIT_MAX_ATTEMPTS,
      resetTime: now + RATE_LIMIT_WINDOW_MS,
    };
  }
  
  // Check if currently blocked
  if (entry.blocked && entry.blockedUntil) {
    if (now < entry.blockedUntil) {
      return {
        limited: true,
        remaining: 0,
        resetTime: entry.blockedUntil,
        blockDuration: entry.blockedUntil - now,
      };
    }
    
    // Block has expired, reset entry
    rateLimitStore.delete(ip);
    return {
      limited: false,
      remaining: RATE_LIMIT_MAX_ATTEMPTS,
      resetTime: now + RATE_LIMIT_WINDOW_MS,
    };
  }
  
  // Check if window has expired
  if (now - entry.firstAttempt > RATE_LIMIT_WINDOW_MS) {
    // Reset the window
    rateLimitStore.delete(ip);
    return {
      limited: false,
      remaining: RATE_LIMIT_MAX_ATTEMPTS,
      resetTime: now + RATE_LIMIT_WINDOW_MS,
    };
  }
  
  // Calculate remaining attempts
  const remaining = Math.max(0, RATE_LIMIT_MAX_ATTEMPTS - entry.attempts);
  
  return {
    limited: remaining === 0,
    remaining,
    resetTime: entry.firstAttempt + RATE_LIMIT_WINDOW_MS,
  };
}

/**
 * Record a login attempt for an IP
 */
export function recordAttempt(ip: string): void {
  const now = Date.now();
  const entry = rateLimitStore.get(ip);
  
  if (!entry) {
    // Create new entry
    rateLimitStore.set(ip, {
      ip,
      attempts: 1,
      firstAttempt: now,
      lastAttempt: now,
      blocked: false,
    });
    return;
  }
  
  // Check if window has expired
  if (now - entry.firstAttempt > RATE_LIMIT_WINDOW_MS) {
    // Reset the window
    rateLimitStore.set(ip, {
      ip,
      attempts: 1,
      firstAttempt: now,
      lastAttempt: now,
      blocked: false,
    });
    return;
  }
  
  // Increment attempts
  entry.attempts++;
  entry.lastAttempt = now;
  
  // Check if should block
  if (entry.attempts >= RATE_LIMIT_MAX_ATTEMPTS) {
    entry.blocked = true;
    entry.blockedUntil = now + RATE_LIMIT_BLOCK_DURATION_MS;
    console.log(`[Auth] IP blocked due to rate limiting: ${ip}`);
  }
  
  rateLimitStore.set(ip, entry);
}

/**
 * Record a successful login (reset rate limit for IP)
 */
export function recordSuccess(ip: string): void {
  rateLimitStore.delete(ip);
}

/**
 * Get rate limit status for an IP
 */
export function getRateLimitStatus(ip: string): {
  attempts: number;
  remaining: number;
  resetTime: number;
  blocked: boolean;
  blockDuration?: number;
} {
  const status = isRateLimited(ip);
  const entry = rateLimitStore.get(ip);
  
  return {
    attempts: entry?.attempts || 0,
    remaining: status.remaining,
    resetTime: status.resetTime,
    blocked: status.limited,
    blockDuration: status.blockDuration,
  };
}

/**
 * Cleanup expired rate limit entries
 */
function cleanupExpiredEntries(): void {
  const now = Date.now();
  let cleanedCount = 0;
  
  for (const [ip, entry] of rateLimitStore.entries()) {
    // Remove if window has expired and not blocked
    if (!entry.blocked && now - entry.firstAttempt > RATE_LIMIT_WINDOW_MS) {
      rateLimitStore.delete(ip);
      cleanedCount++;
      continue;
    }
    
    // Remove if block has expired
    if (entry.blocked && entry.blockedUntil && now > entry.blockedUntil) {
      rateLimitStore.delete(ip);
      cleanedCount++;
    }
  }
  
  if (cleanedCount > 0) {
    console.log(`[Auth] Cleaned up ${cleanedCount} expired rate limit entries`);
  }
}

/**
 * Get rate limit statistics (for monitoring)
 */
export function getRateLimitStats(): {
  totalEntries: number;
  blockedIps: number;
} {
  let blockedCount = 0;
  
  for (const entry of rateLimitStore.values()) {
    if (entry.blocked) {
      blockedCount++;
    }
  }
  
  return {
    totalEntries: rateLimitStore.size,
    blockedIps: blockedCount,
  };
}

/**
 * Clear all rate limit entries (useful for testing)
 */
export function clearRateLimits(): void {
  rateLimitStore.clear();
  console.log('[Auth] All rate limit entries cleared');
}
