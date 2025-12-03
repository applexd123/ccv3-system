import {
  DecoratorEngine,
  applyDecorators,
  type Decorator,
  type DecoratorContext,
} from '../../src/core/decorator-engine/index.js';

describe('DecoratorEngine', () => {
  const defaultContext: DecoratorContext = {
    text: 'Hello, world!',
    char: 'Alice',
    user: 'Bob',
  };

  describe('Built-in handlers', () => {
    test('prefix decorator adds text before', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'prefix',
          config: { text: '[System] ' },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('[System] Hello, world!');
    });

    test('suffix decorator adds text after', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'suffix',
          config: { text: ' [End]' },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('Hello, world! [End]');
    });

    test('wrap decorator wraps text', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'wrap',
          config: { before: '<<', after: '>>' },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('<<Hello, world!>>');
    });

    test('replace decorator replaces text', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'replace',
          config: { text: 'New text' },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('New text');
    });

    test('instruction decorator adds instructions', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'instruction',
          config: { instruction: 'Be creative' },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.instructions).toContain('Be creative');
    });

    test('instruction decorator handles array', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'instruction',
          config: { instructions: ['Be creative', 'Be concise'] },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.instructions).toHaveLength(2);
      expect(result.instructions).toContain('Be creative');
      expect(result.instructions).toContain('Be concise');
    });

    test('system decorator adds system messages', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'system',
          config: { message: 'You are a helpful assistant' },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.systemMessages).toContain('You are a helpful assistant');
    });

    test('stop decorator adds stop sequences', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'stop',
          config: { sequences: ['END', 'STOP'] },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.stopSequences).toHaveLength(2);
      expect(result.stopSequences).toContain('END');
      expect(result.stopSequences).toContain('STOP');
    });

    test('temperature decorator sets temperature', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'temperature',
          config: { value: 0.8 },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.temperature).toBe(0.8);
    });

    test('max_tokens decorator sets max tokens', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'max_tokens',
          config: { value: 512 },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.maxTokens).toBe(512);
    });

    test('metadata decorator adds metadata', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'metadata',
          config: { data: { foo: 'bar', count: 42 } },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.metadata).toEqual({ foo: 'bar', count: 42 });
    });
  });

  describe('Priority handling', () => {
    test('applies decorators in priority order (high to low)', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'suffix',
          priority: 10,
          config: { text: ' [Low]' },
        },
        {
          type: 'suffix',
          priority: 100,
          config: { text: ' [High]' },
        },
        {
          type: 'suffix',
          priority: 50,
          config: { text: ' [Medium]' },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      // High priority first, then medium, then low
      expect(result.text).toBe('Hello, world! [High] [Medium] [Low]');
    });

    test('uses default priority if not specified', () => {
      const engine = new DecoratorEngine({ defaultPriority: 100 });
      const decorators: Decorator[] = [
        {
          type: 'suffix',
          priority: 50,
          config: { text: ' [Low]' },
        },
        {
          type: 'suffix',
          // No priority specified, should use default (100)
          config: { text: ' [Default]' },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      // Default (100) should come before 50
      expect(result.text).toBe('Hello, world! [Default] [Low]');
    });
  });

  describe('Conditions', () => {
    test('always condition always applies', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'suffix',
          config: { text: ' [Always]' },
          conditions: [{ type: 'always' }],
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('Hello, world! [Always]');
    });

    test('key_match condition matches key in text', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'suffix',
          config: { text: ' [Matched]' },
          conditions: [{ type: 'key_match', value: 'world' }],
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('Hello, world! [Matched]');
    });

    test('key_match condition skips if key not found', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'suffix',
          config: { text: ' [Not Matched]' },
          conditions: [{ type: 'key_match', value: 'missing' }],
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('Hello, world!');
    });

    test('key_match with array matches any key', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'suffix',
          config: { text: ' [Matched]' },
          conditions: [{ type: 'key_match', value: ['missing', 'world', 'absent'] }],
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('Hello, world! [Matched]');
    });

    test('custom condition with function', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'suffix',
          config: { text: ' [Custom]' },
          conditions: [
            {
              type: 'custom',
              fn: (ctx: DecoratorContext) => ctx.text.length > 5,
            },
          ],
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('Hello, world! [Custom]');
    });

    test('all conditions must be met', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'suffix',
          config: { text: ' [All Met]' },
          conditions: [
            { type: 'key_match', value: 'world' },
            { type: 'key_match', value: 'Hello' },
          ],
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('Hello, world! [All Met]');
    });

    test('skips if any condition fails', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'suffix',
          config: { text: ' [Not Applied]' },
          conditions: [
            { type: 'key_match', value: 'world' },
            { type: 'key_match', value: 'missing' },
          ],
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('Hello, world!');
    });
  });

  describe('Custom handlers', () => {
    test('registers and uses custom handler', () => {
      const engine = new DecoratorEngine();

      engine.registerHandler('uppercase', (_config, context) => ({
        text: context.text.toUpperCase(),
      }));

      const decorators: Decorator[] = [
        {
          type: 'uppercase',
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('HELLO, WORLD!');
    });

    test('custom handler receives config', () => {
      const engine = new DecoratorEngine();

      engine.registerHandler('repeat', (config, context) => ({
        text: context.text.repeat(config.times || 1),
      }));

      const decorators: Decorator[] = [
        {
          type: 'repeat',
          config: { times: 3 },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('Hello, world!Hello, world!Hello, world!');
    });

    test('passes custom handlers via options', () => {
      const engine = new DecoratorEngine({
        customHandlers: {
          lowercase: (_config, context) => ({
            text: context.text.toLowerCase(),
          }),
        },
      });

      const decorators: Decorator[] = [
        {
          type: 'lowercase',
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('hello, world!');
    });
  });

  describe('Multiple decorators', () => {
    test('applies multiple decorators in sequence', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'prefix',
          priority: 100,
          config: { text: '[Start] ' },
        },
        {
          type: 'suffix',
          priority: 50,
          config: { text: ' [End]' },
        },
        {
          type: 'instruction',
          priority: 75,
          config: { instruction: 'Be helpful' },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('[Start] Hello, world! [End]');
      expect(result.instructions).toContain('Be helpful');
    });

    test('merges results from multiple decorators', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'instruction',
          config: { instruction: 'Be creative' },
        },
        {
          type: 'instruction',
          config: { instruction: 'Be concise' },
        },
        {
          type: 'system',
          config: { message: 'You are helpful' },
        },
        {
          type: 'metadata',
          config: { data: { version: '1.0' } },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.instructions).toHaveLength(2);
      expect(result.systemMessages).toHaveLength(1);
      expect(result.metadata.version).toBe('1.0');
    });
  });

  describe('Applied decorators tracking', () => {
    test('tracks applied decorator IDs', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          id: 'decorator-1',
          type: 'prefix',
          config: { text: 'A' },
        },
        {
          id: 'decorator-2',
          type: 'suffix',
          config: { text: 'B' },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.appliedDecorators).toContain('decorator-1');
      expect(result.appliedDecorators).toContain('decorator-2');
    });

    test('uses type as fallback if no ID', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'prefix',
          config: { text: 'A' },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.appliedDecorators).toContain('prefix');
    });
  });

  describe('Error handling', () => {
    test('skips decorator with unknown type', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          type: 'unknown_type',
          config: {},
        },
        {
          type: 'suffix',
          config: { text: ' [Valid]' },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('Hello, world! [Valid]');
    });

    test('continues after handler error', () => {
      const engine = new DecoratorEngine();

      engine.registerHandler('error', () => {
        throw new Error('Handler error');
      });

      const decorators: Decorator[] = [
        {
          type: 'error',
        },
        {
          type: 'suffix',
          config: { text: ' [After Error]' },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('Hello, world! [After Error]');
    });
  });

  describe('Convenience function', () => {
    test('applyDecorators works without explicit engine', () => {
      const decorators: Decorator[] = [
        {
          type: 'prefix',
          config: { text: '[System] ' },
        },
      ];

      const result = applyDecorators(decorators, defaultContext);

      expect(result.text).toBe('[System] Hello, world!');
    });

    test('applyDecorators accepts options', () => {
      const decorators: Decorator[] = [
        {
          type: 'custom',
        },
      ];

      const result = applyDecorators(decorators, defaultContext, {
        customHandlers: {
          custom: (_config, context) => ({
            text: context.text + ' [Custom]',
          }),
        },
      });

      expect(result.text).toBe('Hello, world! [Custom]');
    });
  });

  describe('Empty decorators', () => {
    test('handles empty decorators array', () => {
      const engine = new DecoratorEngine();
      const result = engine.apply([], defaultContext);

      expect(result.text).toBe('Hello, world!');
      expect(result.instructions).toHaveLength(0);
      expect(result.systemMessages).toHaveLength(0);
    });

    test('handles decorator without type', () => {
      const engine = new DecoratorEngine();
      const decorators: Decorator[] = [
        {
          config: { text: 'No type' },
        },
      ];

      const result = engine.apply(decorators, defaultContext);

      expect(result.text).toBe('Hello, world!');
    });
  });
});
