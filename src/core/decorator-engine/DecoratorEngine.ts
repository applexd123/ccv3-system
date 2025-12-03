import {
  Decorator,
  DecoratorContext,
  DecoratorHandler,
  DecoratorEngineOptions,
  AppliedDecoratorsResult,
  DecoratorResult,
} from './types.js';

/**
 * Decorator Engine
 * Applies decorators to customize prompt generation
 */
export class DecoratorEngine {
  private options: DecoratorEngineOptions;
  private handlers: Map<string, DecoratorHandler>;

  constructor(options: DecoratorEngineOptions = {}) {
    this.options = {
      defaultPriority: 100,
      enableMerging: true,
      ...options,
    };

    this.handlers = new Map();

    // Register custom handlers
    if (options.customHandlers) {
      for (const [type, handler] of Object.entries(options.customHandlers)) {
        this.registerHandler(type, handler);
      }
    }

    // Register built-in handlers
    this.registerBuiltInHandlers();
  }

  /**
   * Register a decorator handler
   */
  registerHandler(type: string, handler: DecoratorHandler): void {
    this.handlers.set(type, handler);
  }

  /**
   * Apply decorators to context
   */
  apply(
    decorators: Decorator[],
    context: DecoratorContext
  ): AppliedDecoratorsResult {
    // Filter and sort decorators
    const activeDecorators = this.filterActiveDecorators(decorators, context);
    const sortedDecorators = this.sortByPriority(activeDecorators);

    // Initialize result
    const result: AppliedDecoratorsResult = {
      text: context.text,
      metadata: {},
      instructions: [],
      systemMessages: [],
      stopSequences: [],
      appliedDecorators: [],
    };

    // Apply each decorator
    for (const decorator of sortedDecorators) {
      const decoratorResult = this.applyDecorator(decorator, {
        ...context,
        text: result.text,
      });

      if (decoratorResult) {
        this.mergeResult(result, decoratorResult, decorator);
      }
    }

    return result;
  }

  /**
   * Apply a single decorator
   */
  private applyDecorator(
    decorator: Decorator,
    context: DecoratorContext
  ): DecoratorResult | null {
    if (!decorator.type) {
      return null;
    }

    const handler = this.handlers.get(decorator.type);
    if (!handler) {
      // Unknown decorator type, skip
      return null;
    }

    try {
      return handler(decorator.config || {}, context);
    } catch (error) {
      console.error(`Error applying decorator ${decorator.type}:`, error);
      return null;
    }
  }

  /**
   * Merge decorator result into accumulated result
   */
  private mergeResult(
    accumulated: AppliedDecoratorsResult,
    decoratorResult: DecoratorResult,
    decorator: Decorator
  ): void {
    // Update text
    if (decoratorResult.text !== undefined) {
      accumulated.text = decoratorResult.text;
    }

    // Merge metadata
    if (decoratorResult.metadata) {
      accumulated.metadata = {
        ...accumulated.metadata,
        ...decoratorResult.metadata,
      };
    }

    // Collect instructions
    if (decoratorResult.instructions) {
      accumulated.instructions.push(...decoratorResult.instructions);
    }

    // Collect system messages
    if (decoratorResult.systemMessages) {
      accumulated.systemMessages.push(...decoratorResult.systemMessages);
    }

    // Collect stop sequences
    if (decoratorResult.stopSequences) {
      accumulated.stopSequences.push(...decoratorResult.stopSequences);
    }

    // Override temperature
    if (decoratorResult.temperature !== undefined) {
      accumulated.temperature = decoratorResult.temperature;
    }

    // Override maxTokens
    if (decoratorResult.maxTokens !== undefined) {
      accumulated.maxTokens = decoratorResult.maxTokens;
    }

    // Track applied decorator
    if (decorator.id || decorator.type) {
      accumulated.appliedDecorators.push(decorator.id || decorator.type!);
    }
  }

  /**
   * Filter decorators based on conditions
   */
  private filterActiveDecorators(
    decorators: Decorator[],
    context: DecoratorContext
  ): Decorator[] {
    return decorators.filter((decorator) =>
      this.checkConditions(decorator, context)
    );
  }

  /**
   * Check if decorator conditions are met
   */
  private checkConditions(
    decorator: Decorator,
    context: DecoratorContext
  ): boolean {
    if (!decorator.conditions || decorator.conditions.length === 0) {
      return true; // No conditions, always active
    }

    // All conditions must be met
    for (const condition of decorator.conditions) {
      if (!this.checkCondition(condition, context)) {
        return false;
      }
    }

    return true;
  }

  /**
   * Check a single condition
   */
  private checkCondition(
    condition: { type: string; value?: any; fn?: any },
    context: DecoratorContext
  ): boolean {
    switch (condition.type) {
      case 'always':
        return true;

      case 'key_match':
        if (!condition.value) return false;
        const keys = Array.isArray(condition.value)
          ? condition.value
          : [condition.value];
        return keys.some((key) =>
          context.text.toLowerCase().includes(key.toLowerCase())
        );

      case 'custom':
        if (typeof condition.fn === 'function') {
          return condition.fn(context);
        }
        return false;

      default:
        return false;
    }
  }

  /**
   * Sort decorators by priority
   */
  private sortByPriority(decorators: Decorator[]): Decorator[] {
    return [...decorators].sort((a, b) => {
      const priorityA = a.priority ?? this.options.defaultPriority ?? 100;
      const priorityB = b.priority ?? this.options.defaultPriority ?? 100;
      return priorityB - priorityA; // Higher priority first
    });
  }

  /**
   * Register built-in decorator handlers
   */
  private registerBuiltInHandlers(): void {
    // Prefix decorator: Add text before
    this.registerHandler('prefix', (config, context) => ({
      text: (config.text || '') + context.text,
    }));

    // Suffix decorator: Add text after
    this.registerHandler('suffix', (config, context) => ({
      text: context.text + (config.text || ''),
    }));

    // Wrap decorator: Wrap text with before/after
    this.registerHandler('wrap', (config, context) => ({
      text: (config.before || '') + context.text + (config.after || ''),
    }));

    // Replace decorator: Replace text
    this.registerHandler('replace', (config) => ({
      text: config.text || '',
    }));

    // Instruction decorator: Add instructions
    this.registerHandler('instruction', (config) => ({
      instructions: Array.isArray(config.instructions)
        ? config.instructions
        : [config.instruction].filter(Boolean),
    }));

    // System message decorator: Add system messages
    this.registerHandler('system', (config) => ({
      systemMessages: Array.isArray(config.messages)
        ? config.messages
        : [config.message].filter(Boolean),
    }));

    // Stop sequence decorator: Add stop sequences
    this.registerHandler('stop', (config) => ({
      stopSequences: Array.isArray(config.sequences)
        ? config.sequences
        : [config.sequence].filter(Boolean),
    }));

    // Temperature decorator: Set temperature
    this.registerHandler('temperature', (config) => ({
      temperature: config.value,
    }));

    // Max tokens decorator: Set max tokens
    this.registerHandler('max_tokens', (config) => ({
      maxTokens: config.value,
    }));

    // Metadata decorator: Add metadata
    this.registerHandler('metadata', (config) => ({
      metadata: config.data || {},
    }));
  }
}

/**
 * Convenience function for applying decorators
 */
export function applyDecorators(
  decorators: Decorator[],
  context: DecoratorContext,
  options?: DecoratorEngineOptions
): AppliedDecoratorsResult {
  const engine = new DecoratorEngine(options);
  return engine.apply(decorators, context);
}
