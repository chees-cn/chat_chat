/**
 * JWT Token Service
 * 
 * Handles creation, verification, and rotation of JWT access and refresh tokens.
 */

import { createHmac, randomUUID } from 'crypto';
import type {
  AccessTokenPayload,
  RefreshTokenPayload,
  TokenPair,
  TokenPayload,
} from './types.js';
import {
  ACCESS_TOKEN_EXPIRY_SECONDS,
  REFRESH_TOKEN_EXPIRY_SECONDS,
  JWT_SECRET,
  JWT_ISSUER,
  JWT_AUDIENCE,
} from './config.js';
import { revokeToken, isTokenRevoked, revokeUserTokens } from './revocation.js';
import { TOKEN_TYPE_ACCESS, TOKEN_TYPE_REFRESH } from './types.js';
import type { Role } from './types.js';

// Simple JWT implementation without external dependencies
// In production, consider using jsonwebtoken library

/**
 * Base64 URL encode (JWT compatible)
 */
function base64UrlEncode(str: string): string {
  return Buffer.from(str)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

/**
 * Base64 URL decode (JWT compatible)
 */
function base64UrlDecode(str: string): string {
  // Add padding back
  const padding = '='.repeat((4 - (str.length % 4)) % 4);
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/') + padding;
  return Buffer.from(base64, 'base64').toString('utf-8');
}

/**
 * Create HMAC-SHA256 signature
 */
function hmacSha256(data: string, key: string): string {
  const hmac = createHmac('sha256', key);
  hmac.update(data);
  return hmac.digest('base64');
}

/**
 * Sign a JWT payload
 */
function signJwt(payload: TokenPayload, secret: string): string {
  const header = {
    alg: 'HS256',
    typ: 'JWT',
  };
  
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  
  const signature = hmacSha256(`${encodedHeader}.${encodedPayload}`, secret);
  const encodedSignature = base64UrlEncode(signature);
  
  return `${encodedHeader}.${encodedPayload}.${encodedSignature}`;
}

/**
 * Verify and decode a JWT token
 */
function verifyJwt(token: string, secret: string): TokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }
    
    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    
    // Verify signature
    const expectedSignature = hmacSha256(`${encodedHeader}.${encodedPayload}`, secret);
    const expectedEncodedSignature = base64UrlEncode(expectedSignature);
    
    if (encodedSignature !== expectedEncodedSignature) {
      return null;
    }
    
    // Decode payload
    const payload = JSON.parse(base64UrlDecode(encodedPayload)) as TokenPayload;
    
    // Check expiration
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp < now) {
      return null;
    }
    
    // Check issuer and audience
    if (payload.iss && payload.iss !== JWT_ISSUER) {
      return null;
    }
    
    if (payload.aud && payload.aud !== JWT_AUDIENCE) {
      return null;
    }
    
    return payload;
  } catch (error) {
    return null;
  }
}

/**
 * Generate a unique JWT ID
 */
export function generateTokenId(): string {
  return randomUUID();
}

/**
 * Create an access token
 */
export function createAccessToken(
  userId: string,
  tenantId: string,
  role: Role
): { token: string; payload: AccessTokenPayload } {
  const now = Math.floor(Date.now() / 1000);
  const jti = generateTokenId();
  
  const payload: AccessTokenPayload = {
    sub: userId,
    type: TOKEN_TYPE_ACCESS,
    tenantId,
    role,
    iat: now,
    exp: now + ACCESS_TOKEN_EXPIRY_SECONDS,
    jti,
    iss: JWT_ISSUER,
    aud: JWT_AUDIENCE,
  };
  
  const token = signJwt(payload, JWT_SECRET);
  return { token, payload };
}

/**
 * Create a refresh token
 */
export function createRefreshToken(userId: string): { token: string; payload: RefreshTokenPayload } {
  const now = Math.floor(Date.now() / 1000);
  const jti = generateTokenId();
  
  const payload: RefreshTokenPayload = {
    sub: userId,
    type: TOKEN_TYPE_REFRESH,
    iat: now,
    exp: now + REFRESH_TOKEN_EXPIRY_SECONDS,
    jti,
    iss: JWT_ISSUER,
    aud: JWT_AUDIENCE,
  };
  
  const token = signJwt(payload, JWT_SECRET);
  return { token, payload };
}

/**
 * Create a token pair (access + refresh)
 */
export function createTokenPair(
  userId: string,
  tenantId: string,
  role: Role
): TokenPair {
  const { token: accessToken } = createAccessToken(userId, tenantId, role);
  const { token: refreshToken } = createRefreshToken(userId);
  
  return {
    accessToken,
    refreshToken,
    accessTokenExpiresIn: ACCESS_TOKEN_EXPIRY_SECONDS,
    refreshTokenExpiresIn: REFRESH_TOKEN_EXPIRY_SECONDS,
  };
}

/**
 * Verify an access token
 */
export function verifyAccessToken(token: string): AccessTokenPayload | null {
  const payload = verifyJwt(token, JWT_SECRET);
  
  if (!payload || payload.type !== TOKEN_TYPE_ACCESS) {
    return null;
  }
  
  // Check if token has been revoked
  if (isTokenRevoked(payload.jti)) {
    return null;
  }
  
  return payload as AccessTokenPayload;
}

/**
 * Verify a refresh token
 */
export function verifyRefreshToken(token: string): RefreshTokenPayload | null {
  const payload = verifyJwt(token, JWT_SECRET);
  
  if (!payload || payload.type !== TOKEN_TYPE_REFRESH) {
    return null;
  }
  
  // Check if token has been revoked
  if (isTokenRevoked(payload.jti)) {
    return null;
  }
  
  return payload as RefreshTokenPayload;
}

/**
 * Rotate tokens - issue new token pair and revoke old refresh token
 */
export function rotateTokens(
  refreshTokenPayload: RefreshTokenPayload,
  tenantId: string,
  role: Role
): TokenPair | null {
  // Revoke the old refresh token
  revokeToken(refreshTokenPayload.jti, refreshTokenPayload.sub, TOKEN_TYPE_REFRESH, refreshTokenPayload.exp);
  
  // Create new token pair
  return createTokenPair(refreshTokenPayload.sub, tenantId, role);
}

/**
 * Revoke all tokens for a user (logout from all devices)
 */
export function revokeAllUserTokens(userId: string): void {
  revokeUserTokens(userId);
}

/**
 * Decode token without verification (for debugging)
 */
export function decodeToken(token: string): TokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }
    
    return JSON.parse(base64UrlDecode(parts[1])) as TokenPayload;
  } catch (error) {
    return null;
  }
}

/**
 * Get token expiry date
 */
export function getTokenExpiry(token: string): Date | null {
  const payload = decodeToken(token);
  if (!payload) {
    return null;
  }
  
  return new Date(payload.exp * 1000);
}

/**
 * Check if token is about to expire (within threshold)
 */
export function isTokenExpiringSoon(token: string, thresholdSeconds: number = 60): boolean {
  const payload = decodeToken(token);
  if (!payload) {
    return true;
  }
  
  const now = Math.floor(Date.now() / 1000);
  const timeUntilExpiry = payload.exp - now;
  
  return timeUntilExpiry < thresholdSeconds;
}
