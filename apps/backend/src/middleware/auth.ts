/**
 * Authentication Middleware
 * 
 * Express/Connect middleware for JWT authentication and authorization.
 */

import type { Request, Response, NextFunction } from 'express';
import type { AuthContext, Role, AdminRole } from '../auth/types.js';
import { verifyAccessToken } from '../auth/token-service.js';
import { isAdminRole } from '../auth/rbac.js';
import { ACCESS_TOKEN_HEADER, BEARER_PREFIX } from '../auth/config.js';

// Extend Express Request type to include auth context
declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/**
 * Extract token from Authorization header
 */
function extractToken(req: Request): string | null {
  const authHeader = req.headers[ACCESS_TOKEN_HEADER.toLowerCase()];
  
  if (!authHeader || typeof authHeader !== 'string') {
    return null;
  }
  
  if (!authHeader.startsWith(BEARER_PREFIX)) {
    return null;
  }
  
  return authHeader.slice(BEARER_PREFIX.length);
}

/**
 * Send authentication error response
 */
function sendAuthError(
  res: Response,
  status: number,
  message: string,
  code?: string
): void {
  res.status(status).json({
    success: false,
    error: {
      message,
      code: code || 'AUTH_ERROR',
    },
  });
}

/**
 * Middleware: Authenticate JWT token
 * 
 * Verifies the access token and attaches auth context to request.
 */
export function authenticateToken(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const token = extractToken(req);
  
  if (!token) {
    sendAuthError(res, 401, 'Access token required', 'MISSING_TOKEN');
    return;
  }
  
  const payload = verifyAccessToken(token);
  
  if (!payload) {
    sendAuthError(res, 401, 'Invalid or expired token', 'INVALID_TOKEN');
    return;
  }
  
  // Attach auth context to request
  req.auth = {
    userId: payload.sub,
    tenantId: payload.tenantId,
    role: payload.role,
    tokenId: payload.jti,
    token,
  };
  
  next();
}

/**
 * Middleware: Require specific roles
 * 
 * Must be used after authenticateToken middleware.
 */
export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      sendAuthError(res, 401, 'Authentication required', 'AUTH_REQUIRED');
      return;
    }
    
    if (!allowedRoles.includes(req.auth.role)) {
      sendAuthError(
        res,
        403,
        `Access denied. Required roles: ${allowedRoles.join(', ')}`,
        'INSUFFICIENT_ROLE'
      );
      return;
    }
    
    next();
  };
}

/**
 * Middleware: Require admin role
 * 
 * Must be used after authenticateToken middleware.
 */
export function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.auth) {
    sendAuthError(res, 401, 'Authentication required', 'AUTH_REQUIRED');
    return;
  }
  
  if (!isAdminRole(req.auth.role)) {
    sendAuthError(
      res,
      403,
      'Admin access required',
      'ADMIN_REQUIRED'
    );
    return;
  }
  
  next();
}

/**
 * Middleware: Require super admin role
 * 
 * Must be used after authenticateToken middleware.
 */
export function requireSuper(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.auth) {
    sendAuthError(res, 401, 'Authentication required', 'AUTH_REQUIRED');
    return;
  }
  
  if (req.auth.role !== 'super') {
    sendAuthError(
      res,
      403,
      'Super admin access required',
      'SUPER_REQUIRED'
    );
    return;
  }
  
  next();
}

/**
 * Middleware: Require specific permissions
 * 
 * Must be used after authenticateToken middleware.
 */
export function requirePermission(...permissions: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      sendAuthError(res, 401, 'Authentication required', 'AUTH_REQUIRED');
      return;
    }
    
    // Import dynamically to avoid circular dependency
    const { hasPermission } = require('../auth/rbac.js');
    
    const missingPermissions = permissions.filter(
      (permission) => !hasPermission(req.auth!.role, permission as any)
    );
    
    if (missingPermissions.length > 0) {
      sendAuthError(
        res,
        403,
        `Missing permissions: ${missingPermissions.join(', ')}`,
        'INSUFFICIENT_PERMISSIONS'
      );
      return;
    }
    
    next();
  };
}

/**
 * Middleware: Require tenant access
 * 
 * Verifies the user has access to the specified tenant.
 * Must be used after authenticateToken middleware.
 */
export function requireTenantAccess(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.auth) {
    sendAuthError(res, 401, 'Authentication required', 'AUTH_REQUIRED');
    return;
  }
  
  // Get tenant ID from request params, query, or body
  const tenantId =
    req.params.tenantId ||
    req.query.tenantId ||
    req.body.tenantId;
  
  if (!tenantId) {
    // If no tenant specified, allow (endpoint may not be tenant-specific)
    next();
    return;
  }
  
  // Admins can access any tenant
  if (isAdminRole(req.auth.role)) {
    next();
    return;
  }
  
  // Users can only access their own tenant
  if (req.auth.tenantId !== tenantId) {
    sendAuthError(
      res,
      403,
      'Access denied to this tenant',
      'TENANT_ACCESS_DENIED'
    );
    return;
  }
  
  next();
}

/**
 * Middleware: Optional authentication
 * 
 * Attaches auth context if token is valid, but doesn't require it.
 */
export function optionalAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const token = extractToken(req);
  
  if (!token) {
    next();
    return;
  }
  
  const payload = verifyAccessToken(token);
  
  if (payload) {
    req.auth = {
      userId: payload.sub,
      tenantId: payload.tenantId,
      role: payload.role,
      tokenId: payload.jti,
      token,
    };
  }
  
  next();
}

/**
 * Middleware factory: Combined auth and role check
 * 
 * Convenience middleware that combines authenticateToken and requireRole.
 */
export function authAndRole(...allowedRoles: Role[]) {
  return [
    authenticateToken,
    requireRole(...allowedRoles),
  ];
}

/**
 * Middleware factory: Combined auth and admin check
 * 
 * Convenience middleware that combines authenticateToken and requireAdmin.
 */
export function authAndAdmin(): Array<(req: Request, res: Response, next: NextFunction) => void> {
  return [authenticateToken, requireAdmin];
}

/**
 * Middleware factory: Combined auth and super check
 * 
 * Convenience middleware that combines authenticateToken and requireSuper.
 */
export function authAndSuper(): Array<(req: Request, res: Response, next: NextFunction) => void> {
  return [authenticateToken, requireSuper];
}
