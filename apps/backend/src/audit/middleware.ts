/**
 * Audit Middleware
 * 
 * Express/Fastify middleware for automatically auditing HTTP mutations.
 * Tracks admin actions, privacy operations, and security events.
 */

import {
  AuditAction,
  ResourceType,
  AuditContext,
  Actor,
  ActorType,
} from './types.js';
import { AuditService } from './service.js';
import { redactRequest, redactPII } from '../compliance/redaction.js';

// ============================================================================
// Types
// ============================================================================

export interface RequestLike {
  method: string;
  path: string;
  route?: { path: string };
  params: Record<string, string>;
  query: Record<string, string | string[] | undefined>;
  body?: Record<string, unknown>;
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
  user?: {
    id: string;
    tenantId: string;
    roles: string[];
    type?: ActorType;
  };
  requestId?: string;
}

export interface ResponseLike {
  statusCode: number;
  locals?: Record<string, unknown>;
}

export interface NextFunction {
  (err?: Error): void;
}

export type MiddlewareFunction = (
  req: RequestLike,
  res: ResponseLike,
  next: NextFunction
) => void | Promise<void>;

// ============================================================================
// Route to Action Mapping
// ============================================================================

interface ActionMapping {
  action: AuditAction;
  resourceType: ResourceType;
  extractResourceId?: (req: RequestLike) => string;
  extractBefore?: (req: RequestLike, res: ResponseLike) => Record<string, unknown> | null;
  extractAfter?: (req: RequestLike, res: ResponseLike) => Record<string, unknown> | null;
}

/**
 * Map HTTP routes to audit actions
 */
const ROUTE_MAPPINGS: Array<{
  pattern: RegExp;
  methods: string[];
  mapping: ActionMapping;
}> = [
  // Character routes
  {
    pattern: /\/characters$/,
    methods: ['POST'],
    mapping: {
      action: 'character.create',
      resourceType: 'Character',
      extractAfter: (req) => req.body || null,
    },
  },
  {
    pattern: /\/characters\/[^/]+$/,
    methods: ['PATCH', 'PUT'],
    mapping: {
      action: 'character.update',
      resourceType: 'Character',
      extractResourceId: (req) => req.params.id || req.params.characterId || 'unknown',
      extractAfter: (req) => req.body || null,
    },
  },
  {
    pattern: /\/characters\/[^/]+$/,
    methods: ['DELETE'],
    mapping: {
      action: 'character.delete',
      resourceType: 'Character',
      extractResourceId: (req) => req.params.id || req.params.characterId || 'unknown',
    },
  },
  
  // User routes (admin)
  {
    pattern: /\/admin\/users$/,
    methods: ['POST'],
    mapping: {
      action: 'admin.user_create',
      resourceType: 'User',
      extractAfter: (req) => req.body || null,
    },
  },
  {
    pattern: /\/admin\/users\/[^/]+$/,
    methods: ['PATCH', 'PUT'],
    mapping: {
      action: 'admin.user_update',
      resourceType: 'User',
      extractResourceId: (req) => req.params.id || req.params.userId || 'unknown',
      extractAfter: (req) => req.body || null,
    },
  },
  {
    pattern: /\/admin\/users\/[^/]+$/,
    methods: ['DELETE'],
    mapping: {
      action: 'admin.user_delete',
      resourceType: 'User',
      extractResourceId: (req) => req.params.id || req.params.userId || 'unknown',
    },
  },
  
  // Prompt routes
  {
    pattern: /\/prompts$/,
    methods: ['POST'],
    mapping: {
      action: 'prompt.create',
      resourceType: 'Prompt',
      extractAfter: (req) => req.body || null,
    },
  },
  {
    pattern: /\/prompts\/[^/]+$/,
    methods: ['PATCH', 'PUT'],
    mapping: {
      action: 'prompt.update',
      resourceType: 'Prompt',
      extractResourceId: (req) => req.params.id || req.params.promptId || 'unknown',
      extractAfter: (req) => req.body || null,
    },
  },
  {
    pattern: /\/prompts\/[^/]+\/publish/,
    methods: ['POST'],
    mapping: {
      action: 'prompt.publish',
      resourceType: 'Prompt',
      extractResourceId: (req) => req.params.id || req.params.promptId || 'unknown',
    },
  },
  
  // Memory routes
  {
    pattern: /\/memories\/[^/]+\/moderate/,
    methods: ['POST'],
    mapping: {
      action: 'memory.moderate',
      resourceType: 'Memory',
      extractResourceId: (req) => req.params.id || req.params.memoryId || 'unknown',
    },
  },
  
  // Tenant settings
  {
    pattern: /\/admin\/tenant\/settings/,
    methods: ['PATCH', 'PUT'],
    mapping: {
      action: 'admin.settings_update',
      resourceType: 'TenantSettings',
      extractAfter: (req) => req.body || null,
    },
  },
  
  // Retention policy
  {
    pattern: /\/admin\/retention\/policy/,
    methods: ['PUT'],
    mapping: {
      action: 'retention.policy_update',
      resourceType: 'RetentionPolicy',
      extractAfter: (req) => req.body || null,
    },
  },
  
  // Privacy export
  {
    pattern: /\/privacy\/export/,
    methods: ['POST'],
    mapping: {
      action: 'privacy.export_request',
      resourceType: 'User',
      extractResourceId: (req) => req.user?.id || 'unknown',
    },
  },
  
  // Privacy delete
  {
    pattern: /\/privacy\/delete/,
    methods: ['POST'],
    mapping: {
      action: 'privacy.delete_request',
      resourceType: 'User',
      extractResourceId: (req) => req.user?.id || 'unknown',
    },
  },
];

// ============================================================================
// Helper Functions
// ============================================================================

function getRouteMapping(req: RequestLike): ActionMapping | null {
  const path = req.route?.path || req.path;
  
  for (const route of ROUTE_MAPPINGS) {
    if (route.methods.includes(req.method) && route.pattern.test(path)) {
      return route.mapping;
    }
  }
  
  return null;
}

function extractUserAgent(headers: RequestLike['headers']): string {
  const ua = headers['user-agent'];
  return Array.isArray(ua) ? ua[0] || '' : ua || '';
}

function createActor(req: RequestLike): Actor | null {
  if (!req.user) {
    return null;
  }

  return {
    id: req.user.id,
    type: req.user.type || 'user',
    tenantId: req.user.tenantId,
    roles: req.user.roles || ['user'],
  };
}

function createAuditContext(req: RequestLike): AuditContext | null {
  const actor = createActor(req);
  if (!actor) {
    return null;
  }

  return {
    actor,
    ipAddress: req.ip || 'unknown',
    userAgent: extractUserAgent(req.headers),
    requestId: req.requestId || `${Date.now()}`,
    endpoint: req.path,
  };
}

// ============================================================================
// Middleware Factory
// ============================================================================

export interface AuditMiddlewareOptions {
  auditService: AuditService;
  /** Only audit these HTTP methods (default: POST, PUT, PATCH, DELETE) */
  methods?: string[];
  /** Additional routes to exclude from auditing */
  excludePaths?: RegExp[];
  /** Transform the audit log before saving */
  transform?: (log: AuditLogInput, req: RequestLike, res: ResponseLike) => AuditLogInput;
  /** Called when audit logging fails */
  onError?: (error: Error, req: RequestLike, res: ResponseLike) => void;
}

interface AuditLogInput {
  tenantId: string;
  actorId: string;
  actorType: ActorType;
  action: AuditAction;
  resourceType: ResourceType;
  resourceId: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
  ipAddress: string;
  userAgent: string;
}

/**
 * Create audit middleware for Express/Fastify
 */
export function createAuditMiddleware(options: AuditMiddlewareOptions): MiddlewareFunction {
  const {
    auditService,
    methods = ['POST', 'PUT', 'PATCH', 'DELETE'],
    excludePaths = [],
    transform,
    onError,
  } = options;

  return async (req: RequestLike, res: ResponseLike, next: NextFunction): Promise<void> => {
    // Skip if method not in audit list
    if (!methods.includes(req.method)) {
      return next();
    }

    // Skip excluded paths
    const path = req.route?.path || req.path;
    if (excludePaths.some(pattern => pattern.test(path))) {
      return next();
    }

    // Skip if no user (unauthenticated)
    const context = createAuditContext(req);
    if (!context) {
      return next();
    }

    // Get route mapping
    const mapping = getRouteMapping(req);
    if (!mapping) {
      // No mapping for this route, skip
      return next();
    }

    // Store original values for before state capture
    let beforeState: Record<string, unknown> | null = null;
    if (mapping.extractBefore) {
      try {
        beforeState = mapping.extractBefore(req, res);
      } catch {
        // Ignore extraction errors
      }
    }

    // Capture response data after request completes
    const originalEnd = res.statusCode;
    
    // For async tracking, we need to wait for the response to finish
    // This is a simplified version - in production, use response hooks
    const captureAfter = async (): Promise<void> => {
      try {
        let afterState: Record<string, unknown> | null = null;
        if (mapping.extractAfter) {
          try {
            afterState = mapping.extractAfter(req, res);
          } catch {
            // Ignore extraction errors
          }
        }

        const resourceId = mapping.extractResourceId 
          ? mapping.extractResourceId(req)
          : 'unknown';

        let auditInput: AuditLogInput = {
          tenantId: context.actor.tenantId,
          actorId: context.actor.id,
          actorType: context.actor.type,
          action: mapping.action,
          resourceType: mapping.resourceType,
          resourceId,
          before: beforeState,
          after: afterState,
          metadata: {
            httpMethod: req.method,
            path: req.path,
            statusCode: res.statusCode,
            requestId: context.requestId,
          },
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        };

        // Apply transform if provided
        if (transform) {
          try {
            auditInput = transform(auditInput, req, res);
          } catch (err) {
            console.error('Audit transform error:', err);
          }
        }

        // Create audit log
        await auditService.create(auditInput);
      } catch (err) {
        console.error('Audit logging error:', err);
        if (onError) {
          onError(err instanceof Error ? err : new Error(String(err)), req, res);
        }
      }
    };

    // Hook into response finish
    // Note: In Express, we'd use res.on('finish')
    // This is a simplified version for the interface
    setTimeout(captureAfter, 0);

    next();
  };
}

// ============================================================================
// Specific Middlewares
// ============================================================================

/**
 * Middleware to audit admin mutations only
 */
export function createAdminAuditMiddleware(auditService: AuditService): MiddlewareFunction {
  return createAuditMiddleware({
    auditService,
    methods: ['POST', 'PUT', 'PATCH', 'DELETE'],
    excludePaths: [
      /^\/api\/v1\/users\//,  // Exclude regular user endpoints
      /^\/api\/v1\/chat\//,  // Exclude chat endpoints
    ],
    transform: (log, req) => {
      // Add admin flag to metadata
      return {
        ...log,
        metadata: {
          ...log.metadata,
          isAdminAction: true,
          adminRole: req.user?.roles?.[0],
        },
      };
    },
  });
}

/**
 * Middleware to audit access control failures
 */
export function createAccessAuditMiddleware(auditService: AuditService): MiddlewareFunction {
  return async (req: RequestLike, res: ResponseLike, next: NextFunction): Promise<void> => {
    // Store original status code
    const originalStatus = res.statusCode;

    // Hook into response
    setTimeout(async () => {
      // Check if response indicates access failure
      if (res.statusCode === 403 || res.statusCode === 401) {
        const context = createAuditContext(req);
        if (context) {
          try {
            await auditService.create({
              tenantId: context.actor.tenantId,
              actorId: context.actor.id,
              actorType: context.actor.type,
              action: res.statusCode === 403 ? 'access.forbidden' : 'access.denied',
              resourceType: 'AdminEndpoint',
              resourceId: req.path,
              metadata: {
                httpMethod: req.method,
                path: req.path,
                statusCode: res.statusCode,
                attemptedRoles: context.actor.roles,
              },
              ipAddress: context.ipAddress,
              userAgent: context.userAgent,
            });
          } catch (err) {
            console.error('Access audit logging error:', err);
          }
        }
      }
    }, 0);

    next();
  };
}

/**
 * Higher-order function to wrap a function call with audit logging
 */
export function withAudit<T extends (...args: unknown[]) => unknown>(
  auditService: AuditService,
  options: {
    action: AuditAction;
    resourceType: ResourceType;
    getResourceId: (...args: Parameters<T>) => string;
    getContext: (...args: Parameters<T>) => AuditContext;
    getBefore?: (...args: Parameters<T>) => Record<string, unknown> | null;
    getAfter?: (result: Awaited<ReturnType<T>>, ...args: Parameters<T>) => Record<string, unknown> | null;
  }
): (fn: T, ...args: Parameters<T>) => Promise<Awaited<ReturnType<T>>> {
  return async (fn: T, ...args: Parameters<T>): Promise<Awaited<ReturnType<T>>> => {
    const context = options.getContext(...args);
    const resourceId = options.getResourceId(...args);
    const before = options.getBefore ? options.getBefore(...args) : null;

    let result: Awaited<ReturnType<T>>;
    let error: Error | null = null;

    try {
      result = await fn(...args) as Awaited<ReturnType<T>>;
    } catch (err) {
      error = err instanceof Error ? err : new Error(String(err));
      throw error;
    } finally {
      const after = !error && options.getAfter 
        ? options.getAfter(result!, ...args) 
        : null;

      try {
        await auditService.create({
          tenantId: context.actor.tenantId,
          actorId: context.actor.id,
          actorType: context.actor.type,
          action: options.action,
          resourceType: options.resourceType,
          resourceId,
          before,
          after,
          metadata: {
            success: !error,
            errorMessage: error?.message,
          },
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        });
      } catch (auditErr) {
        console.error('Failed to create audit log:', auditErr);
      }
    }

    return result!;
  };
}

// ============================================================================
// Export
// ============================================================================

export default {
  createAuditMiddleware,
  createAdminAuditMiddleware,
  createAccessAuditMiddleware,
  withAudit,
  getRouteMapping,
  createAuditContext,
};
