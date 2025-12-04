import { ExtensionService } from '../../src/services/ExtensionService.jsonb.js';
import { prisma } from '../../src/data-access/prisma.js';
import type { EntityType } from '../../src/types/ccv3.js';

describe('ExtensionService (JSONB)', () => {
  let extensionService: ExtensionService;
  const entityType: EntityType = 'character';
  const testEntityId = 999999; // Use a large ID to avoid conflicts
  const appName = 'test-app-jsonb';

  beforeAll(async () => {
    extensionService = new ExtensionService();

    // Clean up any existing test data
    await prisma.extensionJsonb.deleteMany({
      where: {
        entityType,
        entityId: BigInt(testEntityId),
      },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.extensionJsonb.deleteMany({
      where: {
        entityType,
        entityId: BigInt(testEntityId),
      },
    });
  });

  describe('Basic Operations', () => {
    test('sets and gets extension data', async () => {
      const testData = {
        age: 25,
        mood: 'happy',
        rating: 4.5,
        tags: ['friendly', 'helpful'],
      };

      await extensionService.setExtensions(
        entityType,
        testEntityId,
        appName,
        testData
      );

      const retrieved = await extensionService.getExtension(
        entityType,
        testEntityId,
        appName
      );

      expect(retrieved).toEqual(testData);
    });

    test('returns null for non-existent extension', async () => {
      const result = await extensionService.getExtension(
        entityType,
        testEntityId,
        'non-existent-app'
      );

      expect(result).toBeNull();
    });

    test('updates extension data (complete replacement)', async () => {
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        appName,
        { field1: 'value1' }
      );

      await extensionService.setExtensions(
        entityType,
        testEntityId,
        appName,
        { field2: 'value2' }
      );

      const result = await extensionService.getExtension(
        entityType,
        testEntityId,
        appName
      );

      expect(result).toEqual({ field2: 'value2' });
      expect(result).not.toHaveProperty('field1');
    });

    test('partially updates extension data', async () => {
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        appName,
        { field1: 'value1', field2: 'value2' }
      );

      await extensionService.updateExtensions(
        entityType,
        testEntityId,
        appName,
        { field2: 'updated' }
      );

      const result = await extensionService.getExtension(
        entityType,
        testEntityId,
        appName
      );

      expect(result).toEqual({
        field1: 'value1',
        field2: 'updated',
      });
    });
  });

  describe('Data Type Support', () => {
    test('handles string values', async () => {
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        appName,
        { name: 'Test Character' }
      );

      const result = await extensionService.getExtension(
        entityType,
        testEntityId,
        appName
      );

      expect(result?.name).toBe('Test Character');
      expect(typeof result?.name).toBe('string');
    });

    test('handles numeric values', async () => {
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        appName,
        { age: 25, rating: 4.5 }
      );

      const result = await extensionService.getExtension(
        entityType,
        testEntityId,
        appName
      );

      expect(result?.age).toBe(25);
      expect(result?.rating).toBe(4.5);
      expect(typeof result?.age).toBe('number');
      expect(typeof result?.rating).toBe('number');
    });

    test('handles boolean values', async () => {
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        appName,
        { isActive: true, isVerified: false }
      );

      const result = await extensionService.getExtension(
        entityType,
        testEntityId,
        appName
      );

      expect(result?.isActive).toBe(true);
      expect(result?.isVerified).toBe(false);
      expect(typeof result?.isActive).toBe('boolean');
    });

    test('handles array values', async () => {
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        appName,
        { tags: ['friendly', 'helpful'], numbers: [1, 2, 3] }
      );

      const result = await extensionService.getExtension(
        entityType,
        testEntityId,
        appName
      );

      expect(result?.tags).toEqual(['friendly', 'helpful']);
      expect(result?.numbers).toEqual([1, 2, 3]);
      expect(Array.isArray(result?.tags)).toBe(true);
    });

    test('handles nested object values', async () => {
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        appName,
        {
          config: {
            theme: 'dark',
            language: 'en',
            settings: {
              volume: 0.8,
            },
          },
        }
      );

      const result = await extensionService.getExtension(
        entityType,
        testEntityId,
        appName
      );

      expect(result?.config).toEqual({
        theme: 'dark',
        language: 'en',
        settings: {
          volume: 0.8,
        },
      });
    });

    test('handles null values', async () => {
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        appName,
        { field: null }
      );

      const result = await extensionService.getExtension(
        entityType,
        testEntityId,
        appName
      );

      expect(result?.field).toBeNull();
    });
  });

  describe('Field Operations', () => {
    test('deletes a specific field', async () => {
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        appName,
        { field1: 'value1', field2: 'value2', field3: 'value3' }
      );

      await extensionService.deleteField(
        entityType,
        testEntityId,
        appName,
        'field2'
      );

      const result = await extensionService.getExtension(
        entityType,
        testEntityId,
        appName
      );

      expect(result).toEqual({
        field1: 'value1',
        field3: 'value3',
      });
      expect(result).not.toHaveProperty('field2');
    });
  });

  describe('Deletion', () => {
    test('deletes a single extension', async () => {
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        appName,
        { test: 'data' }
      );

      const deleted = await extensionService.deleteExtension(
        entityType,
        testEntityId,
        appName
      );

      expect(deleted).toBe(true);

      const result = await extensionService.getExtension(
        entityType,
        testEntityId,
        appName
      );

      expect(result).toBeNull();
    });

    test('returns false when deleting non-existent extension', async () => {
      const deleted = await extensionService.deleteExtension(
        entityType,
        testEntityId,
        'non-existent-app'
      );

      expect(deleted).toBe(false);
    });

    test('deletes all extensions for an entity', async () => {
      // Set up multiple extensions
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        'app1',
        { data: 1 }
      );
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        'app2',
        { data: 2 }
      );
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        'app3',
        { data: 3 }
      );

      const count = await extensionService.deleteAllExtensions(
        entityType,
        testEntityId
      );

      expect(count).toBe(3);

      const extensions = await extensionService.getExtensions(
        entityType,
        testEntityId
      );

      expect(Object.keys(extensions).length).toBe(0);
    });
  });

  describe('Multiple Apps', () => {
    test('manages extensions from multiple apps', async () => {
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        'app1',
        { data: 'from-app1' }
      );
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        'app2',
        { data: 'from-app2' }
      );

      const allExtensions = await extensionService.getExtensions(
        entityType,
        testEntityId
      );

      expect(allExtensions).toEqual({
        app1: { data: 'from-app1' },
        app2: { data: 'from-app2' },
      });
    });

    test('filters extensions by app name', async () => {
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        'app1',
        { data: 1 }
      );
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        'app2',
        { data: 2 }
      );

      const filtered = await extensionService.getExtensions(
        entityType,
        testEntityId,
        { appName: 'app1' }
      );

      expect(filtered).toEqual({
        app1: { data: 1 },
      });
      expect(filtered).not.toHaveProperty('app2');
    });
  });

  describe('Privacy', () => {
    test('sets extension as private', async () => {
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        appName,
        { secret: 'data' },
        { isPublic: false }
      );

      // Should not appear in public query
      const publicExtensions = await extensionService.getExtensions(
        entityType,
        testEntityId,
        { includePrivate: false }
      );

      expect(publicExtensions).not.toHaveProperty(appName);

      // Should appear when including private
      const allExtensions = await extensionService.getExtensions(
        entityType,
        testEntityId,
        { includePrivate: true }
      );

      expect(allExtensions).toHaveProperty(appName);
      expect(allExtensions[appName]).toEqual({ secret: 'data' });
    });
  });

  describe('Query Operations', () => {
    beforeAll(async () => {
      // Set up test data for queries
      await extensionService.setExtensions(
        entityType,
        testEntityId,
        'query-app',
        { age: 25, mood: 'happy' }
      );
      await extensionService.setExtensions(
        entityType,
        testEntityId + 1,
        'query-app',
        { age: 30, mood: 'neutral' }
      );
      await extensionService.setExtensions(
        entityType,
        testEntityId + 2,
        'query-app',
        { age: 20, mood: 'happy' }
      );
    });

    afterAll(async () => {
      // Clean up query test data
      await prisma.extensionJsonb.deleteMany({
        where: {
          entityType,
          entityId: {
            in: [
              BigInt(testEntityId),
              BigInt(testEntityId + 1),
              BigInt(testEntityId + 2),
            ],
          },
        },
      });
    });

    test('finds entities by field value', async () => {
      const ids = await extensionService.findByFieldValue(
        entityType,
        'query-app',
        'mood',
        'happy'
      );

      expect(ids).toContain(testEntityId);
      expect(ids).toContain(testEntityId + 2);
      expect(ids).not.toContain(testEntityId + 1);
    });

    test('finds entities by field range', async () => {
      const ids = await extensionService.findByFieldRange(
        entityType,
        'query-app',
        'age',
        20,
        26
      );

      expect(ids).toContain(testEntityId);
      expect(ids).toContain(testEntityId + 2);
      expect(ids).not.toContain(testEntityId + 1);
    });

    test('finds entities by field existence', async () => {
      const ids = await extensionService.findByFieldExists(
        entityType,
        'query-app',
        'age'
      );

      expect(ids).toContain(testEntityId);
      expect(ids).toContain(testEntityId + 1);
      expect(ids).toContain(testEntityId + 2);
    });

    test('finds entities with multiple field conditions', async () => {
      const ids = await extensionService.findByMultipleFields(
        entityType,
        'query-app',
        { age: 25, mood: 'happy' }
      );

      expect(ids).toContain(testEntityId);
      expect(ids).not.toContain(testEntityId + 1);
      expect(ids).not.toContain(testEntityId + 2);
    });
  });

  describe('Statistics', () => {
    beforeAll(async () => {
      // Set up test data
      await extensionService.setExtensions(
        entityType,
        testEntityId + 10,
        'stats-app-1',
        { data: 1 }
      );
      await extensionService.setExtensions(
        entityType,
        testEntityId + 11,
        'stats-app-1',
        { data: 2 }
      );
      await extensionService.setExtensions(
        entityType,
        testEntityId + 12,
        'stats-app-2',
        { data: 3 }
      );
    });

    afterAll(async () => {
      // Clean up
      await prisma.extensionJsonb.deleteMany({
        where: {
          entityType,
          entityId: {
            in: [
              BigInt(testEntityId + 10),
              BigInt(testEntityId + 11),
              BigInt(testEntityId + 12),
            ],
          },
        },
      });
    });

    test('gets extension statistics', async () => {
      const stats = await extensionService.getStats(entityType);

      const app1Stats = stats.find((s) => s.appName === 'stats-app-1');
      const app2Stats = stats.find((s) => s.appName === 'stats-app-2');

      expect(app1Stats?.count).toBeGreaterThanOrEqual(2);
      expect(app2Stats?.count).toBeGreaterThanOrEqual(1);
    });

    test('gets all app names', async () => {
      const apps = await extensionService.getAllApps();

      expect(apps).toContain('stats-app-1');
      expect(apps).toContain('stats-app-2');
      expect(Array.isArray(apps)).toBe(true);
    });

    test('gets field value distribution', async () => {
      // Set up data with same field
      await extensionService.setExtensions(
        entityType,
        testEntityId + 20,
        'dist-app',
        { status: 'active' }
      );
      await extensionService.setExtensions(
        entityType,
        testEntityId + 21,
        'dist-app',
        { status: 'active' }
      );
      await extensionService.setExtensions(
        entityType,
        testEntityId + 22,
        'dist-app',
        { status: 'inactive' }
      );

      const distribution = await extensionService.getFieldDistribution(
        entityType,
        'dist-app',
        'status'
      );

      const activeCount = distribution.find((d) => d.value === 'active')?.count || 0;
      const inactiveCount = distribution.find((d) => d.value === 'inactive')?.count || 0;

      expect(activeCount).toBeGreaterThanOrEqual(2);
      expect(inactiveCount).toBeGreaterThanOrEqual(1);

      // Clean up
      await prisma.extensionJsonb.deleteMany({
        where: {
          entityType,
          entityId: {
            in: [
              BigInt(testEntityId + 20),
              BigInt(testEntityId + 21),
              BigInt(testEntityId + 22),
            ],
          },
        },
      });
    });
  });
});
