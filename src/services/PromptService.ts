import { CharacterService } from './CharacterService.js';
import { PromptBuilder } from '../core/prompt-builder/PromptBuilder.js';
import type {
  PromptContext,
  PromptBuilderOptions,
  BuiltPrompt,
  Message,
  CharacterPromptData,
} from '../core/prompt-builder/types.js';
import type { LorebookEntry } from '../core/lorebook-matcher/types.js';
import type { Decorator } from '../core/decorator-engine/types.js';
import type { CharacterWithRelations } from '../types/ccv3.js';

/**
 * Generate prompt input
 */
export interface GeneratePromptInput {
  /** Character ID */
  characterId: number;

  /** User name */
  user: string;

  /** Current user input (optional) */
  currentInput?: string;

  /** Conversation history */
  messages?: Message[];

  /** Custom variables for CBS */
  customVariables?: Record<string, string>;

  /** Seed for deterministic operations */
  seed?: string;

  /** Decorators to apply */
  decorators?: Decorator[];

  /** Prompt builder options */
  options?: PromptBuilderOptions;
}

/**
 * Chat message input
 */
export interface ChatMessageInput {
  /** Character ID */
  characterId: number;

  /** User name */
  user: string;

  /** User's message */
  message: string;

  /** Previous messages in conversation */
  history?: Message[];

  /** Use alternate greeting */
  useAlternateGreeting?: boolean;

  /** Options */
  options?: PromptBuilderOptions;
}

/**
 * Chat response
 */
export interface ChatResponse {
  /** Built prompt */
  prompt: BuiltPrompt;

  /** Character data */
  character: CharacterWithRelations;

  /** Suggested parameters */
  suggested: {
    temperature?: number;
    maxTokens?: number;
    stopSequences: string[];
  };
}

/**
 * Prompt Service
 * Business logic for prompt generation
 */
export class PromptService {
  private characterService: CharacterService;

  constructor() {
    this.characterService = new CharacterService();
  }

  /**
   * Generate prompt for character
   */
  async generatePrompt(input: GeneratePromptInput): Promise<BuiltPrompt> {
    // Get character
    const character = await this.characterService.getById(input.characterId);
    if (!character) {
      throw new Error('Character not found');
    }

    // Convert character to prompt data
    const characterData = this.characterToPromptData(character);

    // Get lorebook entries
    const lorebookEntries = this.extractLorebookEntries(character);

    // Build context
    const context: PromptContext = {
      character: characterData,
      user: input.user,
      currentInput: input.currentInput,
      messages: input.messages,
      lorebookEntries,
      decorators: input.decorators,
      customVariables: input.customVariables,
      seed: input.seed,
    };

    // Build prompt
    const builder = new PromptBuilder(input.options);
    const prompt = builder.build(context);
    builder.free();

    return prompt;
  }

  /**
   * Generate chat prompt
   */
  async generateChatPrompt(input: ChatMessageInput): Promise<ChatResponse> {
    // Get character
    const character = await this.characterService.getById(input.characterId);
    if (!character) {
      throw new Error('Character not found');
    }

    // Determine greeting
    let firstMessage = character.first_mes;
    if (input.useAlternateGreeting) {
      const altGreeting = await this.characterService.getRandomGreeting(
        input.characterId
      );
      if (altGreeting) {
        firstMessage = altGreeting;
      }
    }

    // Build messages
    const messages: Message[] = [];

    // Add history
    if (input.history && input.history.length > 0) {
      messages.push(...input.history);
    } else if (firstMessage) {
      // Add first message if no history
      messages.push({
        role: 'assistant',
        name: character.name,
        content: firstMessage,
      });
    }

    // Generate prompt
    const prompt = await this.generatePrompt({
      characterId: input.characterId,
      user: input.user,
      currentInput: input.message,
      messages,
      options: input.options,
    });

    // Build response
    return {
      prompt,
      character,
      suggested: {
        temperature: prompt.temperature,
        maxTokens: prompt.maxTokens,
        stopSequences: prompt.stopSequences,
      },
    };
  }

  /**
   * Apply CBS macros to text
   */
  async applyMacros(
    text: string,
    characterId: number,
    user: string,
    customVars?: Record<string, string>
  ): Promise<string> {
    const character = await this.characterService.getById(characterId);
    if (!character) {
      throw new Error('Character not found');
    }

    return this.characterService.applyCBS(text, {
      char: character.name,
      user,
      ...customVars,
    });
  }

  /**
   * Get prompt preview
   */
  async getPromptPreview(
    characterId: number,
    user: string = 'User',
    sampleMessage: string = 'Hello!'
  ): Promise<{
    systemPrompt: string;
    firstMessage: string;
    exampleMessage: string;
    tokens: number;
  }> {
    const prompt = await this.generatePrompt({
      characterId,
      user,
      currentInput: sampleMessage,
      options: {
        maxTokens: 4096,
        includeExamples: true,
      },
    });

    return {
      systemPrompt: prompt.systemPrompt,
      firstMessage: prompt.messages[0]?.content || '',
      exampleMessage: sampleMessage,
      tokens: prompt.tokens.total,
    };
  }

  /**
   * Estimate tokens for character
   */
  async estimateTokens(characterId: number): Promise<{
    system: number;
    firstMessage: number;
    examples: number;
    lorebook: number;
    total: number;
  }> {
    const prompt = await this.generatePrompt({
      characterId,
      user: 'User',
      options: {
        maxTokens: 100000, // Very high to get full prompt
        includeExamples: true,
      },
    });

    return {
      system: prompt.tokens.system - prompt.tokens.lorebook,
      firstMessage: prompt.messages[0]
        ? prompt.tokens.messages
        : 0,
      examples: 0, // TODO: Calculate separately
      lorebook: prompt.tokens.lorebook,
      total: prompt.tokens.total,
    };
  }

  /**
   * Convert character to prompt data
   */
  private characterToPromptData(
    character: CharacterWithRelations
  ): CharacterPromptData {
    return {
      name: character.name,
      description: character.description || undefined,
      personality: character.personality || undefined,
      scenario: character.scenario || undefined,
      first_mes: character.first_mes || undefined,
      mes_example: character.mes_example || undefined,
      alternate_greetings: Array.isArray(character.alternate_greetings)
        ? character.alternate_greetings
        : undefined,
      system_prompt: character.system_prompt || undefined,
      post_history_instructions: character.post_history_instructions || undefined,
      tags: Array.isArray(character.tags) ? character.tags : undefined,
      character_version: character.character_version || undefined,
    };
  }

  /**
   * Extract lorebook entries from character
   */
  private extractLorebookEntries(
    character: CharacterWithRelations
  ): LorebookEntry[] {
    if (!character.lorebook || !character.lorebook.entries) {
      return [];
    }

    return character.lorebook.entries.map((entry) => ({
      keys: Array.isArray(entry.keys) ? entry.keys : [],
      content: entry.content,
      enabled: entry.enabled ?? true,
      insertion_order: entry.insertion_order,
      secondary_keys: Array.isArray(entry.secondary_keys)
        ? entry.secondary_keys
        : undefined,
      case_sensitive: entry.case_sensitive ?? undefined,
      constant: entry.constant ?? undefined,
      selective: entry.selective ?? undefined,
      position: entry.position as 'before_char' | 'after_char' | undefined,
    }));
  }
}
