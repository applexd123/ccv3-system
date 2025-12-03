import express from 'express';
import type { Express } from 'express';
import dotenv from 'dotenv';
import charactersRouter from './routes/characters.js';
import promptsRouter from './routes/prompts.js';
import extensionsRouter from './routes/extensions.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

// Load environment variables
dotenv.config();

/**
 * Create Express app
 */
export const createApp = (): Express => {
  const app = express();

  // Middleware
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // CORS (simple version)
  app.use((_req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    next();
  });

  // Health check
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // API routes
  app.use('/api/characters', charactersRouter);
  app.use('/api/prompts', promptsRouter);
  app.use('/api', extensionsRouter);

  // Error handlers
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

/**
 * Start server
 */
export const startServer = (port: number = 3000) => {
  const app = createApp();

  const server = app.listen(port, () => {
    console.log(`🚀 CCv3 API Server running on port ${port}`);
    console.log(`📚 Health check: http://localhost:${port}/health`);
    console.log(`📝 Characters API: http://localhost:${port}/api/characters`);
    console.log(`🎯 Prompts API: http://localhost:${port}/api/prompts`);
    console.log(`🔌 Extensions API: http://localhost:${port}/api/extensions`);
  });

  // Graceful shutdown
  const shutdown = () => {
    console.log('\n🛑 Shutting down server...');
    server.close(() => {
      console.log('✅ Server closed');
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  return server;
};

// Start server if run directly
const port = parseInt(process.env.PORT || '3000', 10);
startServer(port);
