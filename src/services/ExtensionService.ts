import {
  ExtensionRepository,
  type EntityType,
  type ValueType,
  type ExtensionRow,
  type GetExtensionsOptions,
  type ExtensionStats,
} from '../data-access/repositories/ExtensionRepository.prisma.js';
import {
  ExtensionSchemaRepository,
  type ExtensionSchemaRow,
} from '../data-access/repositories/ExtensionSchemaRepository.prisma.js';
import {
  ExtensionValidator,
  type ValidationResult,
  type ValidationError as ValidatorError,
} from './ExtensionValidator.js';

/**
 * Extension data grouped by app
 */
export interface ExtensionData {
  [appName: string]: {
    [key: string]: any;
  };
}

/**
 * Extension value with metadata
 */
export interface ExtensionValue {
  value: any;
  type: ValueType;
  isPublic: boolean;
  schemaVersion?: string | null;
}

/**
 * Set extension options
 */
export interface SetExtensionOptions {
  isPublic?: boolean;
  schemaVersion?: string;
  validate?: boolean;
}

/**
 * Extension schema definition
 */
export interface ExtensionSchema {
  appName: string;
  appVersion: string;
  entityType: EntityType;
  extensionKey: string;
  valueType: ValueType;
  isRequired?: boolean;
  defaultValue?: string;
  validationRules?: any;
  label?: string;
  description?: string;
  examples?: any;
}

/**
 * Extension Service
 * Manages character/lorebook extension data
 */
export class ExtensionService {
  private extensionRepo: ExtensionRepository;
  private schemaRepo: ExtensionSchemaRepository;
  private validator: ExtensionValidator;

  constructor(
    extensionRepo?: ExtensionRepository,
    schemaRepo?: ExtensionSchemaRepository,
    validator?: ExtensionValidator
  ) {
    this.extensionRepo = extensionRepo || new ExtensionRepository();
    this.schemaRepo = schemaRepo || new ExtensionSchemaRepository();
    this.validator = validator || new ExtensionValidator();
  }

  // ==================== Extension Data Operations ====================

  /**
   * Get all extensions for an entity
   */
  async getExtensions(
    entityType: EntityType,
    entityId: number,
    options: GetExtensionsOptions = {}
  ): Promise<ExtensionData> {
    const extensions = await this.extensionRepo.findByEntity(
      entityType,
      entityId,
      options
    );

    return this.groupByApp(extensions);
  }

  /**
   * Get a single extension value
   */
  async getExtension(
    entityType: EntityType,
    entityId: number,
    appName: string,
    key: string
  ): Promise<ExtensionValue | null> {
    const extension = await this.extensionRepo.findOne(
      entityType,
      entityId,
      appName,
      key
    );

    if (!extension) {
      return null;
    }

    return {
      value: this.extractValue(extension),
      type: extension.valueType as ValueType,
      isPublic: extension.isPublic ?? true,
      schemaVersion: extension.schemaVersion,
    };
  }

  /**
   * Set a single extension value
   */
  async setExtension(
    entityType: EntityType,
    entityId: number,
    appName: string,
    key: string,
    value: any,
    options: SetExtensionOptions = {}
  ): Promise<void> {
    // Validate if requested
    if (options.validate !== false) {
      await this.validateSingleExtension(entityType, appName, key, value);
    }

    // Determine value type
    const valueType = this.determineValueType(value);

    // Save
    await this.extensionRepo.upsert({
      entityType,
      entityId,
      appName,
      extensionKey: key,
      valueType,
      ...this.serializeValue(value, valueType),
      isPublic: options.isPublic ?? true,
      schemaVersion: options.schemaVersion,
    });
  }

  /**
   * Set multiple extensions for an app
   */
  async setExtensions(
    entityType: EntityType,
    entityId: number,
    appName: string,
    data: Record<string, any>,
    options: SetExtensionOptions = {}
  ): Promise<void> {
    // Validate all fields if requested
    if (options.validate !== false) {
      const validationResult = await this.validateExtensions(
        entityType,
        appName,
        data
      );

      if (!validationResult.valid) {
        throw new ExtensionValidationError(
          'Extension validation failed',
          validationResult.errors || []
        );
      }
    }

    // Prepare batch data
    const extensions = Object.entries(data).map(([key, value]) => {
      const valueType = this.determineValueType(value);
      return {
        entityType,
        entityId,
        appName,
        extensionKey: key,
        valueType,
        ...this.serializeValue(value, valueType),
        isPublic: options.isPublic ?? true,
        schemaVersion: options.schemaVersion,
      };
    });

    // Batch save
    await this.extensionRepo.upsertBatch(extensions);
  }

  /**
   * Delete a single extension
   */
  async deleteExtension(
    entityType: EntityType,
    entityId: number,
    appName: string,
    key: string
  ): Promise<boolean> {
    return await this.extensionRepo.delete(entityType, entityId, appName, key);
  }

  /**
   * Delete all extensions for an app
   */
  async deleteAppExtensions(
    entityType: EntityType,
    entityId: number,
    appName: string
  ): Promise<number> {
    return await this.extensionRepo.deleteByApp(entityType, entityId, appName);
  }

  /**
   * Delete all extensions for an entity
   */
  async deleteAllExtensions(
    entityType: EntityType,
    entityId: number
  ): Promise<number> {
    return await this.extensionRepo.deleteByEntity(entityType, entityId);
  }

  // ==================== Query and Filtering ====================

  /**
   * Find entities by extension value
   */
  async findByExtension(
    entityType: EntityType,
    appName: string,
    key: string,
    value: any
  ): Promise<number[]> {
    const valueType = this.determineValueType(value);
    return await this.extensionRepo.findEntitiesByValue(
      entityType,
      appName,
      key,
      valueType,
      value
    );
  }

  /**
   * Get extension usage statistics
   */
  async getExtensionStats(
    entityType?: EntityType,
    appName?: string
  ): Promise<ExtensionStats[]> {
    return await this.extensionRepo.getStats(entityType, appName);
  }

  // ==================== Schema Management ====================

  /**
   * Register an extension schema
   */
  async registerSchema(schema: ExtensionSchema): Promise<void> {
    // Validate schema
    this.validateSchemaDefinition(schema);

    // Save
    await this.schemaRepo.upsert(schema);
  }

  /**
   * Get schemas for an app
   */
  async getSchemas(
    appName: string,
    entityType?: EntityType
  ): Promise<ExtensionSchemaRow[]> {
    return await this.schemaRepo.findByApp(appName, entityType);
  }

  /**
   * Validate extension data against schemas
   */
  async validateExtensions(
    entityType: EntityType,
    appName: string,
    data: Record<string, any>
  ): Promise<ValidationResult> {
    // Get schemas for this app
    const schemas = await this.getSchemas(appName, entityType);

    if (schemas.length === 0) {
      // No schema, consider valid
      return { valid: true };
    }

    return this.validator.validate(data, schemas);
  }

  /**
   * Delete a schema
   */
  async deleteSchema(
    appName: string,
    entityType: EntityType,
    key: string
  ): Promise<boolean> {
    return await this.schemaRepo.delete(appName, entityType, key);
  }

  /**
   * Delete all schemas for an app
   */
  async deleteAppSchemas(appName: string): Promise<number> {
    return await this.schemaRepo.deleteByApp(appName);
  }

  /**
   * Get all registered apps
   */
  async getAllApps(): Promise<string[]> {
    return await this.schemaRepo.getAllApps();
  }

  // ==================== Private Helper Methods ====================

  /**
   * Group extensions by app name
   */
  private groupByApp(extensions: ExtensionRow[]): ExtensionData {
    const result: ExtensionData = {};

    for (const ext of extensions) {
      if (!result[ext.appName]) {
        result[ext.appName] = {};
      }

      result[ext.appName][ext.extensionKey] = this.extractValue(ext);
    }

    return result;
  }

  /**
   * Extract value from extension row based on type
   */
  private extractValue(extension: ExtensionRow): any {
    switch (extension.valueType) {
      case 'string':
        return extension.valueString;
      case 'text':
        return extension.valueText;
      case 'number':
        // Convert Prisma Decimal to JavaScript number
        return extension.valueNumber !== null ? Number(extension.valueNumber) : null;
      case 'boolean':
        return extension.valueBoolean;
      case 'json':
        return extension.valueJson;
      default:
        throw new Error(`Unknown value type: ${extension.valueType}`);
    }
  }

  /**
   * Determine value type from JavaScript value
   */
  private determineValueType(value: any): ValueType {
    if (typeof value === 'string') {
      return value.length > 1000 ? 'text' : 'string';
    }
    if (typeof value === 'number') {
      return 'number';
    }
    if (typeof value === 'boolean') {
      return 'boolean';
    }
    return 'json';
  }

  /**
   * Serialize value to appropriate column
   */
  private serializeValue(
    value: any,
    valueType: ValueType
  ): {
    valueString?: string | null;
    valueText?: string | null;
    valueNumber?: number | null;
    valueBoolean?: boolean | null;
    valueJson?: any | null;
  } {
    const result: any = {
      valueString: null,
      valueText: null,
      valueNumber: null,
      valueBoolean: null,
      valueJson: null,
    };

    switch (valueType) {
      case 'string':
        result.valueString = String(value);
        break;
      case 'text':
        result.valueText = String(value);
        break;
      case 'number':
        result.valueNumber = Number(value);
        break;
      case 'boolean':
        result.valueBoolean = Boolean(value);
        break;
      case 'json':
        result.valueJson = value;
        break;
    }

    return result;
  }

  /**
   * Validate a single extension against its schema
   */
  private async validateSingleExtension(
    entityType: EntityType,
    appName: string,
    key: string,
    value: any
  ): Promise<void> {
    const schema = await this.schemaRepo.findOne(appName, entityType, key);

    if (schema) {
      const result = this.validator.validateSingle(value, schema);
      if (!result.valid) {
        throw new ExtensionValidationError(
          `Validation failed for ${key}`,
          result.errors || []
        );
      }
    }
  }

  /**
   * Validate schema definition
   */
  private validateSchemaDefinition(schema: ExtensionSchema): void {
    if (!schema.appName || !schema.extensionKey) {
      throw new Error('Schema must have appName and extensionKey');
    }

    const validTypes: ValueType[] = [
      'string',
      'text',
      'number',
      'boolean',
      'json',
    ];
    if (!validTypes.includes(schema.valueType)) {
      throw new Error(`Invalid value type: ${schema.valueType}`);
    }
  }
}

/**
 * Extension validation error
 */
export class ExtensionValidationError extends Error {
  public errors: ValidatorError[];

  constructor(message: string, errors: ValidatorError[]) {
    super(message);
    this.name = 'ExtensionValidationError';
    this.errors = errors;
  }
}
