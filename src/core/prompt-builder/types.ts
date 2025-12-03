/**
 * Prompt Builder Types
 * Combines all core engines to build final prompts
 */

import type { LorebookEntry } from '../lorebook-matcher/types.js';
import type { Decorator } from '../decorator-engine/types.js';

/**
 * Character data for prompt building
 */
export interface CharacterPromptData {
  /** Character name */
  name: string;

  /** Character description */
  description?: string;

  /** Personality */
  personality?: string;

  /** Scenario */
  scenario?: string;

  /** First message */
  first_mes?: string;

  /** Example messages */
  mes_example?: string;

  /** Alternate greetings */
  alternate_greetings?: string[];

  /** System prompt */
  system_prompt?: string;

  /** Post-history instructions */
  post_history_instructions?: string;

  /** Tags */
  tags?: string[];

  /** Character version */
  character_version?: string;
}

/**
 * Message in conversation history
 */
export interface Message {
  /** Message role */
  role: 'system' | 'user' | 'assistant';

  /** Message content */
  content: string;

  /** Optional: Message name */
  name?: string;

  /** Optional: Metadata */
  metadata?: Record<string, any>;
}

/**
 * Prompt building context
 */
export interface PromptContext {
  /** Character data */
  character: CharacterPromptData;

  /** User name */
  user: string;

  /** Conversation history */
  messages?: Message[];

  /** Current user input (if any) */
  currentInput?: string;

  /** Lorebook entries to consider */
  lorebookEntries?: LorebookEntry[];

  /** Decorators to apply */
  decorators?: Decorator[];

  /** Custom variables for CBS replacement */
  customVariables?: Record<string, string>;

  /** Seed for deterministic operations */
  seed?: string;
}

/**
 * Prompt builder options
 */
export interface PromptBuilderOptions {
  /** Maximum total tokens */
  maxTokens?: number;

  /** Reserve tokens for response */
  reserveTokens?: number;

  /** Model name for token counting */
  model?: string;

  /** Include example messages */
  includeExamples?: boolean;

  /** Include scenario */
  includeScenario?: boolean;

  /** Include personality */
  includePersonality?: boolean;

  /** Maximum lorebook entries */
  maxLorebookEntries?: number;

  /** Message format template */
  messageFormat?: string;

  /** Enable CBS macro replacement */
  enableCBS?: boolean;

  /** Enable decorators */
  enableDecorators?: boolean;
}

/**
 * Built prompt result
 */
export interface BuiltPrompt {
  /** System prompt */
  systemPrompt: string;

  /** Formatted messages */
  messages: Message[];

  /** Token count information */
  tokens: {
    system: number;
    messages: number;
    lorebook: number;
    total: number;
    available: number;
  };

  /** Applied lorebook entries */
  appliedLorebook: string[];

  /** Applied decorators */
  appliedDecorators: string[];

  /** Metadata from decorators */
  metadata: Record<string, any>;

  /** Instructions from decorators */
  instructions: string[];

  /** Stop sequences */
  stopSequences: string[];

  /** Temperature override */
  temperature?: number;

  /** Max tokens override */
  maxTokens?: number;
}

/**
 * Prompt section weights
 */
export interface SectionWeights {
  system: number;
  personality: number;
  scenario: number;
  examples: number;
  lorebook: number;
  history: number;
}
