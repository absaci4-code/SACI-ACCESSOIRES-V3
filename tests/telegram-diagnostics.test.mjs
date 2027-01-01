import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../server/index.mjs', import.meta.url), 'utf8');
const adminHtml = await readFile(new URL('../public/admin.html', import.meta.url), 'utf8');
const adminJs = await readFile(new URL('../public/admin.js', import.meta.url), 'utf8');

test('Telegram admin status distinguishes a saved token from a decryptable token', () => {
  assert.match(server, /tokenReadable,tokenNeedsReentry:tokenState\.needsReentry/);
  assert.match(server, /describeTelegramTokenState/);
});

test('Telegram diagnosis checks bot API, group membership, and webhook state', () => {
  assert.match(server, /api\/admin\/telegram\/diagnose/);
  assert.match(server, /getChatMember/);
  assert.match(server, /getWebhookInfo/);
  assert.match(server, /last_error_message/);
});

test('Telegram admin offers safe diagnostics and no longer exposes production local polling action', () => {
  assert.match(adminHtml, /telegramDiagnostics/);
  assert.match(adminHtml, /تشخيص الربط بالكامل/);
  assert.doesNotMatch(adminHtml, /useLocalTelegramPolling/);
  assert.match(adminJs, /api\('\/api\/admin\/telegram\/diagnose'/);
});
