export function calculateItem(product, quantity, selectedOfferIndex = null) {
  const qty = Math.max(1, Math.min(999, Number.parseInt(quantity, 10) || 1));
  const base = Number(product.price);
  if (!Number.isFinite(base) || base < 0) throw new Error('سعر المنتج غير صالح');
  const offers = Array.isArray(product.offers) ? product.offers : [];
  if (Number.isInteger(selectedOfferIndex)) {
    if (selectedOfferIndex < 0) return { quantity: qty, total: Math.round(base * qty), unitPrice: base, freeQty: 0, offer: null, bonusOffer: null, offerIndex: -1 };
    const offer = offers[selectedOfferIndex];
    if (!offer) throw new Error('العرض المختار لم يعد متاحاً؛ حدّث الصفحة واختر عرضاً آخر');
    if (offer.type === 'quantity') {
      const minQty = Math.max(1, Number.parseInt(offer.minQty, 10) || 1);
      const unitPrice = Number(offer.unitPrice);
      if (qty < minQty) throw new Error(`هذا العرض يتطلب ${minQty} قطع على الأقل`);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new Error('سعر العرض غير صالح');
      return { quantity: qty, total: Math.round(unitPrice * qty), unitPrice, freeQty: 0, offer, bonusOffer: null, offerIndex: selectedOfferIndex };
    }
    if (offer.type === 'buy_get') {
      const buy = Math.max(1, Number.parseInt(offer.buyQty, 10) || 1);
      const free = Math.max(1, Number.parseInt(offer.freeQty, 10) || 1);
      if (qty < buy) throw new Error(`هذا العرض يتطلب شراء ${buy} قطع على الأقل`);
      const freeQty = Math.floor(qty / buy) * free;
      return { quantity: qty, total: Math.round(base * qty), unitPrice: base, freeQty, offer, bonusOffer: offer, offerIndex: selectedOfferIndex };
    }
    if (offer.type === 'free_shipping') {
      const minQty = Math.max(1, Number.parseInt(offer.minQty, 10) || 1);
      if (qty < minQty) throw new Error(`التوصيل المجاني يبدأ من ${minQty} قطع`);
      return { quantity: qty, total: Math.round(base * qty), unitPrice: base, freeQty: 0, offer, bonusOffer: null, offerIndex: selectedOfferIndex };
    }
    throw new Error('نوع العرض غير صالح');
  }
  let best = { total: base * qty, unitPrice: base, offer: null };
  let bonus = { freeQty: 0, offer: null };
  for (const offer of offers) {
    if (offer.type === 'quantity' && qty >= Number(offer.minQty) && Number(offer.unitPrice) >= 0) {
      const total = Number(offer.unitPrice) * qty;
      if (total < best.total) best = { total, unitPrice: Number(offer.unitPrice), offer };
    }
    if (offer.type === 'buy_get') {
      const buy = Math.max(1, Number.parseInt(offer.buyQty, 10) || 1);
      const free = Math.max(1, Number.parseInt(offer.freeQty, 10) || 1);
      const freeQty = Math.floor(qty / buy) * free;
      if (freeQty > bonus.freeQty) bonus = { freeQty, offer };
    }
  }
  return { quantity: qty, total: Math.round(best.total), unitPrice: best.unitPrice, freeQty: bonus.freeQty, offer: best.offer || bonus.offer, bonusOffer: bonus.offer, offerIndex: null };
}

export function isFreeShipping(items) {
  return items.some(({ product, quantity, offerIndex }) => {
    const offers = Array.isArray(product.offers) ? product.offers : [];
    if (Number.isInteger(offerIndex)) {
      const offer = offers[offerIndex];
      return Boolean(offer && offer.type === 'free_shipping' && quantity >= Number(offer.minQty || 1));
    }
    return offers.some(o => o.type === 'free_shipping' && quantity >= Number(o.minQty || 1));
  });
}
