import { Router } from 'express';
import { CharacterController } from '../controllers/CharacterController.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
const controller = new CharacterController();

// Character CRUD
router.post('/', asyncHandler((req, res) => controller.create(req, res)));
router.get('/', asyncHandler((req, res) => controller.list(req, res)));
router.get('/search', asyncHandler((req, res) => controller.search(req, res)));
router.get('/stats', asyncHandler((req, res) => controller.getStats(req, res)));
router.post('/validate', asyncHandler((req, res) => controller.validate(req, res)));
router.get('/:id', asyncHandler((req, res) => controller.getById(req, res)));
router.delete('/:id', asyncHandler((req, res) => controller.delete(req, res)));

// Character relations
router.get('/:id/lorebook', asyncHandler((req, res) => controller.getLorebook(req, res)));
router.get('/:id/greetings', asyncHandler((req, res) => controller.getGreetings(req, res)));
router.get('/:id/greetings/random', asyncHandler((req, res) => controller.getRandomGreeting(req, res)));

export default router;
