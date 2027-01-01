export function escapeLandingHtml(value = '') {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

export function landingSlug(value, productId = null) {
  const source = String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return source || `saci-product-${Number(productId) > 0 ? Number(productId) : 'offer'}`;
}

function safeAccent(value) {
  return /^#[0-9a-f]{6}$/i.test(String(value || '')) ? String(value) : '#c9a44c';
}

function safeImageList(product, design, fallback) {
  const productImages = Array.isArray(product?.images) ? product.images : [];
  const allowed = productImages.filter(url => typeof url === 'string' && (/^\/api\/media\/\d+$/.test(url) || /^https:\/\//i.test(url)));
  const wanted = Array.isArray(design?.images) ? design.images : [];
  const selected = wanted.filter(url => allowed.includes(url)).slice(0, 8);
  if (selected.length) return selected;
  if (allowed.length) return allowed.slice(0, 8);
  const legacy = String(fallback || '');
  return legacy && (/^\/api\/media\/\d+$/.test(legacy) || /^https:\/\//i.test(legacy)) ? [legacy] : [];
}

export function renderLandingPageHtml(landing, product = null, { baseUrl = '', preview = false } = {}) {
  const design = landing?.design && typeof landing.design === 'object' ? landing.design : {};
  const title = escapeLandingHtml(landing?.title || product?.title || 'SACI ACCESSOIRES');
  const headline = escapeLandingHtml(landing?.headline || product?.title || landing?.title || 'اكتشف المنتج');
  const descriptionText = landing?.description || product?.description || 'اكتشف المنتج واطلبه بسهولة من SACI ACCESSOIRES.';
  const description = escapeLandingHtml(descriptionText).slice(0, 500);
  const accent = safeAccent(design.accent);
  const template = ['premium', 'editorial', 'minimal'].includes(design.template) ? design.template : 'premium';
  const images = safeImageList(product, design, landing?.image_url);
  const highlights = Array.isArray(landing?.highlights) ? landing.highlights.slice(0, 12) : [];
  const colors = Array.isArray(product?.colors) ? product.colors.slice(0, 30) : [];
  const offers = Array.isArray(product?.offers) ? product.offers.slice(0, 12) : [];
  const optionGroups = Array.isArray(product?.option_groups) ? product.option_groups.slice(0, 12) : [];
  const productId = product?.id || landing?.product_id || null;
  const buyUrl = productId ? `/product/${encodeURIComponent(productId)}?buy=1` : '/';
  const imageMarkup = images.length
    ? `<div class="gallery"><div class="gallery-main"><img src="${escapeLandingHtml(images[0])}" alt="${title}" fetchpriority="high"></div>${images.length > 1 ? `<div class="gallery-thumbs">${images.slice(1).map((url, index) => `<img src="${escapeLandingHtml(url)}" alt="${title} ${index + 2}" loading="lazy">`).join('')}</div>` : ''}</div>`
    : '<div class="gallery gallery-empty">SACI ✦</div>';
  const colorMarkup = colors.length ? `<section class="info-block"><span class="eyebrow">الألوان المتاحة</span><div class="swatches">${colors.map(color => `<span class="swatch"><i style="--swatch:${/^#[0-9a-f]{6}$/i.test(color.hex || '') ? color.hex : '#777777'}"></i>${escapeLandingHtml(color.name)}</span>`).join('')}</div></section>` : '';
  const optionMarkup = optionGroups.length ? `<section class="info-block"><span class="eyebrow">اختيارات المنتج</span><div class="option-list">${optionGroups.map(group => {
    const values = Array.isArray(group.values) ? group.values : Object.values(group.optionsByParent || {}).flat();
    return `<div><b>${escapeLandingHtml(group.name || 'الخيار')}</b><small>${escapeLandingHtml([...new Set(values)].slice(0, 30).join(' · '))}${group.required ? ' · مطلوب عند الطلب' : ''}</small></div>`;
  }).join('')}</div><p class="hint">تظهر الاختيارات المتاحة وتُحدّد عند الانتقال إلى نموذج الطلب الرسمي.</p></section>` : '';
  const offerMarkup = offers.length ? `<section class="info-block"><span class="eyebrow">العروض المتاحة</span><div class="offers">${offers.map(offer => `<div class="offer"><b>${escapeLandingHtml(offer.label || (offer.type === 'free_shipping' ? 'توصيل مجاني' : offer.type === 'buy_get' ? 'قطعة مجانية' : 'عرض كمية'))}</b><small>${offer.type === 'free_shipping' ? `شحن مجاني عند ${Number(offer.minQty || 1)} قطع أو أكثر` : offer.type === 'buy_get' ? `اشترِ ${Number(offer.buyQty || 1)} واحصل على ${Number(offer.freeQty || 1)} مجاناً` : `السعر الخاص ${Number(offer.unitPrice || 0).toLocaleString('ar-DZ')} دج عند ${Number(offer.minQty || 1)} قطع أو أكثر`}</small></div>`).join('')}</div></section>` : '';
  const highlightsMarkup = highlights.length ? `<section class="highlights">${highlights.map(item => `<div><i>✓</i><span>${escapeLandingHtml(item)}</span></div>`).join('')}</section>` : '';
  const priceMarkup = product ? `<div class="price-row"><strong>${Number(product.price || 0).toLocaleString('ar-DZ')} دج</strong>${Number(product.compare_at_price) > Number(product.price) ? `<del>${Number(product.compare_at_price).toLocaleString('ar-DZ')} دج</del>` : ''}</div>` : '';
  const canonical = `${String(baseUrl).replace(/\/$/, '')}/landing/${encodeURIComponent(landing?.slug || '')}`;
  const previewBanner = preview ? '<div class="preview-banner">معاينة خاصة بالإدارة — لم تُنشر هذه الصفحة بعد</div>' : '';
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#101713"><title>${title} | SACI ACCESSOIRES</title><meta name="description" content="${description}"><link rel="canonical" href="${escapeLandingHtml(canonical)}"><meta property="og:type" content="product"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}">${images[0] ? `<meta property="og:image" content="${escapeLandingHtml(images[0].startsWith('http') ? images[0] : `${baseUrl}${images[0]}`)}">` : ''}<style>
:root{--accent:${accent};--bg:#101713;--panel:#19221c;--paper:#f5f0e6;--muted:#b9c2b8}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:radial-gradient(circle at 80% -10%,#334238 0,transparent 32%),var(--bg);color:var(--paper);font-family:Tahoma,Arial,sans-serif}.preview-banner{background:#f3d993;color:#221e14;text-align:center;padding:10px;font-weight:800;font-size:13px}.site{max-width:1180px;margin:auto;padding:24px 22px 110px}.brand{display:flex;align-items:center;justify-content:space-between;padding:10px 0 24px;border-bottom:1px solid #ffffff20}.brand b{letter-spacing:2px;font-size:13px}.brand span{color:var(--accent);font-size:11px}.hero{display:grid;grid-template-columns:1fr 1fr;gap:clamp(24px,5vw,70px);align-items:center;padding:clamp(30px,7vw,82px) 0}.copy{order:1}.eyebrow{display:block;color:var(--accent);font-size:11px;font-weight:900;letter-spacing:1.4px;margin-bottom:12px}.copy h1{font-size:clamp(32px,5vw,62px);line-height:1.35;margin:0 0 18px;max-width:640px}.copy p{font-size:clamp(14px,1.6vw,17px);color:var(--muted);line-height:2.1;margin:0 0 20px}.gallery{order:2;min-width:0}.gallery-main{height:clamp(300px,46vw,560px);border:1px solid #ffffff20;border-radius:28px;background:linear-gradient(140deg,#202d25,#111813);display:grid;place-items:center;overflow:hidden;box-shadow:0 30px 100px #0007}.gallery-main img{width:100%;height:100%;object-fit:contain}.gallery-thumbs{display:flex;gap:10px;overflow-x:auto;padding-top:12px}.gallery-thumbs img{width:74px;height:74px;object-fit:cover;border-radius:12px;background:#202820;border:1px solid #ffffff24}.price-row{display:flex;align-items:center;gap:14px;margin:22px 0}.price-row strong{font-size:clamp(24px,3vw,34px);color:var(--accent)}.price-row del{color:#839087;font-size:14px}.cta{display:inline-flex;align-items:center;justify-content:center;gap:10px;text-decoration:none;background:var(--accent);color:#161912;font-weight:900;padding:16px 28px;border-radius:13px;min-height:54px;box-shadow:0 12px 32px color-mix(in srgb,var(--accent) 25%,transparent)}.cta:focus-visible{outline:3px solid white;outline-offset:4px}.trust{display:flex;gap:18px;flex-wrap:wrap;margin-top:20px;color:#c3cec5;font-size:11px}.trust span:before{content:'✓';color:var(--accent);margin-left:6px}.details{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:8px}.info-block,.highlights{background:var(--panel);border:1px solid #ffffff17;border-radius:18px;padding:22px}.swatches{display:flex;gap:12px;flex-wrap:wrap}.swatch{display:flex;align-items:center;gap:7px;color:#e5e9e4;font-size:12px}.swatch i{width:20px;height:20px;border-radius:50%;background:var(--swatch);border:1px solid #ffffff70}.option-list,.offers{display:grid;gap:11px}.option-list>div,.offer{padding:11px 0;border-bottom:1px solid #ffffff16}.option-list b,.offer b{display:block;font-size:13px}.option-list small,.offer small{display:block;color:var(--muted);line-height:1.9;margin-top:5px}.hint{color:#9fac9f;font-size:11px;line-height:1.9}.highlights{display:grid;gap:13px}.highlights>div{display:flex;gap:10px;align-items:center;color:#e7e9e2;font-size:13px}.highlights i{display:grid;place-items:center;width:23px;height:23px;border-radius:50%;background:#ffffff12;color:var(--accent);font-style:normal}.closing{margin-top:30px;padding:32px;border:1px solid color-mix(in srgb,var(--accent) 50%,transparent);border-radius:22px;text-align:center;background:linear-gradient(120deg,#1c2921,#141c17)}.closing h2{margin:0 0 10px;font-size:clamp(23px,3.5vw,36px)}.closing p{color:var(--muted);line-height:2;margin:0 0 18px}.sticky-cta{position:fixed;bottom:0;right:0;left:0;padding:12px max(18px,calc((100vw - 1180px)/2));background:#101713eF;backdrop-filter:blur(14px);border-top:1px solid #ffffff20;display:flex;align-items:center;justify-content:space-between;gap:18px;z-index:3}.sticky-cta span{font-size:12px;color:#d8dfd7}.sticky-cta b{color:var(--accent);font-size:16px}.sticky-cta .cta{min-height:44px;padding:11px 24px}.gallery-empty{height:300px;display:grid;place-items:center;border:1px dashed #7a876e;color:var(--accent);font-size:28px}.template-editorial .hero{grid-template-columns:1.2fr .8fr}.template-editorial .copy h1{font-family:Georgia,serif;font-weight:500}.template-minimal .hero{grid-template-columns:1fr 1fr}.template-minimal .gallery-main{border-radius:8px}.template-minimal .info-block,.template-minimal .highlights{border-radius:8px}@media(max-width:760px){.site{padding:16px 15px 108px}.hero,.template-editorial .hero,.template-minimal .hero{grid-template-columns:1fr;gap:22px;padding:34px 0}.copy{order:2}.gallery{order:1}.gallery-main{height:clamp(270px,86vw,430px);border-radius:20px}.copy h1{font-size:34px}.copy p{font-size:14px}.details{grid-template-columns:1fr}.info-block,.highlights{padding:17px}.sticky-cta{padding:10px 14px}.sticky-cta span{font-size:10px}.sticky-cta b{font-size:14px}.sticky-cta .cta{padding:10px 16px;min-height:42px;font-size:12px}.brand{padding-bottom:15px}}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
</style></head><body class="template-${template}">${previewBanner}<main class="site"><header class="brand"><b>SACI ACCESSOIRES</b><span>اختيارك الذكي للإكسسوارات</span></header><section class="hero"><div class="copy"><span class="eyebrow">${escapeLandingHtml(product?.category || 'اختيار SACI')}</span><h1>${headline}</h1><p>${description}</p>${priceMarkup}<a class="cta" href="${buyUrl}">${escapeLandingHtml(landing?.cta_text || 'اطلب الآن')} <span>←</span></a><div class="trust"><span>طلب مباشر من المتجر</span><span>اختيارات المنتج متاحة</span><span>التوصيل حسب ولايتك</span></div></div>${imageMarkup}</section><section class="details">${colorMarkup}${optionMarkup}${offerMarkup}${highlightsMarkup}</section><section class="closing"><h2>جاهز لطلب ${escapeLandingHtml(product?.title || title)}؟</h2><p>اضغط للانتقال إلى صفحة المنتج وإكمال الاختيارات والطلب من نظام SACI الحالي.</p><a class="cta" href="${buyUrl}">${escapeLandingHtml(landing?.cta_text || 'اطلب الآن')} <span>←</span></a></section></main><div class="sticky-cta"><span>${escapeLandingHtml(product?.title || title)}${product ? ` · <b>${Number(product.price || 0).toLocaleString('ar-DZ')} دج</b>` : ''}</span><a class="cta" href="${buyUrl}">${escapeLandingHtml(landing?.cta_text || 'اطلب الآن')}</a></div></body></html>`;
}
