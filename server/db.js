// Postgres connection pool. Uses DATABASE_URL, or local defaults (database: clipmint).
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const pool = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : { host: process.env.PGHOST || 'localhost', port: +(process.env.PGPORT || 5432), database: process.env.PGDATABASE || 'clipmint', user: process.env.PGUSER || undefined, password: process.env.PGPASSWORD || undefined }
);

async function init() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);
}

module.exports = { pool, init };
