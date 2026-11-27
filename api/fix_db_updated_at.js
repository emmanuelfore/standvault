const { Client } = require('pg');
require('dotenv').config({ path: '.env' });

async function main() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL?.split('?')[0],
    ssl: {
      rejectUnauthorized: false
    }
  });

  try {
    await client.connect();
    
    // Add default to updated_at for pop_submissions
    await client.query(`ALTER TABLE "pop_submissions" ALTER COLUMN "updated_at" SET DEFAULT now();`);
    
    // Just in case, add it to other tables that have updated_at
    const tables = ['users', 'projects', 'stands', 'buyers', 'penalty_calculations', 'documents'];
    for (const table of tables) {
      try {
        await client.query(`ALTER TABLE "${table}" ALTER COLUMN "updated_at" SET DEFAULT now();`);
      } catch (err) {
        console.warn(`Could not set default for ${table}:`, err.message);
      }
    }

    console.log("Successfully altered updated_at default on tables.");
  } catch (error) {
    console.error("Error altering table:", error);
  } finally {
    await client.end();
  }
}

main();
