import fs from 'node:fs/promises';
import crypto from 'node:crypto';
const file = new URL('../.env', import.meta.url);
try { await fs.access(file); console.log('.env already exists; left unchanged.'); process.exit(0); } catch {}
const env = [
  'NODE_ENV=development',
  'PORT=3000',
  'DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require',
  `APP_ENCRYPTION_KEY=${crypto.randomBytes(32).toString('hex')}`,
  `SESSION_SECRET=${crypto.randomBytes(32).toString('hex')}`,
  `TELEGRAM_WEBHOOK_SECRET=${crypto.randomBytes(32).toString('base64url')}`,
  'PUBLIC_BASE_URL=http://localhost:3000'
].join('\n') + '\n';
await fs.writeFile(file, env, { flag: 'wx' });
console.log('Created .env with fresh encryption/session/webhook secrets. Set DATABASE_URL to your dedicated PostgreSQL database.');
