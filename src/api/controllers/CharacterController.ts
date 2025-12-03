import type { Request, Response } from 'express';
import { CharacterService } from '../../services/CharacterService.js';
import { ApiError } from '../middleware/errorHandler.js';
import { sendSuccess, sendCreated, sendNoContent } from '../utils/response.js';

/**
 * Character Controller
 */
export class CharacterController {
  private characterService: CharacterService;

  constructor() {
    this.characterService = new CharacterService();
  }

  /**
   * Create character
   * POST /api/characters
   */
  async create(req: Request, res: Response) {
    const { card, format } = req.body;

    if (!card) {
      throw new ApiError(400, 'Character card is required');
    }

    // Validate card
    const validation = this.characterService.validateCard(card);
    if (!validation.valid) {
      throw new ApiError(400, 'Invalid character card', true, validation.errors);
    }

    const character = await this.characterService.create({ card, format });
    sendCreated(res, character);
  }

  /**
   * Get character by ID
   * GET /api/characters/:id
   */
  async getById(req: Request, res: Response) {
    const id = parseInt(req.params.id);

    if (isNaN(id)) {
      throw new ApiError(400, 'Invalid character ID');
    }

    const character = await this.characterService.getById(id);

    if (!character) {
      throw new ApiError(404, 'Character not found');
    }

    sendSuccess(res, character);
  }

  /**
   * List characters
   * GET /api/characters
   */
  async list(req: Request, res: Response) {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const creator = req.query.creator as string;
    const tags = req.query.tags
      ? (req.query.tags as string).split(',')
      : undefined;

    const result = await this.characterService.list({
      page,
      limit,
      creator,
      tags,
    });

    sendSuccess(res, result);
  }

  /**
   * Search characters
   * GET /api/characters/search
   */
  async search(req: Request, res: Response) {
    const query = req.query.q as string;
    const limit = parseInt(req.query.limit as string) || 10;

    if (!query) {
      throw new ApiError(400, 'Search query is required');
    }

    const results = await this.characterService.search({ query, limit });
    sendSuccess(res, results);
  }

  /**
   * Delete character
   * DELETE /api/characters/:id
   */
  async delete(req: Request, res: Response) {
    const id = parseInt(req.params.id);

    if (isNaN(id)) {
      throw new ApiError(400, 'Invalid character ID');
    }

    await this.characterService.delete(id);
    sendNoContent(res);
  }

  /**
   * Get character lorebook
   * GET /api/characters/:id/lorebook
   */
  async getLorebook(req: Request, res: Response) {
    const id = parseInt(req.params.id);

    if (isNaN(id)) {
      throw new ApiError(400, 'Invalid character ID');
    }

    const lorebook = await this.characterService.getLorebook(id);

    if (!lorebook) {
      throw new ApiError(404, 'Lorebook not found');
    }

    sendSuccess(res, lorebook);
  }

  /**
   * Get alternate greetings
   * GET /api/characters/:id/greetings
   */
  async getGreetings(req: Request, res: Response) {
    const id = parseInt(req.params.id);

    if (isNaN(id)) {
      throw new ApiError(400, 'Invalid character ID');
    }

    const greetings = await this.characterService.getAlternateGreetings(id);
    sendSuccess(res, greetings);
  }

  /**
   * Get random greeting
   * GET /api/characters/:id/greetings/random
   */
  async getRandomGreeting(req: Request, res: Response) {
    const id = parseInt(req.params.id);

    if (isNaN(id)) {
      throw new ApiError(400, 'Invalid character ID');
    }

    const greeting = await this.characterService.getRandomGreeting(id);

    if (!greeting) {
      throw new ApiError(404, 'No greetings available');
    }

    sendSuccess(res, { greeting });
  }

  /**
   * Get statistics
   * GET /api/characters/stats
   */
  async getStats(_req: Request, res: Response) {
    const stats = await this.characterService.getStats();
    sendSuccess(res, stats);
  }

  /**
   * Validate character card
   * POST /api/characters/validate
   */
  async validate(req: Request, res: Response) {
    const { card } = req.body;

    if (!card) {
      throw new ApiError(400, 'Character card is required');
    }

    const result = this.characterService.validateCard(card);
    sendSuccess(res, result);
  }
}
