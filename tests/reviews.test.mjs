import test from 'node:test';
import assert from 'node:assert/strict';
import { validateReviewInput } from '../server/reviews.mjs';

test('accepts a valid store review without a product id', () => {
  const result = validateReviewInput({ name: 'Saci Client', rating: 5, comment: 'تجربة ممتازة وسريعة' });
  assert.equal(result.ok, true);
  assert.equal(result.value.productId, null);
  assert.equal(result.value.rating, 5);
});

test('accepts a valid product review with a positive product id', () => {
  const result = validateReviewInput({ name: 'عميل', rating: 4, comment: 'المنتج مطابق للوصف', productId: '23' });
  assert.equal(result.ok, true);
  assert.equal(result.value.productId, 23);
});

test('rejects ratings outside the one-to-five range', () => {
  assert.equal(validateReviewInput({ name: 'عميل', rating: 6, comment: 'تعليق صالح' }).ok, false);
});

test('rejects empty or excessive review text', () => {
  assert.equal(validateReviewInput({ name: 'عميل', rating: 5, comment: 'قصير' }).ok, false);
  assert.equal(validateReviewInput({ name: 'عميل', rating: 5, comment: 'x'.repeat(1001) }).ok, false);
});

test('rejects invalid product ids and normalizes whitespace in names', () => {
  assert.equal(validateReviewInput({ name: 'عميل', rating: 5, comment: 'تعليق مقبول', productId: '-2' }).ok, false);
  const result = validateReviewInput({ name: '  عميل   SACI  ', rating: 5, comment: 'تعليق مقبول' });
  assert.equal(result.value.name, 'عميل SACI');
});
