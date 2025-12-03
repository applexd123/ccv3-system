/**
 * Token Counter Types
 */

/**
 * Supported encoding types
 */
export type EncodingType =
  | 'cl100k_base'  // GPT-4, GPT-3.5-turbo, text-embedding-ada-002
  | 'p50k_base'    // Code models, text-davinci-002, text-davinci-003
  | 'r50k_base'    // GPT-3 models like davinci
  | 'gpt2';        // GPT-2 models

/**
 * Model to encoding mapping
 */
export const MODEL_TO_ENCODING: Record<string, EncodingType> = {
  // GPT-4 models
  'gpt-4': 'cl100k_base',
  'gpt-4-32k': 'cl100k_base',
  'gpt-4-turbo': 'cl100k_base',
  'gpt-4-turbo-preview': 'cl100k_base',

  // GPT-3.5 models
  'gpt-3.5-turbo': 'cl100k_base',
  'gpt-3.5-turbo-16k': 'cl100k_base',

  // Older models
  'text-davinci-003': 'p50k_base',
  'text-davinci-002': 'p50k_base',
  'davinci': 'r50k_base',
  'curie': 'r50k_base',
  'babbage': 'r50k_base',
  'ada': 'r50k_base',
};

/**
 * Token counter options
 */
export interface TokenCounterOptions {
  /** Encoding type (default: cl100k_base for GPT-4) */
  encoding?: EncodingType;

  /** Model name (will auto-detect encoding) */
  model?: string;
}

/**
 * Token count result with details
 */
export interface TokenCountResult {
  /** Total token count */
  tokens: number;

  /** Original text length in characters */
  characters: number;

  /** Encoding used */
  encoding: EncodingType;

  /** Average tokens per character */
  tokensPerChar: number;
}
