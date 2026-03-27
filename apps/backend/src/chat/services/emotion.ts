/**
 * Emotion Service
 * 
 * 5-dimensional emotion state management with transitions and decay.
 * Implements the PAD (Pleasure-Arousal-Dominance) model extended with
 * relationship-specific dimensions (trust, affection).
 * 
 * Dimensions:
 * - Trust: 0.0 (distrust) to 1.0 (complete trust)
 * - Affection: 0.0 (dislike) to 1.0 (deep affection)
 * - Valence: -1.0 (negative) to 1.0 (positive) - emotional direction
 * - Arousal: 0.0 (calm) to 1.0 (excited) - activation level
 * - Intensity: 0.0 (flat) to 1.0 (intense) - overall strength
 * 
 * Features:
 * - State transitions with velocity tracking
 * - Time-based decay toward baseline
 * - Sentiment analysis for user message impact
 * - Relationship stage progression
 * - Snapshot persistence for history
 * 
 * @module chat/services/emotion
 */

import { eq, and, desc, asc, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import * as schema from '../../db/schema.js';
import {
  EmotionService,
  ChatContext,
  EmotionState,
} from '../types.js';

// ============================================================================
// Configuration
// ============================================================================

export interface EmotionServiceConfig {
  /** Decay rate per day (how fast emotions return to baseline) */
  dailyDecayRate: number;
  /** Minimum change to register as significant */
  significanceThreshold: number;
  /** Maximum velocity for stability calculation */
  maxVelocity: number;
  /** Default baseline values */
  baseline: {
    trust: number;
    affection: number;
    valence: number;
    arousal: number;
    intensity: number;
  };
  /** Relationship stage thresholds */
  stageThresholds: {
    stranger: number;
    acquaintance: number;
    friend: number;
    close: number;
    intimate: number;
  };
}

const DEFAULT_CONFIG: EmotionServiceConfig = {
  dailyDecayRate: 0.02, // 2% decay per day
  significanceThreshold: 0.05,
  maxVelocity: 0.5,
  baseline: {
    trust: 0.3,
    affection: 0.2,
    valence: 0.0,
    arousal: 0.4,
    intensity: 0.3,
  },
  stageThresholds: {
    stranger: 0.0,
    acquaintance: 0.2,
    friend: 0.4,
    close: 0.65,
    intimate: 0.85,
  },
};

// ============================================================================
// Sentiment Analysis (Simple keyword-based)
// ============================================================================

interface SentimentResult {
  valenceDelta: number;
  arousalDelta: number;
  trustDelta: number;
  affectionDelta: number;
  confidence: number;
}

// Positive indicators
const POSITIVE_PATTERNS = [
  { pattern: /\b(thank|thanks|grateful|appreciate)\b/gi, valence: 0.3, trust: 0.1 },
  { pattern: /\b(love|adore|care|miss)\b/gi, valence: 0.5, affection: 0.3 },
  { pattern: /\b(great|awesome|amazing|wonderful|fantastic)\b/gi, valence: 0.4, arousal: 0.2 },
  { pattern: /\b(happy|joy|excited|glad|pleased)\b/gi, valence: 0.5, arousal: 0.3 },
  { pattern: /\b(trust|believe|confident|rely)\b/gi, trust: 0.3 },
  { pattern: /\b(friend|friendly|nice|kind|sweet)\b/gi, affection: 0.2, valence: 0.2 },
  { pattern: /\b(help|support|assist)\b/gi, trust: 0.15, valence: 0.1 },
];

// Negative indicators
const NEGATIVE_PATTERNS = [
  { pattern: /\b(hate|despise|loathe)\b/gi, valence: -0.5, affection: -0.3 },
  { pattern: /\b(angry|furious|mad|annoyed)\b/gi, valence: -0.4, arousal: 0.4 },
  { pattern: /\b(sad|depressed|upset|disappointed)\b/gi, valence: -0.4, arousal: -0.1 },
  { pattern: /\b(bad|terrible|awful|horrible)\b/gi, valence: -0.4 },
  { pattern: /\b(distrust|doubt|suspect|suspicious)\b/gi, trust: -0.3 },
  { pattern: /\b(leave|go away|shut up|stop)\b/gi, valence: -0.3, affection: -0.2 },
  { pattern: /\b(worried|anxious|concerned)\b/gi, valence: -0.2, arousal: 0.2 },
];

// Intensity modifiers
const INTENSITY_MODIFIERS = [
  { pattern: /\b(very|really|extremely|incredibly|absolutely)\b/gi, multiplier: 1.5 },
  { pattern: /\b(somewhat|kind of|a bit|slightly)\b/gi, multiplier: 0.5 },
  { pattern: /\b(!{2,}|\?{2,}|OMG|WOW)/gi, multiplier: 1.3 },
];

/**
 * Analyze sentiment of user message
 */
function analyzeSentiment(message: string): SentimentResult {
  let valenceDelta = 0;
  let arousalDelta = 0;
  let trustDelta = 0;
  let affectionDelta = 0;
  let matchCount = 0;

  // Calculate base sentiment from patterns
  for (const { pattern, valence = 0, arousal = 0, trust = 0, affection = 0 } of POSITIVE_PATTERNS) {
    const matches = message.match(pattern);
    if (matches) {
      valenceDelta += valence * matches.length;
      arousalDelta += arousal * matches.length;
      trustDelta += trust * matches.length;
      affectionDelta += affection * matches.length;
      matchCount += matches.length;
    }
  }

  for (const { pattern, valence = 0, arousal = 0, trust = 0, affection = 0 } of NEGATIVE_PATTERNS) {
    const matches = message.match(pattern);
    if (matches) {
      valenceDelta += valence * matches.length;
      arousalDelta += arousal * matches.length;
      trustDelta += trust * matches.length;
      affectionDelta += affection * matches.length;
      matchCount += matches.length;
    }
  }

  // Apply intensity modifiers
  let intensityMultiplier = 1.0;
  for (const { pattern, multiplier } of INTENSITY_MODIFIERS) {
    if (pattern.test(message)) {
      intensityMultiplier *= multiplier;
    }
  }

  // Normalize and apply multiplier
  const normalize = (value: number) => {
    if (matchCount === 0) return 0;
    return Math.max(-0.5, Math.min(0.5, value * intensityMultiplier / Math.sqrt(matchCount + 1)));
  };

  return {
    valenceDelta: normalize(valenceDelta),
    arousalDelta: normalize(arousalDelta),
    trustDelta: normalize(trustDelta),
    affectionDelta: normalize(affectionDelta),
    confidence: Math.min(1, matchCount * 0.2),
  };
}

// ============================================================================
// State Utilities
// ============================================================================

/**
 * Calculate relationship stage based on trust and affection
 */
function calculateRelationshipStage(
  trust: number,
  affection: number,
  thresholds: EmotionServiceConfig['stageThresholds']
): EmotionState['relationshipStage'] {
  const score = (trust + affection) / 2;

  if (score >= thresholds.intimate) return 'intimate';
  if (score >= thresholds.close) return 'close';
  if (score >= thresholds.friend) return 'friend';
  if (score >= thresholds.acquaintance) return 'acquaintance';
  return 'stranger';
}

/**
 * Calculate stability score based on velocity
 */
function calculateStability(velocity: number, maxVelocity: number): number {
  return Math.max(0, 1 - velocity / maxVelocity);
}

/**
 * Clamp value to valid range
 */
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Apply decay toward baseline based on time elapsed
 */
function applyDecay(
  current: number,
  baseline: number,
  decayRate: number,
  daysElapsed: number
): number {
  const decayFactor = Math.pow(1 - decayRate, daysElapsed);
  return baseline + (current - baseline) * decayFactor;
}

// ============================================================================
// Emotion Service Implementation
// ============================================================================

export class DatabaseEmotionService implements EmotionService {
  private config: EmotionServiceConfig;

  constructor(config?: Partial<EmotionServiceConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Get current emotion state for a user-character pair
   * 
   * Returns the most recent emotion snapshot, applying time-based decay
   * if significant time has passed since the last update.
   */
  async getCurrentState(context: ChatContext): Promise<EmotionState> {
    // Fetch most recent snapshot
    const [latestSnapshot] = await db
      .select()
      .from(schema.emotionSnapshots)
      .where(
        and(
          eq(schema.emotionSnapshots.tenantId, context.tenantId),
          eq(schema.emotionSnapshots.userId, context.userId),
          eq(schema.emotionSnapshots.characterId, context.characterId)
        )
      )
      .orderBy(desc(schema.emotionSnapshots.createdAt))
      .limit(1);

    if (!latestSnapshot) {
      // Return default state
      return {
        trust: this.config.baseline.trust,
        affection: this.config.baseline.affection,
        valence: this.config.baseline.valence,
        arousal: this.config.baseline.arousal,
        intensity: this.config.baseline.intensity,
        relationshipStage: 'stranger',
        stabilityScore: 1.0,
      };
    }

    // Calculate time decay
    const daysSinceSnapshot =
      (Date.now() - latestSnapshot.createdAt.getTime()) / (1000 * 60 * 60 * 24);

    // Apply decay to state
    const state: EmotionState = {
      trust: applyDecay(
        latestSnapshot.trust,
        this.config.baseline.trust,
        this.config.dailyDecayRate,
        daysSinceSnapshot
      ),
      affection: applyDecay(
        latestSnapshot.affection,
        this.config.baseline.affection,
        this.config.dailyDecayRate,
        daysSinceSnapshot
      ),
      valence: applyDecay(
        latestSnapshot.valence,
        this.config.baseline.valence,
        this.config.dailyDecayRate,
        daysSinceSnapshot
      ),
      arousal: applyDecay(
        latestSnapshot.arousal,
        this.config.baseline.arousal,
        this.config.dailyDecayRate,
        daysSinceSnapshot
      ),
      intensity: applyDecay(
        latestSnapshot.intensity,
        this.config.baseline.intensity,
        this.config.dailyDecayRate,
        daysSinceSnapshot
      ),
      relationshipStage: calculateRelationshipStage(
        latestSnapshot.trust,
        latestSnapshot.affection,
        this.config.stageThresholds
      ),
      stabilityScore: latestSnapshot.stabilityScore,
    };

    return state;
  }

  /**
   * Update emotion state based on interaction
   * 
   * Analyzes sentiment of user message and assistant response,
   * updates emotion dimensions, and creates a new snapshot.
   */
  async updateState(
    context: ChatContext,
    userMessage: string,
    assistantResponse: string
  ): Promise<EmotionState> {
    // Get current state (with decay applied)
    const currentState = await this.getCurrentState(context);

    // Analyze sentiment
    const sentiment = analyzeSentiment(userMessage);

    // Calculate response-based adjustments
    const responseValence = this.estimateResponseValence(assistantResponse);

    // Apply changes with damping
    const damping = 0.7; // Prevent too rapid changes

    const newTrust = clamp(
      currentState.trust + sentiment.trustDelta * damping,
      0,
      1
    );

    const newAffection = clamp(
      currentState.affection + sentiment.affectionDelta * damping,
      0,
      1
    );

    const newValence = clamp(
      currentState.valence + (sentiment.valenceDelta + responseValence) * damping,
      -1,
      1
    );

    const newArousal = clamp(
      currentState.arousal + sentiment.arousalDelta * damping,
      0,
      1
    );

    // Intensity based on magnitude of changes
    const changeMagnitude = Math.abs(sentiment.valenceDelta) +
                           Math.abs(sentiment.arousalDelta) +
                           Math.abs(sentiment.trustDelta) * 0.5 +
                           Math.abs(sentiment.affectionDelta) * 0.5;
    const newIntensity = clamp(
      this.config.baseline.intensity + changeMagnitude * 2,
      0,
      1
    );

    // Calculate new relationship stage
    const newStage = calculateRelationshipStage(
      newTrust,
      newAffection,
      this.config.stageThresholds
    );

    // Calculate transition velocity
    const velocity = Math.sqrt(
      Math.pow(newTrust - currentState.trust, 2) +
      Math.pow(newAffection - currentState.affection, 2) +
      Math.pow(newValence - currentState.valence, 2) +
      Math.pow(newArousal - currentState.arousal, 2)
    );

    // Calculate stability
    const stabilityScore = calculateStability(velocity, this.config.maxVelocity);

    const newState: EmotionState = {
      trust: newTrust,
      affection: newAffection,
      valence: newValence,
      arousal: newArousal,
      intensity: newIntensity,
      relationshipStage: newStage,
      stabilityScore,
    };

    // Persist snapshot
    await this.createSnapshot(context, newState, velocity, 'user_input');

    return newState;
  }

  /**
   * Create a persistent snapshot of emotion state
   */
  async createSnapshot(
    context: ChatContext,
    state: EmotionState,
    velocity?: number,
    triggerType?: 'user_input' | 'time_decay' | 'memory_recall' | 'strategy_rule'
  ): Promise<string> {
    const snapshotId = this.generateId();
    const now = new Date();

    await db.insert(schema.emotionSnapshots).values({
      id: snapshotId,
      tenantId: context.tenantId,
      userId: context.userId,
      characterId: context.characterId,
      trust: state.trust,
      affection: state.affection,
      valence: state.valence,
      arousal: state.arousal,
      intensity: state.intensity,
      relationshipStage: state.relationshipStage,
      triggerType: triggerType || 'user_input',
      triggerMessageId: null, // Could be set if tracking specific message
      stabilityScore: state.stabilityScore,
      transitionVelocity: velocity || 0,
      createdAt: now,
    });

    return snapshotId;
  }

  /**
   * Get emotion history for a user-character pair
   */
  async getEmotionHistory(
    context: ChatContext,
    limit?: number
  ): Promise<Array<EmotionState & { createdAt: Date; snapshotId: string }>> {
    const snapshots = await db
      .select()
      .from(schema.emotionSnapshots)
      .where(
        and(
          eq(schema.emotionSnapshots.tenantId, context.tenantId),
          eq(schema.emotionSnapshots.userId, context.userId),
          eq(schema.emotionSnapshots.characterId, context.characterId)
        )
      )
      .orderBy(desc(schema.emotionSnapshots.createdAt))
      .limit(limit || 100);

    return snapshots.map(s => ({
      snapshotId: s.id,
      trust: s.trust,
      affection: s.affection,
      valence: s.valence,
      arousal: s.arousal,
      intensity: s.intensity,
      relationshipStage: s.relationshipStage as EmotionState['relationshipStage'],
      stabilityScore: s.stabilityScore,
      createdAt: s.createdAt,
    }));
  }

  /**
   * Apply time-based decay to emotion state
   * 
   * Called periodically to update states that haven't been active.
   */
  async applyTimeDecay(context: ChatContext): Promise<EmotionState | null> {
    const currentState = await this.getCurrentState(context);

    // Check if any significant decay has occurred
    const totalDrift = Math.abs(currentState.trust - this.config.baseline.trust) +
                       Math.abs(currentState.affection - this.config.baseline.affection) +
                       Math.abs(currentState.valence - this.config.baseline.valence);

    if (totalDrift < this.config.significanceThreshold) {
      return null; // No significant change
    }

    // Create decay-triggered snapshot
    await this.createSnapshot(context, currentState, 0, 'time_decay');

    return currentState;
  }

  /**
   * Get emotion statistics for analytics
   */
  async getEmotionStats(
    context: ChatContext,
    daysBack: number = 30
  ): Promise<{
    averageTrust: number;
    averageAffection: number;
    averageValence: number;
    averageIntensity: number;
    stageProgression: Array<{ stage: string; enteredAt: Date }>;
    volatility: number;
  }> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysBack);

    const snapshots = await db
      .select()
      .from(schema.emotionSnapshots)
      .where(
        and(
          eq(schema.emotionSnapshots.tenantId, context.tenantId),
          eq(schema.emotionSnapshots.userId, context.userId),
          eq(schema.emotionSnapshots.characterId, context.characterId),
          sql`${schema.emotionSnapshots.createdAt} >= ${cutoffDate}`
        )
      )
      .orderBy(asc(schema.emotionSnapshots.createdAt));

    if (snapshots.length === 0) {
      return {
        averageTrust: this.config.baseline.trust,
        averageAffection: this.config.baseline.affection,
        averageValence: this.config.baseline.valence,
        averageIntensity: this.config.baseline.intensity,
        stageProgression: [],
        volatility: 0,
      };
    }

    // Calculate averages
    const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;

    const averageTrust = avg(snapshots.map(s => s.trust));
    const averageAffection = avg(snapshots.map(s => s.affection));
    const averageValence = avg(snapshots.map(s => s.valence));
    const averageIntensity = avg(snapshots.map(s => s.intensity));

    // Track stage progression
    const stageProgression: Array<{ stage: string; enteredAt: Date }> = [];
    let lastStage: string | null = null;

    for (const snapshot of snapshots) {
      if (snapshot.relationshipStage !== lastStage) {
        stageProgression.push({
          stage: snapshot.relationshipStage,
          enteredAt: snapshot.createdAt,
        });
        lastStage = snapshot.relationshipStage;
      }
    }

    // Calculate volatility (average velocity)
    const velocities = snapshots.map(s => s.transitionVelocity).filter(v => v > 0);
    const volatility = velocities.length > 0 ? avg(velocities) : 0;

    return {
      averageTrust,
      averageAffection,
      averageValence,
      averageIntensity,
      stageProgression,
      volatility,
    };
  }

  // ============================================================================
  // Private Helpers
  // ============================================================================

  /**
   * Estimate valence from assistant response
   * Used to align emotions with what the character expressed
   */
  private estimateResponseValence(response: string): number {
    const sentiment = analyzeSentiment(response);
    return sentiment.valenceDelta * 0.3; // Dampened effect
  }

  private generateId(): string {
    return `emo_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

export function createEmotionService(
  config?: Partial<EmotionServiceConfig>
): EmotionService {
  return new DatabaseEmotionService(config);
}
