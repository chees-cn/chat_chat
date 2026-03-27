/**
 * Security Headers Middleware
 * 
 * Applies security headers for CSRF/XSS protection and other security measures.
 */

import type { Request, Response, NextFunction } from 'express';
import { SECURITY_HEADERS, CSRF_HEADER_NAME, CSRF_COOKIE_NAME } from '../auth/config.js';

/**
 * Middleware: Apply security headers
 * 
 * Adds security headers to all responses for XSS/CSRF protection.
 */
export function securityHeaders(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Apply all security headers
  Object.entries(SECURITY_HEADERS).forEach(([header, value]) => {
    res.setHeader(header, value);
  });
  
  next();
}

/**
 * Middleware: CORS headers
 * 
 * Configures Cross-Origin Resource Sharing headers.
 */
export function corsHeaders(allowedOrigins: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.headers.origin;
    
    // Check if origin is allowed
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    }
    
    // Allow credentials (cookies, authorization headers)
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    
    // Allowed methods
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
    
    // Allowed headers
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-CSRF-Token, X-Requested-With'
    );
    
    // Expose headers
    res.setHeader(
      'Access-Control-Expose-Headers',
      'X-RateLimit-Remaining, X-RateLimit-Reset'
    );
    
    // Max age for preflight cache (24 hours)
    res.setHeader('Access-Control-Max-Age', '86400');
    
    // Handle preflight requests
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    
    next();
  };
}

/**
 * Middleware: CSRF protection
 * 
 * Validates CSRF token for state-changing requests.
 */
export function csrfProtection(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Skip CSRF check for safe methods
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  
  // Skip CSRF check for API endpoints that use JWT (Authorization header is sufficient)
  // JWT-based APIs are inherently protected against CSRF
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    next();
    return;
  }
  
  // For cookie-based auth, validate CSRF token
  const csrfToken = req.headers[CSRF_HEADER_NAME.toLowerCase()] || req.body?._csrf;
  const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME];
  
  if (!csrfToken || !csrfCookie || csrfToken !== csrfCookie) {
    res.status(403).json({
      success: false,
      error: {
        message: 'Invalid or missing CSRF token',
        code: 'CSRF_ERROR',
      },
    });
    return;
  }
  
  next();
}

/**
 * Middleware: Generate CSRF token
 * 
 * Generates and sets a CSRF token cookie for the session.
 */
export function generateCsrfToken(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Only generate if not already present
  if (!req.cookies?.[CSRF_COOKIE_NAME]) {
    const token = generateRandomToken();
    
    // Set CSRF cookie (not httpOnly so JS can read it)
    res.cookie(CSRF_COOKIE_NAME, token, {
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    });
    
    // Also set in response locals for templates
    res.locals.csrfToken = token;
  }
  
  next();
}

/**
 * Generate a random CSRF token
 */
function generateRandomToken(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let token = '';
  for (let i = 0; i < 32; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

/**
 * Middleware: Request sanitization
 * 
 * Basic sanitization to prevent common injection attacks.
 */
export function sanitizeRequest(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Sanitize query parameters
  if (req.query) {
    req.query = sanitizeObject(req.query);
  }
  
  // Sanitize body (for JSON requests)
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body);
  }
  
  next();
}

/**
 * Recursively sanitize an object
 */
function sanitizeObject(obj: any): any {
  if (typeof obj === 'string') {
    // Basic XSS prevention
    return obj
      .replace(/<script\b[^\u003c]*(?:(?!<\/script>)<[^\u003c]*)*<\/script>/gi, '')
      .replace(/javascript:/gi, '')
      .replace(/on\w+\s*=/gi, '');
  }
  
  if (Array.isArray(obj)) {
    return obj.map(sanitizeObject);
  }
  
  if (obj && typeof obj === 'object') {
    const sanitized: any = {};
    for (const [key, value] of Object.entries(obj)) {
      // Sanitize keys too
      const sanitizedKey = String(key).replace(/[^<>\/&"']/g, '');
      sanitized[sanitizedKey] = sanitizeObject(value);
    }
    return sanitized;
  }
  
  return obj;
}

/**
 * Middleware: Hide powered-by header
 * 
 * Removes the X-Powered-By header to reduce information leakage.
 */
export function hidePoweredBy(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  res.removeHeader('X-Powered-By');
  next();
}

/**
 * Combined security middleware
 * 
 * Applies all security middleware in the correct order.
 */
export function applySecurityMiddleware(allowedOrigins: string[]) {
  return [
    hidePoweredBy,
    securityHeaders,
    corsHeaders(allowedOrigins),
    sanitizeRequest,
  ];
}
