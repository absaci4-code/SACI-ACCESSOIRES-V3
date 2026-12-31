import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const admin=await readFile(new URL('../public/admin.js',import.meta.url),'utf8');
const server=await readFile(new URL('../server/index.mjs',import.meta.url),'utf8');
const actionHelper=await readFile(new URL('../server/telegram-order-actions.mjs',import.meta.url),'utf8');
test('admin dashboard refreshes order list periodically to reflect Telegram status updates',()=>{
 assert.match(admin,/setInterval\(\(\)=>/); assert.match(admin,/loadOrders\(\{silent:true\}\)/);
});
test('local mode starts Telegram getUpdates polling when no webhook is configured',()=>{
 assert.match(server,/getUpdates/); assert.match(server,/getWebhookInfo/); assert.match(server,/Local long polling enabled/);
});
test('Telegram webhook returns server errors for retry after transient persistence failure',()=>{
 assert.match(server,/return res\.sendStatus\(500\)/);
});

test('local polling mode is an explicit admin action and preserves pending Telegram updates',()=>{
 assert.match(server,/api\/admin\/telegram\/local-polling/);
 assert.match(server,/deleteWebhook.*drop_pending_updates:false/);
});


test('Telegram decisions write the order state to PostgreSQL before the callback is acknowledged',()=>{
 assert.match(server,/const updated = await applyTelegramOrderAction\(pool, action\)/);
 assert.match(actionHelper,/UPDATE orders[\s\S]*SET status = \$1, updated_at = NOW\(\)/);
 assert.match(server,/await processTelegramCallbackQuery\(q\)/);
});

test('admin views reload order states changed by Telegram without a full page reload',()=>{
 assert.match(admin,/admin.activePage === 'orders'/);
 assert.match(admin,/admin.activePage === 'overview'/);
 assert.match(admin,/setInterval\(\(\)=>[\s\S]*loadOrders\(\{silent:true\}\)/);
});
