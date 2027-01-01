import test from 'node:test';
import assert from 'node:assert/strict';
import { getOfferPresentation, quantityLabel, getOfferSelectionQuantity } from '../public/offer-ui.mjs';

test('quantity offer shows quantity and discounted total separately from old total',()=>{
 const v=getOfferPresentation({price:1500},{type:'quantity',minQty:2,unitPrice:1200});
 assert.equal(v.title,'قطعتين'); assert.equal(v.oldTotal,3000); assert.equal(v.total,2400); assert.equal(v.featured,true);
});
test('free shipping is visually represented as a featured delivery offer',()=>{
 const v=getOfferPresentation({price:800},{type:'free_shipping',minQty:2});
 assert.equal(v.title,'الشحن مجاني'); assert.equal(v.icon,'🚚'); assert.equal(v.featured,true);
});
test('buy-get offer is described without using a generic special-offer label',()=>{
 const v=getOfferPresentation({price:1000},{type:'buy_get',buyQty:2,freeQty:1});
 assert.match(v.title,/قطعتين/); assert.match(v.title,/مجاناً/); assert.doesNotMatch(v.title,/عرض خاص/);
});
test('quantity labels are natural for common quantities',()=>{
 assert.equal(quantityLabel(1),'قطعة'); assert.equal(quantityLabel(2),'قطعتين'); assert.equal(quantityLabel(3),'3 قطع');
});

test('switching to a different offer resets the quantity to that offer threshold',()=>{
 assert.equal(getOfferSelectionQuantity(null),1);
 assert.equal(getOfferSelectionQuantity({type:'quantity',minQty:1}),1);
 assert.equal(getOfferSelectionQuantity({type:'quantity',minQty:4}),4);
 assert.equal(getOfferSelectionQuantity({type:'buy_get',buyQty:3,freeQty:1}),3);
 assert.equal(getOfferSelectionQuantity({type:'free_shipping',minQty:2}),2);
});
