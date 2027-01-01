import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../public/styles.css', import.meta.url), 'utf8');
const adminCss = await readFile(new URL('../public/admin.css', import.meta.url), 'utf8');
const appJs = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');

test('product reviews are located after the direct order controls', () => {
  const orderButton = html.indexOf('id="placeOrder"');
  const reviews = html.indexOf('class="product-reviews"');
  assert.ok(orderButton >= 0 && reviews > orderButton, 'the order action must appear before product reviews');
});

test('store has dedicated safe-area mobile modal rules', () => {
  assert.match(css, /@media\(max-width:680px\)/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /\.product-modal\{[^}]*overflow-x:hidden/s);
});

test('admin has mobile-specific usability overrides', () => {
  assert.match(adminCss, /3\.0\.2 — mobile admin usability/);
  assert.match(adminCss, /V3\.3\.3 — two-step phone and model merge/);
  assert.match(adminCss, /\.table-wrap\{max-width:100%;overflow-x:auto/);
});


test('storefront has an explicit device viewport and cache-busted mobile assets', () => {
  assert.match(html, /name=\"viewport\" content=\"width=device-width/);
  assert.match(html, /styles\.css\?v=3\.3\.6/);
  assert.match(html, /app\.js\?v=3\.3\.6/);
  assert.match(html, /<script defer src="\/app\.js/);
  assert.match(appJs, /function getOfferPresentation\(/);
  assert.doesNotMatch(appJs, /^import /m);
});

test('product images stay fixed on the homepage while the detail gallery remains available', () => {
  assert.match(css, /\.product-image img\{object-fit:contain!important/);
  assert.match(css, /\.modal-gallery>img\{object-fit:contain!important/);
  assert.doesNotMatch(appJs, /homeImageTimer=setInterval\(rotateHomeProductImages,3000\)/);
  assert.match(appJs, /modalImageTimer=setInterval\(\(\)=>showProductImage\(state\.modalImageIndex\+1\),2000\)/);
  assert.doesNotMatch(html, /class="benefit-strip"/);
  assert.match(html, /id="languageSelect"/);
});

test('switching between product offers resets quantity to the selected offer', () => {
  assert.match(appJs, /state\.qty=1;\$\('#modalQty'\)\.textContent='1'/);
  assert.match(appJs, /state\.qty=offerSelectionQuantity\(offer\)/);
});

test('storefront mobile layout clamps page width and prevents horizontal overflow', () => {
  assert.match(css, /SACI V3\.1\.1 — RTL mobile overflow fix; clipped honeypot fields/);
  assert.match(css, /-webkit-text-size-adjust: 100%/);
  assert.match(css, /@media \(max-width: 680px\)/);
  assert.match(css, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /overflow-x: clip/);
  assert.match(css, /\.offer-option \{ display:grid !important/);
});

test('storefront reports API and runtime failures instead of leaving a silent blank area', () => {
  assert.match(html, /id=\"storeRuntimeNotice\"/);
  assert.match(appJs, /function storeNotice\(/);
  assert.match(appJs, /unhandledrejection/);
  assert.match(appJs, /تعذر جلب المنتجات/);
  assert.match(appJs, /index<4\?'eager':'lazy'/);
});


test('RTL review honeypots do not create 10,000px horizontal document overflow', () => {
  assert.doesNotMatch(css, /\.review-honeypot\s*\{[^}]*left\s*:\s*-10000px/s);
  assert.match(css, /\.review-honeypot\s*\{[^}]*clip-path\s*:\s*inset\(50%\)/s);
  assert.match(css, /\.review-honeypot\s*\{[^}]*width\s*:\s*1px/s);
  assert.match(css, /\.review-honeypot\s*\{[^}]*height\s*:\s*1px/s);
});


test('storefront includes contact section and persistent social dock for admin-managed links', () => {
  assert.match(html, /id="footerContact"/);
  assert.match(html, /id="footerSocialLinks"/);
  assert.match(html, /id="socialDock"/);
  assert.match(appJs, /function renderSocialContacts\(\)/);
  assert.match(appJs, /renderSocialContacts\(\)/);
});
