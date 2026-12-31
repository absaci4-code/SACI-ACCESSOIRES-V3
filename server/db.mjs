import pg from 'pg';
const { Pool } = pg;
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is missing. Copy your existing .env into this project before running migrate or start.');
}
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 8,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 12000,
  statement_timeout: 20000,
  query_timeout: 25000
});
pool.on('error', err => console.error('PostgreSQL idle-client error:', err.message));
