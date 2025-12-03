import { CBSParser } from '../cbs-parser/CBSParser.js';
import { TokenCounter } from '../token-counter/TokenCounter.js';
import { LorebookMatcher } from '../lorebook-matcher/LorebookMatcher.js';
import { DecoratorEngine } from '../decorator-engine/DecoratorEngine.js';
import type { AppliedDecoratorsResult } from '../decorator-engine/types.js';
import type {
  PromptContext,
  PromptBuilderOptions,
  BuiltPrompt,
  Message,
} from './types.js';

/**
 * Prompt Builder
 * Combines all core engines to build final prompts
 */
export class PromptBuilder {
  private options: Required<PromptBuilderOptions>;
  private cbsParser: CBSParser;
  private tokenCounter: TokenCounter;
  private lorebookMatcher: LorebookMatcher;
  private decoratorEngine: DecoratorEngine;

  constructor(options: PromptBuilderOptions = {}) {
    this.options = {
      maxTokens: 4096,
      reserveTokens: 512,
      model: 'gpt-4',
      includeExamples: true,
      includeScenario: true,
      includePersonality: true,
      maxLorebookEntries: 20,
      messageFormat: '{name}: {content}',
      enableCBS: true,
      enableDecorators: true,
      ...options,
    };

    this.cbsParser = new CBSParser();
    this.tokenCounter = new TokenCounter({ model: this.options.model });
    this.lorebookMatcher = new LorebookMatcher({
      maxEntries: this.options.maxLorebookEntries,
    });
    this.decoratorEngine = new DecoratorEngine();
  }

  /**
   * Build prompt from context
   */
  build(context: PromptContext): BuiltPrompt {
    // 1. Build system prompt
    let systemPrompt = this.buildSystemPrompt(context);

    // 2. Apply CBS macros to system prompt
    if (this.options.enableCBS) {
      systemPrompt = this.applyCBS(systemPrompt, context);
    }

    // 3. Match and apply lorebook entries
    const lorebookContent: string[] = [];
    const appliedLorebook: string[] = [];

    if (context.lorebookEntries && context.lorebookEntries.length > 0) {
      const matchText = this.buildMatchText(context);
      const matchedEntries = this.lorebookMatcher.match(
        context.lorebookEntries,
        { text: matchText }
      );

      for (const entry of matchedEntries) {
        let content = entry.content;
        if (this.options.enableCBS) {
          content = this.applyCBS(content, context);
        }
        lorebookContent.push(content);
        appliedLorebook.push(entry.keys.join(', '));
      }
    }

    // 4. Build messages
    const messages = this.buildMessages(context);

    // 5. Apply decorators
    let decoratorResult: AppliedDecoratorsResult = {
      text: systemPrompt,
      metadata: {},
      instructions: [],
      systemMessages: [],
      stopSequences: [],
      appliedDecorators: [],
    };

    if (this.options.enableDecorators && context.decorators) {
      decoratorResult = this.decoratorEngine.apply(context.decorators, {
        text: systemPrompt,
        char: context.character.name,
        user: context.user,
      });
      systemPrompt = decoratorResult.text;
    }

    // 6. Combine system prompt with lorebook
    if (lorebookContent.length > 0) {
      systemPrompt = systemPrompt + '\n\n' + lorebookContent.join('\n\n');
    }

    // 7. Add decorator instructions to system prompt
    if (decoratorResult.instructions.length > 0) {
      systemPrompt =
        systemPrompt +
        '\n\n' +
        decoratorResult.instructions
          .map((i) => `[Instruction: ${i}]`)
          .join('\n');
    }

    // 8. Calculate tokens
    const systemTokens = this.tokenCounter.count(systemPrompt);
    const messagesTokens = messages.reduce(
      (sum, msg) => sum + this.tokenCounter.count(msg.content),
      0
    );
    const lorebookTokens = lorebookContent.reduce(
      (sum, content) => sum + this.tokenCounter.count(content),
      0
    );
    const totalTokens = systemTokens + messagesTokens;
    const availableTokens = this.options.maxTokens - totalTokens;

    // 9. Build result
    return {
      systemPrompt,
      messages,
      tokens: {
        system: systemTokens,
        messages: messagesTokens,
        lorebook: lorebookTokens,
        total: totalTokens,
        available: Math.max(0, availableTokens - this.options.reserveTokens),
      },
      appliedLorebook,
      appliedDecorators: decoratorResult.appliedDecorators,
      metadata: decoratorResult.metadata,
      instructions: decoratorResult.instructions,
      stopSequences: decoratorResult.stopSequences,
      temperature: decoratorResult.temperature,
      maxTokens: decoratorResult.maxTokens,
    };
  }

  /**
   * Build system prompt from character data
   */
  private buildSystemPrompt(context: PromptContext): string {
    const parts: string[] = [];

    // System prompt (if provided)
    if (context.character.system_prompt) {
      parts.push(context.character.system_prompt);
    }

    // Character name
    parts.push(`Character: ${context.character.name}`);

    // Description
    if (context.character.description) {
      parts.push(`Description: ${context.character.description}`);
    }

    // Personality
    if (this.options.includePersonality && context.character.personality) {
      parts.push(`Personality: ${context.character.personality}`);
    }

    // Scenario
    if (this.options.includeScenario && context.character.scenario) {
      parts.push(`Scenario: ${context.character.scenario}`);
    }

    // Example messages
    if (this.options.includeExamples && context.character.mes_example) {
      parts.push(`Example Dialogue:\n${context.character.mes_example}`);
    }

    // Post-history instructions
    if (context.character.post_history_instructions) {
      parts.push(context.character.post_history_instructions);
    }

    return parts.join('\n\n');
  }

  /**
   * Build messages from context
   */
  private buildMessages(context: PromptContext): Message[] {
    const messages: Message[] = [];

    // Include conversation history
    if (context.messages && context.messages.length > 0) {
      messages.push(...context.messages);
    }

    // Add first message if no history
    if (messages.length === 0 && context.character.first_mes) {
      let firstMessage = context.character.first_mes;
      if (this.options.enableCBS) {
        firstMessage = this.applyCBS(firstMessage, context);
      }

      messages.push({
        role: 'assistant',
        name: context.character.name,
        content: firstMessage,
      });
    }

    // Add current user input
    if (context.currentInput) {
      let input = context.currentInput;
      if (this.options.enableCBS) {
        input = this.applyCBS(input, context);
      }

      messages.push({
        role: 'user',
        name: context.user,
        content: input,
      });
    }

    return messages;
  }

  /**
   * Build text for lorebook matching
   */
  private buildMatchText(context: PromptContext): string {
    const parts: string[] = [];

    // Include current input
    if (context.currentInput) {
      parts.push(context.currentInput);
    }

    // Include recent messages
    if (context.messages) {
      const recentMessages = context.messages.slice(-5);
      for (const msg of recentMessages) {
        parts.push(msg.content);
      }
    }

    // Include scenario
    if (context.character.scenario) {
      parts.push(context.character.scenario);
    }

    return parts.join(' ');
  }

  /**
   * Apply CBS macro replacement
   */
  private applyCBS(text: string, context: PromptContext): string {
    return this.cbsParser.parse(text, {
      char: context.character.name,
      user: context.user,
      seed: context.seed,
      ...context.customVariables,
    });
  }

  /**
   * Truncate prompt to fit within token limit
   */
  truncate(prompt: BuiltPrompt, maxTokens: number): BuiltPrompt {
    // Start by removing oldest messages
    const messages = [...prompt.messages];
    let messagesTokens = messages.reduce(
      (sum, msg) => sum + this.tokenCounter.count(msg.content),
      0
    );

    while (
      prompt.tokens.system + messagesTokens > maxTokens &&
      messages.length > 1
    ) {
      // Keep at least one message
      const removed = messages.shift();
      if (removed) {
        messagesTokens -= this.tokenCounter.count(removed.content);
      }
    }

    // Recalculate total
    let totalTokens = prompt.tokens.system + messagesTokens;

    // If still over limit, truncate system prompt
    if (totalTokens > maxTokens) {
      const systemBudget = maxTokens - messagesTokens;
      const truncatedSystem = this.tokenCounter.truncate(
        prompt.systemPrompt,
        Math.max(1, systemBudget)
      );
      const systemTokens = this.tokenCounter.count(truncatedSystem);

      return {
        ...prompt,
        systemPrompt: truncatedSystem,
        messages,
        tokens: {
          ...prompt.tokens,
          system: systemTokens,
          messages: messagesTokens,
          total: systemTokens + messagesTokens,
        },
      };
    }

    return {
      ...prompt,
      messages,
      tokens: {
        ...prompt.tokens,
        messages: messagesTokens,
        total: totalTokens,
      },
    };
  }

  /**
   * Free resources
   */
  free(): void {
    this.tokenCounter.free();
  }
}

/**
 * Convenience function for building prompts
 */
export function buildPrompt(
  context: PromptContext,
  options?: PromptBuilderOptions
): BuiltPrompt {
  const builder = new PromptBuilder(options);
  const result = builder.build(context);
  builder.free();
  return result;
}
