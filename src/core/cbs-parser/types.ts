/**
 * CBS (Curly Braced Syntax) Parser Types
 */

/**
 * Context for CBS macro replacement
 */
export interface CBSContext {
  /** Character name (or nickname if available) */
  char: string;

  /** User name */
  user: string;

  /** Optional: Seed for deterministic random ({{pick:}}) */
  seed?: string;

  /** Optional: Whether this is a prompt (affects {{comment:}}) */
  isPrompt?: boolean;

  /** Custom variables for replacement */
  [key: string]: string | boolean | undefined;
}

/**
 * Options for CBS parsing
 */
export interface CBSParserOptions {
  /** Preserve unknown macros instead of removing them */
  preserveUnknown?: boolean;

  /** Custom macro handlers */
  customMacros?: Record<string, (value: string, context: CBSContext) => string>;
}

/**
 * Result of CBS parsing
 */
export interface CBSParseResult {
  /** Parsed text with macros replaced */
  text: string;

  /** List of macros that were found and replaced */
  replacedMacros: string[];

  /** List of unknown macros that were encountered */
  unknownMacros: string[];
}
