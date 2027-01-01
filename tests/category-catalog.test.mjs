import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCategoryCatalog, setCategoryActive, removeUnusedCategory } from '../server/category-catalog.mjs';

test('normalizes category names, preserves visibility and restores legacy product categories', () => {
  const rows = normalizeCategoryCatalog([{ name: 'هواتف', active: false }, { name: ' شواحن ' }], ['هواتف', 'أغطية']);
  assert.deepEqual(rows, [
    { name: 'هواتف', active: false },
    { name: 'شواحن', active: true },
    { name: 'أغطية', active: true }
  ]);
});

test('toggles a category visibility without deleting it', () => {
  const rows = setCategoryActive([{ name: 'هواتف', active: true }], 'هواتف', false);
  assert.deepEqual(rows, [{ name: 'هواتف', active: false }]);
});

test('only removes unused categories', () => {
  assert.equal(removeUnusedCategory([{ name: 'هواتف' }], 'هواتف', 3), null);
  assert.deepEqual(removeUnusedCategory([{ name: 'هواتف' }, { name: 'شواحن' }], 'شواحن', 0), [{ name: 'هواتف', active: true }]);
});
