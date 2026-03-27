/**
 * Admin Authentication Routes
 * 
 * Endpoints for admin login and authentication.
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import { rateLimitAuth } from '../../middleware/rate-limit.js';
import { authenticateToken, requireAdmin } from '../../middleware/auth.js';
import {
  createTokenPair,
  verifyRefreshToken,
  rotateTokens,
  revokeAllUserTokens,
} from '../../auth/token-service.js';
import { revokeToken } from '../../auth/revocation.js';
import type { AdminLoginRequest, RefreshTokenRequest, LogoutRequest } from '../../auth/types.js';
import { TOKEN_TYPE_REFRESH, ADMIN_ROLE, MODERATOR_ROLE, SUPER_ROLE } from '../../auth/types.js';
import type { AdminRole } from '../../auth/types.js';

const router = Router();

/**
 * POST /api/v1/admin/auth/login
 * 
 * Authenticate admin and issue token pair.
 */
router.post(
  '/login',
  rateLimitAuth,
  async (req: Request, res: Response) => {
    try {
      const { username, password } = req.body as AdminLoginRequest;
      
      // Validate input
      if (!username || !password) {
        res.status(400).json({
          success: false,
          error: {
            message: 'Username and password are required',
            code: 'MISSING_CREDENTIALS',
          },
        });
        return;
      }
      
      // TODO: Replace with actual admin lookup and password verification
      const mockAdmin = await authenticateAdmin(username, password);
      
      if (!mockAdmin) {
        res.status(401).json({
          success: false,
          error: {
            message: 'Invalid username or password',
            code: 'INVALID_CREDENTIALS',
          },
        });
        return;
      }
      
      // Create token pair
      const tokens = createTokenPair(
        mockAdmin.id,
        mockAdmin.tenantId,
        mockAdmin.role
      );
      
      res.json({
        success: true,
        data: {
          ...tokens,
          admin: {
            id: mockAdmin.id,
            username: mockAdmin.username,
            role: mockAdmin.role,
            tenantId: mockAdmin.tenantId,
          },
        },
      });
    } catch (error) {
      console.error('[Admin Auth] Login error:', error);
      res.status(500).json({
        success: false,
        error: {
          message: 'Internal server error',
          code: 'INTERNAL_ERROR',
        },
      });
    }
  }
);

/**
 * POST /api/v1/admin/auth/refresh
 * 
 * Rotate tokens using a valid refresh token.
 */
router.post(
  '/refresh',
  async (req: Request, res: Response) => {
    try {
      const { refreshToken } = req.body as RefreshTokenRequest;
      
      // Validate input
      if (!refreshToken) {
        res.status(400).json({
          success: false,
          error: {
            message: 'Refresh token is required',
            code: 'MISSING_REFRESH_TOKEN',
          },
        });
        return;
      }
      
      // Verify refresh token
      const payload = verifyRefreshToken(refreshToken);
      
      if (!payload) {
        res.status(401).json({
          success: false,
          error: {
            message: 'Invalid or expired refresh token',
            code: 'INVALID_REFRESH_TOKEN',
          },
        });
        return;
      }
      
      // TODO: Get admin info from database
      const admin = await getAdminById(payload.sub);
      
      if (!admin) {
        res.status(401).json({
          success: false,
          error: {
            message: 'Admin not found',
            code: 'ADMIN_NOT_FOUND',
          },
        });
        return;
      }
      
      // Verify user is still an admin
      if (!isAdminRole(admin.role)) {
        res.status(403).json({
          success: false,
          error: {
            message: 'Admin privileges revoked',
            code: 'PRIVILEGES_REVOKED',
          },
        });
        return;
      }
      
      // Rotate tokens
      const newTokens = rotateTokens(payload, admin.tenantId, admin.role);
      
      if (!newTokens) {
        res.status(500).json({
          success: false,
          error: {
            message: 'Failed to rotate tokens',
            code: 'TOKEN_ROTATION_FAILED',
          },
        });
        return;
      }
      
      res.json({
        success: true,
        data: newTokens,
      });
    } catch (error) {
      console.error('[Admin Auth] Refresh error:', error);
      res.status(500).json({
        success: false,
        error: {
          message: 'Internal server error',
          code: 'INTERNAL_ERROR',
        },
      });
    }
  }
);

/**
 * POST /api/v1/admin/auth/logout
 * 
 * Revoke tokens and logout admin.
 */
router.post(
  '/logout',
  async (req: Request, res: Response) => {
    try {
      const { refreshToken } = req.body as LogoutRequest;
      
      // Revoke refresh token if provided
      if (refreshToken) {
        const payload = verifyRefreshToken(refreshToken);
        if (payload) {
          revokeToken(
            payload.jti,
            payload.sub,
            TOKEN_TYPE_REFRESH,
            payload.exp
          );
        }
      }
      
      res.json({
        success: true,
        message: 'Logged out successfully',
      });
    } catch (error) {
      console.error('[Admin Auth] Logout error:', error);
      res.status(500).json({
        success: false,
        error: {
          message: 'Internal server error',
          code: 'INTERNAL_ERROR',
        },
      });
    }
  }
);

/**
 * POST /api/v1/admin/auth/logout-all
 * 
 * Revoke all tokens for the admin (logout from all devices).
 */
router.post(
  '/logout-all',
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      if (!req.auth) {
        res.status(401).json({
          success: false,
          error: {
            message: 'Authentication required',
            code: 'AUTH_REQUIRED',
          },
        });
        return;
      }
      
      // Revoke all tokens for the admin
      revokeAllUserTokens(req.auth.userId);
      
      res.json({
        success: true,
        message: 'Logged out from all devices',
      });
    } catch (error) {
      console.error('[Admin Auth] Logout all error:', error);
      res.status(500).json({
        success: false,
        error: {
          message: 'Internal server error',
          code: 'INTERNAL_ERROR',
        },
      });
    }
  }
);

/**
 * GET /api/v1/admin/auth/me
 * 
 * Get current admin info.
 */
router.get(
  '/me',
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      if (!req.auth) {
        res.status(401).json({
          success: false,
          error: {
            message: 'Authentication required',
            code: 'AUTH_REQUIRED',
          },
        });
        return;
      }
      
      // TODO: Get full admin info from database
      const admin = await getAdminById(req.auth.userId);
      
      if (!admin) {
        res.status(404).json({
          success: false,
          error: {
            message: 'Admin not found',
            code: 'ADMIN_NOT_FOUND',
          },
        });
        return;
      }
      
      res.json({
        success: true,
        data: {
          id: admin.id,
          username: admin.username,
          role: admin.role,
          tenantId: admin.tenantId,
          permissions: getAdminPermissions(admin.role),
        },
      });
    } catch (error) {
      console.error('[Admin Auth] Get me error:', error);
      res.status(500).json({
        success: false,
        error: {
          message: 'Internal server error',
          code: 'INTERNAL_ERROR',
        },
      });
    }
  }
);

// ============================================================================
// Mock Admin Functions (Replace with actual database calls)
// ============================================================================

interface MockAdmin {
  id: string;
  username: string;
  password: string;
  role: AdminRole;
  tenantId: string;
}

// Mock admin database
const mockAdmins: MockAdmin[] = [
  {
    id: 'admin-001',
    username: 'admin',
    password: 'admin123', // In production, use hashed passwords
    role: ADMIN_ROLE,
    tenantId: 'tenant-001',
  },
  {
    id: 'mod-001',
    username: 'moderator',
    password: 'mod123',
    role: MODERATOR_ROLE,
    tenantId: 'tenant-001',
  },
  {
    id: 'super-001',
    username: 'superadmin',
    password: 'super123',
    role: SUPER_ROLE,
    tenantId: 'tenant-001',
  },
];

function isAdminRole(role: string): role is AdminRole {
  return [ADMIN_ROLE, MODERATOR_ROLE, SUPER_ROLE].includes(role as AdminRole);
}

async function authenticateAdmin(
  username: string,
  password: string
): Promise<MockAdmin | null> {
  const admin = mockAdmins.find((a) => a.username === username);
  if (admin && admin.password === password) {
    return admin;
  }
  return null;
}

async function getAdminById(id: string): Promise<MockAdmin | null> {
  return mockAdmins.find((a) => a.id === id) || null;
}

function getAdminPermissions(role: AdminRole): string[] {
  const permissions: Record<AdminRole, string[]> = {
    [ADMIN_ROLE]: [
      'admin:access',
      'character:create',
      'character:update',
      'character:delete',
      'user:manage',
      'content:moderate',
    ],
    [MODERATOR_ROLE]: [
      'admin:access',
      'content:moderate',
      'user:read',
      'character:read',
    ],
    [SUPER_ROLE]: [
      'admin:access',
      'character:create',
      'character:update',
      'character:delete',
      'user:manage',
      'user:delete',
      'content:moderate',
      'audit:read',
      'system:manage',
    ],
  };
  
  return permissions[role] || [];
}

export default router;
