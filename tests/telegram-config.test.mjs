import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTelegramConfigInput, telegramConfigDatabaseError, describeTelegramTokenState } from '../server/telegram-config.mjs';

test('accepts numeric Telegram supergroup chat ID and valid bot token', () => {
  const result = validateTelegramConfigInput({ botToken: '123456:ABCDEFGHIJKLMNOPQRSTUVWXYZ_123456', groupChatId: '-1001234567890' });
  assert.equal(result.ok, true);
  assert.equal(result.group, '-1001234567890');
});

test('rejects an @username where a numeric group chat ID is required', () => {
  const result = validateTelegramConfigInput({ botToken: '', groupChatId: '@mygroup' });
  assert.equal(result.ok, false);
  assert.match(result.error, /Chat ID رقمي/);
});

test('rejects malformed bot tokens with an actionable message', () => {
  const result = validateTelegramConfigInput({ botToken: 'not-a-token', groupChatId: '-1001234567890' });
  assert.equal(result.ok, false);
  assert.match(result.error, /Bot Token غير صحيحة/);
});

test('allows blank token when a token may already be saved', () => {
  const result = validateTelegramConfigInput({ botToken: '', groupChatId: '-1001234567890' });
  assert.equal(result.ok, true);
  assert.equal(result.token, '');
});

test('maps missing database schema to a clear migration instruction', () => {
  const result = telegramConfigDatabaseError('42703');
  assert.equal(result.status, 500);
  assert.match(result.message, /npm.cmd run migrate/);
});

test('reports unreadable saved token and asks for safe re-entry without rotating the key', () => {
  const result = describeTelegramTokenState({ tokenSaved: true, tokenReadable: false, encryptionKeyReady: true });
  assert.equal(result.state, 'unreadable');
  assert.equal(result.needsReentry, true);
  assert.match(result.message, /لا تغيّر APP_ENCRYPTION_KEY/);
});

test('prioritizes invalid encryption key over token re-entry', () => {
  const result = describeTelegramTokenState({ tokenSaved: true, tokenReadable: false, encryptionKeyReady: false });
  assert.equal(result.state, 'key_invalid');
  assert.equal(result.needsReentry, false);
  assert.match(result.message, /APP_ENCRYPTION_KEY/);
});

test('reports ready token only when it can be decrypted with the active key', () => {
  const result = describeTelegramTokenState({ tokenSaved: true, tokenReadable: true, encryptionKeyReady: true });
  assert.equal(result.state, 'ready');
  assert.equal(result.needsReentry, false);
});
