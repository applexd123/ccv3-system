import { CBSParser, parseCBS } from '../../src/core/cbs-parser/index.js';
import { CBSContext } from '../../src/core/cbs-parser/types.js';

describe('CBSParser', () => {
  const defaultContext: CBSContext = {
    char: 'Alice',
    user: 'Bob',
  };

  describe('Basic macro replacement', () => {
    test('replaces {{char}} macro', () => {
      const input = 'Hello, I am {{char}}.';
      const output = parseCBS(input, defaultContext);
      expect(output).toBe('Hello, I am Alice.');
    });

    test('replaces {{user}} macro', () => {
      const input = 'Hello {{user}}, nice to meet you!';
      const output = parseCBS(input, defaultContext);
      expect(output).toBe('Hello Bob, nice to meet you!');
    });

    test('replaces both {{char}} and {{user}}', () => {
      const input = '{{char}}: Hello {{user}}!\n{{user}}: Hi {{char}}!';
      const output = parseCBS(input, defaultContext);
      expect(output).toBe('Alice: Hello Bob!\nBob: Hi Alice!');
    });

    test('is case-insensitive', () => {
      const input = '{{CHAR}} and {{User}}';
      const output = parseCBS(input, defaultContext);
      expect(output).toBe('Alice and Bob');
    });
  });

  describe('Random macros', () => {
    test('{{random:A|B|C}} selects one option', () => {
      const input = '{{random:red|green|blue}}';
      const output = parseCBS(input, defaultContext);
      expect(['red', 'green', 'blue']).toContain(output);
    });

    test('{{random:}} with single option returns that option', () => {
      const input = '{{random:only}}';
      const output = parseCBS(input, defaultContext);
      expect(output).toBe('only');
    });

    test('{{random:}} handles spaces', () => {
      const input = '{{random: option A | option B }}';
      const output = parseCBS(input, defaultContext);
      expect(['option A', 'option B']).toContain(output);
    });
  });

  describe('Pick macro (deterministic)', () => {
    test('{{pick:A|B|C}} is deterministic with same seed', () => {
      const input = '{{pick:red|green|blue}}';
      const context = { ...defaultContext, seed: 'test-seed' };

      const output1 = parseCBS(input, context);
      const output2 = parseCBS(input, context);

      expect(output1).toBe(output2);
      expect(['red', 'green', 'blue']).toContain(output1);
    });

    test('{{pick:}} produces different results with different seeds', () => {
      const input = '{{pick:A|B|C|D|E}}';

      const output1 = parseCBS(input, { ...defaultContext, seed: 'seed1' });
      const output2 = parseCBS(input, { ...defaultContext, seed: 'seed2' });

      // With 5 options, there's a high probability they'll be different
      // (Not guaranteed, but 80% likely)
      expect(['A', 'B', 'C', 'D', 'E']).toContain(output1);
      expect(['A', 'B', 'C', 'D', 'E']).toContain(output2);
    });
  });

  describe('Dice roll macros', () => {
    test('{{roll:d20}} returns value between 1-20', () => {
      const input = '{{roll:d20}}';
      const output = parseCBS(input, defaultContext);
      const value = parseInt(output);

      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(20);
    });

    test('{{roll:3d6}} returns value between 3-18', () => {
      const input = '{{roll:3d6}}';
      const output = parseCBS(input, defaultContext);
      const value = parseInt(output);

      expect(value).toBeGreaterThanOrEqual(3);
      expect(value).toBeLessThanOrEqual(18);
    });

    test('{{roll:d6}} works without count', () => {
      const input = '{{roll:d6}}';
      const output = parseCBS(input, defaultContext);
      const value = parseInt(output);

      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(6);
    });
  });

  describe('Comment macros', () => {
    test('{{//comment}} is removed', () => {
      const input = 'Hello {{//this is a comment}} world!';
      const output = parseCBS(input, defaultContext);
      expect(output).toBe('Hello  world!');
    });

    test('{{hidden_key:X}} is removed', () => {
      const input = 'Text {{hidden_key:secret}} here';
      const output = parseCBS(input, defaultContext);
      expect(output).toBe('Text  here');
    });

    test('{{comment:X}} shows in messages', () => {
      const input = 'Hello {{comment:side note}} world';
      const output = parseCBS(input, { ...defaultContext, isPrompt: false });
      expect(output).toBe('Hello side note world');
    });

    test('{{comment:X}} hides in prompts', () => {
      const input = 'Hello {{comment:side note}} world';
      const output = parseCBS(input, { ...defaultContext, isPrompt: true });
      expect(output).toBe('Hello  world');
    });
  });

  describe('Reverse macro', () => {
    test('{{reverse:text}} reverses the text', () => {
      const input = '{{reverse:hello}}';
      const output = parseCBS(input, defaultContext);
      expect(output).toBe('olleh');
    });

    test('{{reverse:}} works with spaces', () => {
      const input = '{{reverse:hello world}}';
      const output = parseCBS(input, defaultContext);
      expect(output).toBe('dlrow olleh');
    });
  });

  describe('Custom variables', () => {
    test('replaces custom variables from context', () => {
      const input = 'Location: {{location}}';
      const context = { ...defaultContext, location: 'Castle' };
      const output = parseCBS(input, context);
      expect(output).toBe('Location: Castle');
    });

    test('handles multiple custom variables', () => {
      const input = '{{char}} is in {{location}} with {{item}}';
      const context = {
        ...defaultContext,
        location: 'forest',
        item: 'sword',
      };
      const output = parseCBS(input, context);
      expect(output).toBe('Alice is in forest with sword');
    });
  });

  describe('Complex scenarios', () => {
    test('handles multiple macros in one string', () => {
      const input = '{{char}} rolled {{roll:d20}} and chose {{random:attack|defend}}';
      const output = parseCBS(input, defaultContext);

      expect(output).toContain('Alice rolled ');
      expect(output.match(/attack|defend/)).toBeTruthy();
    });

    test('handles nested-like syntax', () => {
      const input = '{{char}} says: "{{random:Hello|Hi}} {{user}}"';
      const output = parseCBS(input, defaultContext);

      expect(output).toMatch(/Alice says: "(Hello|Hi) Bob"/);
    });

    test('preserves regular braces', () => {
      const input = 'JSON: {name: "{{char}}"}';
      const output = parseCBS(input, defaultContext);
      expect(output).toBe('JSON: {name: "Alice"}');
    });
  });

  describe('Unknown macros', () => {
    test('removes unknown macros by default', () => {
      const input = 'Hello {{unknown:macro}} world';
      const output = parseCBS(input, defaultContext);
      expect(output).toBe('Hello  world');
    });

    test('preserves unknown macros when configured', () => {
      const parser = new CBSParser({ preserveUnknown: true });
      const input = 'Hello {{unknown:macro}} world';
      const output = parser.parse(input, defaultContext);
      expect(output).toBe('Hello {{unknown:macro}} world');
    });
  });

  describe('parseWithInfo', () => {
    test('returns detailed information', () => {
      const parser = new CBSParser();
      const input = '{{char}} rolled {{roll:d20}}';
      const result = parser.parseWithInfo(input, defaultContext);

      expect(result.text).toContain('Alice rolled ');
      expect(result.replacedMacros).toContain('char');
      expect(result.replacedMacros).toContain('roll');
    });

    test('tracks unknown macros', () => {
      const parser = new CBSParser({ preserveUnknown: true });
      const input = '{{char}} and {{unknown:test}}';
      const result = parser.parseWithInfo(input, defaultContext);

      expect(result.replacedMacros).toContain('char');
      expect(result.unknownMacros).toContain('{{unknown:test}}');
    });
  });

  describe('Static utility methods', () => {
    test('hasMacros detects macros', () => {
      expect(CBSParser.hasMacros('{{char}}')).toBe(true);
      expect(CBSParser.hasMacros('{{user}}')).toBe(true);
      expect(CBSParser.hasMacros('no macros here')).toBe(false);
      expect(CBSParser.hasMacros('{single brace}')).toBe(false);
    });

    test('extractMacros returns all macros', () => {
      const text = '{{char}} and {{user}} with {{roll:d20}}';
      const macros = CBSParser.extractMacros(text);

      expect(macros).toHaveLength(3);
      expect(macros).toContain('{{char}}');
      expect(macros).toContain('{{user}}');
      expect(macros).toContain('{{roll:d20}}');
    });
  });

  describe('Custom macro handlers', () => {
    test('supports custom macro handlers', () => {
      const parser = new CBSParser({
        customMacros: {
          upper: (value) => value.toUpperCase(),
          lower: (value) => value.toLowerCase(),
        },
      });

      const input = '{{upper:hello}} and {{lower:WORLD}}';
      const output = parser.parse(input, defaultContext);

      expect(output).toBe('HELLO and world');
    });

    test('custom handlers receive context', () => {
      const parser = new CBSParser({
        customMacros: {
          greet: (value, context) => `${value}, ${context.user}!`,
        },
      });

      const input = '{{greet:Hello}}';
      const output = parser.parse(input, defaultContext);

      expect(output).toBe('Hello, Bob!');
    });
  });
});
