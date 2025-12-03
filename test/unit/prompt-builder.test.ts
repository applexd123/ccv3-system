import {
  PromptBuilder,
  buildPrompt,
  type PromptContext,
  type CharacterPromptData,
} from '../../src/core/prompt-builder/index.js';

describe('PromptBuilder', () => {
  const basicCharacter: CharacterPromptData = {
    name: 'Alice',
    description: 'A helpful AI assistant',
    personality: 'Friendly and creative',
    scenario: 'Assisting users with various tasks',
    first_mes: 'Hello! How can I help you today?',
    mes_example: '<START>\n{{user}}: Hi\n{{char}}: Hello there!',
  };

  const basicContext: PromptContext = {
    character: basicCharacter,
    user: 'Bob',
  };

  describe('Basic prompt building', () => {
    test('builds basic system prompt', () => {
      const builder = new PromptBuilder();
      const result = builder.build(basicContext);

      expect(result.systemPrompt).toContain('Character: Alice');
      expect(result.systemPrompt).toContain('Description: A helpful AI assistant');
      expect(result.systemPrompt).toContain('Personality: Friendly and creative');

      builder.free();
    });

    test('includes first message when no history', () => {
      const builder = new PromptBuilder();
      const result = builder.build(basicContext);

      expect(result.messages).toHaveLength(1);
      expect(result.messages[0].role).toBe('assistant');
      expect(result.messages[0].content).toBe('Hello! How can I help you today?');

      builder.free();
    });

    test('adds current input as user message', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        ...basicContext,
        currentInput: 'Tell me a joke',
      };

      const result = builder.build(context);

      const userMessage = result.messages.find((m) => m.role === 'user');
      expect(userMessage).toBeDefined();
      expect(userMessage?.content).toBe('Tell me a joke');

      builder.free();
    });

    test('calculates token counts', () => {
      const builder = new PromptBuilder();
      const result = builder.build(basicContext);

      expect(result.tokens.system).toBeGreaterThan(0);
      expect(result.tokens.messages).toBeGreaterThan(0);
      expect(result.tokens.total).toBe(
        result.tokens.system + result.tokens.messages
      );
      expect(result.tokens.available).toBeGreaterThan(0);

      builder.free();
    });
  });

  describe('CBS macro replacement', () => {
    test('replaces {{char}} in prompts', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        character: {
          name: 'Alice',
          description: '{{char}} is helpful',
        },
        user: 'Bob',
      };

      const result = builder.build(context);

      expect(result.systemPrompt).toContain('Alice is helpful');

      builder.free();
    });

    test('replaces {{user}} in messages', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        character: {
          name: 'Alice',
          first_mes: 'Hello, {{user}}!',
        },
        user: 'Bob',
      };

      const result = builder.build(context);

      expect(result.messages[0].content).toBe('Hello, Bob!');

      builder.free();
    });

    test('applies CBS to current input', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        ...basicContext,
        currentInput: 'I am {{user}}',
      };

      const result = builder.build(context);

      const userMessage = result.messages.find((m) => m.role === 'user');
      expect(userMessage?.content).toBe('I am Bob');

      builder.free();
    });

    test('can disable CBS', () => {
      const builder = new PromptBuilder({ enableCBS: false });
      const context: PromptContext = {
        character: {
          name: 'Alice',
          description: '{{char}} is helpful',
        },
        user: 'Bob',
      };

      const result = builder.build(context);

      expect(result.systemPrompt).toContain('{{char}} is helpful');

      builder.free();
    });
  });

  describe('Lorebook integration', () => {
    test('matches and includes lorebook entries', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        ...basicContext,
        currentInput: 'Tell me about magic',
        lorebookEntries: [
          {
            keys: ['magic'],
            content: '[Magic System: Elements include Fire, Water, Earth, Air]',
            enabled: true,
            insertion_order: 100,
          },
        ],
      };

      const result = builder.build(context);

      expect(result.systemPrompt).toContain('Magic System');
      expect(result.appliedLorebook).toHaveLength(1);
      expect(result.appliedLorebook[0]).toBe('magic');
      expect(result.tokens.lorebook).toBeGreaterThan(0);

      builder.free();
    });

    test('applies CBS to lorebook content', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        ...basicContext,
        currentInput: 'Tell me about magic',
        lorebookEntries: [
          {
            keys: ['magic'],
            content: '{{char}} knows about magic',
            enabled: true,
            insertion_order: 100,
          },
        ],
      };

      const result = builder.build(context);

      expect(result.systemPrompt).toContain('Alice knows about magic');

      builder.free();
    });

    test('respects maxLorebookEntries option', () => {
      const builder = new PromptBuilder({ maxLorebookEntries: 1 });
      const context: PromptContext = {
        ...basicContext,
        currentInput: 'Tell me about magic and spells',
        lorebookEntries: [
          {
            keys: ['magic'],
            content: 'Magic info',
            enabled: true,
            insertion_order: 100,
          },
          {
            keys: ['spell'],
            content: 'Spell info',
            enabled: true,
            insertion_order: 90,
          },
        ],
      };

      const result = builder.build(context);

      expect(result.appliedLorebook).toHaveLength(1);

      builder.free();
    });

    test('skips disabled lorebook entries', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        ...basicContext,
        currentInput: 'Tell me about magic',
        lorebookEntries: [
          {
            keys: ['magic'],
            content: 'Disabled entry',
            enabled: false,
            insertion_order: 100,
          },
        ],
      };

      const result = builder.build(context);

      expect(result.appliedLorebook).toHaveLength(0);

      builder.free();
    });
  });

  describe('Decorator integration', () => {
    test('applies decorators to system prompt', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        ...basicContext,
        decorators: [
          {
            type: 'prefix',
            config: { text: '[SYSTEM] ' },
          },
        ],
      };

      const result = builder.build(context);

      expect(result.systemPrompt.startsWith('[SYSTEM] ')).toBe(true);
      expect(result.appliedDecorators).toContain('prefix');

      builder.free();
    });

    test('collects instructions from decorators', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        ...basicContext,
        decorators: [
          {
            type: 'instruction',
            config: { instruction: 'Be creative' },
          },
        ],
      };

      const result = builder.build(context);

      expect(result.instructions).toContain('Be creative');
      expect(result.systemPrompt).toContain('[Instruction: Be creative]');

      builder.free();
    });

    test('collects metadata from decorators', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        ...basicContext,
        decorators: [
          {
            type: 'metadata',
            config: { data: { version: '1.0', mode: 'creative' } },
          },
        ],
      };

      const result = builder.build(context);

      expect(result.metadata.version).toBe('1.0');
      expect(result.metadata.mode).toBe('creative');

      builder.free();
    });

    test('collects stop sequences from decorators', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        ...basicContext,
        decorators: [
          {
            type: 'stop',
            config: { sequences: ['END', 'STOP'] },
          },
        ],
      };

      const result = builder.build(context);

      expect(result.stopSequences).toContain('END');
      expect(result.stopSequences).toContain('STOP');

      builder.free();
    });

    test('can disable decorators', () => {
      const builder = new PromptBuilder({ enableDecorators: false });
      const context: PromptContext = {
        ...basicContext,
        decorators: [
          {
            type: 'prefix',
            config: { text: '[SYSTEM] ' },
          },
        ],
      };

      const result = builder.build(context);

      expect(result.systemPrompt.startsWith('[SYSTEM] ')).toBe(false);
      expect(result.appliedDecorators).toHaveLength(0);

      builder.free();
    });
  });

  describe('Message history', () => {
    test('includes message history', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        ...basicContext,
        messages: [
          { role: 'user', content: 'Hello' },
          { role: 'assistant', content: 'Hi there!' },
          { role: 'user', content: 'How are you?' },
        ],
      };

      const result = builder.build(context);

      expect(result.messages.length).toBeGreaterThanOrEqual(3);

      builder.free();
    });

    test('appends current input to history', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        ...basicContext,
        messages: [
          { role: 'user', content: 'Hello' },
          { role: 'assistant', content: 'Hi!' },
        ],
        currentInput: 'Tell me more',
      };

      const result = builder.build(context);

      expect(result.messages).toHaveLength(3);
      expect(result.messages[2].role).toBe('user');
      expect(result.messages[2].content).toBe('Tell me more');

      builder.free();
    });
  });

  describe('Options', () => {
    test('excludes personality when disabled', () => {
      const builder = new PromptBuilder({ includePersonality: false });
      const result = builder.build(basicContext);

      expect(result.systemPrompt).not.toContain('Personality:');

      builder.free();
    });

    test('excludes scenario when disabled', () => {
      const builder = new PromptBuilder({ includeScenario: false });
      const result = builder.build(basicContext);

      expect(result.systemPrompt).not.toContain('Scenario:');

      builder.free();
    });

    test('excludes examples when disabled', () => {
      const builder = new PromptBuilder({ includeExamples: false });
      const result = builder.build(basicContext);

      expect(result.systemPrompt).not.toContain('Example Dialogue:');

      builder.free();
    });

    test('respects maxTokens option', () => {
      const builder = new PromptBuilder({ maxTokens: 2048 });
      const result = builder.build(basicContext);

      expect(result.tokens.total).toBeLessThan(2048);

      builder.free();
    });
  });

  describe('Truncation', () => {
    test('truncates to fit within token limit', () => {
      const builder = new PromptBuilder();
      const longMessage = 'This is a very long message. '.repeat(50);
      const context: PromptContext = {
        ...basicContext,
        messages: [
          { role: 'user', content: longMessage },
          { role: 'assistant', content: longMessage },
          { role: 'user', content: longMessage },
          { role: 'assistant', content: longMessage },
          { role: 'user', content: longMessage },
        ],
      };

      const result = builder.build(context);
      const tokenLimit = 500;
      const truncated = builder.truncate(result, tokenLimit);

      expect(truncated.tokens.total).toBeLessThanOrEqual(tokenLimit);
      expect(truncated.tokens.total).toBeLessThan(result.tokens.total);
      // Should have removed messages or truncated system prompt
      expect(
        truncated.messages.length < result.messages.length ||
          truncated.systemPrompt.length < result.systemPrompt.length
      ).toBe(true);

      builder.free();
    });

    test('keeps at least one message', () => {
      const builder = new PromptBuilder();
      const result = builder.build(basicContext);
      const truncated = builder.truncate(result, 10);

      expect(truncated.messages.length).toBeGreaterThanOrEqual(1);

      builder.free();
    });
  });

  describe('System prompt variations', () => {
    test('uses custom system prompt if provided', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        character: {
          name: 'Alice',
          system_prompt: 'Custom system instructions',
        },
        user: 'Bob',
      };

      const result = builder.build(context);

      expect(result.systemPrompt).toContain('Custom system instructions');

      builder.free();
    });

    test('includes post-history instructions', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        character: {
          name: 'Alice',
          post_history_instructions: 'Remember to be concise',
        },
        user: 'Bob',
      };

      const result = builder.build(context);

      expect(result.systemPrompt).toContain('Remember to be concise');

      builder.free();
    });
  });

  describe('Convenience function', () => {
    test('buildPrompt works without explicit builder', () => {
      const result = buildPrompt(basicContext);

      expect(result.systemPrompt).toContain('Character: Alice');
      expect(result.messages.length).toBeGreaterThan(0);
    });

    test('buildPrompt accepts options', () => {
      const result = buildPrompt(basicContext, {
        includePersonality: false,
      });

      expect(result.systemPrompt).not.toContain('Personality:');
    });
  });

  describe('Edge cases', () => {
    test('handles minimal character data', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        character: {
          name: 'Bob',
        },
        user: 'Alice',
      };

      const result = builder.build(context);

      expect(result.systemPrompt).toContain('Character: Bob');

      builder.free();
    });

    test('handles empty messages array', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        ...basicContext,
        messages: [],
      };

      const result = builder.build(context);

      // Should still have first_mes
      expect(result.messages.length).toBeGreaterThan(0);

      builder.free();
    });

    test('handles no current input', () => {
      const builder = new PromptBuilder();
      const context: PromptContext = {
        ...basicContext,
        currentInput: undefined,
      };

      const result = builder.build(context);

      expect(result.messages.length).toBeGreaterThan(0);

      builder.free();
    });
  });
});
