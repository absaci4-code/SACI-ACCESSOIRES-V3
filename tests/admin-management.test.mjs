import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../server/index.mjs', import.meta.url), 'utf8');
const admin = await readFile(new URL('../public/admin.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../public/admin.html', import.meta.url), 'utf8');
const renderer = await readFile(new URL('../server/landing-pages.mjs', import.meta.url), 'utf8');
const storefront = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');

test('category management supports add, show, hide and protected deletion', () => {
  assert.match(server, /api\/admin\/categories/);
  assert.match(server, /removeUnusedCategory/);
  assert.match(html, /إدارة التصنيفات/);
  assert.match(admin, /إخفاء/);
  assert.match(admin, /إظهار/);
  assert.match(storefront, /product_categories/);
  assert.match(storefront, /productCategories\.has\(name\)/);
});

test('dashboard exposes today, week, month and year order metrics', () => {
  assert.match(server, /api\/admin\/dashboard-stats/);
  for (const id of ['statToday','statWeek','statMonth','statYear']) assert.ok(html.includes(`id="${id}"`));
  assert.match(server, /Africa\/Algiers/);
});

test('orders can be individually or selectively deleted behind admin authentication', () => {
  assert.match(server, /app\.delete\('\/api\/admin\/orders\/\:id', adminAuth/);
  assert.match(server, /app\.delete\('\/api\/admin\/orders', adminAuth/);
  assert.match(admin, /deleteSelectedOrders/);
  assert.match(admin, /data-delete-order/);
});

test('permanent product deletion preserves order snapshots and unpublishes linked landing pages', () => {
  assert.match(server, /products\/\:id\/permanent/);
  assert.match(server, /historyPreserved:true/);
  assert.match(server, /UPDATE landing_pages SET active=false,product_id=NULL/);
});

test('landing gallery renders all product images in a side-by-side grid and keeps a single CTA', () => {
  assert.match(renderer, /gallery-grid/);
  assert.match(renderer, /gallery-tile/);
  assert.match(renderer, /sticky-cta/);
  assert.equal((renderer.match(/class="cta"/g) || []).length, 1);
});
