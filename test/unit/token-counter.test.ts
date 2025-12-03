import { TokenCounter, countTokens, estimateTokens } from '../../src/core/token-counter/index.js';

describe('TokenCounter', () => {
  describe('Basic counting', () => {
    test('counts tokens in simple text', () => {
      const counter = new TokenCounter();
      const text = 'Hello, world!';
      const count = counter.count(text);

      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThan(text.length); // Tokens < characters
      counter.free();
    });

    test('counts tokens in empty string', () => {
      const counter = new TokenCounter();
      expect(counter.count('')).toBe(0);
      counter.free();
    });

    test('counts tokens in long text', () => {
      const counter = new TokenCounter();
      const text = 'The quick brown fox jumps over the lazy dog. '.repeat(10);
      const count = counter.count(text);

      expect(count).toBeGreaterThan(0);
      counter.free();
    });
  });

  describe('Model-specific encoding', () => {
    test('uses cl100k_base for GPT-4', () => {
      const counter = new TokenCounter({ model: 'gpt-4' });
      const text = 'Hello, GPT-4!';
      const count = counter.count(text);

      expect(count).toBeGreaterThan(0);
      counter.free();
    });

    test('uses cl100k_base for GPT-3.5-turbo', () => {
      const counter = new TokenCounter({ model: 'gpt-3.5-turbo' });
      const text = 'Hello, GPT-3.5!';
      const count = counter.count(text);

      expect(count).toBeGreaterThan(0);
      counter.free();
    });

    test('falls back to cl100k_base for unknown model', () => {
      const counter = new TokenCounter({ model: 'unknown-model' });
      const text = 'Hello, unknown!';
      const count = counter.count(text);

      expect(count).toBeGreaterThan(0);
      counter.free();
    });
  });

  describe('countWithInfo', () => {
    test('returns detailed information', () => {
      const counter = new TokenCounter();
      const text = 'Hello, world!';
      const result = counter.countWithInfo(text);

      expect(result.tokens).toBeGreaterThan(0);
      expect(result.characters).toBe(text.length);
      expect(result.encoding).toBe('cl100k_base');
      expect(result.tokensPerChar).toBeGreaterThan(0);
      expect(result.tokensPerChar).toBeLessThan(1);
      counter.free();
    });

    test('handles empty string', () => {
      const counter = new TokenCounter();
      const result = counter.countWithInfo('');

      expect(result.tokens).toBe(0);
      expect(result.characters).toBe(0);
      expect(result.tokensPerChar).toBe(0);
      counter.free();
    });
  });

  describe('countAll', () => {
    test('counts tokens in array of texts', () => {
      const counter = new TokenCounter();
      const texts = ['Hello', 'world', 'foo', 'bar'];
      const total = counter.countAll(texts);

      expect(total).toBeGreaterThan(0);
      expect(total).toBe(
        texts.reduce((sum, text) => sum + counter.count(text), 0)
      );
      counter.free();
    });

    test('handles empty array', () => {
      const counter = new TokenCounter();
      expect(counter.countAll([])).toBe(0);
      counter.free();
    });
  });

  describe('truncate', () => {
    test('truncates text to token limit', () => {
      const counter = new TokenCounter();
      const text = 'The quick brown fox jumps over the lazy dog.';
      const maxTokens = 5;

      const truncated = counter.truncate(text, maxTokens);
      const truncatedCount = counter.count(truncated);

      expect(truncatedCount).toBeLessThanOrEqual(maxTokens);
      expect(truncated.length).toBeLessThan(text.length);
      counter.free();
    });

    test('returns original text if within limit', () => {
      const counter = new TokenCounter();
      const text = 'Hello!';
      const maxTokens = 100;

      const truncated = counter.truncate(text, maxTokens);

      expect(truncated).toBe(text);
      counter.free();
    });

    test('handles empty string', () => {
      const counter = new TokenCounter();
      const truncated = counter.truncate('', 10);

      expect(truncated).toBe('');
      counter.free();
    });
  });

  describe('chunk', () => {
    test('splits text into chunks within token limit', () => {
      const counter = new TokenCounter();
      const text = 'The quick brown fox jumps over the lazy dog. '.repeat(10);
      const maxTokens = 20;

      const chunks = counter.chunk(text, maxTokens);

      expect(chunks.length).toBeGreaterThan(1);
      chunks.forEach((chunk) => {
        const count = counter.count(chunk);
        expect(count).toBeLessThanOrEqual(maxTokens);
      });
      counter.free();
    });

    test('handles text shorter than maxTokens', () => {
      const counter = new TokenCounter();
      const text = 'Hello world';
      const maxTokens = 100;

      const chunks = counter.chunk(text, maxTokens);

      expect(chunks.length).toBe(1);
      expect(chunks[0]).toBe(text);
      counter.free();
    });

    test('supports overlap between chunks', () => {
      const counter = new TokenCounter();
      const text = 'The quick brown fox jumps over the lazy dog. '.repeat(10);
      const maxTokens = 20;
      const overlap = 5;

      const chunks = counter.chunk(text, maxTokens, overlap);

      expect(chunks.length).toBeGreaterThan(1);
      chunks.forEach((chunk) => {
        const count = counter.count(chunk);
        expect(count).toBeLessThanOrEqual(maxTokens);
      });
      counter.free();
    });

    test('throws error if overlap >= maxTokens', () => {
      const counter = new TokenCounter();
      const text = 'Hello world';

      expect(() => counter.chunk(text, 10, 10)).toThrow(
        'Overlap must be less than maxTokens'
      );
      counter.free();
    });
  });

  describe('estimate', () => {
    test('estimates tokens (fast approximation)', () => {
      const text = 'Hello, world! This is a test.';
      const estimate = estimateTokens(text);

      expect(estimate).toBeGreaterThan(0);
      // Rough estimate should be within 50% of actual calculation
      const expected = text.length / 4;
      expect(estimate).toBeGreaterThanOrEqual(expected * 0.5);
      expect(estimate).toBeLessThanOrEqual(expected * 1.5);
    });

    test('handles empty string', () => {
      expect(estimateTokens('')).toBe(0);
    });
  });

  describe('Convenience functions', () => {
    test('countTokens works without explicit counter', () => {
      const text = 'Hello, world!';
      const count = countTokens(text);

      expect(count).toBeGreaterThan(0);
    });

    test('countTokens accepts options', () => {
      const text = 'Hello, GPT-4!';
      const count = countTokens(text, { model: 'gpt-4' });

      expect(count).toBeGreaterThan(0);
    });
  });

  describe('Character encoding edge cases', () => {
    test('handles Unicode characters', () => {
      const counter = new TokenCounter();
      const text = 'Hello 世界! 🌍';
      const count = counter.count(text);

      expect(count).toBeGreaterThan(0);
      counter.free();
    });

    test('handles special characters', () => {
      const counter = new TokenCounter();
      const text = 'Special chars: !@#$%^&*()_+-=[]{}|;:\'",.<>?/`~';
      const count = counter.count(text);

      expect(count).toBeGreaterThan(0);
      counter.free();
    });

    test('handles newlines and whitespace', () => {
      const counter = new TokenCounter();
      const text = 'Line 1\nLine 2\n\nLine 3\t\tTabbed';
      const count = counter.count(text);

      expect(count).toBeGreaterThan(0);
      counter.free();
    });
  });

  describe('Realistic CCv3 use cases', () => {
    test('counts tokens in character description', () => {
      const counter = new TokenCounter();
      const description = `Alice is a friendly AI assistant who loves to help people.
      She has a cheerful personality and always tries to find creative solutions to problems.`;

      const count = counter.count(description);
      expect(count).toBeGreaterThan(10);
      expect(count).toBeLessThan(100);
      counter.free();
    });

    test('counts tokens in lorebook entry', () => {
      const counter = new TokenCounter();
      const entry = `[Magic System]
      Magic in this world is divided into five elements: Fire, Water, Earth, Air, and Spirit.
      Each mage can only master one element, chosen at birth.`;

      const count = counter.count(entry);
      expect(count).toBeGreaterThan(20);
      counter.free();
    });

    test('truncates prompt to fit context window', () => {
      const counter = new TokenCounter();
      const longPrompt = 'This is a very long prompt. '.repeat(100);
      const maxContextTokens = 50;

      const truncated = counter.truncate(longPrompt, maxContextTokens);
      const truncatedCount = counter.count(truncated);

      expect(truncatedCount).toBeLessThanOrEqual(maxContextTokens);
      counter.free();
    });
  });
});
