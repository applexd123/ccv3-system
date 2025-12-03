/**
 * Lorebook Matcher Types
 */

/**
 * Lorebook entry (based on CCv3 spec)
 */
export interface LorebookEntry {
  /** Activation keys */
  keys: string[];

  /** Entry content */
  content: string;

  /** Whether entry is enabled */
  enabled: boolean;

  /** Insertion order (priority) */
  insertion_order: number;

  /** Optional: Secondary keys (for advanced matching) */
  secondary_keys?: string[];

  /** Optional: Case sensitive matching */
  case_sensitive?: boolean;

  /** Optional: Match whole words only */
  use_regex?: boolean;

  /** Optional: Constant entry (always inserted) */
  constant?: boolean;

  /** Optional: Selective entry (only if keys match) */
  selective?: boolean;

  /** Optional: Position to insert (before_char, after_char) */
  position?: 'before_char' | 'after_char';

  /** Optional: Extensions */
  extensions?: Record<string, any>;
}

/**
 * Matching context
 */
export interface MatchContext {
  /** Text to search for matches */
  text: string;

  /** Optional: Scan depth (number of recent messages to scan) */
  scanDepth?: number;

  /** Optional: Already activated entries (to avoid duplicates) */
  activatedEntries?: Set<string>;

  /** Optional: Maximum number of entries to activate */
  maxEntries?: number;
}

/**
 * Match result
 */
export interface MatchResult {
  /** Matched entry */
  entry: LorebookEntry;

  /** Matched keys that triggered this entry */
  matchedKeys: string[];

  /** Match score (for ranking) */
  score: number;
}

/**
 * Lorebook matcher options
 */
export interface LorebookMatcherOptions {
  /** Default case sensitivity */
  caseSensitive?: boolean;

  /** Default scan depth */
  scanDepth?: number;

  /** Maximum entries to return */
  maxEntries?: number;

  /** Sort by insertion order (default: true) */
  sortByInsertionOrder?: boolean;
}
