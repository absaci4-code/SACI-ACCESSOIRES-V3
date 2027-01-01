import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../public/phone-catalog.js', import.meta.url), 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(source, sandbox, { filename: 'phone-catalog.js' });
const catalog = sandbox.window.SACI_PHONE_CATALOG;

test('phone catalog includes major brands used in the Algerian market', () => {
  for (const brand of ['Samsung سامسونج','Apple iPhone آيفون','Xiaomi شاومي / Redmi','Oppo أوبو','Realme ريلمي','Infinix إنفينيكس','Honor هونر']) {
    assert.ok(Array.isArray(catalog[brand]), `missing ${brand}`);
    assert.ok(catalog[brand].length >= 10, `${brand} should have a practical model list`);
  }
});

test('phone catalog model names are non-empty and unique within each brand', () => {
  for (const [brand, models] of Object.entries(catalog)) {
    assert.ok(models.length > 0, `${brand} has no models`);
    assert.ok(models.every(model => typeof model === 'string' && model.trim()), `${brand} contains an empty model`);
    assert.equal(new Set(models.map(model => model.toLowerCase())).size, models.length, `${brand} contains duplicate models`);
  }
});

test('phone catalog includes recent and commonly requested models in Algeria', () => {
  assert.ok(catalog['Samsung سامسونج'].includes('Galaxy A17'));
  assert.ok(catalog['Samsung سامسونج'].includes('Galaxy S26 Ultra'));
  assert.ok(catalog['Apple iPhone آيفون'].includes('iPhone 17 Pro Max'));
  assert.ok(catalog['Honor هونر'].includes('Honor X9d'));
  assert.ok(catalog['Xiaomi شاومي / Redmi'].includes('Redmi Note 14 5G'));
});
