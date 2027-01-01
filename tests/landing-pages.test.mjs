import test from 'node:test';
import assert from 'node:assert/strict';
import { landingSlug, renderLandingPageHtml, normalizeLandingImages } from '../server/landing-pages.mjs';

test('landing slug is generated automatically from a readable title', () => {
  assert.equal(landingSlug('Premium Phone Case'), 'premium-phone-case');
  assert.equal(landingSlug('حافظة هاتف', 17), 'saci-product-17');
});

test('landing renderer includes product catalog data and reuses the existing product order route', () => {
  const page = renderLandingPageHtml({
    slug: 'premium-case', title: 'حافظة مميزة', headline: 'حماية وأناقة', description: 'وصف المنتج',
    cta_text: 'اطلب الآن', highlights: ['جودة ممتازة'],
    design: { template: 'premium', accent: '#c9a44c', images: ['/api/media/11'] }
  }, {
    id: 11, title: 'حافظة هاتف', description: 'وصف', price: 2500, compare_at_price: 3000,
    category: 'حافظات', images: ['/api/media/11', '/api/media/12'], colors: [{ name: 'أسود', hex: '#111111' }],
    offers: [{ type: 'free_shipping', minQty: 3, label: 'شحن مجاني' }],
    option_groups: [{ name: 'الشركة', required: true, values: ['Apple', 'Samsung'] }]
  }, { baseUrl: 'https://example.test' });
  assert.match(page, /\/product\/11\?buy=1/);
  assert.equal((page.match(/\/product\/11\?buy=1/g)||[]).length, 1, 'landing page must show exactly one order button');
  assert.match(page, /#c9a44c/);
  assert.match(page, /صور|gallery/);
  assert.match(page, /أسود/);
  assert.match(page, /شحن مجاني/);
  assert.match(page, /offer-card/);
  assert.match(page, /🚚/);
  assert.match(page, /الشركة/);
  assert.match(page, /سعر|دج/);
  assert.match(page, /العروض تُحسب تلقائياً/);
});

test('landing allows verified additional media alongside automatic product images', () => {
  const page=renderLandingPageHtml({slug:'media-page',title:'Media',design:{images:['/api/media/11','/api/media/90']}},{id:11,title:'Product',price:100,images:['/api/media/11'],colors:[],offers:[],option_groups:[]});
  assert.match(page,/\/api\/media\/11/);
  assert.match(page,/\/api\/media\/90/);
});

test('landing output escapes user content and does not trust unselected image URLs', () => {
  const page = renderLandingPageHtml({
    slug: 'safe-page', title: '<script>alert(1)</script>', headline: '<b>bad</b>',
    description: 'safe', image_url: 'javascript:alert(2)',
    design: { images: ['javascript:alert(3)'] }
  }, { id: 5, title: 'Product', price: 100, images: ['/api/media/5'], colors: [], offers: [], option_groups: [] });
  assert.doesNotMatch(page, /<script>alert/);
  assert.doesNotMatch(page, /javascript:/);
  assert.match(page, /&lt;script&gt;/);
});


test('landing image selection supports product and extra photos up to a total of 16', () => {
  const values=Array.from({length:20},(_,i)=>`/api/media/${i+1}`);
  const selected=normalizeLandingImages(values);
  assert.equal(selected.length,16);
  assert.equal(selected[0],'/api/media/1');
  assert.equal(selected[15],'/api/media/16');
});
