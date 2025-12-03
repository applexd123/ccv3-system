import type { Request, Response } from 'express';
import { PromptService } from '../../services/PromptService.js';
import { ApiError } from '../middleware/errorHandler.js';
import { sendSuccess } from '../utils/response.js';

/**
 * Prompt Controller
 */
export class PromptController {
  private promptService: PromptService;

  constructor() {
    this.promptService = new PromptService();
  }

  /**
   * Generate prompt
   * POST /api/prompts/generate
   */
  async generate(req: Request, res: Response) {
    const {
      characterId,
      user,
      currentInput,
      messages,
      customVariables,
      seed,
      decorators,
      options,
    } = req.body;

    if (!characterId) {
      throw new ApiError(400, 'characterId is required');
    }

    if (!user) {
      throw new ApiError(400, 'user is required');
    }

    const prompt = await this.promptService.generatePrompt({
      characterId: parseInt(characterId),
      user,
      currentInput,
      messages,
      customVariables,
      seed,
      decorators,
      options,
    });

    sendSuccess(res, prompt);
  }

  /**
   * Generate chat prompt
   * POST /api/prompts/chat
   */
  async chat(req: Request, res: Response) {
    const {
      characterId,
      user,
      message,
      history,
      useAlternateGreeting,
      options,
    } = req.body;

    if (!characterId) {
      throw new ApiError(400, 'characterId is required');
    }

    if (!user) {
      throw new ApiError(400, 'user is required');
    }

    if (!message) {
      throw new ApiError(400, 'message is required');
    }

    const response = await this.promptService.generateChatPrompt({
      characterId: parseInt(characterId),
      user,
      message,
      history,
      useAlternateGreeting,
      options,
    });

    sendSuccess(res, response);
  }

  /**
   * Apply CBS macros
   * POST /api/prompts/apply-macros
   */
  async applyMacros(req: Request, res: Response) {
    const { text, characterId, user, customVars } = req.body;

    if (!text) {
      throw new ApiError(400, 'text is required');
    }

    if (!characterId) {
      throw new ApiError(400, 'characterId is required');
    }

    if (!user) {
      throw new ApiError(400, 'user is required');
    }

    const result = await this.promptService.applyMacros(
      text,
      parseInt(characterId),
      user,
      customVars
    );

    sendSuccess(res, { result });
  }

  /**
   * Get prompt preview
   * GET /api/prompts/preview/:characterId
   */
  async preview(req: Request, res: Response) {
    const characterId = parseInt(req.params.characterId);
    const user = (req.query.user as string) || 'User';
    const sampleMessage = (req.query.message as string) || 'Hello!';

    if (isNaN(characterId)) {
      throw new ApiError(400, 'Invalid character ID');
    }

    const preview = await this.promptService.getPromptPreview(
      characterId,
      user,
      sampleMessage
    );

    sendSuccess(res, preview);
  }

  /**
   * Estimate tokens
   * GET /api/prompts/estimate/:characterId
   */
  async estimate(req: Request, res: Response) {
    const characterId = parseInt(req.params.characterId);

    if (isNaN(characterId)) {
      throw new ApiError(400, 'Invalid character ID');
    }

    const estimate = await this.promptService.estimateTokens(characterId);
    sendSuccess(res, estimate);
  }
}
