/**
 * Rate Limiting Middleware
 * 
 * Express middleware for rate limiting authentication endpoints.
 */

import type { Request, Response, NextFunction } from 'express';
import {
  isRateLimited,
  recordAttempt,
  recordSuccess,
  getClientIp,
} from '../auth/rate-limit.js';

/**
 * Send rate limit error response
 */
function sendRateLimitError(
  res: Response,
  retryAfter: number,
  blockDuration?: number
): void {
  const message = blockDuration
    ? `Too many login attempts. Please try again in ${Math.ceil(blockDuration / 1000 / 60)} minutes.`
    : 'Too many login attempts. Please try again later.';
  
  res.status(429).json({
    success: false,
    error: {
      message,
      code: 'RATE_LIMITED',
      retryAfter: Math.ceil(retryAfter / 1000),
    },
  });
}

/**
 * Add rate limit headers to response
 */
function addRateLimitHeaders(
  res: Response,
  remaining: number,
  resetTime: number
): void {
  res.setHeader('X-RateLimit-Remaining', remaining);
  res.setHeader('X-RateLimit-Reset', resetTime);
}

/**
 * Middleware: Rate limit auth endpoints
 * 
 * Applies rate limiting to authentication endpoints.
 * Records failed attempts and blocks IPs that exceed limits.
 */
export function rateLimitAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const clientIp = getClientIp(req);
  const rateLimitStatus = isRateLimited(clientIp);
  
  // Add rate limit headers
  addRateLimitHeaders(
    res,
    rateLimitStatus.remaining,
    rateLimitStatus.resetTime
  );
  
  // Check if currently blocked
  if (rateLimitStatus.limited) {
    sendRateLimitError(
      res,
      rateLimitStatus.resetTime - Date.now(),
      rateLimitStatus.blockDuration
    );
    return;
  }
  
  // Record this attempt
  recordAttempt(clientIp);
  
  // Override res.json to detect successful responses
  const originalJson = res.json.bind(res);
  res.json = function(body: any): Response {
    // Check if response indicates success
    if (body?.success === true) {
      recordSuccess(clientIp);
    }
    return originalJson(body);
  };
  
  next();
}

/**
 * Middleware: Rate limit with custom options
 * 
 * Allows customizing rate limit behavior for specific endpoints.
 */
export function rateLimitWithOptions(options: {
  skipSuccessfulRequests?: boolean;
  keyPrefix?: string;
}) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const clientIp = getClientIp(req);
    const key = options.keyPrefix ? `${options.keyPrefix}:${clientIp}` : clientIp;
    
    // Note: For simplicity, we're using the same rate limit store
    // In production, you might want separate stores per key prefix
    const rateLimitStatus = isRateLimited(clientIp);
    
    addRateLimitHeaders(
      res,
      rateLimitStatus.remaining,
      rateLimitStatus.resetTime
    );
    
    if (rateLimitStatus.limited) {
      sendRateLimitError(
        res,
        rateLimitStatus.resetTime - Date.now(),
        rateLimitStatus.blockDuration
      );
      return;
    }
    
    recordAttempt(clientIp);
    
    if (!options.skipSuccessfulRequests) {
      const originalJson = res.json.bind(res);
      res.json = function(body: any): Response {
        if (body?.success === true) {
          recordSuccess(clientIp);
        }
        return originalJson(body);
      };
    }
    
    next();
  };
}

/**
 * Middleware: Skip rate limiting for authenticated users
 * 
 * Allows authenticated requests to bypass rate limits.
 * Must be used after authenticateToken middleware.
 */
export function skipRateLimitForAuthenticated(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (req.auth) {
    // User is authenticated, skip rate limiting
    next();
    return;
  }
  
  // Not authenticated, apply rate limiting
  rateLimitAuth(req, res, next);
}
