import request from 'supertest';
import { createApp } from '../../src/api/server.js';
import { CharacterService } from '../../src/services/CharacterService.js';
import type { Express } from 'express';
import type { CharacterCardV3 } from '../../src/types/ccv3.js';

describe('Prompts API', () => {
  let app: Express;
  let testCharacterId: number;
  const characterService = new CharacterService();

  beforeAll(async () => {
    app = createApp();

    // Create a test character
    const card: CharacterCardV3 = {
      spec: 'chara_card_v3',
      spec_version: '3.0',
      data: {
        name: 'Prompt Test Character',
        description: 'A character for prompt API testing',
        personality: 'Helpful',
        scenario: 'Testing prompts',
        first_mes: 'Hello {{user}}!',
        mes_example: '<START>\n{{user}}: Hi\n{{char}}: Hello!',
        character_book: {
          name: 'Test Book',
          entries: [
            {
              keys: ['magic'],
              content: 'Magic is powerful.',
              enabled: true,
              insertion_order: 100,
            },
          ],
        },
      },
    };

    const character = await characterService.create({ card });
    testCharacterId = Number(character.id);
  });

  describe('POST /api/prompts/generate', () => {
    it('should generate a prompt', async () => {
      const response = await request(app)
        .post('/api/prompts/generate')
        .send({
          characterId: testCharacterId,
          user: 'TestUser',
          currentInput: 'Hello!',
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.systemPrompt).toBeDefined();
      expect(response.body.data.messages).toBeInstanceOf(Array);
      expect(response.body.data.tokens).toBeDefined();
    });

    it('should return 400 if characterId is missing', async () => {
      const response = await request(app)
        .post('/api/prompts/generate')
        .send({ user: 'TestUser' })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('should return 400 if user is missing', async () => {
      const response = await request(app)
        .post('/api/prompts/generate')
        .send({ characterId: testCharacterId })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/prompts/chat', () => {
    it('should generate a chat prompt', async () => {
      const response = await request(app)
        .post('/api/prompts/chat')
        .send({
          characterId: testCharacterId,
          user: 'TestUser',
          message: 'Tell me about magic',
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.prompt).toBeDefined();
      expect(response.body.data.character).toBeDefined();
      expect(response.body.data.suggested).toBeDefined();
    });

    it('should include lorebook when relevant', async () => {
      const response = await request(app)
        .post('/api/prompts/chat')
        .send({
          characterId: testCharacterId,
          user: 'TestUser',
          message: 'Tell me about magic',
        })
        .expect(200);

      expect(response.body.data.prompt.appliedLorebook.length).toBeGreaterThan(0);
    });

    it('should return 400 if required fields are missing', async () => {
      const response = await request(app)
        .post('/api/prompts/chat')
        .send({ characterId: testCharacterId })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/prompts/apply-macros', () => {
    it('should apply CBS macros', async () => {
      const response = await request(app)
        .post('/api/prompts/apply-macros')
        .send({
          text: 'Hello {{char}}, I am {{user}}!',
          characterId: testCharacterId,
          user: 'Bob',
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.result).toContain('Prompt Test Character');
      expect(response.body.data.result).toContain('Bob');
    });

    it('should return 400 if required fields are missing', async () => {
      const response = await request(app)
        .post('/api/prompts/apply-macros')
        .send({ text: 'Hello' })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/prompts/preview/:characterId', () => {
    it('should get prompt preview', async () => {
      const response = await request(app)
        .get(`/api/prompts/preview/${testCharacterId}`)
        .query({ user: 'TestUser', message: 'Hi!' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.systemPrompt).toBeDefined();
      expect(response.body.data.firstMessage).toBeDefined();
      expect(response.body.data.tokens).toBeGreaterThan(0);
    });

    it('should use default values if not provided', async () => {
      const response = await request(app)
        .get(`/api/prompts/preview/${testCharacterId}`)
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should return 400 for invalid ID', async () => {
      const response = await request(app)
        .get('/api/prompts/preview/invalid')
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/prompts/estimate/:characterId', () => {
    it('should estimate tokens', async () => {
      const response = await request(app)
        .get(`/api/prompts/estimate/${testCharacterId}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.system).toBeGreaterThan(0);
      expect(response.body.data.total).toBeGreaterThan(0);
    });

    it('should return 400 for invalid ID', async () => {
      const response = await request(app)
        .get('/api/prompts/estimate/invalid')
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });
});
