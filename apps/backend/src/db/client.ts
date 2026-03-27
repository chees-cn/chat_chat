/**
 * Database Client
 * 
 * Drizzle ORM setup for SQLite with better-sqlite3 driver.
 * Compatible with the migration strategy for future PostgreSQL migration.
 * 
 * @module db/client
 */

import { drizzle } from 'drizzle-orm/better-sqlite3';
import Database from 'better-sqlite3';
import type { Database as DatabaseType } from 'better-sqlite3';
import * as schema from './schema.js';

// Database file path - configurable via environment
const DB_PATH = process.env.DATABASE_URL?.replace('sqlite:', '') || './data/app.db';

// Initialize SQLite database
const sqlite: DatabaseType = new Database(DB_PATH, {
  verbose: process.env.NODE_ENV === 'development' ? console.log : undefined,
});

// Enable WAL mode for better concurrency
sqlite.exec('PRAGMA journal_mode = WAL;');
sqlite.exec('PRAGMA foreign_keys = ON;');
sqlite.exec('PRAGMA synchronous = NORMAL;');

// Export typed Drizzle client
export const db = drizzle(sqlite, { schema });

// Export raw database for migrations
export { sqlite };

// Export schema for type inference
export * from './schema.js';

// Type exports
export type DatabaseClient = typeof db;
