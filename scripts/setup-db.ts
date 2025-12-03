import { Client } from 'pg';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function setupDatabase() {
  console.log('🚀 Starting CCv3 database setup...\n');

  // Database connection config
  const config = {
    host: process.env.DATABASE_HOST || 'localhost',
    port: Number(process.env.DATABASE_PORT) || 5432,
    database: process.env.DATABASE_NAME || 'ccv3_db',
    user: process.env.DATABASE_USER || 'ccv3_user',
    password: process.env.DATABASE_PASSWORD,
    ssl: process.env.DATABASE_SSL === 'true'
  };

  console.log('📋 Database configuration:');
  console.log(`   Host: ${config.host}`);
  console.log(`   Port: ${config.port}`);
  console.log(`   Database: ${config.database}`);
  console.log(`   User: ${config.user}`);
  console.log(`   SSL: ${config.ssl}\n`);

  const client = new Client(config);

  try {
    // Connect to database
    console.log('🔌 Connecting to database...');
    await client.connect();
    console.log('✅ Connected successfully\n');

    // Read migration SQL
    console.log('📖 Reading migration file...');
    const migrationPath = join(__dirname, '../migrations/001_initial_schema.sql');
    const sql = readFileSync(migrationPath, 'utf-8');
    console.log(`✅ Loaded migration: ${migrationPath}\n`);

    // Execute migration
    console.log('⚙️  Executing migration...');
    await client.query(sql);
    console.log('✅ Migration executed successfully\n');

    // Verify tables
    console.log('🔍 Verifying tables...');
    const result = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `);

    console.log(`✅ Found ${result.rows.length} tables:`);
    result.rows.forEach((row, index) => {
      console.log(`   ${index + 1}. ${row.table_name}`);
    });

    console.log('\n🎉 Database setup completed successfully!');

  } catch (error) {
    console.error('\n❌ Error setting up database:');
    console.error(error);
    process.exit(1);
  } finally {
    await client.end();
    console.log('\n👋 Connection closed');
  }
}

// Run setup
setupDatabase();
