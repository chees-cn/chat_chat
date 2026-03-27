/**
 * Role-Based Access Control (RBAC)
 * 
 * Implements tenant-aware role checking with separate admin and user contexts.
 */

import type { AuthContext, AdminAuthContext, Role, AdminRole } from './types.js';
import {
  USER_ROLE,
  ADMIN_ROLE,
  MODERATOR_ROLE,
  SUPER_ROLE,
  ADMIN_ROLES,
  ALL_ROLES,
} from './types.js';

// ============================================================================
// Role Hierarchy
// ============================================================================

/**
 * Role hierarchy - higher index = more permissions
 */
const ROLE_HIERARCHY: Record<Role, number> = {
  [USER_ROLE]: 0,
  [ADMIN_ROLE]: 1,
  [MODERATOR_ROLE]: 2,
  [SUPER_ROLE]: 3,
};

/**
 * Check if role A has equal or higher privilege than role B
 */
export function hasRolePrivilege(roleA: Role, roleB: Role): boolean {
  return ROLE_HIERARCHY[roleA] >= ROLE_HIERARCHY[roleB];
}

/**
 * Check if a role is an admin role
 */
export function isAdminRole(role: Role): role is AdminRole {
  return ADMIN_ROLES.includes(role as AdminRole);
}

/**
 * Check if a role is a super admin role
 */
export function isSuperRole(role: Role): boolean {
  return role === SUPER_ROLE;
}

// ============================================================================
// Permission Definitions
// ============================================================================

/**
 * Permission types for the system
 */
export type Permission =
  // User permissions
  | 'user:read'
  | 'user:write'
  | 'user:delete'
  | 'chat:read'
  | 'chat:write'
  | 'character:read'
  | 'profile:read'
  | 'profile:write'
  // Admin permissions
  | 'admin:access'
  | 'character:create'
  | 'character:update'
  | 'character:delete'
  | 'user:manage'
  | 'content:moderate'
  | 'audit:read'
  | 'system:manage';

/**
 * Permission mapping to roles
 */
const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  [USER_ROLE]: [
    'user:read',
    'user:write',
    'chat:read',
    'chat:write',
    'character:read',
    'profile:read',
    'profile:write',
  ],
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

/**
 * Check if a role has a specific permission
 */
export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/**
 * Get all permissions for a role
 */
export function getRolePermissions(role: Role): Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}

// ============================================================================
// Tenant-Aware Authorization
// ============================================================================

/**
 * Check if user can access a tenant's resources
 */
export function canAccessTenant(
  authContext: AuthContext,
  targetTenantId: string
): boolean {
  // Admin roles can access any tenant
  if (isAdminRole(authContext.role)) {
    return true;
  }
  
  // Users can only access their own tenant
  return authContext.tenantId === targetTenantId;
}

/**
 * Check if user can perform action on a resource within tenant
 */
export function canPerformAction(
  authContext: AuthContext,
  permission: Permission,
  targetTenantId?: string
): boolean {
  // Check permission
  if (!hasPermission(authContext.role, permission)) {
    return false;
  }
  
  // Check tenant access if specified
  if (targetTenantId && !canAccessTenant(authContext, targetTenantId)) {
    return false;
  }
  
  return true;
}

// ============================================================================
// Role Checking Functions
// ============================================================================

/**
 * Check if user has required role
 */
export function hasRequiredRole(
  authContext: AuthContext,
  requiredRoles: Role[]
): boolean {
  return requiredRoles.includes(authContext.role);
}

/**
 * Check if user has required role or higher
 */
export function hasRequiredRoleOrHigher(
  authContext: AuthContext,
  minimumRole: Role
): boolean {
  return hasRolePrivilege(authContext.role, minimumRole);
}

/**
 * Assert that context has admin role
 * Returns narrowed type for admin context
 */
export function assertAdminRole(
  authContext: AuthContext
): asserts authContext is AdminAuthContext {
  if (!isAdminRole(authContext.role)) {
    throw new ForbiddenError('Admin access required');
  }
}

/**
 * Assert that context has super admin role
 */
export function assertSuperRole(authContext: AuthContext): void {
  if (!isSuperRole(authContext.role)) {
    throw new ForbiddenError('Super admin access required');
  }
}

// ============================================================================
// Error Classes
// ============================================================================

/**
 * Forbidden error for authorization failures
 */
export class ForbiddenError extends Error {
  constructor(message: string = 'Forbidden') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

/**
 * Unauthorized error for authentication failures
 */
export class UnauthorizedError extends Error {
  constructor(message: string = 'Unauthorized') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

// ============================================================================
// RBAC Helper Functions
// ============================================================================

/**
 * Create a role checker function for middleware
 */
export function createRoleChecker(...allowedRoles: Role[]) {
  return (authContext: AuthContext): boolean => {
    return hasRequiredRole(authContext, allowedRoles);
  };
}

/**
 * Create a permission checker function for middleware
 */
export function createPermissionChecker(...requiredPermissions: Permission[]) {
  return (authContext: AuthContext, targetTenantId?: string): boolean => {
    return requiredPermissions.every((permission) =>
      canPerformAction(authContext, permission, targetTenantId)
    );
  };
}

/**
 * Get role display name
 */
export function getRoleDisplayName(role: Role): string {
  const displayNames: Record<Role, string> = {
    [USER_ROLE]: 'User',
    [ADMIN_ROLE]: 'Admin',
    [MODERATOR_ROLE]: 'Moderator',
    [SUPER_ROLE]: 'Super Admin',
  };
  
  return displayNames[role];
}

/**
 * Validate role string
 */
export function isValidRole(role: string): role is Role {
  return ALL_ROLES.includes(role as Role);
}


