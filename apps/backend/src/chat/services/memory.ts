/**
 * Memory Service
 * 
 * Database-backed append-only memory storage with retrieval.
 * Implements memory decay, importance weighting, and expiration.
 * 
 * Design principles:
 * - Append-only: Never update memories, create new versions
 * - Weighted decay: Memories lose relevance over time
 * - Multi-factor retrieval: Combines recency, importance, and relevance
 * 
 * @module chat/services/memory
 */

import { eq, and, desc, asc, sql, gte, lte, isNull, or } from 'drizzle-orm';
import { db } from '../../db/client.js';
import * as schema from '../../db/schema.js';
import {
  MemoryService,
  ChatContext,
  MemoryItem,
} from '../types.js';

// ============================================================================
// Configuration
// ============================================================================

export interface MemoryServiceConfig {
  /** Default number of memories to retrieve */
  defaultLimit: number;
  /** Maximum memories to retrieve */
  maxLimit: number;
  /** Decay rate per day (0.0 - 1.0) */
  dailyDecayRate: number;
  /** Minimum weight threshold for retrieval */
  minWeightThreshold: number;
  /** Default importance for new memories */
  defaultImportance: number;
  /** Maximum age for non-explicit memories (days) */
  maxAgeDays: number;
}

const DEFAULT_CONFIG: MemoryServiceConfig = {
  defaultLimit: 10,
  maxLimit: 50,
  dailyDecayRate: 0.05, // 5% decay per day
  minWeightThreshold: 0.1,
  defaultImportance: 0.5,
  maxAgeDays: 90,
};

// ============================================================================
// Memory Scoring
// ============================================================================

interface ScoredMemory extends MemoryItem {
  score: number;
  ageDays: number;
  currentWeight: number;
}

/**
 * Calculate memory age in days
 */
function calculateAgeDays(effectiveDate: Date): number {
  const now = new Date();
  const diffMs = now.getTime() - effectiveDate.getTime();
  return diffMs / (1000 * 60 * 60 * 24);
}

/**
 * Apply time decay to memory weight
 */
function applyDecay(
  baseWeight: number,
  decayRate: number,
  ageDays: number
): number {
  const decayFactor = Math.pow(1 - decayRate, ageDays);
  return baseWeight * decayFactor;
}

/**
 * Calculate relevance score for a memory given a query
 * Uses simple keyword matching (can be enhanced with embeddings)
 */
function calculateRelevanceScore(memory: MemoryItem, query: string): number {
  const queryWords = query.toLowerCase().split(/\s+/).filter(w => w.length > 2);
  const content = memory.content.toLowerCase();

  if (queryWords.length === 0) return 0.5;

  let matches = 0;
  for (const word of queryWords) {
    if (content.includes(word)) {
      matches++;
    }
  }

  // Jaccard similarity approximation
  return matches / queryWords.length;
}

/**
 * Calculate final memory score combining multiple factors
 */
function calculateMemoryScore(
  memory: MemoryItem,
  query: string,
  config: MemoryServiceConfig
): ScoredMemory {
  const ageDays = calculateAgeDays(memory.effectiveDate);

  // Apply decay to weight
  const currentWeight = applyDecay(
    memory.weight,
    memory.decayRate || config.dailyDecayRate,
    ageDays
  );

  // Calculate relevance to query
  const relevance = calculateRelevanceScore(memory, query);

  // Combine factors:
  // - Importance (30%)
  // - Current weight after decay (40%)
  // - Relevance to query (30%)
  const score =
    memory.importance * 0.3 +
    currentWeight * 0.4 +
    relevance * 0.3;

  return {
    ...memory,
    score,
    ageDays,
    currentWeight,
  };
}

// ============================================================================
// Memory Service Implementation
// ============================================================================

export class DatabaseMemoryService implements MemoryService {
  private config: MemoryServiceConfig;

  constructor(config?: Partial<MemoryServiceConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Retrieve relevant memories for a given context and query
   * 
   * Retrieval strategy:
   * 1. Filter by scope (tenant, user, character)
   * 2. Filter out expired memories
   * 3. Calculate scores (importance × decayed-weight × relevance)
   * 4. Sort by score and return top N
   */
  async retrieveRelevantMemories(
    context: ChatContext,
    query: string,
    limit?: number
  ): Promise<MemoryItem[]> {
    const effectiveLimit = Math.min(
      limit || this.config.defaultLimit,
      this.config.maxLimit
    );

    // Calculate cutoff date for max age
    const maxAgeCutoff = new Date();
    maxAgeCutoff.setDate(maxAgeCutoff.getDate() - this.config.maxAgeDays);

    // Fetch candidate memories from database
    const candidates = await db
      .select()
      .from(schema.memoryEvents)
      .where(
        and(
          eq(schema.memoryEvents.tenantId, context.tenantId),
          eq(schema.memoryEvents.userId, context.userId),
          eq(schema.memoryEvents.characterId, context.characterId),
          // Not expired
          or(
            isNull(schema.memoryEvents.expirationDate),
            gte(schema.memoryEvents.expirationDate, new Date())
          ),
          // Within max age (for non-explicit memories)
          or(
            eq(schema.memoryEvents.type, 'explicit'),
            gte(schema.memoryEvents.effectiveDate, maxAgeCutoff)
          )
        )
      )
      .orderBy(desc(schema.memoryEvents.effectiveDate))
      .limit(effectiveLimit * 3); // Fetch more for scoring

    // Convert to MemoryItems and score
    const scoredMemories: ScoredMemory[] = candidates.map(dbMemory => {
      const memory: MemoryItem = {
        id: dbMemory.id,
        type: dbMemory.type as MemoryItem['type'],
        category: dbMemory.category,
        content: dbMemory.content,
        importance: dbMemory.importance,
        weight: dbMemory.weight,
        effectiveDate: dbMemory.effectiveDate,
        expirationDate: dbMemory.expirationDate || undefined,
      };

      return calculateMemoryScore(memory, query, this.config);
    });

    // Filter by minimum weight threshold and sort by score
    const relevantMemories = scoredMemories
      .filter(m => m.currentWeight >= this.config.minWeightThreshold)
      .sort((a, b) => b.score - a.score)
      .slice(0, effectiveLimit);

    // Return without score metadata
    return relevantMemories.map(({ score, ageDays, currentWeight, ...memory }) => memory);
  }

  /**
   * Store a new memory
   * 
   * Append-only design: Always creates a new record, never updates existing
   */
  async storeMemory(
    context: ChatContext,
    memory: Omit<MemoryItem, 'id'>,
    sourceMessageId?: string
  ): Promise<MemoryItem> {
    const now = new Date();
    const id = this.generateId();

    // Calculate expiration if not provided
    let expirationDate = memory.expirationDate;
    if (!expirationDate && memory.type !== 'explicit') {
      // Non-explicit memories expire based on importance
      const daysToLive = Math.max(7, memory.importance * 90); // 7 to 90 days
      expirationDate = new Date(now);
      expirationDate.setDate(expirationDate.getDate() + daysToLive);
    }

    // Insert into database
    await db.insert(schema.memoryEvents).values({
      id,
      tenantId: context.tenantId,
      userId: context.userId,
      characterId: context.characterId,
      type: memory.type,
      category: memory.category || 'general',
      content: memory.content,
      importance: memory.importance,
      weight: memory.weight,
      decayRate: memory.decayRate || this.config.dailyDecayRate,
      sourceMessageId: sourceMessageId || null,
      sourceEventIds: '[]', // Could track derivation chain
      effectiveDate: memory.effectiveDate || now,
      expirationDate: expirationDate || null,
      createdAt: now,
    });

    return {
      id,
      ...memory,
      expirationDate: expirationDate || undefined,
    };
  }

  /**
   * Retrieve memories by category
   */
  async getMemoriesByCategory(
    context: ChatContext,
    category: string,
    limit?: number
  ): Promise<MemoryItem[]> {
    const memories = await db
      .select()
      .from(schema.memoryEvents)
      .where(
        and(
          eq(schema.memoryEvents.tenantId, context.tenantId),
          eq(schema.memoryEvents.userId, context.userId),
          eq(schema.memoryEvents.characterId, context.characterId),
          eq(schema.memoryEvents.category, category),
          or(
            isNull(schema.memoryEvents.expirationDate),
            gte(schema.memoryEvents.expirationDate, new Date())
          )
        )
      )
      .orderBy(desc(schema.memoryEvents.weight))
      .limit(limit || this.config.defaultLimit);

    return memories.map(m => this.dbToMemoryItem(m));
  }

  /**
   * Get recent memories within a time window
   */
  async getRecentMemories(
    context: ChatContext,
    daysBack: number,
    limit?: number
  ): Promise<MemoryItem[]> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysBack);

    const memories = await db
      .select()
      .from(schema.memoryEvents)
      .where(
        and(
          eq(schema.memoryEvents.tenantId, context.tenantId),
          eq(schema.memoryEvents.userId, context.userId),
          eq(schema.memoryEvents.characterId, context.characterId),
          gte(schema.memoryEvents.effectiveDate, cutoffDate)
        )
      )
      .orderBy(desc(schema.memoryEvents.effectiveDate))
      .limit(limit || this.config.defaultLimit);

    return memories.map(m => this.dbToMemoryItem(m));
  }

  /**
   * Update memory weight (creates new memory with updated weight)
   * 
   * Note: Since memory is append-only, this creates a reinforcement memory
   * rather than updating the original.
   */
  async reinforceMemory(
    context: ChatContext,
    memoryId: string,
    weightDelta: number,
    reason?: string
  ): Promise<MemoryItem | null> {
    // Fetch original memory
    const [original] = await db
      .select()
      .from(schema.memoryEvents)
      .where(
        and(
          eq(schema.memoryEvents.id, memoryId),
          eq(schema.memoryEvents.tenantId, context.tenantId)
        )
      )
      .limit(1);

    if (!original) return null;

    // Create reinforcement memory
    const reinforcedWeight = Math.min(1.0, original.weight + weightDelta);
    const newImportance = Math.min(1.0, original.importance + weightDelta * 0.5);

    const reinforcedMemory: Omit<MemoryItem, 'id'> = {
      type: 'derived',
      category: 'reinforcement',
      content: `Reinforced: ${original.content}${reason ? ` (${reason})` : ''}`,
      importance: newImportance,
      weight: reinforcedWeight,
      effectiveDate: new Date(),
    };

    return this.storeMemory(context, reinforcedMemory, original.sourceMessageId || undefined);
  }

  /**
   * Compact old memories into summaries
   * 
   * This is called by a background job to compress old memories
   * into higher-level summaries for long-term retention.
   */
  async compactMemories(
    context: ChatContext,
    summaryType: 'daily' | 'weekly' | 'monthly',
    periodStart: Date,
    periodEnd: Date
  ): Promise<string | null> {
    // Fetch memories in period
    const memories = await db
      .select()
      .from(schema.memoryEvents)
      .where(
        and(
          eq(schema.memoryEvents.tenantId, context.tenantId),
          eq(schema.memoryEvents.userId, context.userId),
          eq(schema.memoryEvents.characterId, context.characterId),
          gte(schema.memoryEvents.effectiveDate, periodStart),
          lte(schema.memoryEvents.effectiveDate, periodEnd)
        )
      )
      .orderBy(asc(schema.memoryEvents.effectiveDate));

    if (memories.length === 0) return null;

    // Create summary content
    const summaryContent = this.generateSummary(memories);

    // Store summary
    const summaryId = this.generateId();
    await db.insert(schema.memorySummaries).values({
      id: summaryId,
      tenantId: context.tenantId,
      userId: context.userId,
      characterId: context.characterId,
      summaryType,
      title: `${summaryType.charAt(0).toUpperCase() + summaryType.slice(1)} Summary: ${periodStart.toISOString().split('T')[0]}`,
      content: summaryContent,
      coveredEventIds: JSON.stringify(memories.map(m => m.id)),
      eventCount: memories.length,
      periodStart,
      periodEnd,
      isActive: true,
      replacedById: null,
      createdAt: new Date(),
    });

    return summaryId;
  }

  /**
   * Delete expired memories (soft delete by marking as expired)
   * 
   * Called by background cleanup job.
   */
  async cleanupExpiredMemories(context: ChatContext): Promise<number> {
    const now = new Date();

    // Find expired memories
    const expired = await db
      .select({ id: schema.memoryEvents.id })
      .from(schema.memoryEvents)
      .where(
        and(
          eq(schema.memoryEvents.tenantId, context.tenantId),
          eq(schema.memoryEvents.userId, context.userId),
          eq(schema.memoryEvents.characterId, context.characterId),
          lte(schema.memoryEvents.expirationDate, now)
        )
      );

    // Mark as expired (or delete based on policy)
    // For now, we'll keep them but they won't be retrieved
    // In production, might want to archive or delete

    return expired.length;
  }

  // ============================================================================
  // Private Helpers
  // ============================================================================

  private dbToMemoryItem(dbMemory: schema.MemoryEvent): MemoryItem {
    return {
      id: dbMemory.id,
      type: dbMemory.type as MemoryItem['type'],
      category: dbMemory.category,
      content: dbMemory.content,
      importance: dbMemory.importance,
      weight: dbMemory.weight,
      effectiveDate: dbMemory.effectiveDate,
      expirationDate: dbMemory.expirationDate || undefined,
    };
  }

  private generateId(): string {
    return `mem_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }

  private generateSummary(memories: schema.MemoryEvent[]): string {
    // Group by category
    const byCategory = new Map<string, schema.MemoryEvent[]>();
    for (const m of memories) {
      const list = byCategory.get(m.category) || [];
      list.push(m);
      byCategory.set(m.category, list);
    }

    // Build summary
    const parts: string[] = [
      `Summary of ${memories.length} memories:`,
      '',
    ];

    for (const [category, items] of byCategory) {
      parts.push(`## ${category}`);
      for (const item of items.slice(0, 5)) { // Top 5 per category
        parts.push(`- ${item.content.substring(0, 100)}${item.content.length > 100 ? '...' : ''}`);
      }
      if (items.length > 5) {
        parts.push(`- ... and ${items.length - 5} more`);
      }
      parts.push('');
    }

    return parts.join('\n');
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

export function createMemoryService(
  config?: Partial<MemoryServiceConfig>
): MemoryService {
  return new DatabaseMemoryService(config);
}
