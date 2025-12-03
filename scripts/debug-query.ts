import { pool } from '../src/data-access/connection.js';

async function debug() {
  console.log('Testing direct pool.query...\n');

  try {
    console.log('Pool:', typeof pool);
    console.log('Pool.query:', typeof pool.query);

    console.log('\nExecuting query...');
    const result = await pool.query('SELECT * FROM characters WHERE id = $1', [1]);

    console.log('Result:', result.rows);

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await pool.end();
  }
}

debug();
