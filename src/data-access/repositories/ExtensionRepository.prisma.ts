import { prisma } from '../prisma.js';

/**
 * Extension entity type
 */
export type EntityType = 'character' | 'lorebook' | 'lorebook_entry';

/**
 * Extension value type
 */
export type ValueType = 'string' | 'text' | 'number' | 'boolean' | 'json';

/**
 * Extension data for query results
 */
export interface ExtensionRow {
  id: bigint;
  entityType: string;
  entityId: bigint;
  appName: string;
  extensionKey: string;
  valueType: string;
  valueString: string | null;
  valueText: string | null;
  valueNumber: number | null;
  valueBoolean: boolean | null;
  valueJson: any | null;
  isPublic: boolean | null;
  schemaVersion: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Extension insert/update data
 */
export interface ExtensionInsertData {
  entityType: EntityType;
  entityId: number;
  appName: string;
  extensionKey: string;
  valueType: ValueType;
  valueString?: string | null;
  valueText?: string | null;
  valueNumber?: number | null;
  valueBoolean?: boolean | null;
  valueJson?: any | null;
  isPublic?: boolean;
  schemaVersion?: string | null;
}

/**
 * Get extensions options
 */
export interface GetExtensionsOptions {
  appName?: string;
  includePrivate?: boolean;
}

/**
 * Extension statistics
 */
export interface ExtensionStats {
  appName: string;
  extensionKey: string;
  valueType: string;
  usageCount: number;
  uniqueEntities: number;
}

/**
 * Extension Repository using Prisma ORM
 */
export class ExtensionRepository {
  /**
   * Find all extensions for an entity
   */
  async findByEntity(
    entityType: EntityType,
    entityId: number,
    options: GetExtensionsOptions = {}
  ): Promise<ExtensionRow[]> {
    const where: any = {
      entityType,
      entityId: BigInt(entityId),
    };

    if (options.appName) {
      where.appName = options.appName;
    }

    if (!options.includePrivate) {
      where.isPublic = true;
    }

    const extensions = await prisma.extension.findMany({
      where,
      orderBy: [{ appName: 'asc' }, { extensionKey: 'asc' }],
    });

    return extensions as ExtensionRow[];
  }

  /**
   * Find a single extension
   */
  async findOne(
    entityType: EntityType,
    entityId: number,
    appName: string,
    key: string
  ): Promise<ExtensionRow | null> {
    const extension = await prisma.extension.findUnique({
      where: {
        entityType_entityId_appName_extensionKey: {
          entityType,
          entityId: BigInt(entityId),
          appName,
          extensionKey: key,
        },
      },
    });

    return extension as ExtensionRow | null;
  }

  /**
   * Upsert an extension
   */
  async upsert(data: ExtensionInsertData): Promise<void> {
    await prisma.extension.upsert({
      where: {
        entityType_entityId_appName_extensionKey: {
          entityType: data.entityType,
          entityId: BigInt(data.entityId),
          appName: data.appName,
          extensionKey: data.extensionKey,
        },
      },
      create: {
        entityType: data.entityType,
        entityId: BigInt(data.entityId),
        appName: data.appName,
        extensionKey: data.extensionKey,
        valueType: data.valueType,
        valueString: data.valueString,
        valueText: data.valueText,
        valueNumber: data.valueNumber,
        valueBoolean: data.valueBoolean,
        valueJson: data.valueJson as any,
        isPublic: data.isPublic ?? true,
        schemaVersion: data.schemaVersion,
      },
      update: {
        valueType: data.valueType,
        valueString: data.valueString,
        valueText: data.valueText,
        valueNumber: data.valueNumber,
        valueBoolean: data.valueBoolean,
        valueJson: data.valueJson as any,
        isPublic: data.isPublic ?? true,
        schemaVersion: data.schemaVersion,
      },
    });
  }

  /**
   * Batch upsert extensions
   */
  async upsertBatch(data: ExtensionInsertData[]): Promise<void> {
    await prisma.$transaction(async (tx) => {
      for (const item of data) {
        await tx.extension.upsert({
          where: {
            entityType_entityId_appName_extensionKey: {
              entityType: item.entityType,
              entityId: BigInt(item.entityId),
              appName: item.appName,
              extensionKey: item.extensionKey,
            },
          },
          create: {
            entityType: item.entityType,
            entityId: BigInt(item.entityId),
            appName: item.appName,
            extensionKey: item.extensionKey,
            valueType: item.valueType,
            valueString: item.valueString,
            valueText: item.valueText,
            valueNumber: item.valueNumber,
            valueBoolean: item.valueBoolean,
            valueJson: item.valueJson as any,
            isPublic: item.isPublic ?? true,
            schemaVersion: item.schemaVersion,
          },
          update: {
            valueType: item.valueType,
            valueString: item.valueString,
            valueText: item.valueText,
            valueNumber: item.valueNumber,
            valueBoolean: item.valueBoolean,
            valueJson: item.valueJson as any,
            isPublic: item.isPublic ?? true,
            schemaVersion: item.schemaVersion,
          },
        });
      }
    });
  }

  /**
   * Delete an extension
   */
  async delete(
    entityType: EntityType,
    entityId: number,
    appName: string,
    key: string
  ): Promise<boolean> {
    try {
      await prisma.extension.delete({
        where: {
          entityType_entityId_appName_extensionKey: {
            entityType,
            entityId: BigInt(entityId),
            appName,
            extensionKey: key,
          },
        },
      });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Delete all extensions for an app
   */
  async deleteByApp(
    entityType: EntityType,
    entityId: number,
    appName: string
  ): Promise<number> {
    const result = await prisma.extension.deleteMany({
      where: {
        entityType,
        entityId: BigInt(entityId),
        appName,
      },
    });

    return result.count;
  }

  /**
   * Find entities by extension value
   */
  async findEntitiesByValue(
    entityType: EntityType,
    appName: string,
    key: string,
    valueType: ValueType,
    value: any
  ): Promise<number[]> {
    const where: any = {
      entityType,
      appName,
      extensionKey: key,
    };

    // Add value filter based on type
    switch (valueType) {
      case 'string':
        where.valueString = value;
        break;
      case 'text':
        where.valueText = value;
        break;
      case 'number':
        where.valueNumber = value;
        break;
      case 'boolean':
        where.valueBoolean = value;
        break;
      case 'json':
        where.valueJson = value;
        break;
    }

    const extensions = await prisma.extension.findMany({
      where,
      select: {
        entityId: true,
      },
      distinct: ['entityId'],
    });

    return extensions.map((e) => Number(e.entityId));
  }

  /**
   * Get extension statistics
   */
  async getStats(
    entityType?: EntityType,
    appName?: string
  ): Promise<ExtensionStats[]> {
    const where: any = {};

    if (entityType) {
      where.entityType = entityType;
    }

    if (appName) {
      where.appName = appName;
    }

    const result = await prisma.extension.groupBy({
      by: ['appName', 'extensionKey', 'valueType'],
      where,
      _count: {
        _all: true,
      },
    });

    // Get unique entities count for each group
    const stats: ExtensionStats[] = [];

    for (const group of result) {
      const uniqueEntities = await prisma.extension.findMany({
        where: {
          appName: group.appName,
          extensionKey: group.extensionKey,
          valueType: group.valueType,
          ...(entityType && { entityType }),
        },
        select: {
          entityId: true,
        },
        distinct: ['entityId'],
      });

      stats.push({
        appName: group.appName,
        extensionKey: group.extensionKey,
        valueType: group.valueType,
        usageCount: group._count._all,
        uniqueEntities: uniqueEntities.length,
      });
    }

    return stats.sort((a, b) => b.usageCount - a.usageCount);
  }

  /**
   * Delete all extensions for an entity
   */
  async deleteByEntity(
    entityType: EntityType,
    entityId: number
  ): Promise<number> {
    const result = await prisma.extension.deleteMany({
      where: {
        entityType,
        entityId: BigInt(entityId),
      },
    });

    return result.count;
  }
}
