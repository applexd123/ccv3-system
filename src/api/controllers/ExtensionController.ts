import type { Request, Response } from 'express';
import { ExtensionService, ExtensionValidationError } from '../../services/ExtensionService.js';
import type { EntityType } from '../../data-access/repositories/ExtensionRepository.prisma.js';
import { ApiError } from '../middleware/errorHandler.js';
import { sendSuccess, sendCreated, sendNoContent } from '../utils/response.js';

/**
 * Extension Controller
 * Handles extension-related API endpoints
 */
export class ExtensionController {
  private extensionService: ExtensionService;

  constructor() {
    this.extensionService = new ExtensionService();
  }

  /**
   * Get all extensions for an entity
   * GET /api/:entityType/:id/extensions
   */
  async getExtensions(req: Request, res: Response) {
    const { entityType, id } = req.params;
    const { app, includePrivate } = req.query;

    const entityId = parseInt(id);
    if (isNaN(entityId)) {
      throw new ApiError(400, 'Invalid entity ID');
    }

    const extensions = await this.extensionService.getExtensions(
      entityType as EntityType,
      entityId,
      {
        appName: app as string | undefined,
        includePrivate: includePrivate === 'true',
      }
    );

    sendSuccess(res, extensions);
  }

  /**
   * Get a single extension value
   * GET /api/:entityType/:id/extensions/:app/:key
   */
  async getExtension(req: Request, res: Response) {
    const { entityType, id, app, key } = req.params;

    const entityId = parseInt(id);
    if (isNaN(entityId)) {
      throw new ApiError(400, 'Invalid entity ID');
    }

    const value = await this.extensionService.getExtension(
      entityType as EntityType,
      entityId,
      app,
      key
    );

    if (!value) {
      throw new ApiError(404, 'Extension not found');
    }

    sendSuccess(res, value);
  }

  /**
   * Set multiple extensions for an app
   * PUT /api/:entityType/:id/extensions/:app
   */
  async setExtensions(req: Request, res: Response) {
    const { entityType, id, app } = req.params;
    const data = req.body;

    const entityId = parseInt(id);
    if (isNaN(entityId)) {
      throw new ApiError(400, 'Invalid entity ID');
    }

    if (!data || typeof data !== 'object') {
      throw new ApiError(400, 'Request body must be an object');
    }

    try {
      await this.extensionService.setExtensions(
        entityType as EntityType,
        entityId,
        app,
        data
      );

      sendSuccess(res, { message: 'Extensions updated successfully' });
    } catch (error) {
      if (error instanceof ExtensionValidationError) {
        throw new ApiError(400, 'Validation failed', true, error.errors);
      }
      throw error;
    }
  }

  /**
   * Set a single extension value
   * PUT /api/:entityType/:id/extensions/:app/:key
   */
  async setExtension(req: Request, res: Response) {
    const { entityType, id, app, key } = req.params;
    const { value, isPublic, schemaVersion } = req.body;

    const entityId = parseInt(id);
    if (isNaN(entityId)) {
      throw new ApiError(400, 'Invalid entity ID');
    }

    if (value === undefined) {
      throw new ApiError(400, 'Value is required');
    }

    try {
      await this.extensionService.setExtension(
        entityType as EntityType,
        entityId,
        app,
        key,
        value,
        {
          isPublic,
          schemaVersion,
        }
      );

      sendSuccess(res, { message: 'Extension updated successfully' });
    } catch (error) {
      if (error instanceof ExtensionValidationError) {
        throw new ApiError(400, 'Validation failed', true, error.errors);
      }
      throw error;
    }
  }

  /**
   * Delete a single extension
   * DELETE /api/:entityType/:id/extensions/:app/:key
   */
  async deleteExtension(req: Request, res: Response) {
    const { entityType, id, app, key } = req.params;

    const entityId = parseInt(id);
    if (isNaN(entityId)) {
      throw new ApiError(400, 'Invalid entity ID');
    }

    const deleted = await this.extensionService.deleteExtension(
      entityType as EntityType,
      entityId,
      app,
      key
    );

    if (!deleted) {
      throw new ApiError(404, 'Extension not found');
    }

    sendNoContent(res);
  }

  /**
   * Delete all extensions for an app
   * DELETE /api/:entityType/:id/extensions/:app
   */
  async deleteAppExtensions(req: Request, res: Response) {
    const { entityType, id, app } = req.params;

    const entityId = parseInt(id);
    if (isNaN(entityId)) {
      throw new ApiError(400, 'Invalid entity ID');
    }

    const count = await this.extensionService.deleteAppExtensions(
      entityType as EntityType,
      entityId,
      app
    );

    sendSuccess(res, {
      message: 'Extensions deleted successfully',
      count,
    });
  }

  /**
   * Get extension usage statistics
   * GET /api/extensions/stats
   */
  async getStats(req: Request, res: Response) {
    const { entityType, app } = req.query;

    const stats = await this.extensionService.getExtensionStats(
      entityType as EntityType | undefined,
      app as string | undefined
    );

    sendSuccess(res, stats);
  }

  /**
   * Find entities by extension value
   * GET /api/extensions/search
   */
  async search(req: Request, res: Response) {
    const { entityType, app, key, value } = req.query;

    if (!entityType || !app || !key || value === undefined) {
      throw new ApiError(
        400,
        'entityType, app, key, and value are required'
      );
    }

    let parsedValue: any = value;
    // Try to parse as JSON if it's a string
    if (typeof value === 'string') {
      try {
        parsedValue = JSON.parse(value);
      } catch {
        // Keep as string
      }
    }

    const entityIds = await this.extensionService.findByExtension(
      entityType as EntityType,
      app as string,
      key as string,
      parsedValue
    );

    sendSuccess(res, { entityIds });
  }

  /**
   * Register an extension schema
   * POST /api/extensions/schemas
   */
  async registerSchema(req: Request, res: Response) {
    const schema = req.body;

    if (!schema.appName || !schema.extensionKey || !schema.entityType) {
      throw new ApiError(
        400,
        'appName, extensionKey, and entityType are required'
      );
    }

    try {
      await this.extensionService.registerSchema(schema);
      sendCreated(res, { message: 'Schema registered successfully' });
    } catch (error) {
      if (error instanceof Error) {
        throw new ApiError(400, error.message);
      }
      throw error;
    }
  }

  /**
   * Get schemas for an app
   * GET /api/extensions/schemas/:app
   */
  async getSchemas(req: Request, res: Response) {
    const { app } = req.params;
    const { entityType } = req.query;

    const schemas = await this.extensionService.getSchemas(
      app,
      entityType as EntityType | undefined
    );

    sendSuccess(res, schemas);
  }

  /**
   * Delete a schema
   * DELETE /api/extensions/schemas/:app/:entityType/:key
   */
  async deleteSchema(req: Request, res: Response) {
    const { app, entityType, key } = req.params;

    const deleted = await this.extensionService.deleteSchema(
      app,
      entityType as EntityType,
      key
    );

    if (!deleted) {
      throw new ApiError(404, 'Schema not found');
    }

    sendNoContent(res);
  }

  /**
   * Get all registered apps
   * GET /api/extensions/apps
   */
  async getAllApps(_req: Request, res: Response) {
    const apps = await this.extensionService.getAllApps();
    sendSuccess(res, { apps });
  }
}
