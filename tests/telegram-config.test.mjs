import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTelegramConfigInput, telegramConfigDatabaseError } from '../server/telegram-config.mjs';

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
