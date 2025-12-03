import { prisma } from '../prisma.js';
import type { EntityType, ValueType } from './ExtensionRepository.prisma.js';

/**
 * Extension schema data
 */
export interface ExtensionSchemaRow {
  id: bigint;
  appName: string;
  appVersion: string;
  entityType: string;
  extensionKey: string;
  valueType: string;
  isRequired: boolean | null;
  defaultValue: string | null;
  validationRules: any | null;
  label: string | null;
  description: string | null;
  examples: any | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Extension schema insert/update data
 */
export interface ExtensionSchemaInsertData {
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
 * Extension Schema Repository using Prisma ORM
 */
export class ExtensionSchemaRepository {
  /**
   * Find schemas by app name
   */
  async findByApp(
    appName: string,
    entityType?: EntityType
  ): Promise<ExtensionSchemaRow[]> {
    const where: any = {
      appName,
    };

    if (entityType) {
      where.entityType = entityType;
    }

    const schemas = await prisma.extensionSchema.findMany({
      where,
      orderBy: [{ entityType: 'asc' }, { extensionKey: 'asc' }],
    });

    return schemas as ExtensionSchemaRow[];
  }

  /**
   * Find a specific schema (latest version)
   */
  async findOne(
    appName: string,
    entityType: EntityType,
    key: string
  ): Promise<ExtensionSchemaRow | null> {
    const schema = await prisma.extensionSchema.findFirst({
      where: {
        appName,
        entityType,
        extensionKey: key,
      },
      orderBy: {
        appVersion: 'desc',
      },
    });

    return schema as ExtensionSchemaRow | null;
  }

  /**
   * Upsert a schema
   */
  async upsert(data: ExtensionSchemaInsertData): Promise<void> {
    await prisma.extensionSchema.upsert({
      where: {
        appName_appVersion_entityType_extensionKey: {
          appName: data.appName,
          appVersion: data.appVersion,
          entityType: data.entityType,
          extensionKey: data.extensionKey,
        },
      },
      create: {
        appName: data.appName,
        appVersion: data.appVersion,
        entityType: data.entityType,
        extensionKey: data.extensionKey,
        valueType: data.valueType,
        isRequired: data.isRequired,
        defaultValue: data.defaultValue,
        validationRules: data.validationRules as any,
        label: data.label,
        description: data.description,
        examples: data.examples as any,
      },
      update: {
        valueType: data.valueType,
        isRequired: data.isRequired,
        defaultValue: data.defaultValue,
        validationRules: data.validationRules as any,
        label: data.label,
        description: data.description,
        examples: data.examples as any,
      },
    });
  }

  /**
   * Delete all versions of a schema
   */
  async delete(
    appName: string,
    entityType: EntityType,
    key: string
  ): Promise<boolean> {
    const result = await prisma.extensionSchema.deleteMany({
      where: {
        appName,
        entityType,
        extensionKey: key,
      },
    });

    return result.count > 0;
  }

  /**
   * Delete all schemas for an app
   */
  async deleteByApp(appName: string): Promise<number> {
    const result = await prisma.extensionSchema.deleteMany({
      where: {
        appName,
      },
    });

    return result.count;
  }

  /**
   * Get all apps with schemas
   */
  async getAllApps(): Promise<string[]> {
    const result = await prisma.extensionSchema.findMany({
      select: {
        appName: true,
      },
      distinct: ['appName'],
      orderBy: {
        appName: 'asc',
      },
    });

    return result.map((r) => r.appName);
  }
}
