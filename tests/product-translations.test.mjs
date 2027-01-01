import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProductTranslations } from '../server/product-translations.mjs';

test('keeps only French and English product translations with bounded fields', () => {
  assert.deepEqual(normalizeProductTranslations({fr:{title:'Sac',description:'Description',category:'Sacs'},en:{title:'Bag'},de:{title:'Tasche'}}),{fr:{title:'Sac',description:'Description',category:'Sacs'},en:{title:'Bag',description:'',category:''}});
});

test('ignores malformed translation data', () => {
  assert.deepEqual(normalizeProductTranslations(null),{});
  assert.deepEqual(normalizeProductTranslations({fr:'bad'}),{});
});
