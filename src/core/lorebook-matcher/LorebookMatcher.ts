import {
  LorebookEntry,
  MatchContext,
  MatchResult,
  LorebookMatcherOptions,
} from './types.js';

/**
 * Lorebook Matcher
 * Matches lorebook entries based on activation keys
 */
export class LorebookMatcher {
  private options: LorebookMatcherOptions;

  constructor(options: LorebookMatcherOptions = {}) {
    this.options = {
      caseSensitive: false,
      scanDepth: 10,
      maxEntries: 100,
      sortByInsertionOrder: true,
      ...options,
    };
  }

  /**
   * Match entries against context
   */
  match(entries: LorebookEntry[], context: MatchContext): LorebookEntry[] {
    const results = this.matchWithInfo(entries, context);
    return results.map((r) => r.entry);
  }

  /**
   * Match entries with detailed information
   */
  matchWithInfo(
    entries: LorebookEntry[],
    context: MatchContext
  ): MatchResult[] {
    const results: MatchResult[] = [];
    const activatedSet = context.activatedEntries || new Set<string>();
    const maxEntries = context.maxEntries || this.options.maxEntries || 100;

    // Filter and match entries
    for (const entry of entries) {
      // Skip disabled entries
      if (!entry.enabled) {
        continue;
      }

      // Check if constant entry (always activated)
      if (entry.constant) {
        results.push({
          entry,
          matchedKeys: ['[constant]'],
          score: 1000, // High score for constant entries
        });
        continue;
      }

      // Check if entry matches
      const matchResult = this.matchEntry(entry, context);
      if (matchResult) {
        // Avoid duplicates
        const entryKey = this.getEntryKey(entry);
        if (!activatedSet.has(entryKey)) {
          results.push(matchResult);
          activatedSet.add(entryKey);
        }
      }
    }

    // Sort results
    if (this.options.sortByInsertionOrder) {
      results.sort((a, b) => b.entry.insertion_order - a.entry.insertion_order);
    } else {
      // Sort by score
      results.sort((a, b) => b.score - a.score);
    }

    // Limit results
    return results.slice(0, maxEntries);
  }

  /**
   * Match a single entry
   */
  private matchEntry(
    entry: LorebookEntry,
    context: MatchContext
  ): MatchResult | null {
    const text = context.text;
    const matchedKeys: string[] = [];
    let score = 0;

    // Check primary keys
    const primaryMatches = this.checkKeys(
      entry.keys,
      text,
      entry.case_sensitive ?? this.options.caseSensitive ?? false,
      entry.use_regex ?? false
    );

    if (primaryMatches.length > 0) {
      matchedKeys.push(...primaryMatches);
      score += primaryMatches.length * 10;
    }

    // Check secondary keys (if present)
    if (entry.secondary_keys && entry.secondary_keys.length > 0) {
      const secondaryMatches = this.checkKeys(
        entry.secondary_keys,
        text,
        entry.case_sensitive ?? this.options.caseSensitive ?? false,
        entry.use_regex ?? false
      );

      if (secondaryMatches.length > 0) {
        matchedKeys.push(...secondaryMatches);
        score += secondaryMatches.length * 5;
      }
    }

    // If selective, require at least one match
    if (entry.selective !== false && matchedKeys.length === 0) {
      return null;
    }

    // If no matches and not constant, skip
    if (matchedKeys.length === 0 && !entry.constant) {
      return null;
    }

    return {
      entry,
      matchedKeys,
      score,
    };
  }

  /**
   * Check if any keys match the text
   */
  private checkKeys(
    keys: string[],
    text: string,
    caseSensitive: boolean,
    useRegex: boolean
  ): string[] {
    const matches: string[] = [];

    for (const key of keys) {
      if (this.keyMatches(key, text, caseSensitive, useRegex)) {
        matches.push(key);
      }
    }

    return matches;
  }

  /**
   * Check if a single key matches the text
   */
  private keyMatches(
    key: string,
    text: string,
    caseSensitive: boolean,
    useRegex: boolean
  ): boolean {
    if (!key || key.trim() === '') {
      return false;
    }

    if (useRegex) {
      try {
        const flags = caseSensitive ? 'g' : 'gi';
        const regex = new RegExp(key, flags);
        return regex.test(text);
      } catch {
        // If regex is invalid, fall back to simple matching
        return this.simpleMatch(key, text, caseSensitive);
      }
    } else {
      return this.simpleMatch(key, text, caseSensitive);
    }
  }

  /**
   * Simple string matching
   */
  private simpleMatch(
    key: string,
    text: string,
    caseSensitive: boolean
  ): boolean {
    if (caseSensitive) {
      return text.includes(key);
    } else {
      return text.toLowerCase().includes(key.toLowerCase());
    }
  }

  /**
   * Generate unique key for entry
   */
  private getEntryKey(entry: LorebookEntry): string {
    // Use content as unique identifier (or keys if content is empty)
    return entry.content || entry.keys.join('|');
  }

  /**
   * Filter entries by position
   */
  filterByPosition(
    entries: LorebookEntry[],
    position: 'before_char' | 'after_char'
  ): LorebookEntry[] {
    return entries.filter((entry) => entry.position === position);
  }

  /**
   * Get constant entries (always activated)
   */
  getConstantEntries(entries: LorebookEntry[]): LorebookEntry[] {
    return entries.filter((entry) => entry.enabled && entry.constant);
  }
}

/**
 * Convenience function for matching
 */
export function matchLorebook(
  entries: LorebookEntry[],
  context: MatchContext,
  options?: LorebookMatcherOptions
): LorebookEntry[] {
  const matcher = new LorebookMatcher(options);
  return matcher.match(entries, context);
}
