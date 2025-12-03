import { CBSContext, CBSParserOptions, CBSParseResult } from './types.js';
import crypto from 'crypto';

/**
 * CBS (Curly Braced Syntax) Parser
 * Handles macro replacement in CCv3 text fields
 */
export class CBSParser {
  private options: CBSParserOptions;

  constructor(options: CBSParserOptions = {}) {
    this.options = options;
  }

  /**
   * Parse text and replace all CBS macros
   */
  parse(text: string, context: CBSContext): string {
    const result = this.parseWithInfo(text, context);
    return result.text;
  }

  /**
   * Parse text and return detailed information
   */
  parseWithInfo(text: string, context: CBSContext): CBSParseResult {
    let result = text;
    const replacedMacros: string[] = [];
    const unknownMacros: string[] = [];

    // Track macro usage
    const trackMacro = (macro: string) => {
      if (!replacedMacros.includes(macro)) {
        replacedMacros.push(macro);
      }
    };

    // 1. Replace {{char}} and {{user}}
    if (/\{\{char\}\}/i.test(result)) {
      result = result.replace(/\{\{char\}\}/gi, context.char);
      trackMacro('char');
    }

    if (/\{\{user\}\}/i.test(result)) {
      result = result.replace(/\{\{user\}\}/gi, context.user);
      trackMacro('user');
    }

    // 2. Replace {{random:A|B|C}} - Random selection
    result = result.replace(/\{\{random:([^}]+)\}\}/gi, (_match, options) => {
      trackMacro('random');
      const choices = options.split('|').map((s: string) => s.trim());
      return choices[Math.floor(Math.random() * choices.length)];
    });

    // 3. Replace {{pick:A|B|C}} - Deterministic random (seeded)
    result = result.replace(/\{\{pick:([^}]+)\}\}/gi, (match, options) => {
      trackMacro('pick');
      const choices = options.split('|').map((s: string) => s.trim());
      const seed = context.seed || match;
      const index = this.hashToIndex(seed, choices.length);
      return choices[index];
    });

    // 4. Replace {{roll:dN}} or {{roll:XdY}} - Dice rolls
    result = result.replace(/\{\{roll:(\d*)d(\d+)\}\}/gi, (_match, count, sides) => {
      trackMacro('roll');
      const diceCount = count ? parseInt(count) : 1;
      const diceSides = parseInt(sides);
      let total = 0;
      for (let i = 0; i < diceCount; i++) {
        total += Math.floor(Math.random() * diceSides) + 1;
      }
      return total.toString();
    });

    // 5. Replace {{//comment}} - Comments (remove)
    result = result.replace(/\{\{\/\/[^}]*\}\}/g, () => {
      trackMacro('//');
      return '';
    });

    // 6. Replace {{hidden_key:X}} - Hidden keys (remove in output)
    result = result.replace(/\{\{hidden_key:[^}]*\}\}/gi, () => {
      trackMacro('hidden_key');
      return '';
    });

    // 7. Replace {{comment:X}} - Display comments (conditional)
    result = result.replace(/\{\{comment:([^}]+)\}\}/gi, (_match, content) => {
      trackMacro('comment');
      // Show in messages, hide in prompts
      return context.isPrompt ? '' : content;
    });

    // 8. Replace {{reverse:X}} - Reverse text
    result = result.replace(/\{\{reverse:([^}]+)\}\}/gi, (_match, text) => {
      trackMacro('reverse');
      return text.split('').reverse().join('');
    });

    // 9. Replace custom variables from context
    for (const [key, value] of Object.entries(context)) {
      if (
        key !== 'char' &&
        key !== 'user' &&
        key !== 'seed' &&
        key !== 'isPrompt' &&
        typeof value === 'string'
      ) {
        const regex = new RegExp(`\\{\\{${this.escapeRegex(key)}\\}\\}`, 'gi');
        if (result.match(regex)) {
          result = result.replace(regex, value);
          trackMacro(key);
        }
      }
    }

    // 10. Handle custom macros
    if (this.options.customMacros) {
      for (const [name, handler] of Object.entries(this.options.customMacros)) {
        const regex = new RegExp(`\\{\\{${this.escapeRegex(name)}:([^}]+)\\}\\}`, 'gi');
        result = result.replace(regex, (_match, value) => {
          trackMacro(name);
          return handler(value, context);
        });
      }
    }

    // 11. Find unknown macros
    const unknownMatches = result.match(/\{\{[^}]+\}\}/g);
    if (unknownMatches) {
      unknownMatches.forEach((macro) => {
        if (!unknownMacros.includes(macro)) {
          unknownMacros.push(macro);
        }
      });

      // Remove unknown macros unless preserveUnknown is true
      if (!this.options.preserveUnknown) {
        result = result.replace(/\{\{[^}]+\}\}/g, '');
      }
    }

    return {
      text: result,
      replacedMacros,
      unknownMacros,
    };
  }

  /**
   * Hash a string to a deterministic index
   */
  private hashToIndex(str: string, max: number): number {
    const hash = crypto.createHash('md5').update(str).digest('hex');
    const num = parseInt(hash.substring(0, 8), 16);
    return num % max;
  }

  /**
   * Escape special regex characters
   */
  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * Check if text contains any CBS macros
   */
  static hasMacros(text: string): boolean {
    return /\{\{[^}]+\}\}/.test(text);
  }

  /**
   * Extract all macros from text
   */
  static extractMacros(text: string): string[] {
    const matches = text.match(/\{\{[^}]+\}\}/g);
    return matches || [];
  }
}

/**
 * Convenience function for simple parsing
 */
export function parseCBS(text: string, context: CBSContext): string {
  const parser = new CBSParser();
  return parser.parse(text, context);
}
