import test from 'node:test';
import assert from 'node:assert/strict';
import { isTelegramGroupAdmin } from '../server/telegram-auth.mjs';

test('Telegram group owner may manage orders', () => {
  assert.equal(isTelegramGroupAdmin({ status: 'creator' }), true);
});

test('any Telegram group administrator may manage orders', () => {
  assert.equal(isTelegramGroupAdmin({ status: 'administrator' }), true);
});

test('ordinary members and non-members cannot manage orders', () => {
  for (const status of ['member', 'restricted', 'left', 'kicked', undefined]) {
    assert.equal(isTelegramGroupAdmin({ status }), false);
  }
  assert.equal(isTelegramGroupAdmin(null), false);
});
