import request from 'supertest';
import { createApp } from '../../src/api/server.js';
import type { Express } from 'express';
import type { CharacterCardV3 } from '../../src/types/ccv3.js';

describe('Characters API', () => {
  let app: Express;
  let createdCharacterId: number;

  beforeAll(() => {
    app = createApp();
  });

  const testCard: CharacterCardV3 = {
    spec: 'chara_card_v3',
    spec_version: '3.0',
    data: {
      name: 'API Test Character',
      description: 'A character for API testing',
      personality: 'Friendly',
      scenario: 'Testing',
      first_mes: 'Hello from API test!',
      mes_example: '<START>\n{{user}}: Hi\n{{char}}: Hello!',
      tags: ['test', 'api'],
      creator: 'API Test Suite',
    },
  };

  describe('POST /api/characters', () => {
    it('should create a character', async () => {
      const response = await request(app)
        .post('/api/characters')
        .send({ card: testCard })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.name).toBe('API Test Character');

      createdCharacterId = Number(response.body.data.id);
    });

    it('should return 400 if card is missing', async () => {
      const response = await request(app)
        .post('/api/characters')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.message).toContain('required');
    });

    it('should return 400 for invalid card', async () => {
      const invalidCard = {
        spec: 'invalid',
        data: { name: '' },
      };

      const response = await request(app)
        .post('/api/characters')
        .send({ card: invalidCard })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/characters/:id', () => {
    it('should get character by ID', async () => {
      const response = await request(app)
        .get(`/api/characters/${createdCharacterId}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('API Test Character');
    });

    it('should return 404 for non-existent character', async () => {
      const response = await request(app)
        .get('/api/characters/999999')
        .expect(404);

      expect(response.body.success).toBe(false);
    });

    it('should return 400 for invalid ID', async () => {
      const response = await request(app)
        .get('/api/characters/invalid')
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/characters', () => {
    it('should list characters', async () => {
      const response = await request(app)
        .get('/api/characters')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.characters).toBeInstanceOf(Array);
      expect(response.body.data.total).toBeGreaterThan(0);
      expect(response.body.data.page).toBe(1);
    });

    it('should support pagination', async () => {
      const response = await request(app)
        .get('/api/characters?page=1&limit=5')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.characters.length).toBeLessThanOrEqual(5);
    });
  });

  describe('GET /api/characters/search', () => {
    it('should search characters', async () => {
      const response = await request(app)
        .get('/api/characters/search?q=API Test')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
    });

    it('should return 400 if query is missing', async () => {
      const response = await request(app)
        .get('/api/characters/search')
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/characters/stats', () => {
    it('should get statistics', async () => {
      const response = await request(app)
        .get('/api/characters/stats')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total).toBeGreaterThan(0);
      expect(typeof response.body.data.withLorebook).toBe('number');
      expect(typeof response.body.data.withAssets).toBe('number');
    });
  });

  describe('POST /api/characters/validate', () => {
    it('should validate valid card', async () => {
      const response = await request(app)
        .post('/api/characters/validate')
        .send({ card: testCard })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.valid).toBe(true);
      expect(response.body.data.errors).toHaveLength(0);
    });

    it('should validate invalid card', async () => {
      const invalidCard = {
        spec: 'invalid',
        data: { name: '' },
      };

      const response = await request(app)
        .post('/api/characters/validate')
        .send({ card: invalidCard })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.valid).toBe(false);
      expect(response.body.data.errors.length).toBeGreaterThan(0);
    });
  });

  describe('GET /api/characters/:id/greetings', () => {
    it('should get alternate greetings', async () => {
      const response = await request(app)
        .get(`/api/characters/${createdCharacterId}/greetings`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
    });
  });

  describe('DELETE /api/characters/:id', () => {
    it('should delete character', async () => {
      await request(app)
        .delete(`/api/characters/${createdCharacterId}`)
        .expect(204);
    });

    it('should return 400 for invalid ID', async () => {
      const response = await request(app)
        .delete('/api/characters/invalid')
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });
});
