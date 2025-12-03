/**
 * Decorator Engine Types
 * Handles CCv3 decorators for prompt customization
 */

/**
 * Decorator definition (from CCv3 spec)
 */
export interface Decorator {
  /** Decorator identifier */
  id?: string;

  /** Decorator type/name */
  type?: string;

  /** Decorator configuration */
  config?: Record<string, any>;

  /** Optional: Priority/order */
  priority?: number;

  /** Optional: Conditions for activation */
  conditions?: DecoratorCondition[];

  /** Optional: Extensions */
  extensions?: Record<string, any>;
}

/**
 * Decorator condition
 */
export interface DecoratorCondition {
  /** Condition type */
  type: 'key_match' | 'always' | 'custom';

  /** Condition value */
  value?: string | string[];

  /** Custom condition function */
  fn?: (context: DecoratorContext) => boolean;
}

/**
 * Decorator context
 */
export interface DecoratorContext {
  /** Current text/prompt */
  text: string;

  /** Character name */
  char?: string;

  /** User name */
  user?: string;

  /** Custom variables */
  [key: string]: any;
}

/**
 * Decorator handler function
 */
export type DecoratorHandler = (
  config: Record<string, any>,
  context: DecoratorContext
) => DecoratorResult;

/**
 * Decorator result
 */
export interface DecoratorResult {
  /** Modified text (if applicable) */
  text?: string;

  /** Metadata to add */
  metadata?: Record<string, any>;

  /** Instructions to add */
  instructions?: string[];

  /** System messages to add */
  systemMessages?: string[];

  /** Stop sequences */
  stopSequences?: string[];

  /** Temperature override */
  temperature?: number;

  /** Max tokens override */
  maxTokens?: number;

  /** Any other modifications */
  [key: string]: any;
}

/**
 * Decorator engine options
 */
export interface DecoratorEngineOptions {
  /** Custom decorator handlers */
  customHandlers?: Record<string, DecoratorHandler>;

  /** Default priority for decorators */
  defaultPriority?: number;

  /** Enable decorator merging */
  enableMerging?: boolean;
}

/**
 * Applied decorators result
 */
export interface AppliedDecoratorsResult {
  /** Final text after all decorators */
  text: string;

  /** Merged metadata */
  metadata: Record<string, any>;

  /** Collected instructions */
  instructions: string[];

  /** Collected system messages */
  systemMessages: string[];

  /** Collected stop sequences */
  stopSequences: string[];

  /** Temperature (if set) */
  temperature?: number;

  /** Max tokens (if set) */
  maxTokens?: number;

  /** Applied decorator IDs */
  appliedDecorators: string[];
}
