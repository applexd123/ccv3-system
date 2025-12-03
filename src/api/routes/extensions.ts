import { Router } from 'express';
import { ExtensionController } from '../controllers/ExtensionController.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
const controller = new ExtensionController();

// Extension data operations (entity-specific)
router.get('/:entityType/:id/extensions', asyncHandler((req, res) => controller.getExtensions(req, res)));
router.get('/:entityType/:id/extensions/:app/:key', asyncHandler((req, res) => controller.getExtension(req, res)));
router.put('/:entityType/:id/extensions/:app', asyncHandler((req, res) => controller.setExtensions(req, res)));
router.put('/:entityType/:id/extensions/:app/:key', asyncHandler((req, res) => controller.setExtension(req, res)));
router.delete('/:entityType/:id/extensions/:app/:key', asyncHandler((req, res) => controller.deleteExtension(req, res)));
router.delete('/:entityType/:id/extensions/:app', asyncHandler((req, res) => controller.deleteAppExtensions(req, res)));

// Global extension operations
router.get('/extensions/stats', asyncHandler((req, res) => controller.getStats(req, res)));
router.get('/extensions/search', asyncHandler((req, res) => controller.search(req, res)));
router.get('/extensions/apps', asyncHandler((req, res) => controller.getAllApps(req, res)));

// Schema management
router.post('/extensions/schemas', asyncHandler((req, res) => controller.registerSchema(req, res)));
router.get('/extensions/schemas/:app', asyncHandler((req, res) => controller.getSchemas(req, res)));
router.delete('/extensions/schemas/:app/:entityType/:key', asyncHandler((req, res) => controller.deleteSchema(req, res)));

export default router;
