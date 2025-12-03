import { CharacterService, PromptService } from '../../src/services/index.js';
import type { CharacterCardV3 } from '../../src/types/ccv3.js';

describe('Services Integration', () => {
  let characterService: CharacterService;
  let promptService: PromptService;

  beforeAll(() => {
    characterService = new CharacterService();
    promptService = new PromptService();
  });

  describe('CharacterService', () => {
    // Create unique test data to avoid data_hash conflicts
    const createTestCard = (): CharacterCardV3 => ({
      spec: 'chara_card_v3',
      spec_version: '3.0',
      data: {
        name: `Test Character ${Date.now()}-${Math.random()}`,
        description: 'A test character for integration tests',
        personality: 'Friendly and helpful',
        scenario: 'Testing environment',
        first_mes: 'Hello! I am {{char}}.',
        mes_example: '<START>\n{{user}}: Hi\n{{char}}: Hello there!',
        tags: ['test', 'integration'],
        creator: 'Test Suite',
        character_version: '1.0.0',
      },
    });

    let createdCharacterId: number;
    let testCard: CharacterCardV3;

    test('validates character card', () => {
      testCard = createTestCard();
      const result = characterService.validateCard(testCard);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test('validates invalid card', () => {
      const invalidCard = {
        spec: 'invalid',
        spec_version: '3.0',
        data: {
          name: '',
        },
      } as any;

      const result = characterService.validateCard(invalidCard);
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    test('creates character', async () => {
      testCard = createTestCard();
      const character = await characterService.create({ card: testCard });

      expect(character).toBeDefined();
      expect(character.name).toBe(testCard.data.name);
      expect(character.description).toBe('A test character for integration tests');

      createdCharacterId = Number(character.id);
    });

    test('gets character by ID', async () => {
      const character = await characterService.getById(createdCharacterId);

      expect(character).toBeDefined();
      expect(character?.name).toBe(testCard.data.name);
    });

    test('lists characters', async () => {
      const result = await characterService.list({ limit: 10, page: 1 });

      expect(result).toBeDefined();
      expect(result.characters).toBeInstanceOf(Array);
      expect(result.total).toBeGreaterThan(0);
      expect(result.page).toBe(1);
    });

    test('searches characters', async () => {
      const results = await characterService.search({
        query: 'Test',
        limit: 10,
      });

      expect(results).toBeInstanceOf(Array);
      expect(results.length).toBeGreaterThan(0);
      // Should find our created character or any test character
      const hasTestCharacter = results.some((c) =>
        c.name?.toLowerCase().includes('test')
      );
      expect(hasTestCharacter).toBe(true);
    });

    test('applies CBS macros', () => {
      const text = 'Hello, I am {{char}} and you are {{user}}!';
      const result = characterService.applyCBS(text, {
        char: 'Alice',
        user: 'Bob',
      });

      expect(result).toBe('Hello, I am Alice and you are Bob!');
    });

    test('gets character stats', async () => {
      const stats = await characterService.getStats();

      expect(stats).toBeDefined();
      expect(stats.total).toBeGreaterThan(0);
      expect(typeof stats.withLorebook).toBe('number');
      expect(typeof stats.withAssets).toBe('number');
    });
  });

  describe('PromptService', () => {
    let testCharacterId: number;
    let testCharacterName: string;

    beforeAll(async () => {
      // Create a test character with lorebook (unique name to avoid data_hash conflicts)
      testCharacterName = `Alice-${Date.now()}-${Math.random()}`;
      const card: CharacterCardV3 = {
        spec: 'chara_card_v3',
        spec_version: '3.0',
        data: {
          name: testCharacterName,
          description: 'A helpful AI assistant',
          personality: 'Friendly and creative',
          scenario: 'Helping users with their questions',
          first_mes: 'Hello! How can I help you today?',
          mes_example: '<START>\n{{user}}: Hi\n{{char}}: Hello!',
          character_book: {
            name: 'Test Lorebook',
            entries: [
              {
                keys: ['magic', 'spell'],
                content: 'Magic is a fundamental force in this world.',
                enabled: true,
                insertion_order: 100,
              },
              {
                keys: ['dragon'],
                content: 'Dragons are ancient and powerful creatures.',
                enabled: true,
                insertion_order: 90,
              },
            ],
          },
        },
      };

      const character = await characterService.create({ card });
      testCharacterId = Number(character.id);
    });

    test('generates basic prompt', async () => {
      const prompt = await promptService.generatePrompt({
        characterId: testCharacterId,
        user: 'Bob',
        currentInput: 'Hello!',
      });

      expect(prompt).toBeDefined();
      expect(prompt.systemPrompt).toContain(testCharacterName);
      expect(prompt.messages).toBeInstanceOf(Array);
      expect(prompt.tokens.total).toBeGreaterThan(0);
    });

    test('generates chat prompt', async () => {
      const response = await promptService.generateChatPrompt({
        characterId: testCharacterId,
        user: 'Bob',
        message: 'Tell me about magic',
      });

      expect(response).toBeDefined();
      expect(response.prompt).toBeDefined();
      expect(response.character).toBeDefined();
      expect(response.character.name).toBe(testCharacterName);
    });

    test('includes lorebook entries when relevant', async () => {
      const prompt = await promptService.generatePrompt({
        characterId: testCharacterId,
        user: 'Bob',
        currentInput: 'Tell me about magic and dragons',
      });

      expect(prompt.appliedLorebook.length).toBeGreaterThan(0);
      expect(prompt.systemPrompt).toContain('Magic');
      expect(prompt.tokens.lorebook).toBeGreaterThan(0);
    });

    test('applies CBS macros', async () => {
      const result = await promptService.applyMacros(
        'Hello {{char}}! I am {{user}}.',
        testCharacterId,
        'Bob'
      );

      expect(result).toBe(`Hello ${testCharacterName}! I am Bob.`);
    });

    test('gets prompt preview', async () => {
      const preview = await promptService.getPromptPreview(
        testCharacterId,
        'Bob',
        'Hello!'
      );

      expect(preview).toBeDefined();
      expect(preview.systemPrompt).toBeTruthy();
      expect(preview.firstMessage).toBeTruthy();
      expect(preview.tokens).toBeGreaterThan(0);
    });

    test('estimates tokens', async () => {
      const estimate = await promptService.estimateTokens(testCharacterId);

      expect(estimate).toBeDefined();
      expect(estimate.system).toBeGreaterThan(0);
      expect(estimate.total).toBeGreaterThan(0);
    });

    test('handles conversation history', async () => {
      const prompt = await promptService.generatePrompt({
        characterId: testCharacterId,
        user: 'Bob',
        currentInput: 'Tell me more',
        messages: [
          { role: 'user', content: 'Hello!' },
          { role: 'assistant', content: 'Hi there!' },
          { role: 'user', content: 'How are you?' },
          { role: 'assistant', content: 'I am doing well, thanks!' },
        ],
      });

      expect(prompt.messages.length).toBeGreaterThanOrEqual(4);
    });

    test('uses custom variables', async () => {
      const prompt = await promptService.generatePrompt({
        characterId: testCharacterId,
        user: 'Bob',
        currentInput: 'Hello {{custom}}!',
        customVariables: { custom: 'World' },
      });

      const userMessage = prompt.messages.find((m) => m.role === 'user');
      expect(userMessage?.content).toContain('World');
    });
  });

  describe('Service Integration', () => {
    test('character and prompt services work together', async () => {
      // Create character with unique name to avoid data_hash conflicts
      const charName = `Integration Test Char ${Date.now()}-${Math.random()}`;
      const card: CharacterCardV3 = {
        spec: 'chara_card_v3',
        spec_version: '3.0',
        data: {
          name: charName,
          description: 'Test character',
          personality: 'Friendly',
          scenario: 'Testing',
          first_mes: 'Hello {{user}}!',
          mes_example: '<START>\n{{user}}: Hi\n{{char}}: Hello!',
        },
      };

      const character = await characterService.create({ card });
      const characterId = Number(character.id);

      // Generate prompt
      const prompt = await promptService.generatePrompt({
        characterId,
        user: 'TestUser',
        currentInput: 'Hi!',
      });

      expect(prompt).toBeDefined();
      expect(prompt.systemPrompt).toContain(charName);
      expect(prompt.messages.length).toBeGreaterThanOrEqual(1);

      // Check CBS was applied - either in first message or user message
      const hasAssistantMessage = prompt.messages.some((m) => m.role === 'assistant');
      const userMessage = prompt.messages.find((m) => m.role === 'user');

      // Either should have CBS applied content
      if (hasAssistantMessage) {
        const assistantMessage = prompt.messages.find((m) => m.role === 'assistant');
        expect(assistantMessage?.content).toContain('TestUser');
      }
      expect(userMessage).toBeDefined();
    });
  });
});
