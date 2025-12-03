import { ExtensionService, CharacterService } from '../../src/services/index.js';
import type { CharacterCardV3 } from '../../src/types/ccv3.js';
import type { EntityType } from '../../src/data-access/repositories/ExtensionRepository.prisma.js';

describe('Extension Service Integration', () => {
  let extensionService: ExtensionService;
  let characterService: CharacterService;
  let testCharacterId: number;

  beforeAll(async () => {
    extensionService = new ExtensionService();
    characterService = new CharacterService();

    // Create a test character
    const card: CharacterCardV3 = {
      spec: 'chara_card_v3',
      spec_version: '3.0',
      data: {
        name: `Extension Test Character ${Date.now()}-${Math.random()}`,
        description: 'Character for extension testing',
        personality: 'Test personality',
        scenario: 'Test scenario',
        first_mes: 'Hello!',
        mes_example: '<START>\n{{user}}: Hi\n{{char}}: Hello!',
      },
    };

    const character = await characterService.create({ card });
    testCharacterId = Number(character.id);
  });

  describe('Extension Data Operations', () => {
    test('sets and gets a single extension', async () => {
      await extensionService.setExtension(
        'character' as EntityType,
        testCharacterId,
        'test-app',
        'greeting',
        'Hello World',
        { isPublic: true }
      );

      const value = await extensionService.getExtension(
        'character' as EntityType,
        testCharacterId,
        'test-app',
        'greeting'
      );

      expect(value).toBeDefined();
      expect(value?.value).toBe('Hello World');
      expect(value?.type).toBe('string');
      expect(value?.isPublic).toBe(true);
    });

    test('sets multiple extensions at once', async () => {
      await extensionService.setExtensions(
        'character' as EntityType,
        testCharacterId,
        'batch-app',
        {
          name: 'Test Name',
          age: 25,
          active: true,
          config: { theme: 'dark', language: 'en' },
        },
        { isPublic: true, validate: false }
      );

      const extensions = await extensionService.getExtensions(
        'character' as EntityType,
        testCharacterId
      );

      expect(extensions['batch-app']).toBeDefined();
      expect(extensions['batch-app'].name).toBe('Test Name');
      expect(extensions['batch-app'].age).toBe(25);
      expect(extensions['batch-app'].active).toBe(true);
      expect(extensions['batch-app'].config).toEqual({ theme: 'dark', language: 'en' });
    });

    test('handles different value types correctly', async () => {
      await extensionService.setExtensions(
        'character' as EntityType,
        testCharacterId,
        'types-app',
        {
          stringValue: 'text',
          numberValue: 42,
          booleanValue: true,
          jsonValue: { nested: { data: 'value' } },
          arrayValue: [1, 2, 3],
        },
        { validate: false }
      );

      const extensions = await extensionService.getExtensions(
        'character' as EntityType,
        testCharacterId,
        { appName: 'types-app' }
      );

      expect(extensions['types-app'].stringValue).toBe('text');
      expect(extensions['types-app'].numberValue).toBe(42);
      expect(extensions['types-app'].booleanValue).toBe(true);
      expect(extensions['types-app'].jsonValue).toEqual({ nested: { data: 'value' } });
      expect(extensions['types-app'].arrayValue).toEqual([1, 2, 3]);
    });

    test('filters extensions by app name', async () => {
      const extensions = await extensionService.getExtensions(
        'character' as EntityType,
        testCharacterId,
        { appName: 'test-app' }
      );

      expect(Object.keys(extensions)).toContain('test-app');
      expect(Object.keys(extensions).length).toBeGreaterThanOrEqual(1);
    });

    test('deletes a single extension', async () => {
      await extensionService.setExtension(
        'character' as EntityType,
        testCharacterId,
        'delete-test',
        'toDelete',
        'will be deleted'
      );

      const deleted = await extensionService.deleteExtension(
        'character' as EntityType,
        testCharacterId,
        'delete-test',
        'toDelete'
      );

      expect(deleted).toBe(true);

      const value = await extensionService.getExtension(
        'character' as EntityType,
        testCharacterId,
        'delete-test',
        'toDelete'
      );

      expect(value).toBeNull();
    });

    test('deletes all extensions for an app', async () => {
      await extensionService.setExtensions(
        'character' as EntityType,
        testCharacterId,
        'delete-app',
        {
          key1: 'value1',
          key2: 'value2',
          key3: 'value3',
        },
        { validate: false }
      );

      const count = await extensionService.deleteAppExtensions(
        'character' as EntityType,
        testCharacterId,
        'delete-app'
      );

      expect(count).toBeGreaterThanOrEqual(3);

      const extensions = await extensionService.getExtensions(
        'character' as EntityType,
        testCharacterId,
        { appName: 'delete-app' }
      );

      expect(extensions['delete-app']).toBeUndefined();
    });
  });

  describe('Extension Querying', () => {
    let searchTestCharId1: number;
    let searchTestCharId2: number;

    beforeAll(async () => {
      // Create two test characters for search testing
      const card1: CharacterCardV3 = {
        spec: 'chara_card_v3',
        spec_version: '3.0',
        data: {
          name: `Search Test 1 ${Date.now()}-${Math.random()}`,
          description: 'Character 1',
          personality: 'Test',
          scenario: 'Test',
          first_mes: 'Hi',
          mes_example: 'Test',
        },
      };

      const card2: CharacterCardV3 = {
        spec: 'chara_card_v3',
        spec_version: '3.0',
        data: {
          name: `Search Test 2 ${Date.now()}-${Math.random()}`,
          description: 'Character 2',
          personality: 'Test',
          scenario: 'Test',
          first_mes: 'Hi',
          mes_example: 'Test',
        },
      };

      const char1 = await characterService.create({ card: card1 });
      const char2 = await characterService.create({ card: card2 });
      searchTestCharId1 = Number(char1.id);
      searchTestCharId2 = Number(char2.id);

      // Add extensions
      await extensionService.setExtension(
        'character' as EntityType,
        searchTestCharId1,
        'search-app',
        'category',
        'fantasy'
      );

      await extensionService.setExtension(
        'character' as EntityType,
        searchTestCharId2,
        'search-app',
        'category',
        'sci-fi'
      );
    });

    test('finds entities by extension value', async () => {
      const results = await extensionService.findByExtension(
        'character' as EntityType,
        'search-app',
        'category',
        'fantasy'
      );

      expect(results).toContain(searchTestCharId1);
      expect(results).not.toContain(searchTestCharId2);
    });

    test('gets extension usage statistics', async () => {
      const stats = await extensionService.getExtensionStats();

      expect(stats).toBeInstanceOf(Array);
      expect(stats.length).toBeGreaterThan(0);

      // Check that our test apps appear in stats
      const testAppStats = stats.find((s) => s.appName === 'test-app');
      expect(testAppStats).toBeDefined();
      if (testAppStats) {
        expect(testAppStats.usageCount).toBeGreaterThan(0);
        expect(testAppStats.uniqueEntities).toBeGreaterThan(0);
      }
    });

    test('filters stats by entity type', async () => {
      const stats = await extensionService.getExtensionStats('character' as EntityType);

      expect(stats).toBeInstanceOf(Array);
      // Stats are filtered by entity type but don't include entityType in output
      expect(stats.length).toBeGreaterThan(0);
    });

    test('filters stats by app name', async () => {
      const stats = await extensionService.getExtensionStats(undefined, 'test-app');

      expect(stats).toBeInstanceOf(Array);
      stats.forEach((stat) => {
        expect(stat.appName).toBe('test-app');
      });
    });
  });

  describe('Schema Management', () => {
    test('registers an extension schema', async () => {
      await extensionService.registerSchema({
        appName: 'test-schema-app',
        appVersion: '1.0.0',
        entityType: 'character' as EntityType,
        extensionKey: 'testField',
        valueType: 'string',
        isRequired: false,
        label: 'Test Field',
        description: 'A test field',
      });

      const schemas = await extensionService.getSchemas('test-schema-app', 'character' as EntityType);

      expect(schemas.length).toBeGreaterThan(0);
      const schema = schemas.find((s) => s.extensionKey === 'testField');
      expect(schema).toBeDefined();
      expect(schema?.label).toBe('Test Field');
    });

    test('validates extensions against schema', async () => {
      // Register schema with validation rules
      await extensionService.registerSchema({
        appName: 'validation-app',
        appVersion: '1.0.0',
        entityType: 'character' as EntityType,
        extensionKey: 'age',
        valueType: 'number',
        isRequired: true,
        validationRules: {
          minimum: 0,
          maximum: 150,
        },
      });

      // Valid data should pass
      const validResult = await extensionService.validateExtensions(
        'character' as EntityType,
        'validation-app',
        { age: 25 }
      );

      expect(validResult.valid).toBe(true);

      // Invalid data should fail
      const invalidResult = await extensionService.validateExtensions(
        'character' as EntityType,
        'validation-app',
        { age: 200 }
      );

      expect(invalidResult.valid).toBe(false);
      expect(invalidResult.errors?.length).toBeGreaterThan(0);
    });

    test('enforces required fields in schema', async () => {
      await extensionService.registerSchema({
        appName: 'required-app',
        appVersion: '1.0.0',
        entityType: 'character' as EntityType,
        extensionKey: 'mandatoryField',
        valueType: 'string',
        isRequired: true,
      });

      // Missing required field should fail
      const result = await extensionService.validateExtensions(
        'character' as EntityType,
        'required-app',
        { otherField: 'value' }
      );

      expect(result.valid).toBe(false);
      expect(result.errors?.some((e) => e.field === 'mandatoryField')).toBe(true);
    });

    test('gets all registered apps', async () => {
      const apps = await extensionService.getAllApps();

      expect(apps).toBeInstanceOf(Array);
      expect(apps.length).toBeGreaterThan(0);
      expect(apps).toContain('test-schema-app');
    });

    test('deletes a schema', async () => {
      await extensionService.registerSchema({
        appName: 'delete-schema-app',
        appVersion: '1.0.0',
        entityType: 'character' as EntityType,
        extensionKey: 'tempField',
        valueType: 'string',
      });

      const deleted = await extensionService.deleteSchema(
        'delete-schema-app',
        'character' as EntityType,
        'tempField'
      );

      expect(deleted).toBe(true);

      const schemas = await extensionService.getSchemas('delete-schema-app');
      const schema = schemas.find((s) => s.extensionKey === 'tempField');
      expect(schema).toBeUndefined();
    });
  });

  describe('Value Type Detection', () => {
    test('detects short strings', async () => {
      await extensionService.setExtension(
        'character' as EntityType,
        testCharacterId,
        'type-test',
        'shortString',
        'Hello World'
      );

      const value = await extensionService.getExtension(
        'character' as EntityType,
        testCharacterId,
        'type-test',
        'shortString'
      );

      expect(value?.type).toBe('string');
    });

    test('detects long strings as text', async () => {
      const longText = 'x'.repeat(1500);
      await extensionService.setExtension(
        'character' as EntityType,
        testCharacterId,
        'type-test',
        'longString',
        longText
      );

      const value = await extensionService.getExtension(
        'character' as EntityType,
        testCharacterId,
        'type-test',
        'longString'
      );

      expect(value?.type).toBe('text');
      expect(value?.value).toBe(longText);
    });

    test('detects numbers', async () => {
      await extensionService.setExtension(
        'character' as EntityType,
        testCharacterId,
        'type-test',
        'numberValue',
        42.5
      );

      const value = await extensionService.getExtension(
        'character' as EntityType,
        testCharacterId,
        'type-test',
        'numberValue'
      );

      expect(value?.type).toBe('number');
      expect(value?.value).toBe(42.5);
    });

    test('detects booleans', async () => {
      await extensionService.setExtension(
        'character' as EntityType,
        testCharacterId,
        'type-test',
        'boolValue',
        false
      );

      const value = await extensionService.getExtension(
        'character' as EntityType,
        testCharacterId,
        'type-test',
        'boolValue'
      );

      expect(value?.type).toBe('boolean');
      expect(value?.value).toBe(false);
    });

    test('detects complex objects as json', async () => {
      const complexObj = {
        nested: {
          array: [1, 2, 3],
          string: 'value',
        },
      };

      await extensionService.setExtension(
        'character' as EntityType,
        testCharacterId,
        'type-test',
        'jsonValue',
        complexObj
      );

      const value = await extensionService.getExtension(
        'character' as EntityType,
        testCharacterId,
        'type-test',
        'jsonValue'
      );

      expect(value?.type).toBe('json');
      expect(value?.value).toEqual(complexObj);
    });
  });

  describe('Public/Private Extensions', () => {
    test('sets public extensions by default', async () => {
      await extensionService.setExtension(
        'character' as EntityType,
        testCharacterId,
        'visibility-test',
        'publicField',
        'public data'
      );

      const value = await extensionService.getExtension(
        'character' as EntityType,
        testCharacterId,
        'visibility-test',
        'publicField'
      );

      expect(value?.isPublic).toBe(true);
    });

    test('can set private extensions', async () => {
      await extensionService.setExtension(
        'character' as EntityType,
        testCharacterId,
        'visibility-test',
        'privateField',
        'private data',
        { isPublic: false }
      );

      const value = await extensionService.getExtension(
        'character' as EntityType,
        testCharacterId,
        'visibility-test',
        'privateField'
      );

      expect(value?.isPublic).toBe(false);
    });

    test('filters private extensions when includePrivate is false', async () => {
      const extensions = await extensionService.getExtensions(
        'character' as EntityType,
        testCharacterId,
        { appName: 'visibility-test', includePrivate: false }
      );

      expect(extensions['visibility-test']).toBeDefined();
      expect(extensions['visibility-test'].publicField).toBeDefined();
      expect(extensions['visibility-test'].privateField).toBeUndefined();
    });

    test('includes private extensions when includePrivate is true', async () => {
      const extensions = await extensionService.getExtensions(
        'character' as EntityType,
        testCharacterId,
        { appName: 'visibility-test', includePrivate: true }
      );

      expect(extensions['visibility-test']).toBeDefined();
      expect(extensions['visibility-test'].publicField).toBeDefined();
      expect(extensions['visibility-test'].privateField).toBeDefined();
    });
  });
});
