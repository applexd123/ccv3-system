import { prisma } from '../data-access/prisma.js';
import type { EntityType } from '../types/ccv3.js';

export interface ExtensionData {
  [key: string]: any;
}

export interface SetExtensionOptions {
  isPublic?: boolean;
  validate?: boolean;
}

export interface GetExtensionsOptions {
  appName?: string;
  includePrivate?: boolean;
}

/**
 * ExtensionService - JSONB Implementation
 *
 * Pure JSONB storage with GIN indexes for flexible extension data.
 * Replaces the EAV pattern with a simpler, more performant approach.
 */
export class ExtensionService {
  /**
   * Get all extensions for an entity
   *
   * @example
   * const extensions = await service.getExtensions('character', 100);
   * // { 'sillytavern': { age: 25, mood: 'happy' }, 'other-app': { ... } }
   */
  async getExtensions(
    entityType: EntityType,
    entityId: number,
    options: GetExtensionsOptions = {}
  ): Promise<Record<string, ExtensionData>> {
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

    const extensions = await prisma.extensionJsonb.findMany({
      where,
      select: {
        appName: true,
        extensionData: true,
      },
    });

    // Convert to { appName: data } format
    const result: Record<string, ExtensionData> = {};
    for (const ext of extensions) {
      result[ext.appName] = ext.extensionData as ExtensionData;
    }

    return result;
  }

  /**
   * Get extension data for a single app
   *
   * @example
   * const data = await service.getExtension('character', 100, 'sillytavern');
   * // { age: 25, mood: 'happy', rating: 4.5 }
   */
  async getExtension(
    entityType: EntityType,
    entityId: number,
    appName: string
  ): Promise<ExtensionData | null> {
    const extension = await prisma.extensionJsonb.findUnique({
      where: {
        entityType_entityId_appName: {
          entityType,
          entityId: BigInt(entityId),
          appName,
        },
      },
    });

    if (!extension) return null;
    return extension.extensionData as ExtensionData;
  }

  /**
   * Set extension data (complete replacement)
   *
   * @example
   * await service.setExtensions('character', 100, 'sillytavern', {
   *   age: 25,
   *   mood: 'happy',
   *   tags: ['friendly', 'helpful']
   * });
   */
  async setExtensions(
    entityType: EntityType,
    entityId: number,
    appName: string,
    data: ExtensionData,
    options: SetExtensionOptions = {}
  ): Promise<void> {
    await prisma.extensionJsonb.upsert({
      where: {
        entityType_entityId_appName: {
          entityType,
          entityId: BigInt(entityId),
          appName,
        },
      },
      update: {
        extensionData: data,
        isPublic: options.isPublic ?? true,
      },
      create: {
        entityType,
        entityId: BigInt(entityId),
        appName,
        extensionData: data,
        isPublic: options.isPublic ?? true,
      },
    });
  }

  /**
   * Partially update extension data (merge with existing)
   *
   * Uses PostgreSQL's JSONB || operator for efficient merging.
   *
   * @example
   * await service.updateExtensions('character', 100, 'sillytavern', {
   *   mood: 'sad',  // Update only mood, keep other fields
   * });
   */
  async updateExtensions(
    entityType: EntityType,
    entityId: number,
    appName: string,
    data: Partial<ExtensionData>
  ): Promise<void> {
    // Use JSONB || operator to merge data
    await prisma.$executeRaw`
      UPDATE extensions_jsonb
      SET extension_data = extension_data || ${JSON.stringify(data)}::jsonb,
          updated_at = NOW()
      WHERE entity_type = ${entityType}
        AND entity_id = ${BigInt(entityId)}
        AND app_name = ${appName}
    `;
  }

  /**
   * Delete a specific field from extension data
   *
   * @example
   * await service.deleteField('character', 100, 'sillytavern', 'age');
   */
  async deleteField(
    entityType: EntityType,
    entityId: number,
    appName: string,
    fieldPath: string
  ): Promise<void> {
    // Use JSONB - operator to remove a key
    await prisma.$executeRaw`
      UPDATE extensions_jsonb
      SET extension_data = extension_data - ${fieldPath},
          updated_at = NOW()
      WHERE entity_type = ${entityType}
        AND entity_id = ${BigInt(entityId)}
        AND app_name = ${appName}
    `;
  }

  /**
   * Delete extension for a single app
   *
   * @example
   * const deleted = await service.deleteExtension('character', 100, 'sillytavern');
   * // true if deleted, false if not found
   */
  async deleteExtension(
    entityType: EntityType,
    entityId: number,
    appName: string
  ): Promise<boolean> {
    const result = await prisma.extensionJsonb.delete({
      where: {
        entityType_entityId_appName: {
          entityType,
          entityId: BigInt(entityId),
          appName,
        },
      },
    }).catch(() => null);

    return result !== null;
  }

  /**
   * Delete all extensions for an entity
   *
   * @example
   * const count = await service.deleteAllExtensions('character', 100);
   * // 3 (number of apps deleted)
   */
  async deleteAllExtensions(
    entityType: EntityType,
    entityId: number
  ): Promise<number> {
    const result = await prisma.extensionJsonb.deleteMany({
      where: {
        entityType,
        entityId: BigInt(entityId),
      },
    });

    return result.count;
  }

  /**
   * Find entities by field value
   *
   * @example
   * const ids = await service.findByFieldValue('character', 'sillytavern', 'mood', 'happy');
   * // [100, 102, 105]
   */
  async findByFieldValue(
    entityType: EntityType,
    appName: string,
    fieldPath: string,
    value: any
  ): Promise<number[]> {
    // Use JSONB ->> operator for text extraction
    const extensions = await prisma.$queryRaw<Array<{ entity_id: bigint }>>`
      SELECT entity_id
      FROM extensions_jsonb
      WHERE entity_type = ${entityType}
        AND app_name = ${appName}
        AND extension_data->>${fieldPath} = ${String(value)}
    `;

    return extensions.map((e) => Number(e.entity_id));
  }

  /**
   * Find entities by field range (numeric)
   *
   * @example
   * const ids = await service.findByFieldRange('character', 'sillytavern', 'age', 18, 25);
   * // [100, 102, 105]
   */
  async findByFieldRange(
    entityType: EntityType,
    appName: string,
    fieldPath: string,
    min: number,
    max: number
  ): Promise<number[]> {
    const extensions = await prisma.$queryRaw<Array<{ entity_id: bigint }>>`
      SELECT entity_id
      FROM extensions_jsonb
      WHERE entity_type = ${entityType}
        AND app_name = ${appName}
        AND (extension_data->>${fieldPath})::numeric BETWEEN ${min} AND ${max}
    `;

    return extensions.map((e) => Number(e.entity_id));
  }

  /**
   * Find entities where field exists
   *
   * @example
   * const ids = await service.findByFieldExists('character', 'sillytavern', 'age');
   * // [100, 102, 105, 110]
   */
  async findByFieldExists(
    entityType: EntityType,
    appName: string,
    fieldPath: string
  ): Promise<number[]> {
    const extensions = await prisma.$queryRaw<Array<{ entity_id: bigint }>>`
      SELECT entity_id
      FROM extensions_jsonb
      WHERE entity_type = ${entityType}
        AND app_name = ${appName}
        AND extension_data ? ${fieldPath}
    `;

    return extensions.map((e) => Number(e.entity_id));
  }

  /**
   * Find entities with multiple field conditions
   *
   * @example
   * const ids = await service.findByMultipleFields('character', 'sillytavern', {
   *   mood: 'happy',
   *   age: 25
   * });
   */
  async findByMultipleFields(
    entityType: EntityType,
    appName: string,
    conditions: Record<string, any>
  ): Promise<number[]> {
    // Use JSONB @> operator for containment check
    const extensions = await prisma.$queryRaw<Array<{ entity_id: bigint }>>`
      SELECT entity_id
      FROM extensions_jsonb
      WHERE entity_type = ${entityType}
        AND app_name = ${appName}
        AND extension_data @> ${JSON.stringify(conditions)}::jsonb
    `;

    return extensions.map((e) => Number(e.entity_id));
  }

  /**
   * Get extension statistics
   *
   * @example
   * const stats = await service.getStats('character');
   * // [{ appName: 'sillytavern', count: 150 }, { appName: 'other-app', count: 42 }]
   */
  async getStats(
    entityType?: EntityType,
    appName?: string
  ): Promise<Array<{ appName: string; count: number }>> {
    const where: any = {};
    if (entityType) where.entityType = entityType;
    if (appName) where.appName = appName;

    const result = await prisma.extensionJsonb.groupBy({
      by: ['appName'],
      where,
      _count: {
        id: true,
      },
    });

    return result.map((r) => ({
      appName: r.appName,
      count: r._count.id,
    }));
  }

  /**
   * Get all app names
   *
   * @example
   * const apps = await service.getAllApps();
   * // ['sillytavern', 'other-app', 'third-app']
   */
  async getAllApps(): Promise<string[]> {
    const result = await prisma.extensionJsonb.findMany({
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

  /**
   * Get field value distribution
   *
   * @example
   * const distribution = await service.getFieldDistribution('character', 'sillytavern', 'mood');
   * // [{ value: 'happy', count: 45 }, { value: 'sad', count: 23 }, ...]
   */
  async getFieldDistribution(
    entityType: EntityType,
    appName: string,
    fieldPath: string
  ): Promise<Array<{ value: string; count: number }>> {
    const result = await prisma.$queryRaw<Array<{ value: string; count: bigint }>>`
      SELECT
        extension_data->>${fieldPath} as value,
        COUNT(*) as count
      FROM extensions_jsonb
      WHERE entity_type = ${entityType}
        AND app_name = ${appName}
        AND extension_data ? ${fieldPath}
      GROUP BY value
      ORDER BY count DESC
    `;

    return result.map((r) => ({
      value: r.value,
      count: Number(r.count),
    }));
  }
}
