import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateItem, isFreeShipping } from '../server/pricing.mjs';

test('quantity offer applies the selected unit price after threshold', () => {
  const product={price:1000,offers:[{type:'quantity',minQty:3,unitPrice:850}]};
  assert.equal(calculateItem(product,2).total,2000);
  assert.equal(calculateItem(product,3).total,2550);
});

test('buy 4 get 1 free means 4 paid pieces plus one bonus piece', () => {
  const product={price:1000,offers:[{type:'buy_get',buyQty:4,freeQty:1}]};
  assert.equal(calculateItem(product,4).total,4000);
  assert.equal(calculateItem(product,4).freeQty,1);
  assert.equal(calculateItem(product,8).total,8000);
  assert.equal(calculateItem(product,8).freeQty,2);
});

test('free shipping threshold is independent from unit price', () => {
  const p={price:500,offers:[{type:'free_shipping',minQty:3}]};
  assert.equal(isFreeShipping([{product:p,quantity:2}]),false);
  assert.equal(isFreeShipping([{product:p,quantity:3}]),true);
});

test('the chosen quantity offer, rather than an unchosen offer, determines total', () => {
  const p={price:1500,offers:[{type:'quantity',minQty:2,unitPrice:1200},{type:'buy_get',buyQty:3,freeQty:1}]};
  assert.equal(calculateItem(p,2,-1).total,3000);
  assert.equal(calculateItem(p,2,0).total,2400);
  assert.equal(calculateItem(p,3,1).freeQty,1);
});

test('free shipping applies only when the customer selects the free-shipping offer', () => {
  const p={price:700,offers:[{type:'free_shipping',minQty:3}]};
  assert.equal(isFreeShipping([{product:p,quantity:3,offerIndex:-1}]),false);
  assert.equal(isFreeShipping([{product:p,quantity:3,offerIndex:0}]),true);
});
