import { Router } from 'express';
import { PromptController } from '../controllers/PromptController.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
const controller = new PromptController();

// Prompt generation
router.post('/generate', asyncHandler((req, res) => controller.generate(req, res)));
router.post('/chat', asyncHandler((req, res) => controller.chat(req, res)));
router.post('/apply-macros', asyncHandler((req, res) => controller.applyMacros(req, res)));

// Utilities
router.get('/preview/:characterId', asyncHandler((req, res) => controller.preview(req, res)));
router.get('/estimate/:characterId', asyncHandler((req, res) => controller.estimate(req, res)));

export default router;
