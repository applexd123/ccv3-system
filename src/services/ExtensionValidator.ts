import type { ExtensionSchemaRow } from '../data-access/repositories/ExtensionSchemaRepository.prisma.js';

/**
 * Validation error
 */
export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

/**
 * Validation result
 */
export interface ValidationResult {
  valid: boolean;
  errors?: ValidationError[];
}

/**
 * Extension Validator
 * Validates extension data against schemas
 */
export class ExtensionValidator {
  /**
   * Validate multiple extensions against their schemas
   */
  validate(
    data: Record<string, any>,
    schemas: ExtensionSchemaRow[]
  ): ValidationResult {
    const errors: ValidationError[] = [];
    const schemaMap = new Map(schemas.map((s) => [s.extensionKey, s]));

    // Check required fields
    for (const schema of schemas) {
      if (schema.isRequired && !(schema.extensionKey in data)) {
        errors.push({
          field: schema.extensionKey,
          message: `Required field '${schema.extensionKey}' is missing`,
          code: 'REQUIRED_FIELD_MISSING',
        });
      }
    }

    // Validate each field
    for (const [key, value] of Object.entries(data)) {
      const schema = schemaMap.get(key);

      if (!schema) {
        // No schema, skip (allow undefined fields)
        continue;
      }

      const result = this.validateSingle(value, schema);
      if (!result.valid && result.errors) {
        errors.push(...result.errors);
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors.length > 0 ? errors : undefined,
    };
  }

  /**
   * Validate a single extension value against its schema
   */
  validateSingle(value: any, schema: ExtensionSchemaRow): ValidationResult {
    const errors: ValidationError[] = [];

    // Type check
    const actualType = this.getActualType(value);
    const expectedType = this.normalizeType(schema.valueType);

    if (actualType !== expectedType) {
      errors.push({
        field: schema.extensionKey,
        message: `Expected type '${expectedType}', got '${actualType}'`,
        code: 'TYPE_MISMATCH',
      });
      return { valid: false, errors };
    }

    // Validation rules check
    if (schema.validationRules) {
      const ruleErrors = this.validateRules(
        value,
        schema.validationRules,
        schema.extensionKey
      );
      errors.push(...ruleErrors);
    }

    return {
      valid: errors.length === 0,
      errors: errors.length > 0 ? errors : undefined,
    };
  }

  /**
   * Get the actual type of a value
   */
  private getActualType(value: any): string {
    if (typeof value === 'string') return 'string';
    if (typeof value === 'number') return 'number';
    if (typeof value === 'boolean') return 'boolean';
    return 'object';
  }

  /**
   * Normalize schema type to actual type
   */
  private normalizeType(schemaType: string): string {
    if (schemaType === 'text') return 'string';
    if (schemaType === 'json') return 'object';
    return schemaType;
  }

  /**
   * Validate against JSON Schema-like rules
   */
  private validateRules(
    value: any,
    rules: any,
    fieldName: string
  ): ValidationError[] {
    const errors: ValidationError[] = [];

    if (!rules || typeof rules !== 'object') {
      return errors;
    }

    // Enum check
    if (rules.enum && Array.isArray(rules.enum)) {
      if (!rules.enum.includes(value)) {
        errors.push({
          field: fieldName,
          message: `Value must be one of: ${rules.enum.join(', ')}`,
          code: 'ENUM_MISMATCH',
        });
      }
    }

    // Number validations
    if (typeof value === 'number') {
      if (rules.minimum !== undefined && value < rules.minimum) {
        errors.push({
          field: fieldName,
          message: `Value must be >= ${rules.minimum}`,
          code: 'VALUE_TOO_SMALL',
        });
      }

      if (rules.maximum !== undefined && value > rules.maximum) {
        errors.push({
          field: fieldName,
          message: `Value must be <= ${rules.maximum}`,
          code: 'VALUE_TOO_LARGE',
        });
      }

      if (rules.multipleOf !== undefined && value % rules.multipleOf !== 0) {
        errors.push({
          field: fieldName,
          message: `Value must be a multiple of ${rules.multipleOf}`,
          code: 'NOT_MULTIPLE_OF',
        });
      }
    }

    // String validations
    if (typeof value === 'string') {
      if (rules.minLength !== undefined && value.length < rules.minLength) {
        errors.push({
          field: fieldName,
          message: `String length must be >= ${rules.minLength}`,
          code: 'STRING_TOO_SHORT',
        });
      }

      if (rules.maxLength !== undefined && value.length > rules.maxLength) {
        errors.push({
          field: fieldName,
          message: `String length must be <= ${rules.maxLength}`,
          code: 'STRING_TOO_LONG',
        });
      }

      if (rules.pattern) {
        try {
          const regex = new RegExp(rules.pattern);
          if (!regex.test(value)) {
            errors.push({
              field: fieldName,
              message: `String must match pattern: ${rules.pattern}`,
              code: 'PATTERN_MISMATCH',
            });
          }
        } catch {
          // Invalid regex in schema, skip
        }
      }
    }

    // Array validations
    if (Array.isArray(value)) {
      if (rules.minItems !== undefined && value.length < rules.minItems) {
        errors.push({
          field: fieldName,
          message: `Array must have at least ${rules.minItems} items`,
          code: 'ARRAY_TOO_SHORT',
        });
      }

      if (rules.maxItems !== undefined && value.length > rules.maxItems) {
        errors.push({
          field: fieldName,
          message: `Array must have at most ${rules.maxItems} items`,
          code: 'ARRAY_TOO_LONG',
        });
      }

      if (rules.uniqueItems === true) {
        const uniqueSet = new Set(value.map((v) => JSON.stringify(v)));
        if (uniqueSet.size !== value.length) {
          errors.push({
            field: fieldName,
            message: 'Array items must be unique',
            code: 'ARRAY_NOT_UNIQUE',
          });
        }
      }
    }

    // Object validations
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      if (rules.required && Array.isArray(rules.required)) {
        for (const requiredKey of rules.required) {
          if (!(requiredKey in value)) {
            errors.push({
              field: `${fieldName}.${requiredKey}`,
              message: `Required property '${requiredKey}' is missing`,
              code: 'REQUIRED_PROPERTY_MISSING',
            });
          }
        }
      }

      if (rules.properties && typeof rules.properties === 'object') {
        for (const [key, propRules] of Object.entries(rules.properties)) {
          if (key in value) {
            const propErrors = this.validateRules(
              value[key],
              propRules,
              `${fieldName}.${key}`
            );
            errors.push(...propErrors);
          }
        }
      }
    }

    return errors;
  }
}
