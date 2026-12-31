import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTelegramOrderAction, applyTelegramOrderAction } from '../server/telegram-order-actions.mjs';

test('parses valid signed Telegram order action callbacks', () => {
  const verify = (value, signature) => value === '42.confirmed' && signature === 'abcdefghij';
  assert.deepEqual(parseTelegramOrderAction('s1.42.confirmed.abcdefghij', verify), { orderId: 42, status: 'confirmed' });
  assert.equal(parseTelegramOrderAction('s1.42.deleted.abcdefghij', () => true), null);
  assert.equal(parseTelegramOrderAction('s1.42.confirmed.bad', () => true), null);
  assert.equal(parseTelegramOrderAction('invalid', () => true), null);
});

test('persists Telegram decision in orders table', async () => {
  let captured;
  const fakePool = { query: async (sql, params) => { captured={sql,params}; return {rows:[{id:42,order_no:'SA-2026-ABC123',status:'rejected'}]}; } };
  const row=await applyTelegramOrderAction(fakePool,{orderId:42,status:'rejected'});
  assert.equal(row.status,'rejected');
  assert.match(captured.sql,/UPDATE orders/);
  assert.match(captured.sql,/status IN \('new', 'no_answer'\)/);
  assert.deepEqual(captured.params,['rejected',42]);
});

test('does not overwrite already processed orders', async () => {
  const fakePool={query:async()=>({rows:[]})};
  assert.equal(await applyTelegramOrderAction(fakePool,{orderId:42,status:'confirmed'}),null);
});
