import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../server/db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let client;
let inTransaction = false;
try {
  const schema = await fs.readFile(path.join(__dirname, '../server/schema.sql'), 'utf8');
  await pool.query(schema);

  const compact = JSON.parse(await fs.readFile(path.join(__dirname, '../src/data/algeria-58-compact.json'), 'utf8'));
  if (!Array.isArray(compact) || compact.length !== 58) {
    throw new Error(`Expected 58 wilayas; found ${Array.isArray(compact) ? compact.length : 'invalid dataset'}.`);
  }

  client = await pool.connect();
  await client.query('BEGIN');
  inTransaction = true;

  const communeRows = [];
  for (const [code, name, joined] of compact.sort((a, b) => Number(a[0]) - Number(b[0]))) {
    if (!/^\d{2}$/.test(code) || !name || typeof joined !== 'string') {
      throw new Error(`Invalid wilaya record for code ${code}.`);
    }
    await client.query(
      'INSERT INTO wilayas(code,name_ar,sort_order) VALUES($1,$2,$3) ON CONFLICT(code) DO UPDATE SET name_ar=EXCLUDED.name_ar,sort_order=EXCLUDED.sort_order',
      [code, name, Number(code)]
    );
    for (const commune of joined.split('|').map(s => s.trim()).filter(Boolean)) {
      communeRows.push([code, commune]);
    }
  }

  // Keep each statement comfortably below PostgreSQL's parameter limit.
  const batchSize = 500;
  for (let offset = 0; offset < communeRows.length; offset += batchSize) {
    const batch = communeRows.slice(offset, offset + batchSize);
    const values = [];
    const tuples = batch.map(([code, commune], index) => {
      const n = index * 2;
      values.push(code, commune);
      return `($${n + 1},$${n + 2})`;
    });
    await client.query(
      `INSERT INTO communes(wilaya_code,name_ar) VALUES ${tuples.join(',')} ON CONFLICT(wilaya_code,name_ar) DO NOTHING`,
      values
    );
  }

  await client.query('COMMIT');
  inTransaction = false;
  const [w, c] = await Promise.all([
    pool.query('SELECT COUNT(*)::int AS count FROM wilayas'),
    pool.query('SELECT COUNT(*)::int AS count FROM communes')
  ]);
  console.log(`Migration completed. Wilayas: ${w.rows[0].count}; communes: ${c.rows[0].count}. Dataset records: ${communeRows.length}.`);
} catch (err) {
  if (client && inTransaction) await client.query('ROLLBACK').catch(() => {});
  console.error('Migration failed:', err.message);
  process.exitCode = 1;
} finally {
  client?.release();
  await pool.end();
}
