import { encoding_for_model, get_encoding, type Tiktoken } from 'tiktoken';
import {
  EncodingType,
  MODEL_TO_ENCODING,
  TokenCounterOptions,
  TokenCountResult,
} from './types.js';

/**
 * Token Counter
 * Count tokens in text using tiktoken
 */
export class TokenCounter {
  private encoding: Tiktoken;
  private encodingType: EncodingType;

  constructor(options: TokenCounterOptions = {}) {
    // Determine encoding
    if (options.model) {
      this.encodingType = MODEL_TO_ENCODING[options.model] || 'cl100k_base';
      try {
        this.encoding = encoding_for_model(options.model as any);
      } catch {
        // If model not recognized, fall back to encoding
        this.encoding = get_encoding(this.encodingType);
      }
    } else {
      this.encodingType = options.encoding || 'cl100k_base';
      this.encoding = get_encoding(this.encodingType);
    }
  }

  /**
   * Count tokens in text
   */
  count(text: string): number {
    return this.encoding.encode(text).length;
  }

  /**
   * Count tokens with detailed information
   */
  countWithInfo(text: string): TokenCountResult {
    const tokens = this.count(text);
    const characters = text.length;

    return {
      tokens,
      characters,
      encoding: this.encodingType,
      tokensPerChar: characters > 0 ? tokens / characters : 0,
    };
  }

  /**
   * Count tokens in an array of texts
   */
  countAll(texts: string[]): number {
    return texts.reduce((total, text) => total + this.count(text), 0);
  }

  /**
   * Truncate text to fit within token limit
   */
  truncate(text: string, maxTokens: number): string {
    const tokens = this.encoding.encode(text);

    if (tokens.length <= maxTokens) {
      return text;
    }

    const truncatedTokens = tokens.slice(0, maxTokens);
    return new TextDecoder().decode(this.encoding.decode(truncatedTokens));
  }

  /**
   * Split text into chunks that fit within token limit
   */
  chunk(text: string, maxTokens: number, overlap: number = 0): string[] {
    if (overlap >= maxTokens) {
      throw new Error('Overlap must be less than maxTokens');
    }

    const tokens = this.encoding.encode(text);
    const chunks: string[] = [];
    let start = 0;

    while (start < tokens.length) {
      const end = Math.min(start + maxTokens, tokens.length);
      const chunkTokens = tokens.slice(start, end);
      const decoded = this.encoding.decode(chunkTokens);
      chunks.push(new TextDecoder().decode(decoded));

      // Move to next chunk with overlap
      start = end - overlap;

      // If we've reached the end, break
      if (end === tokens.length) {
        break;
      }
    }

    return chunks;
  }

  /**
   * Estimate tokens without encoding (fast approximation)
   * Uses ~4 characters per token as rough estimate
   */
  static estimate(text: string): number {
    return Math.ceil(text.length / 4);
  }

  /**
   * Free resources
   */
  free(): void {
    this.encoding.free();
  }
}

/**
 * Convenience function for quick token counting
 */
export function countTokens(
  text: string,
  options?: TokenCounterOptions
): number {
  const counter = new TokenCounter(options);
  const count = counter.count(text);
  counter.free();
  return count;
}

/**
 * Convenience function for estimating tokens
 */
export function estimateTokens(text: string): number {
  return TokenCounter.estimate(text);
}
