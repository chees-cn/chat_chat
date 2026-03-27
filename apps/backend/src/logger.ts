/**
 * Structured Logging Service
 * 
 * Provides Winston-based logging with:
 * - JSON format for production
 * - Correlation ID tracking via AsyncLocalStorage
 * - Request context propagation
 * - Multiple log levels (error, warn, info, debug)
 */

import winston from 'winston';
import { AsyncLocalStorage } from 'async_hooks';
import { randomUUID } from 'crypto';
import type { Request, Response, NextFunction } from 'express';

// ============================================================================
// Types & Interfaces
// ============================================================================

export interface LogContext {
  correlationId?: string;
  requestId?: string;
  userId?: string;
  tenantId?: string;
  path?: string;
  method?: string;
  [key: string]: unknown;
}

// ============================================================================
// AsyncLocalStorage for Context Propagation
// ============================================================================

const asyncStorage = new AsyncLocalStorage<LogContext>();

/**
 * Get the current logging context from AsyncLocalStorage
 */
export function getLogContext(): LogContext {
  return asyncStorage.getStore() || {};
}

/**
 * Run a function within a logging context
 */
export function runWithContext<T>(context: LogContext, fn: () => T): T {
  return asyncStorage.run(context, fn);
}

// ============================================================================
// Winston Configuration
// ============================================================================

const { combine, timestamp, json, printf, colorize, errors } = winston.format;

const isProduction = process.env.NODE_ENV === 'production';
const logLevel = process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug');

/**
 * Create format that injects correlation ID and other context
 */
const contextFormat = winston.format((info) => {
  const context = getLogContext();
  
  // Add correlation ID if present
  if (context.correlationId) {
    info.correlationId = context.correlationId;
  }
  
  // Add other context fields
  if (context.userId) {
    info.userId = context.userId;
  }
  
  if (context.tenantId) {
    info.tenantId = context.tenantId;
  }
  
  if (context.requestId) {
    info.requestId = context.requestId;
  }
  
  // Add service name
  info.service = 'backend';
  
  return info;
});

/**
 * Development format: human-readable with colors
 */
const developmentFormat = combine(
  contextFormat(),
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  errors({ stack: true }),
  printf(({ level, message, timestamp, correlationId, service, stack, ...metadata }) => {
    const correlationPart = correlationId ? ` [${correlationId}]` : '';
    const metaStr = Object.keys(metadata).length > 0 
      ? ' ' + JSON.stringify(metadata, null, 2) 
      : '';
    const stackStr = stack ? `\n${stack}` : '';
    return `${timestamp} [${service}]${correlationPart} ${level}: ${message}${metaStr}${stackStr}`;
  })
);

/**
 * Production format: JSON for structured logging
 */
const productionFormat = combine(
  contextFormat(),
  timestamp(),
  errors({ stack: true }),
  json()
);

/**
 * Create Winston logger instance
 */
export const logger = winston.createLogger({
  level: logLevel,
  defaultMeta: {
    service: 'backend',
    environment: process.env.NODE_ENV || 'development',
  },
  transports: [
    new winston.transports.Console({
      format: isProduction ? productionFormat : developmentFormat,
    }),
  ],
  // Exit on error: false prevents the logger from crashing the process
  exitOnError: false,
});

// ============================================================================
// Correlation ID Middleware
// ============================================================================

/**
 * Express middleware to extract or generate correlation ID
 * 
 * Checks for X-Correlation-ID header, falls back to generating a new UUID.
 * Also captures request context (method, path, user info from auth).
 */
export function correlationIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Extract correlation ID from header or generate new one
  const correlationId = 
    (req.headers['x-correlation-id'] as string) || 
    (req.headers['x-request-id'] as string) || 
    randomUUID();
  
  // Set correlation ID in response header for client tracking
  res.setHeader('x-correlation-id', correlationId);
  
  // Build log context from request
  const context: LogContext = {
    correlationId,
    requestId: randomUUID(),
    path: req.path,
    method: req.method,
  };
  
  // Add user context if authenticated
  if ((req as any).auth) {
    const auth = (req as any).auth;
    context.userId = auth.userId;
    context.tenantId = auth.tenantId;
  }
  
  // Run the rest of the request handling within this context
  runWithContext(context, () => {
    // Log the incoming request
    logger.info('Request started', {
      method: req.method,
      path: req.path,
      query: req.query,
      userAgent: req.headers['user-agent'],
      ip: req.ip || req.socket.remoteAddress,
    });
    
    // Track response time and log on finish
    const startTime = Date.now();
    
    res.on('finish', () => {
      const duration = Date.now() - startTime;
      const logData = {
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        duration: `${duration}ms`,
      };
      
      if (res.statusCode >= 500) {
        logger.error('Request completed with server error', logData);
      } else if (res.statusCode >= 400) {
        logger.warn('Request completed with client error', logData);
      } else {
        logger.info('Request completed', logData);
      }
    });
    
    next();
  });
}

/**
 * Express middleware for request logging (lightweight version)
 * Use this instead of correlationIdMiddleware if you don't need full context tracking
 */
export function requestLoggingMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const correlationId = 
    (req.headers['x-correlation-id'] as string) || 
    randomUUID();
  
  res.setHeader('x-correlation-id', correlationId);
  
  const context: LogContext = {
    correlationId,
    path: req.path,
    method: req.method,
  };
  
  runWithContext(context, () => {
    logger.info(`${req.method} ${req.path}`);
    next();
  });
}

// ============================================================================
// Helper Functions for Manual Context Management
// ============================================================================

/**
 * Create a child logger with additional default context
 */
export function createChildLogger(context: LogContext): winston.Logger {
  return logger.child(context);
}

/**
 * Log an error with full context
 */
export function logError(
  message: string, 
  error: Error | unknown, 
  additionalContext?: Record<string, unknown>
): void {
  const errorInfo: Record<string, unknown> = {
    ...additionalContext,
  };
  
  if (error instanceof Error) {
    errorInfo.errorName = error.name;
    errorInfo.errorMessage = error.message;
    errorInfo.stack = error.stack;
  } else {
    errorInfo.error = String(error);
  }
  
  logger.error(message, errorInfo);
}

/**
 * Log with context - useful when you need to add temporary context
 */
export function logWithContext(
  level: 'error' | 'warn' | 'info' | 'debug',
  message: string,
  context: Record<string, unknown>
): void {
  const currentContext = getLogContext();
  logger.log(level, message, {
    ...currentContext,
    ...context,
  });
}

// ============================================================================
// Stream interface for integration with libraries like Morgan
// ============================================================================

export const loggerStream = {
  write: (message: string): void => {
    logger.info(message.trim());
  },
};

export default logger;
