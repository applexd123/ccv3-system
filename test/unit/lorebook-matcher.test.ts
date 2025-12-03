import {
  LorebookMatcher,
  matchLorebook,
  type LorebookEntry,
} from '../../src/core/lorebook-matcher/index.js';

describe('LorebookMatcher', () => {
  const createEntry = (
    keys: string[],
    content: string,
    options: Partial<LorebookEntry> = {}
  ): LorebookEntry => ({
    keys,
    content,
    enabled: true,
    insertion_order: 100,
    ...options,
  });

  describe('Basic matching', () => {
    test('matches entry with single key', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['magic'], 'Magic system description'),
      ];

      const context = { text: 'Tell me about magic in this world.' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(1);
      expect(matches[0].content).toBe('Magic system description');
    });

    test('matches entry with multiple keys', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['dragon', 'wyvern'], 'Dragon lore'),
      ];

      const context = { text: 'A dragon appears in the sky.' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(1);
    });

    test('does not match if no keys match', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['magic'], 'Magic system'),
      ];

      const context = { text: 'Talk about swords.' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(0);
    });

    test('skips disabled entries', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['magic'], 'Magic system', { enabled: false }),
      ];

      const context = { text: 'Tell me about magic.' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(0);
    });
  });

  describe('Case sensitivity', () => {
    test('matches case-insensitively by default', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['Magic'], 'Magic system'),
      ];

      const context = { text: 'tell me about MAGIC' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(1);
    });

    test('respects case-sensitive flag', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['Magic'], 'Magic system', { case_sensitive: true }),
      ];

      const context = { text: 'tell me about magic' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(0);
    });

    test('matches with case-sensitive when exact case', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['Magic'], 'Magic system', { case_sensitive: true }),
      ];

      const context = { text: 'Tell me about Magic' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(1);
    });
  });

  describe('Regex matching', () => {
    test('matches with regex pattern', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['\\bmagic\\b'], 'Magic system', { use_regex: true }),
      ];

      const context = { text: 'Tell me about magic.' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(1);
    });

    test('regex respects word boundaries', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['\\bmagic\\b'], 'Magic system', { use_regex: true }),
      ];

      const context = { text: 'Tell me about magical things.' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(0);
    });

    test('falls back to simple match on invalid regex', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['[invalid'], 'Entry', { use_regex: true }),
      ];

      const context = { text: 'Text with [invalid regex' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(1);
    });
  });

  describe('Constant entries', () => {
    test('always includes constant entries', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['never'], 'Constant entry', { constant: true }),
      ];

      const context = { text: 'This text has no matching keys.' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(1);
      expect(matches[0].content).toBe('Constant entry');
    });

    test('constant entries have high priority', () => {
      const matcher = new LorebookMatcher({ sortByInsertionOrder: false });
      const entries: LorebookEntry[] = [
        createEntry(['magic'], 'Regular entry', { insertion_order: 50 }),
        createEntry(['never'], 'Constant entry', {
          constant: true,
          insertion_order: 10,
        }),
      ];

      const context = { text: 'Magic world' };
      const results = matcher.matchWithInfo(entries, context);

      expect(results).toHaveLength(2);
      // When sorting by score, constant entry should come first
      expect(results[0].matchedKeys[0]).toBe('[constant]');
      expect(results[0].score).toBeGreaterThan(results[1].score);
    });
  });

  describe('Secondary keys', () => {
    test('matches with secondary keys', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['dragon'], 'Dragon info', {
          secondary_keys: ['wyvern', 'wyrm'],
        }),
      ];

      const context = { text: 'A wyvern flies overhead.' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(1);
    });

    test('secondary keys contribute to score', () => {
      const matcher = new LorebookMatcher({ sortByInsertionOrder: false });
      const entries: LorebookEntry[] = [
        createEntry(['magic'], 'Magic only', { insertion_order: 100 }),
        createEntry(['spell'], 'Spell with secondary', {
          secondary_keys: ['magic'],
          insertion_order: 50,
        }),
      ];

      const context = { text: 'Tell me about magic and spells.' };
      const results = matcher.matchWithInfo(entries, context);

      expect(results).toHaveLength(2);
      // Entry with both primary and secondary matches should have higher score
      expect(results[0].matchedKeys.length).toBeGreaterThan(
        results[1].matchedKeys.length
      );
    });
  });

  describe('Insertion order', () => {
    test('sorts by insertion order by default', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['magic'], 'Low priority', { insertion_order: 10 }),
        createEntry(['magic'], 'High priority', { insertion_order: 100 }),
        createEntry(['magic'], 'Medium priority', { insertion_order: 50 }),
      ];

      const context = { text: 'Tell me about magic.' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(3);
      expect(matches[0].content).toBe('High priority');
      expect(matches[1].content).toBe('Medium priority');
      expect(matches[2].content).toBe('Low priority');
    });

    test('can sort by score instead of insertion order', () => {
      const matcher = new LorebookMatcher({ sortByInsertionOrder: false });
      const entries: LorebookEntry[] = [
        createEntry(['magic'], 'One key', { insertion_order: 100 }),
        createEntry(['magic', 'spell'], 'Two keys', { insertion_order: 10 }),
      ];

      const context = { text: 'Tell me about magic and spells.' };
      const results = matcher.matchWithInfo(entries, context);

      expect(results).toHaveLength(2);
      // Entry with more matches should come first when sorting by score
      expect(results[0].matchedKeys.length).toBeGreaterThanOrEqual(
        results[1].matchedKeys.length
      );
    });
  });

  describe('Selective entries', () => {
    test('selective entries require key match', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['magic'], 'Selective entry', { selective: true }),
      ];

      const context = { text: 'Talk about swords.' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(0);
    });
  });

  describe('Max entries limit', () => {
    test('respects maxEntries option', () => {
      const matcher = new LorebookMatcher({ maxEntries: 2 });
      const entries: LorebookEntry[] = [
        createEntry(['magic'], 'Entry 1', { insertion_order: 100 }),
        createEntry(['magic'], 'Entry 2', { insertion_order: 90 }),
        createEntry(['magic'], 'Entry 3', { insertion_order: 80 }),
        createEntry(['magic'], 'Entry 4', { insertion_order: 70 }),
      ];

      const context = { text: 'Tell me about magic.' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(2);
      expect(matches[0].insertion_order).toBe(100);
      expect(matches[1].insertion_order).toBe(90);
    });

    test('respects maxEntries in context', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['magic'], 'Entry 1'),
        createEntry(['magic'], 'Entry 2'),
        createEntry(['magic'], 'Entry 3'),
      ];

      const context = { text: 'Tell me about magic.', maxEntries: 1 };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(1);
    });
  });

  describe('Duplicate prevention', () => {
    test('avoids duplicate entries', () => {
      const matcher = new LorebookMatcher();
      const entry = createEntry(['magic'], 'Magic system');
      const entries: LorebookEntry[] = [entry, entry]; // Same entry twice

      const context = { text: 'Tell me about magic.' };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(1);
    });

    test('respects activatedEntries set', () => {
      const matcher = new LorebookMatcher();
      const entry = createEntry(['magic'], 'Magic system');
      const entries: LorebookEntry[] = [entry];

      const activatedEntries = new Set<string>(['Magic system']);
      const context = {
        text: 'Tell me about magic.',
        activatedEntries,
      };
      const matches = matcher.match(entries, context);

      expect(matches).toHaveLength(0);
    });
  });

  describe('Position filtering', () => {
    test('filters entries by position', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['magic'], 'Before char', { position: 'before_char' }),
        createEntry(['spell'], 'After char', { position: 'after_char' }),
      ];

      const beforeEntries = matcher.filterByPosition(entries, 'before_char');
      const afterEntries = matcher.filterByPosition(entries, 'after_char');

      expect(beforeEntries).toHaveLength(1);
      expect(beforeEntries[0].content).toBe('Before char');
      expect(afterEntries).toHaveLength(1);
      expect(afterEntries[0].content).toBe('After char');
    });
  });

  describe('Constant entries helper', () => {
    test('gets only constant entries', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['magic'], 'Regular entry'),
        createEntry(['always'], 'Constant entry', { constant: true }),
        createEntry(['disabled'], 'Disabled constant', {
          constant: true,
          enabled: false,
        }),
      ];

      const constants = matcher.getConstantEntries(entries);

      expect(constants).toHaveLength(1);
      expect(constants[0].content).toBe('Constant entry');
    });
  });

  describe('Convenience function', () => {
    test('matchLorebook works without explicit matcher', () => {
      const entries: LorebookEntry[] = [
        createEntry(['magic'], 'Magic system'),
      ];

      const context = { text: 'Tell me about magic.' };
      const matches = matchLorebook(entries, context);

      expect(matches).toHaveLength(1);
    });

    test('matchLorebook accepts options', () => {
      const entries: LorebookEntry[] = [
        createEntry(['Magic'], 'Magic system'),
      ];

      const context = { text: 'Tell me about magic.' };
      const matches = matchLorebook(entries, context, { caseSensitive: true });

      expect(matches).toHaveLength(0);
    });
  });

  describe('matchWithInfo', () => {
    test('returns detailed match information', () => {
      const matcher = new LorebookMatcher();
      const entries: LorebookEntry[] = [
        createEntry(['magic', 'spell'], 'Magic system'),
      ];

      const context = { text: 'Tell me about magic and spells.' };
      const results = matcher.matchWithInfo(entries, context);

      expect(results).toHaveLength(1);
      expect(results[0].entry.content).toBe('Magic system');
      expect(results[0].matchedKeys).toContain('magic');
      expect(results[0].matchedKeys).toContain('spell');
      expect(results[0].score).toBeGreaterThan(0);
    });
  });
});
