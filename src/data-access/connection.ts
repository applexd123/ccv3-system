import { Pool, PoolClient, PoolConfig, QueryResult } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

// Pool configuration
const poolConfig: PoolConfig = {
  host: process.env.DATABASE_HOST || 'localhost',
  port: Number(process.env.DATABASE_PORT) || 5432,
  database: process.env.DATABASE_NAME || 'ccv3_db',
  user: process.env.DATABASE_USER || 'ccv3_user',
  password: process.env.DATABASE_PASSWORD,
  ssl: process.env.DATABASE_SSL === 'true',
  max: 20, // Maximum number of clients in the pool
  idleTimeoutMillis: 30000, // Close idle clients after 30 seconds
  connectionTimeoutMillis: 2000, // Return an error after 2 seconds if connection fails
};

// Create connection pool
export const pool = new Pool(poolConfig);

// Log pool errors
pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
  process.exit(-1);
});

/**
 * Execute a query with the pool
 */
export function query<T = any>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const start = Date.now();

  return pool.query<T>(text, params)
    .then((res) => {
      const duration = Date.now() - start;

      if (process.env.LOG_LEVEL === 'debug') {
        console.log('Executed query', {
          text: text.substring(0, 100) + (text.length > 100 ? '...' : ''),
          duration: `${duration}ms`,
          rows: res.rowCount,
        });
      }

      return res;
    })
    .catch((error) => {
      const duration = Date.now() - start;
      console.error('Query error', {
        text: text.substring(0, 100) + (text.length > 100 ? '...' : ''),
        duration: `${duration}ms`,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    });
}

/**
 * Get a client from the pool for transactions
 */
export async function getClient(): Promise<PoolClient> {
  const client = await pool.connect();

  // Track query execution
  const originalQuery = client.query.bind(client);
  const originalRelease = client.release.bind(client);

  let released = false;

  // Override query to add logging
  (client as any).query = (...args: any[]) => {
    const start = Date.now();
    return originalQuery(...args).then((res: any) => {
      const duration = Date.now() - start;
      if (process.env.LOG_LEVEL === 'debug') {
        console.log('Client query', {
          text: typeof args[0] === 'string' ? args[0].substring(0, 100) : 'prepared',
          duration: `${duration}ms`,
          rows: res.rowCount,
        });
      }
      return res;
    });
  };

  // Override release to prevent double-release
  (client as any).release = () => {
    if (released) {
      console.error('Warning: Client already released!');
      return;
    }
    released = true;
    return originalRelease();
  };

  return client;
}

/**
 * Test database connection
 */
export async function testConnection(): Promise<boolean> {
  try {
    const result = await query('SELECT NOW() as now');
    console.log('Database connection test successful:', result.rows[0].now);
    return true;
  } catch (error) {
    console.error('Database connection test failed:', error);
    return false;
  }
}

/**
 * Close all connections in the pool
 */
export async function closePool(): Promise<void> {
  await pool.end();
  console.log('Database pool closed');
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, closing database pool');
  await closePool();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, closing database pool');
  await closePool();
  process.exit(0);
});
