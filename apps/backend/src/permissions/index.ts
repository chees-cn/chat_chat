/**
 * Permission System
 * 
 * Defines and enforces fine-grained permissions for the platform.
 * Supports role-based access control (RBAC) with resource-level conditions.
 */

import {
  Actor,
  ActorType,
  Permission,
  PermissionCheckResult,
  PermissionCondition,
  ResourceType,
  Action,
  Role,
} from '../audit/types.js';

// ============================================================================
// Role Definitions
// ============================================================================

export const ROLES: Role[] = ['owner', 'admin', 'moderator', 'viewer', 'user'];

export const ROLE_HIERARCHY: Record<Role, number> = {
  owner: 100,
  admin: 80,
  moderator: 60,
  viewer: 40,
  user: 20,
};

/**
 * Check if roleA has equal or higher privilege than roleB
 */
export function hasRolePrivilege(roleA: Role, roleB: Role): boolean {
  return ROLE_HIERARCHY[roleA] >= ROLE_HIERARCHY[roleB];
}

// ============================================================================
// Permission Matrix
// ============================================================================

/**
 * Permission matrix defining access rights for each role/resource/action combination.
 * 
 * Format: [resource, action, role, conditions?]
 */
const PERMISSION_MATRIX: Permission[] = [
  // Character permissions
  { resource: 'Character', action: 'create', role: 'owner' },
  { resource: 'Character', action: 'create', role: 'admin' },
  { resource: 'Character', action: 'read', role: 'owner' },
  { resource: 'Character', action: 'read', role: 'admin' },
  { resource: 'Character', action: 'read', role: 'moderator' },
  { resource: 'Character', action: 'read', role: 'viewer' },
  { resource: 'Character', action: 'read', role: 'user' },
  { resource: 'Character', action: 'update', role: 'owner' },
  { resource: 'Character', action: 'update', role: 'admin' },
  { resource: 'Character', action: 'delete', role: 'owner' },
  { resource: 'Character', action: 'delete', role: 'admin' },
  { resource: 'Character', action: 'publish', role: 'owner' },
  { resource: 'Character', action: 'publish', role: 'admin' },
  { resource: 'Character', action: 'list', role: 'owner' },
  { resource: 'Character', action: 'list', role: 'admin' },
  { resource: 'Character', action: 'list', role: 'moderator' },
  { resource: 'Character', action: 'list', role: 'viewer' },
  { resource: 'Character', action: 'list', role: 'user' },

  // User permissions
  { resource: 'User', action: 'create', role: 'admin' },
  { resource: 'User', action: 'read', role: 'owner' },
  { resource: 'User', action: 'read', role: 'admin' },
  { resource: 'User', action: 'read', role: 'moderator' },
  { resource: 'User', action: 'read', role: 'user', conditions: [{ type: 'own_resource' }] },
  { resource: 'User', action: 'update', role: 'owner' },
  { resource: 'User', action: 'update', role: 'admin' },
  { resource: 'User', action: 'update', role: 'user', conditions: [{ type: 'own_resource' }] },
  { resource: 'User', action: 'delete', role: 'admin' },
  { resource: 'User', action: 'delete', role: 'user', conditions: [{ type: 'own_resource' }] },
  { resource: 'User', action: 'export', role: 'user', conditions: [{ type: 'own_resource' }] },
  { resource: 'User', action: 'list', role: 'owner' },
  { resource: 'User', action: 'list', role: 'admin' },
  { resource: 'User', action: 'list', role: 'moderator' },

  // Memory permissions
  { resource: 'Memory', action: 'create', role: 'user', conditions: [{ type: 'own_resource' }] },
  { resource: 'Memory', action: 'read', role: 'owner' },
  { resource: 'Memory', action: 'read', role: 'admin' },
  { resource: 'Memory', action: 'read', role: 'moderator' },
  { resource: 'Memory', action: 'read', role: 'user', conditions: [{ type: 'own_resource' }] },
  { resource: 'Memory', action: 'update', role: 'admin' },
  { resource: 'Memory', action: 'update', role: 'moderator' },
  { resource: 'Memory', action: 'delete', role: 'admin' },
  { resource: 'Memory', action: 'delete', role: 'moderator' },
  { resource: 'Memory', action: 'moderate', role: 'admin' },
  { resource: 'Memory', action: 'moderate', role: 'moderator' },
  { resource: 'Memory', action: 'list', role: 'owner' },
  { resource: 'Memory', action: 'list', role: 'admin' },
  { resource: 'Memory', action: 'list', role: 'moderator' },
  { resource: 'Memory', action: 'list', role: 'user', conditions: [{ type: 'own_resource' }] },

  // Audit Log permissions
  { resource: 'AuditLog', action: 'read', role: 'owner' },
  { resource: 'AuditLog', action: 'read', role: 'admin' },
  { resource: 'AuditLog', action: 'read', role: 'moderator' },
  { resource: 'AuditLog', action: 'read', role: 'user', conditions: [{ type: 'own_resource' }] },
  { resource: 'AuditLog', action: 'export', role: 'owner' },
  { resource: 'AuditLog', action: 'export', role: 'admin' },
  { resource: 'AuditLog', action: 'list', role: 'owner' },
  { resource: 'AuditLog', action: 'list', role: 'admin' },

  // Prompt permissions
  { resource: 'Prompt', action: 'create', role: 'owner' },
  { resource: 'Prompt', action: 'create', role: 'admin' },
  { resource: 'Prompt', action: 'read', role: 'owner' },
  { resource: 'Prompt', action: 'read', role: 'admin' },
  { resource: 'Prompt', action: 'read', role: 'moderator' },
  { resource: 'Prompt', action: 'update', role: 'owner' },
  { resource: 'Prompt', action: 'update', role: 'admin' },
  { resource: 'Prompt', action: 'publish', role: 'owner' },
  { resource: 'Prompt', action: 'publish', role: 'admin' },
  { resource: 'Prompt', action: 'list', role: 'owner' },
  { resource: 'Prompt', action: 'list', role: 'admin' },
  { resource: 'Prompt', action: 'list', role: 'moderator' },

  // Tag permissions
  { resource: 'Tag', action: 'create', role: 'owner' },
  { resource: 'Tag', action: 'create', role: 'admin' },
  { resource: 'Tag', action: 'read', role: 'owner' },
  { resource: 'Tag', action: 'read', role: 'admin' },
  { resource: 'Tag', action: 'read', role: 'moderator' },
  { resource: 'Tag', action: 'update', role: 'owner' },
  { resource: 'Tag', action: 'update', role: 'admin' },
  { resource: 'Tag', action: 'delete', role: 'owner' },
  { resource: 'Tag', action: 'delete', role: 'admin' },
  { resource: 'Tag', action: 'list', role: 'owner' },
  { resource: 'Tag', action: 'list', role: 'admin' },
  { resource: 'Tag', action: 'list', role: 'moderator' },
  { resource: 'Tag', action: 'list', role: 'viewer' },

  // Conversation permissions
  { resource: 'Conversation', action: 'create', role: 'user', conditions: [{ type: 'own_resource' }] },
  { resource: 'Conversation', action: 'read', role: 'owner' },
  { resource: 'Conversation', action: 'read', role: 'admin' },
  { resource: 'Conversation', action: 'read', role: 'user', conditions: [{ type: 'own_resource' }] },
  { resource: 'Conversation', action: 'delete', role: 'admin' },
  { resource: 'Conversation', action: 'delete', role: 'user', conditions: [{ type: 'own_resource' }] },
  { resource: 'Conversation', action: 'export', role: 'user', conditions: [{ type: 'own_resource' }] },
  { resource: 'Conversation', action: 'list', role: 'owner' },
  { resource: 'Conversation', action: 'list', role: 'admin' },
  { resource: 'Conversation', action: 'list', role: 'user', conditions: [{ type: 'own_resource' }] },

  // Tenant Settings permissions
  { resource: 'TenantSettings', action: 'read', role: 'owner' },
  { resource: 'TenantSettings', action: 'read', role: 'admin' },
  { resource: 'TenantSettings', action: 'update', role: 'owner' },

  // Retention Policy permissions
  { resource: 'RetentionPolicy', action: 'read', role: 'owner' },
  { resource: 'RetentionPolicy', action: 'read', role: 'admin' },
  { resource: 'RetentionPolicy', action: 'update', role: 'owner' },

  // Privacy Job permissions
  { resource: 'PrivacyJob', action: 'create', role: 'user', conditions: [{ type: 'own_resource' }] },
  { resource: 'PrivacyJob', action: 'read', role: 'owner' },
  { resource: 'PrivacyJob', action: 'read', role: 'admin' },
  { resource: 'PrivacyJob', action: 'read', role: 'user', conditions: [{ type: 'own_resource' }] },
  { resource: 'PrivacyJob', action: 'update', role: 'user', conditions: [{ type: 'own_resource' }] },
  { resource: 'PrivacyJob', action: 'list', role: 'owner' },
  { resource: 'PrivacyJob', action: 'list', role: 'admin' },
  { resource: 'PrivacyJob', action: 'list', role: 'user', conditions: [{ type: 'own_resource' }] },

  // Legal Hold permissions
  { resource: 'LegalHold', action: 'create', role: 'owner' },
  { resource: 'LegalHold', action: 'read', role: 'owner' },
  { resource: 'LegalHold', action: 'read', role: 'admin' },
  { resource: 'LegalHold', action: 'delete', role: 'owner' },
  { resource: 'LegalHold', action: 'list', role: 'owner' },
  { resource: 'LegalHold', action: 'list', role: 'admin' },
];

// ============================================================================
// Permission Checking
// ============================================================================

interface ResourceWithTenant {
  tenantId?: string;
  userId?: string;
  id?: string;
}

interface PermissionContext {
  /** The resource being accessed */
  resource?: ResourceWithTenant;
  /** Whether there's an active legal hold on the resource */
  hasLegalHold?: boolean;
}

/**
 * Check if conditions are met for a permission
 */
function checkConditions(
  actor: Actor,
  conditions: PermissionCondition[],
  context?: PermissionContext
): { passed: boolean; failed: string[] } {
  const failed: string[] = [];

  for (const condition of conditions) {
    let passed = false;

    switch (condition.type) {
      case 'own_resource':
        // User can only access their own resources
        passed = actor.type === 'user' && 
                 context?.resource?.userId === actor.id;
        if (!passed) {
          failed.push('own_resource');
        }
        break;

      case 'tenant_match':
        // Actor must be in same tenant as resource
        passed = context?.resource?.tenantId === actor.tenantId;
        if (!passed) {
          failed.push('tenant_match');
        }
        break;

      case 'active_legal_hold':
        // Check legal hold status
        const hasHold = context?.hasLegalHold ?? false;
        passed = condition.inverted ? !hasHold : hasHold;
        if (!passed) {
          failed.push(condition.inverted ? 'no_legal_hold' : 'legal_hold');
        }
        break;

      case 'custom':
        // Custom condition function
        try {
          passed = condition.checker(actor, context?.resource);
        } catch {
          passed = false;
        }
        if (!passed) {
          failed.push('custom');
        }
        break;

      default:
        failed.push('unknown_condition');
    }

    if (!passed && !failed.includes('unknown_condition')) {
      // Continue checking other conditions to report all failures
    }
  }

  return { passed: failed.length === 0, failed };
}

/**
 * Check if an actor has permission to perform an action on a resource
 */
export function checkPermission(
  actor: Actor,
  resourceType: ResourceType,
  action: Action,
  context?: PermissionContext
): PermissionCheckResult {
  // Get actor's primary role
  const primaryRole = getPrimaryRole(actor);

  // Find matching permissions
  const matchingPermissions = PERMISSION_MATRIX.filter(
    p => p.resource === resourceType && 
         p.action === action && 
         (p.role === primaryRole || hasRolePrivilege(primaryRole, p.role))
  );

  if (matchingPermissions.length === 0) {
    return {
      allowed: false,
      reason: 'Permission denied',
      requiredRole: getRequiredRole(resourceType, action),
      actualRole: primaryRole,
    };
  }

  // Check each permission
  for (const permission of matchingPermissions) {
    // If no conditions, still check tenant isolation for cross-tenant access
    if (!permission.conditions || permission.conditions.length === 0) {
      // Super admins (owner role) can access cross-tenant
      if (primaryRole === 'owner') {
        return {
          allowed: true,
          actualRole: primaryRole,
        };
      }
      // For other roles, check tenant match if resource has tenantId
      if (context?.resource?.tenantId && context.resource.tenantId !== actor.tenantId) {
        return {
          allowed: false,
          reason: 'Permission denied',
          requiredRole: permission.role,
          actualRole: primaryRole,
          conditionsFailed: ['tenant_match'],
        };
      }
      return {
        allowed: true,
        actualRole: primaryRole,
      };
    }

    // Check conditions
    const { passed, failed } = checkConditions(actor, permission.conditions, context);
    
    if (passed) {
      return {
        allowed: true,
        actualRole: primaryRole,
      };
    }

    // If this was the last permission and it failed conditions
    if (permission === matchingPermissions[matchingPermissions.length - 1]) {
      return {
        allowed: false,
        reason: `Permission conditions not met: ${failed.join(', ')}`,
        requiredRole: permission.role,
        actualRole: primaryRole,
        conditionsFailed: failed,
      };
    }
  }

  return {
    allowed: false,
    reason: 'Permission check failed',
    actualRole: primaryRole,
  };
}

/**
 * Get the primary role from an actor
 */
function getPrimaryRole(actor: Actor): Role {
  // Check roles in order of hierarchy
  const rolePriority: Role[] = ['owner', 'admin', 'moderator', 'viewer', 'user'];
  
  for (const role of rolePriority) {
    if (actor.roles.includes(role)) {
      return role;
    }
  }

  // Default to user
  return 'user';
}

/**
 * Get the required role for a resource/action
 */
function getRequiredRole(resourceType: ResourceType, action: Action): Role | undefined {
  const permission = PERMISSION_MATRIX.find(
    p => p.resource === resourceType && p.action === action
  );
  return permission?.role;
}

/**
 * Check if actor has any of the specified permissions
 */
export function hasAnyPermission(
  actor: Actor,
  permissions: Array<{ resource: ResourceType; action: Action }>,
  context?: PermissionContext
): boolean {
  return permissions.some(p => checkPermission(actor, p.resource, p.action, context).allowed);
}

/**
 * Check if actor has all of the specified permissions
 */
export function hasAllPermissions(
  actor: Actor,
  permissions: Array<{ resource: ResourceType; action: Action }>,
  context?: PermissionContext
): boolean {
  return permissions.every(p => checkPermission(actor, p.resource, p.action, context).allowed);
}

/**
 * Assert permission - throws if not allowed
 */
export function assertPermission(
  actor: Actor,
  resourceType: ResourceType,
  action: Action,
  context?: PermissionContext
): void {
  const result = checkPermission(actor, resourceType, action, context);
  
  if (!result.allowed) {
    const error = new Error(result.reason || 'Permission denied');
    error.name = 'PermissionDeniedError';
    (error as unknown as Record<string, unknown>).code = 'PERMISSION_DENIED';
    (error as unknown as Record<string, unknown>).requiredRole = result.requiredRole;
    (error as unknown as Record<string, unknown>).actualRole = result.actualRole;
    throw error;
  }
}

// ============================================================================
// Role-Based Guards
// ============================================================================

/**
 * Guard function for owner role
 */
export function isOwner(actor: Actor): boolean {
  return actor.roles.includes('owner');
}

/**
 * Guard function for admin role
 */
export function isAdmin(actor: Actor): boolean {
  return actor.roles.includes('admin') || actor.roles.includes('owner');
}

/**
 * Guard function for moderator role
 */
export function isModerator(actor: Actor): boolean {
  return actor.roles.includes('moderator') || isAdmin(actor);
}

/**
 * Guard function for viewer role
 */
export function isViewer(actor: Actor): boolean {
  return actor.roles.includes('viewer') || isModerator(actor);
}

/**
 * Check if actor belongs to the specified tenant
 */
export function isInTenant(actor: Actor, tenantId: string): boolean {
  return actor.tenantId === tenantId;
}

// ============================================================================
// Permission Decorators (for use with frameworks)
// ============================================================================

export interface PermissionDecoratorOptions {
  resource: ResourceType;
  action: Action;
  getResource?: (args: unknown[]) => ResourceWithTenant;
  getActor?: (args: unknown[]) => Actor;
}

/**
 * Create a permission check middleware for methods
 * 
 * Usage:
 * ```typescript
 * class MyService {
 *   @requirePermission({ resource: 'Character', action: 'update' })
 *   async updateCharacter(actor: Actor, characterId: string, data: CharacterData) {
 *     // Only executes if permission check passes
 *   }
 * }
 * ```
 */
export function requirePermission(options: PermissionDecoratorOptions) {
  return function (
    target: unknown,
    propertyKey: string,
    descriptor: PropertyDescriptor
  ) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: unknown[]) {
      const actor = options.getActor ? options.getActor(args) : args[0] as Actor;
      const resource = options.getResource ? options.getResource(args) : undefined;
      
      assertPermission(actor, options.resource, options.action, { resource });
      
      return originalMethod.apply(this, args);
    };

    return descriptor;
  };
}

// ============================================================================
// Export
// ============================================================================

export default {
  ROLES,
  ROLE_HIERARCHY,
  PERMISSION_MATRIX,
  hasRolePrivilege,
  checkPermission,
  hasAnyPermission,
  hasAllPermissions,
  assertPermission,
  isOwner,
  isAdmin,
  isModerator,
  isViewer,
  isInTenant,
  requirePermission,
};
