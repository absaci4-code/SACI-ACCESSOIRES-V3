import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOptionGroups, cleanProductOptions, cleanProductUnitOptions } from '../server/product-options.mjs';

const groups = normalizeOptionGroups([
  { name: 'الشركة', required: true, values: ['Apple', 'Samsung'] },
  { name: 'الموديل', required: true, dependsOn: 'الشركة', optionsByParent: {
    Apple: ['iPhone 15', 'iPhone 16 Pro'],
    Samsung: ['Galaxy S24', 'Galaxy S25']
  } }
]);

test('normalizes dependent brand and model groups', () => {
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[1].optionsByParent.Apple, ['iPhone 15', 'iPhone 16 Pro']);
});

test('accepts a model that belongs to the selected brand', () => {
  assert.deepEqual(cleanProductOptions(groups, { الشركة: 'Apple', الموديل: 'iPhone 16 Pro' }, 'غطاء'), {
    الشركة: 'Apple', الموديل: 'iPhone 16 Pro'
  });
});

test('rejects a model belonging to a different selected brand', () => {
  assert.throws(() => cleanProductOptions(groups, { الشركة: 'Apple', الموديل: 'Galaxy S25' }, 'غطاء'), /غير متاح/);
});

test('requires configured groups and rejects unrecognized keys', () => {
  assert.throws(() => cleanProductOptions(groups, { الشركة: 'Apple' }, 'غطاء'), /اختر الموديل/);
  assert.throws(() => cleanProductOptions(groups, { الشركة: 'Apple', الموديل: 'iPhone 15', color: 'red' }, 'غطاء'), /غير صالحة/);
});

test('validates separate models for each piece in one order', () => {
  const units=cleanProductUnitOptions(groups,[{الشركة:'Apple',الموديل:'iPhone 15'},{الشركة:'Samsung',الموديل:'Galaxy S25'}],2,'أكياس');
  assert.deepEqual(units,[{الشركة:'Apple',الموديل:'iPhone 15'},{الشركة:'Samsung',الموديل:'Galaxy S25'}]);
});

test('rejects missing per-piece choices and invalid dependent models', () => {
  assert.throws(()=>cleanProductUnitOptions(groups,[{الشركة:'Apple',الموديل:'iPhone 15'}],2,'أكياس'),/كل قطعة/);
  assert.throws(()=>cleanProductUnitOptions(groups,[{الشركة:'Apple',الموديل:'Galaxy S25'},{الشركة:'Samsung',الموديل:'Galaxy S24'}],2,'أكياس'),/غير متاح/);
});
