import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');

test('Vercel root entry exports the Express app for a single serverless function', () => {
  const entry = read('../index.mjs');
  assert.match(entry, /import express from ['"]express['"]/);
  assert.match(entry, /import app from ['"]\.\/server\/index\.mjs['"]/);
  assert.match(entry, /export default app/);
});

test('Express listener and Telegram polling are disabled in Vercel runtime', () => {
  const server = read('../server/index.mjs');
  assert.match(server, /export default app/);
  assert.match(server, /if \(!process\.env\.VERCEL\)/);
  assert.match(server, /startLocalTelegramPolling\(\)/);
});

test('Vercel serves the admin page from the public directory', () => {
  const config = JSON.parse(read('../vercel.json'));
  assert.ok(config.rewrites.some(route => route.source === '/admin' && route.destination === '/admin.html'));
  assert.ok(fs.existsSync(new URL('../public/admin.html', import.meta.url)));
});

test('Git ignores local secrets, local npm config, dependencies, and Vercel output', () => {
  const ignore = read('../.gitignore');
  for (const entry of ['.env', '.env.*', 'node_modules/', '.npmrc', '.vercel/']) {
    assert.ok(ignore.split(/\r?\n/).includes(entry), `missing ignore rule: ${entry}`);
  }
});
