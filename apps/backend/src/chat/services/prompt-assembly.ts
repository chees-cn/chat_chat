/**
 * Prompt Assembly Service
 * 
 * Layered prompt composition with token management.
 * Retrieves character configuration and assembles prompts
 * with proper context layering and token budgeting.
 * 
 * @module chat/services/prompt-assembly
 */

import { eq, and, desc } from 'drizzle-orm';
import { db } from '../../db/client.js';
import * as schema from '../../db/schema.js';
import {
  PromptAssemblyService,
  ChatContext,
  ChatMessage,
  MemoryItem,
  EmotionState,
  TagState,
  PromptAssembly,
} from '../types.js';

// ============================================================================
// Token Management
// ============================================================================

const TOKEN_ESTIMATE_CHARS_PER_TOKEN = 4; // Rough estimate: 4 chars ≈ 1 token

interface TokenBudget {
  total: number;
  system: number;
  context: number;
  history: number;
  current: number;
}

interface LayerConfig {
  priority: number;
  maxTokens: number;
  required: boolean;
}

// Default token budget allocation
const DEFAULT_TOKEN_BUDGET: TokenBudget = {
  total: 4096,
  system: 500,
  context: 1500,
  history: 1500,
  current: 596,
};

// Layer configurations by priority
const LAYER_CONFIG: Record<string, LayerConfig> = {
  system: { priority: 1, maxTokens: 500, required: true },
  persona: { priority: 2, maxTokens: 800, required: true },
  emotion: { priority: 3, maxTokens: 400, required: false },
  memory: { priority: 4, maxTokens: 600, required: false },
  tags: { priority: 5, maxTokens: 300, required: false },
};

// ============================================================================
// Token Utilities
// ============================================================================

function estimateTokens(text: string): number {
  return Math.ceil(text.length / TOKEN_ESTIMATE_CHARS_PER_TOKEN);
}

function truncateToTokens(text: string, maxTokens: number): string {
  const maxChars = maxTokens * TOKEN_ESTIMATE_CHARS_PER_TOKEN;
  if (text.length <= maxChars) return text;
  return text.substring(0, maxChars - 3) + '...';
}

function truncateMessagesToFit(
  messages: ChatMessage[],
  maxTokens: number
): ChatMessage[] {
  let totalTokens = 0;
  const result: ChatMessage[] = [];

  // Process from most recent to oldest
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    const msgTokens = estimateTokens(msg.content);

    if (totalTokens + msgTokens > maxTokens && result.length > 0) {
      break;
    }

    totalTokens += msgTokens;
    result.unshift(msg);

    if (totalTokens >= maxTokens) {
      break;
    }
  }

  return result;
}

// ============================================================================
// Prompt Layer Builders
// ============================================================================

interface PromptLayers {
  system: string;
  persona: string;
  emotion: string;
  memory: string;
  tags: string;
  task: string;
}

/**
 * Build the persona layer from character configuration
 */
function buildPersonaLayer(character: schema.Character): string {
  const persona = character.persona as Record<string, unknown> || {};

  const parts: string[] = [];

  // Basic identity
  parts.push(`You are ${character.name}.`);

  if (character.description) {
    parts.push(character.description);
  }

  // Persona traits
  if (persona.personality) {
    parts.push(`Personality: ${persona.personality}`);
  }

  if (persona.background) {
    parts.push(`Background: ${persona.background}`);
  }

  if (persona.speechPattern) {
    parts.push(`Speech Pattern: ${persona.speechPattern}`);
  }

  if (persona.goals) {
    parts.push(`Goals: ${persona.goals}`);
  }

  return parts.join('\n');
}

/**
 * Build the emotion layer from current emotional state
 */
function buildEmotionLayer(emotionState: EmotionState): string {
  const parts: string[] = ['Current Emotional State:'];

  // Emotion dimensions
  parts.push(`- Trust in user: ${(emotionState.trust * 100).toFixed(0)}%`);
  parts.push(`- Affection toward user: ${(emotionState.affection * 100).toFixed(0)}%`);
  parts.push(`- Emotional valence: ${emotionState.valence > 0 ? 'positive' : emotionState.valence < 0 ? 'negative' : 'neutral'}`);
  parts.push(`- Arousal level: ${(emotionState.arousal * 100).toFixed(0)}%`);
  parts.push(`- Overall intensity: ${(emotionState.intensity * 100).toFixed(0)}%`);

  // Relationship stage
  const stageDescriptions: Record<string, string> = {
    stranger: 'You have just met this person. Be polite but reserved.',
    acquaintance: 'You are getting to know each other. Be friendly but not overly familiar.',
    friend: 'You are friends. Be warm and supportive.',
    close: 'You are close friends. Be intimate and deeply caring.',
    intimate: 'You share a deep bond. Be emotionally open and vulnerable.',
  };

  parts.push(`\nRelationship Stage: ${emotionState.relationshipStage}`);
  parts.push(stageDescriptions[emotionState.relationshipStage] || '');

  return parts.join('\n');
}

/**
 * Build the memory layer from retrieved memories
 */
function buildMemoryLayer(memories: MemoryItem[]): string {
  if (memories.length === 0) {
    return '';
  }

  const parts: string[] = ['Relevant Memories:'];

  for (const memory of memories) {
    const importanceIndicator = memory.importance > 0.8 ? '⭐' :
                               memory.importance > 0.5 ? '•' : '◦';
    parts.push(`${importanceIndicator} ${memory.content}`);

    // Add category context if not 'general'
    if (memory.category && memory.category !== 'general') {
      parts.push(`  (Category: ${memory.category})`);
    }
  }

  return parts.join('\n');
}

/**
 * Build the tags layer from active tag states
 */
function buildTagsLayer(tagStates: TagState[]): string {
  if (tagStates.length === 0) {
    return '';
  }

  const parts: string[] = ['User Context:'];

  for (const tag of tagStates) {
    parts.push(`- ${tag.key}: ${tag.value}`);
  }

  return parts.join('\n');
}

/**
 * Build the task instruction layer
 */
function buildTaskLayer(promptVersion?: schema.PromptVersion): string {
  if (promptVersion?.taskInstructions) {
    return promptVersion.taskInstructions;
  }

  return `Respond naturally as the character. Stay in character at all times.
Be empathetic and emotionally responsive.
Keep responses concise but meaningful.
If you don't know something, express uncertainty in character.`;
}

// ============================================================================
// Prompt Assembly Service
// ============================================================================

export interface PromptAssemblyConfig {
  maxTokens?: number;
  tokenBudget?: Partial<TokenBudget>;
}

export class DatabasePromptAssemblyService implements PromptAssemblyService {
  private config: { maxTokens: number; tokenBudget: TokenBudget };

  constructor(config?: PromptAssemblyConfig) {
    const maxTokens = config?.maxTokens || DEFAULT_TOKEN_BUDGET.total;
    this.config = {
      maxTokens,
      tokenBudget: {
        ...DEFAULT_TOKEN_BUDGET,
        ...config?.tokenBudget,
        total: maxTokens,
      },
    };
  }

  async assemblePrompt(
    context: ChatContext,
    conversationHistory: ChatMessage[],
    memories: MemoryItem[],
    emotionState: EmotionState,
    tagStates: TagState[],
    userMessage: string
  ): Promise<PromptAssembly> {
    // Fetch character and prompt configuration
    const { character, promptVersion } = await this.fetchCharacterConfig(context);

    // Build prompt layers
    const layers = await this.buildLayers(
      character,
      promptVersion,
      emotionState,
      memories,
      tagStates
    );

    // Apply token budgeting
    const assembled = this.applyTokenBudget(layers, conversationHistory, userMessage);

    return assembled;
  }

  private async fetchCharacterConfig(context: ChatContext): Promise<{
    character: schema.Character;
    promptVersion?: schema.PromptVersion;
  }> {
    // Fetch character
    const [character] = await db
      .select()
      .from(schema.characters)
      .where(
        and(
          eq(schema.characters.id, context.characterId),
          eq(schema.characters.tenantId, context.tenantId)
        )
      )
      .limit(1);

    if (!character) {
      throw new Error(`Character not found: ${context.characterId}`);
    }

    // Fetch active prompt version if set
    let promptVersion: schema.PromptVersion | undefined;
    if (character.activePromptVersionId) {
      const [version] = await db
        .select()
        .from(schema.promptVersions)
        .where(
          and(
            eq(schema.promptVersions.id, character.activePromptVersionId),
            eq(schema.promptVersions.tenantId, context.tenantId)
          )
        )
        .limit(1);
      promptVersion = version;
    }

    // If no active version, try to get the latest
    if (!promptVersion) {
      const [latestVersion] = await db
        .select()
        .from(schema.promptVersions)
        .where(
          and(
            eq(schema.promptVersions.characterId, context.characterId),
            eq(schema.promptVersions.tenantId, context.tenantId)
          )
        )
        .orderBy(desc(schema.promptVersions.version))
        .limit(1);
      promptVersion = latestVersion;
    }

    return { character, promptVersion };
  }

  private async buildLayers(
    character: schema.Character,
    promptVersion: schema.PromptVersion | undefined,
    emotionState: EmotionState,
    memories: MemoryItem[],
    tagStates: TagState[]
  ): Promise<PromptLayers> {
    // System layer from prompt version or default
    const system = promptVersion?.systemPrompt ||
      'You are a helpful virtual character assistant. Respond naturally and empathetically.';

    // Persona layer from character
    const persona = buildPersonaLayer(character);

    // Emotion layer
    const emotion = buildEmotionLayer(emotionState);

    // Memory layer
    const memory = buildMemoryLayer(memories);

    // Tags layer
    const tags = buildTagsLayer(tagStates);

    // Task instructions
    const task = buildTaskLayer(promptVersion);

    return { system, persona, emotion, memory, tags, task };
  }

  private applyTokenBudget(
    layers: PromptLayers,
    conversationHistory: ChatMessage[],
    userMessage: string
  ): PromptAssembly {
    const budget = this.config.tokenBudget;
    const contextBlocks: string[] = [];
    let usedTokens = 0;

    // Layer 1: System prompt (highest priority, required)
    const systemTokens = estimateTokens(layers.system);
    if (systemTokens > LAYER_CONFIG.system.maxTokens) {
      layers.system = truncateToTokens(layers.system, LAYER_CONFIG.system.maxTokens);
    }
    usedTokens += Math.min(systemTokens, LAYER_CONFIG.system.maxTokens);

    // Layer 2: Persona (required)
    const personaTokens = estimateTokens(layers.persona);
    if (personaTokens <= budget.context) {
      contextBlocks.push(layers.persona);
      usedTokens += personaTokens;
    }

    // Layer 3: Emotion (optional)
    const emotionTokens = estimateTokens(layers.emotion);
    const remainingForContext = budget.context - (usedTokens - systemTokens);
    if (layers.emotion && emotionTokens <= Math.min(LAYER_CONFIG.emotion.maxTokens, remainingForContext)) {
      contextBlocks.push(layers.emotion);
      usedTokens += emotionTokens;
    }

    // Layer 4: Memories (optional, truncated if needed)
    const memoryTokens = estimateTokens(layers.memory);
    const remainingAfterEmotion = budget.context - (usedTokens - systemTokens);
    if (layers.memory && memoryTokens > 0) {
      const availableTokens = Math.min(LAYER_CONFIG.memory.maxTokens, remainingAfterEmotion);
      if (availableTokens > 50) { // Minimum threshold
        let memoryContent = layers.memory;
        if (memoryTokens > availableTokens) {
          memoryContent = truncateToTokens(layers.memory, availableTokens);
        }
        contextBlocks.push(memoryContent);
        usedTokens += Math.min(memoryTokens, availableTokens);
      }
    }

    // Layer 5: Tags (optional)
    const tagsTokens = estimateTokens(layers.tags);
    const remainingAfterMemory = budget.context - (usedTokens - systemTokens);
    if (layers.tags && tagsTokens <= Math.min(LAYER_CONFIG.tags.maxTokens, remainingAfterMemory)) {
      contextBlocks.push(layers.tags);
      usedTokens += tagsTokens;
    }

    // Layer 6: Task instructions
    const taskTokens = estimateTokens(layers.task);
    const remainingAfterContext = budget.total - usedTokens - budget.current;
    if (taskTokens <= remainingAfterContext) {
      contextBlocks.push(layers.task);
      usedTokens += taskTokens;
    }

    // Truncate conversation history to fit
    const historyTokens = budget.total - usedTokens - budget.current;
    const truncatedHistory = truncateMessagesToFit(conversationHistory, historyTokens);

    // Convert to LLM messages format
    const messages = truncatedHistory.map(m => ({
      role: m.role as 'user' | 'assistant' | 'system',
      content: m.content,
    }));

    // Add current user message
    messages.push({
      role: 'user',
      content: userMessage,
    });

    return {
      systemPrompt: layers.system,
      contextBlocks,
      messages,
    };
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

export function createPromptAssemblyService(
  config?: PromptAssemblyConfig
): PromptAssemblyService {
  return new DatabasePromptAssemblyService(config);
}

export { createPromptAssemblyService as createPromptService };
