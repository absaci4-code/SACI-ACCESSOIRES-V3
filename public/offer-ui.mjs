export function quantityLabel(value) {
  const n = Math.max(1, Math.trunc(Number(value) || 1));
  if (n === 1) return 'قطعة';
  if (n === 2) return 'قطعتين';
  if (n >= 3 && n <= 10) return `${n} قطع`;
  return `${n} قطعة`;
}

export function getOfferPresentation(product, offer) {
  const base = Number(product?.price || 0);
  if (!offer) return { kind: 'normal', title: 'السعر العادي', detail: `${base.toLocaleString('ar-DZ')} دج للقطعة`, featured: false };
  if (offer.type === 'quantity') {
    const quantity = Math.max(1, Number(offer.minQty) || 1);
    const unitPrice = Math.max(0, Number(offer.unitPrice) || 0);
    const oldTotal = base * quantity;
    const total = unitPrice * quantity;
    return {
      kind: 'quantity', title: quantityLabel(quantity),
      detail: `سعر القطعة في العرض ${unitPrice.toLocaleString('ar-DZ')} دج`,
      oldTotal: total < oldTotal ? oldTotal : null, total, featured: true
    };
  }
  if (offer.type === 'buy_get') {
    const paid = Math.max(1, Number(offer.buyQty) || 1);
    const free = Math.max(1, Number(offer.freeQty) || 1);
    return {
      kind: 'buy_get', title: `${quantityLabel(paid)} + ${quantityLabel(free)} مجاناً`,
      detail: `ادفع ثمن ${quantityLabel(paid)} واحصل على ${quantityLabel(free)} إضافية`,
      total: base * paid, featured: true
    };
  }
  if (offer.type === 'free_shipping') {
    const quantity = Math.max(1, Number(offer.minQty) || 1);
    return {
      kind: 'free_shipping', title: 'الشحن مجاني',
      detail: `عند طلب ${quantityLabel(quantity)} أو أكثر`,
      total: null, icon: '🚚', featured: true
    };
  }
  return { kind: 'unknown', title: 'العرض', detail: '', total: null, featured: false };
}
