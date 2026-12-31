export function validateReviewInput(body = {}) {
  const name = String(body.name || '').trim().replace(/\s+/g, ' ');
  const comment = String(body.comment || '').trim();
  const rating = Number(body.rating);
  const productRaw = body.productId;
  const productId = productRaw === undefined || productRaw === null || productRaw === '' ? null : Number(productRaw);
  if (name.length < 2 || name.length > 70) return { ok: false, error: 'اكتب اسماً من حرفين إلى 70 حرفاً.' };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, error: 'اختر تقييماً من نجمة إلى خمس نجوم.' };
  if (comment.length < 5 || comment.length > 1000) return { ok: false, error: 'اكتب رأياً من 5 إلى 1000 حرف.' };
  if (productId !== null && (!Number.isSafeInteger(productId) || productId < 1)) return { ok: false, error: 'المنتج المحدد غير صالح.' };
  return { ok: true, value: { name, rating, comment, productId } };
}
