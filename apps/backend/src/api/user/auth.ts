/**
 * User Authentication Routes
 * 
 * Endpoints for user login, refresh, and logout.
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import { rateLimitAuth } from '../../middleware/rate-limit.js';
import { authenticateToken, optionalAuth } from '../../middleware/auth.js';
import {
  createTokenPair,
  verifyRefreshToken,
  rotateTokens,
  revokeAllUserTokens,
} from '../../auth/token-service.js';
import { revokeToken } from '../../auth/revocation.js';
import type { LoginRequest, RefreshTokenRequest, LogoutRequest } from '../../auth/types.js';
import { TOKEN_TYPE_REFRESH } from '../../auth/types.js';
import { USER_ROLE } from '../../auth/types.js';
import { logger } from '../../logger.js';

const router = Router();

/**
 * POST /api/v1/auth/login
 * 
 * Authenticate user and issue token pair.
 */
router.post(
  '/login',
  rateLimitAuth,
  async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body as LoginRequest;
      
      // Validate input
      if (!email || !password) {
        res.status(400).json({
          success: false,
          error: {
            message: 'Email and password are required',
            code: 'MISSING_CREDENTIALS',
          },
        });
        return;
      }
      
      // TODO: Replace with actual user lookup and password verification
      // This is a mock implementation for demonstration
      const mockUser = await authenticateUser(email, password);
      
      if (!mockUser) {
        res.status(401).json({
          success: false,
          error: {
            message: 'Invalid email or password',
            code: 'INVALID_CREDENTIALS',
          },
        });
        return;
      }
      
      // Create token pair
      const tokens = createTokenPair(
        mockUser.id,
        mockUser.tenantId,
        mockUser.role
      );
      
      res.json({
        success: true,
        data: {
          ...tokens,
          user: {
            id: mockUser.id,
            email: mockUser.email,
            role: mockUser.role,
            tenantId: mockUser.tenantId,
          },
        },
      });
    } catch (error) {
      logger.error('[Auth] Login error:', error);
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
 * POST /api/v1/auth/refresh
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
      
      // TODO: Get user info from database
      const user = await getUserById(payload.sub);
      
      if (!user) {
        res.status(401).json({
          success: false,
          error: {
            message: 'User not found',
            code: 'USER_NOT_FOUND',
          },
        });
        return;
      }
      
      // Rotate tokens
      const newTokens = rotateTokens(payload, user.tenantId, user.role);
      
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
      logger.error('[Auth] Refresh error:', error);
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
 * POST /api/v1/auth/logout
 * 
 * Revoke tokens and logout user.
 */
router.post(
  '/logout',
  optionalAuth,
  async (req: Request, res: Response) => {
    try {
      const { refreshToken } = req.body as LogoutRequest;
      
      // Revoke access token if present
      if (req.auth) {
        revokeToken(
          req.auth.tokenId,
          req.auth.userId,
          'access',
          Math.floor(Date.now() / 1000) + 900 // 15 min expiry
        );
      }
      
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
      logger.error('[Auth] Logout error:', error);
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
 * POST /api/v1/auth/logout-all
 * 
 * Revoke all tokens for the user (logout from all devices).
 */
router.post(
  '/logout-all',
  authenticateToken,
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
      
      // Revoke all tokens for the user
      revokeAllUserTokens(req.auth.userId);
      
      res.json({
        success: true,
        message: 'Logged out from all devices',
      });
    } catch (error) {
      logger.error('[Auth] Logout all error:', error);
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
 * GET /api/v1/auth/me
 * 
 * Get current user info.
 */
router.get(
  '/me',
  authenticateToken,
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
      
      // TODO: Get full user info from database
      const user = await getUserById(req.auth.userId);
      
      if (!user) {
        res.status(404).json({
          success: false,
          error: {
            message: 'User not found',
            code: 'USER_NOT_FOUND',
          },
        });
        return;
      }
      
      res.json({
        success: true,
        data: {
          id: user.id,
          email: user.email,
          role: user.role,
          tenantId: user.tenantId,
        },
      });
    } catch (error) {
      console.error('[Auth] Get me error:', error);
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
// Mock User Functions (Replace with actual database calls)
// ============================================================================

interface MockUser {
  id: string;
  email: string;
  password: string;
  role: typeof USER_ROLE;
  tenantId: string;
}

// Mock user database
const mockUsers: MockUser[] = [
  {
    id: 'user-001',
    email: 'user@example.com',
    password: 'password123', // In production, use hashed passwords
    role: USER_ROLE,
    tenantId: 'tenant-001',
  },
];

async function authenticateUser(
  email: string,
  password: string
): Promise<MockUser | null> {
  const user = mockUsers.find((u) => u.email === email);
  if (user && user.password === password) {
    return user;
  }
  return null;
}

async function getUserById(id: string): Promise<MockUser | null> {
  return mockUsers.find((u) => u.id === id) || null;
}

export default router;
