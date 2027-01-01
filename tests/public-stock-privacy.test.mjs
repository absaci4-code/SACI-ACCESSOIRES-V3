import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
const server = await readFile(new URL('../server/index.mjs', import.meta.url), 'utf8');
const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

test('public product cards never render inventory counts or stock badges', () => {
  assert.doesNotMatch(app, /stock-badge|p\.stock|المخزون المتبقي|نفد المخزون/);
});

test('public product APIs do not return the stock column', () => {
  const storefrontStart = server.indexOf("app.get('/api/storefront'");
  const detailStart = server.indexOf("app.get('/api/products/:id'");
  const reviewsStart = server.indexOf("app.get('/api/reviews'");
  assert.ok(storefrontStart >= 0 && detailStart > storefrontStart && reviewsStart > detailStart);
  const publicProductRoutes = server.slice(storefrontStart, reviewsStart);
  assert.doesNotMatch(publicProductRoutes, /SELECT[^;]*\bstock\b/i);
});

test('server-side inventory enforcement remains active when orders are created', () => {
  assert.match(server, /UPDATE products SET stock=stock-\$1[\s\S]{0,180}stock >= \$1 RETURNING stock/);
});

test('storefront assets use the 3.3.3 cache version', () => {
  assert.match(html, /styles\.css\?v=3\.3\.3/);
  assert.match(html, /app\.js\?v=3\.3\.3/);
});
