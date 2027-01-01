import 'dotenv/config';

import { waitUntil } from '@vercel/functions';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { pool } from './db.mjs';
import { calculateItem, isFreeShipping } from './pricing.mjs';
import { encryptSecret, decryptSecret, sha256, signCallback, verifyCallback } from './security.mjs';
import { isTelegramGroupAdmin } from './telegram-auth.mjs';
import { validateTelegramConfigInput, telegramConfigDatabaseError, describeTelegramTokenState } from './telegram-config.mjs';
import { validateReviewInput } from './reviews.mjs';
import { normalizeAlgerianPhone } from './phone.mjs';
import { normalizeSocialLink, SOCIAL_PLATFORMS } from './social-links.mjs';
import { parseTelegramOrderAction, applyTelegramOrderAction } from './telegram-order-actions.mjs';
import { landingSlug, renderLandingPageHtml, normalizeLandingImages } from './landing-pages.mjs';
import { normalizeOptionGroups, cleanProductOptions, cleanProductUnitOptions } from './product-options.mjs';
import { normalizeProductTranslations } from './product-translations.mjs';
import { normalizeCategoryCatalog, setCategoryActive, removeUnusedCategory } from './category-catalog.mjs';

const app = express();
const isProd = process.env.NODE_ENV === 'production';
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'"], styleSrcAttr: ["'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https:'], connectSrc: ["'self'"],
      fontSrc: ["'self'", 'data:'], objectSrc: ["'none'"], frameAncestors: ["'none'"],
      upgradeInsecureRequests: isProd ? [] : null
    }
  }, crossOriginEmbedderPolicy: false
}));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
const publicDir = fileURLToPath(new URL('../public', import.meta.url));
const siteBase = () => String(process.env.PUBLIC_BASE_URL || 'https://saci-accessoires-v3.vercel.app').replace(/\/$/, '');
app.get('/sitemap.xml', async (_req,res) => {
  try {
    const [products, categories, landings, categorySettings] = await Promise.all([
      pool.query('SELECT id,updated_at FROM products WHERE active=true ORDER BY updated_at DESC'),
      pool.query('SELECT category,MAX(updated_at) AS updated_at FROM products WHERE active=true GROUP BY category ORDER BY category'),
      pool.query('SELECT slug,updated_at FROM landing_pages WHERE active=true'),
      pool.query("SELECT value FROM store_settings WHERE key='product_categories'")
    ]);
    const configured=categorySettings.rows[0]?.value;
    const visible=Array.isArray(configured)?new Set(configured.filter(x=>typeof x==='string'||x?.active!==false).map(x=>typeof x==='string'?x:x.name)):null;
    const categoryRows=Array.isArray(configured)?categories.rows.filter(row=>visible.has(row.category)):categories.rows;
    const entries=[{url:'/',date:null},...products.rows.map(p=>({url:`/product/${p.id}`,date:p.updated_at})),...categoryRows.map(c=>({url:`/category/${encodeURIComponent(c.category)}`,date:c.updated_at})),...landings.rows.map(l=>({url:`/landing/${encodeURIComponent(l.slug)}`,date:l.updated_at}))];
    const xmlEscape=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
    const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+entries.map(entry=>`<url><loc>${xmlEscape(siteBase()+entry.url)}</loc>${entry.date?`<lastmod>${new Date(entry.date).toISOString()}</lastmod>`:''}</url>`).join('')+'</urlset>';
    res.type('application/xml').send(xml);
  } catch(e) { console.error('Sitemap error:',e.message); res.status(500).type('text').send('Sitemap unavailable'); }
});
app.get('/category/:slug', async (req,res,next) => {
  try {
    const category=String(req.params.slug||'').trim().slice(0,80);
    const result=await pool.query('SELECT id,title,description,category,price,images,translations FROM products WHERE active=true AND category=$1 ORDER BY featured DESC,created_at DESC',[category]);
    if(!result.rowCount)return res.sendStatus(404);
    const lang=['fr','en'].includes(req.query.lang)?req.query.lang:'ar';
    const first=result.rows[0], translatedCategory=first.translations?.[lang]?.category||category;
    const title=`${translatedCategory} | SACI ACCESSOIRES`;
    const description=String(first.translations?.[lang]?.description||first.description||`تسوق ${category} من SACI ACCESSOIRES مع الطلب المباشر والتوصيل في الجزائر.`).slice(0,280);
    const canonical=`${siteBase()}/category/${encodeURIComponent(category)}`;
    const image=first.images?.[0]||'';
    const absoluteImage=image?( /^https?:\/\//i.test(image)?image:`${siteBase()}${String(image).startsWith('/')?'':'/'}${image}`):'';
    const safe=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const list=result.rows.map((p,index)=>({'@type':'ListItem',position:index+1,name:p.translations?.[lang]?.title||p.title,url:`${siteBase()}/product/${p.id}`}));
    const jsonLd={'@context':'https://schema.org','@type':'CollectionPage',name:title,description,url:canonical,inLanguage:lang,mainEntity:{'@type':'ItemList',itemListElement:list}};
    const meta=`<title>${safe(title)}</title><meta name="description" content="${safe(description)}"><link rel="canonical" href="${canonical}"><link rel="alternate" hreflang="ar-DZ" href="${canonical}?lang=ar"><link rel="alternate" hreflang="fr-DZ" href="${canonical}?lang=fr"><link rel="alternate" hreflang="en" href="${canonical}?lang=en"><meta property="og:type" content="website"><meta property="og:title" content="${safe(title)}"><meta property="og:description" content="${safe(description)}"><meta property="og:url" content="${canonical}">${absoluteImage?`<meta property="og:image" content="${absoluteImage}">`:''}<meta name="twitter:card" content="summary_large_image">${absoluteImage?`<meta name="twitter:image" content="${absoluteImage}">`:''}<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g,'\\u003c')}</script>`;
    const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8').replace(/<meta name="description"[^>]*>/i,'').replace(/<title>[\s\S]*?<\/title>/i,meta);
    res.type('html').send(html);
  } catch(e){next(e);}
});
app.get('/product/:id', async (req,res,next) => {
  try {
    const r=await pool.query('SELECT id,title,description,price,stock,images,category,translations FROM products WHERE id=$1 AND active=true',[req.params.id]);
    if(!r.rowCount)return res.sendStatus(404);
    const p=r.rows[0],html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
    const lang=['fr','en'].includes(req.query.lang)?req.query.lang:'ar',translation=p.translations?.[lang]||{};
    const productTitle=translation.title||p.title,productDescription=translation.description||p.description||`اكتشف ${productTitle} لدى SACI ACCESSOIRES واطلبه مباشرة.`;
    const safe=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const canonical=`${siteBase()}/product/${p.id}`,images=(p.images||[]).map(x=>/^https?:\/\//i.test(x)?x:`${siteBase()}${String(x).startsWith('/')?'':'/'}${x}`);
    const jsonLd={'@context':'https://schema.org','@type':'Product',name:productTitle,description:productDescription,category:translation.category||p.category,sku:String(p.id),image:images,offers:{'@type':'Offer',price:String(p.price),priceCurrency:'DZD',availability:p.stock===0?'https://schema.org/OutOfStock':'https://schema.org/InStock',url:canonical},inLanguage:lang};
    const meta=`<title>${safe(productTitle)} | SACI ACCESSOIRES</title><meta name="description" content="${safe(productDescription.slice(0,300))}"><link rel="canonical" href="${canonical}"><link rel="alternate" hreflang="ar-DZ" href="${canonical}?lang=ar"><link rel="alternate" hreflang="fr-DZ" href="${canonical}?lang=fr"><link rel="alternate" hreflang="en" href="${canonical}?lang=en"><meta property="og:type" content="product"><meta property="og:title" content="${safe(productTitle)}"><meta property="og:description" content="${safe(productDescription.slice(0,300))}"><meta property="og:url" content="${canonical}">${images[0]?`<meta property="og:image" content="${images[0]}">`:''}<meta name="twitter:card" content="summary_large_image">${images[0]?`<meta name="twitter:image" content="${images[0]}">`:''}<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g,'\\u003c')}</script>`;
    res.type('html').send(html.replace(/<meta name="description"[^>]*>/i,'').replace(/<title>[\s\S]*?<\/title>/i,meta));
  } catch(e){next(e);}
});
app.get('/', async (_req,res) => {
  try {
    const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
    const first=await pool.query('SELECT images FROM products WHERE active=true ORDER BY featured DESC,created_at DESC LIMIT 1');
    const image=first.rows[0]?.images?.[0]||'';
    const absoluteImage=image?( /^https?:\/\//i.test(image)?image:`${siteBase()}${String(image).startsWith('/')?'':'/'}${image}`):'';
    const meta=`<link rel="canonical" href="${siteBase()}/"><link rel="alternate" hreflang="ar-DZ" href="${siteBase()}/?lang=ar"><link rel="alternate" hreflang="fr-DZ" href="${siteBase()}/?lang=fr"><link rel="alternate" hreflang="en" href="${siteBase()}/?lang=en"><link rel="alternate" hreflang="x-default" href="${siteBase()}/"><meta name="description" content="SACI ACCESSOIRES — إكسسوارات الهاتف وعروض متنوعة مع توصيل عبر ولايات الجزائر"><meta property="og:type" content="website"><meta property="og:site_name" content="SACI ACCESSOIRES"><meta property="og:title" content="SACI ACCESSOIRES — إكسسوارات الهاتف في الجزائر"><meta property="og:description" content="اكتشف إكسسوارات الهاتف والعروض واطلب مباشرة مع التوصيل حسب الولاية والبلدية."><meta property="og:url" content="${siteBase()}/">${absoluteImage?`<meta property="og:image" content="${absoluteImage}">`:''}<meta name="twitter:card" content="summary_large_image">${absoluteImage?`<meta name="twitter:image" content="${absoluteImage}">`:''}<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'OnlineStore',name:'SACI ACCESSOIRES',url:siteBase()+'/',description:'متجر إكسسوارات الهاتف في الجزائر مع الطلب المباشر والتوصيل حسب الولاية والبلدية.',availableLanguage:['ar','fr','en'],currenciesAccepted:'DZD',areaServed:{'@type':'Country',name:'Algeria'}}).replace(/</g,'\u003c')}</script>`;
    res.type('html').send(html.replace(/<meta name="description"[^>]*>/i,'').replace('</head>',meta+'</head>'));
  } catch(error) {
    console.error('Homepage SEO metadata fallback:',error.message);
    res.sendFile(fileURLToPath(new URL('../public/index.html',import.meta.url)));
  }
});
app.use(express.static(publicDir));app.use(express.static(publicDir));
app.get('/admin', (_req,res) => {
  if (process.env.VERCEL) return res.redirect(307, '/admin.html');
  return res.sendFile(fileURLToPath(new URL('../public/admin.html', import.meta.url)));
});
app.use('/api/admin/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use('/api/orders', rateLimit({ windowMs: 10 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use('/api/reviews', rateLimit({ windowMs: 60 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use('/api/analytics/event', rateLimit({ windowMs: 60 * 60 * 1000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false }));

const COOKIE = 'saci_admin';
const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 8 },
  fileFilter: (_req, file, cb) => cb(null, ['image/jpeg','image/png','image/webp','image/avif','image/gif'].includes(file.mimetype))
});
const statuses = new Set(['new','confirmed','no_answer','rejected','shipped','delivered']);
const statusArabic = { new:'جديد', confirmed:'تم تأكيد الطلب', no_answer:'لم يرد', rejected:'تم إلغاء الطلب', shipped:'تم الشحن', delivered:'تم التسليم' };
let telegramPollingActive = false;
let telegramPollingOffset = 0;
let telegramPollingStop = false;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const money = n => `${Number(n || 0).toLocaleString('ar-DZ')} دج`;
const json = (res, data, status=200) => res.status(status).json(data);

async function adminAuth(req, res, next) {
  try {
    const token = req.cookies[COOKIE];
    if (!token) return json(res, { error: 'يرجى تسجيل الدخول' }, 401);
    const result = await pool.query(
      'SELECT s.csrf_token,s.admin_id,a.email FROM admin_sessions s JOIN admins a ON a.id=s.admin_id WHERE s.token_hash=$1 AND s.expires_at>NOW()',
      [sha256(token)]
    );
    if (!result.rowCount) return json(res, { error: 'انتهت الجلسة، يرجى تسجيل الدخول مجدداً' }, 401);
    req.admin = result.rows[0];
    if (!['GET','HEAD','OPTIONS'].includes(req.method) && req.headers['x-csrf-token'] !== req.admin.csrf_token) {
      return json(res, { error: 'تعذر التحقق من الطلب؛ حدّث الصفحة وحاول مجدداً' }, 403);
    }
    next();
  } catch (err) { next(err); }
}

async function getSetting(key, fallback=null) {
  const r = await pool.query('SELECT value FROM store_settings WHERE key=$1', [key]);
  return r.rowCount ? r.rows[0].value : fallback;
}
async function getTelegramConfig({ decryptToken = true } = {}) {
  const r = await pool.query('SELECT * FROM telegram_config WHERE id=1');
  const row = r.rows[0] || {};
  // Never rotate or overwrite the encryption key automatically. A key mismatch makes
  // the original token unrecoverable; report this without exposing encrypted material.
  let token = null, tokenError = null;
  if (decryptToken && row.bot_token_enc) {
    try { token = decryptSecret(row.bot_token_enc); }
    catch (error) {
      tokenError = String(error?.message||'').includes('APP_ENCRYPTION_KEY')
        ? 'مفتاح APP_ENCRYPTION_KEY غير مضبوط أو غير صالح في بيئة الخادم.'
        : 'تعذر فك تشفير Bot Token المحفوظ (Unsupported state or unable to authenticate data). غالباً المفتاح الحالي لا يطابق المفتاح الذي شُفّر به التوكن.';
      console.error('[Telegram] Stored Bot Token decryption failed; verify the original APP_ENCRYPTION_KEY or re-enter the bot token in the admin panel.');
    }
  }
  return { ...row, token, tokenError };
}
async function telegramApiRequest(token, method, payload={}, timeoutMs=20000) {
  if (!token) throw new Error('Bot Token غير متاح.');
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(timeoutMs)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok) throw new Error(data.description || `Telegram API error (${response.status})`);
  return data.result;
}
async function telegramCall(method, payload={}, timeoutMs=20000) {
  const config = await getTelegramConfig();
  if (config.tokenError) throw new Error(config.tokenError);
  if (!config.token) throw new Error('أدخل Bot Token أولاً من إعدادات Telegram.');
  return telegramApiRequest(config.token, method, payload, timeoutMs);
}
function telegramEncryptionKeyReady(){
  try { const probe='saci-telegram-key-health-check'; return decryptSecret(encryptSecret(probe))===probe; }
  catch { return false; }
}
async function logNotification(orderId, recipient, event, status, details='') {
  try { await pool.query('INSERT INTO notification_logs(order_id,recipient,event,status,details) VALUES($1,$2,$3,$4,$5)', [orderId, recipient, event, status, String(details).slice(0,1000)]); } catch (e) { console.error('Notification log error:', e.message); }
}
function callbackFor(orderId, status) {
  const value = `${orderId}.${status}`;
  return `s1.${value}.${signCallback(value)}`;
}
function escapeHtml(s='') { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
async function notifyOrder(order) {
  const config = await getTelegramConfig();
  if (config.tokenError) {
    await logNotification(order.id, 'telegram-config', 'new_order', 'failed', 'تعذر فك تشفير Bot Token؛ تحقق من APP_ENCRYPTION_KEY الأصلي.');
    return;
  }
  if (!config.notifications_enabled || !config.token) return;
  const recipients = [...new Set([config.group_chat_id].filter(Boolean))];
  if (!recipients.length) return;
  const items = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
  const lines = items.map(i => { const shared=i.options&&Object.keys(i.options).length?` — ${escapeHtml(Object.entries(i.options).map(([k,v])=>`${k}: ${v}`).join('، '))}`:''; const perUnit=Array.isArray(i.unitOptions)?i.unitOptions.map((unit,index)=>`
  القطعة ${index+1}: ${escapeHtml(Object.entries(unit).map(([k,v])=>`${k}: ${v}`).join('، '))}`).join(''):''; return `• ${escapeHtml(i.title)} × ${i.quantity}${i.freeQty?` + ${i.freeQty} مجاناً`:''}${i.color ? ` — ${escapeHtml(i.color)}` : ''}${shared}${perUnit}: ${money(i.total)}`; }).join('\n');
  const msg = `🛍️ <b>طلب جديد ${escapeHtml(order.order_no)}</b>\n\n<b>الزبون:</b> ${escapeHtml(order.customer_name)}\n<b>الهاتف:</b> ${escapeHtml(order.phone)}\n<b>الولاية:</b> ${escapeHtml(order.wilaya_name)}\n<b>البلدية:</b> ${escapeHtml(order.commune_name)}\n<b>التوصيل:</b> ${order.delivery_type === 'home' ? 'للمنزل' : 'للمكتب'}\n\n<b>المنتجات:</b>\n${lines}\n\n<b>قيمة المنتجات:</b> ${money(order.subtotal)}\n<b>التوصيل:</b> ${money(order.shipping_cost)}\n${Number(order.discount_amount||0)>0?`<b>كود الخصم:</b> ${escapeHtml(order.promo_code||'')} · ${money(order.discount_amount)}\n`:''}<b>الإجمالي:</b> <b>${money(order.total)}</b>`;
  const keyboard = [[
    { text: '✅ تأكيد الطلب', callback_data: callbackFor(order.id,'confirmed') },
    { text: '📵 لم يرد', callback_data: callbackFor(order.id,'no_answer') },
    { text: '❌ إلغاء الطلب', callback_data: callbackFor(order.id,'rejected') }
  ]];
  for (const recipient of recipients) {
    try {
      const sent = await telegramCall('sendMessage', { chat_id: recipient, text: msg, parse_mode: 'HTML', reply_markup: { inline_keyboard: keyboard } });
      await logNotification(order.id, recipient, 'new_order', 'sent', 'message_id=' + sent.message_id + '; chat_id=' + (sent.chat?.id ?? recipient));
    } catch (err) { await logNotification(order.id, recipient, 'new_order', 'failed', err.message); }
  }
}


async function answerTelegramCallback(query, text, showAlert=false) {
  if (!query?.id) return;
  try {
    await telegramCall('answerCallbackQuery', {
      callback_query_id: query.id,
      text: String(text || '').slice(0, 190),
      ...(showAlert ? { show_alert: true } : {})
    });
  } catch (error) {
    console.error('Telegram callback acknowledgement failed:', error.message);
  }
}

async function processTelegramCallbackQuery(query) {
  if (!query?.id) return;
  const config = await getTelegramConfig();
  if (config.tokenError) {
    await logNotification(null, 'telegram-config', 'callback_token_decrypt', 'failed', 'تعذر فك تشفير التوكن؛ يلزم استعادة APP_ENCRYPTION_KEY الأصلي.');
    throw new Error(config.tokenError);
  }
  if (!config.token) throw new Error('Bot Token غير متاح؛ تحقق من إعدادات Telegram.');

  // Acknowledge the button press immediately; authorization and persistence still happen below.
  await answerTelegramCallback(query, 'تم استلام الضغط؛ جار التحقق من الصلاحيات وتحديث الطلب...');

  const userId = String(query.from?.id || '');
  const chatId = String(query.message?.chat?.id || '');
  const chatType = query.message?.chat?.type;
  if (!userId || chatId !== String(config.group_chat_id || '') || !['group','supergroup'].includes(chatType) || !query.message?.from?.is_bot) {
    if (chatId && ['group','supergroup'].includes(chatType)) {
      await telegramCall('sendMessage', { chat_id: chatId, reply_to_message_id: query.message?.message_id, text: 'هذه الأزرار تعمل داخل مجموعة المتجر المرتبطة فقط.' }).catch(() => {});
    }
    return;
  }

  let member;
  try {
    member = await telegramCall('getChatMember', { chat_id: config.group_chat_id, user_id: Number(userId) });
  } catch (error) {
    await logNotification(null, userId, 'telegram_admin_check', 'failed', error.message);
    await telegramCall('sendMessage', { chat_id: chatId, reply_to_message_id: query.message.message_id, text: 'تعذر التحقق من صلاحياتك. تأكد أن البوت مشرف في المجموعة.' }).catch(() => {});
    return;
  }
  if (!isTelegramGroupAdmin(member)) {
    await telegramCall('sendMessage', { chat_id: chatId, reply_to_message_id: query.message.message_id, text: 'غير مسموح: قبول الطلبات متاح لمشرفي المجموعة فقط.' }).catch(() => {});
    return;
  }

  const action = parseTelegramOrderAction(query.data, verifyCallback);
  if (!action) {
    await telegramCall('sendMessage', { chat_id: chatId, reply_to_message_id: query.message.message_id, text: 'زر الطلب غير صالح أو انتهت صلاحيته.' }).catch(() => {});
    return;
  }

  // PostgreSQL remains the source of truth; only currently open orders can be changed.
  const updated = await applyTelegramOrderAction(pool, action);
  if (!updated) {
    await telegramCall('editMessageReplyMarkup', {
      chat_id: chatId,
      message_id: query.message.message_id,
      reply_markup: { inline_keyboard: [] }
    }).catch(() => {});
    await telegramCall('sendMessage', { chat_id: chatId, reply_to_message_id: query.message.message_id, text: 'تم التعامل مع هذا الطلب مسبقاً أو أنه غير موجود.' }).catch(() => {});
    return;
  }

  const adminName = [query.from?.first_name, query.from?.last_name].filter(Boolean).join(' ') || `ID ${userId}`;
  const oldText = String(query.message?.text || query.message?.caption || 'طلب SACI ACCESSOIRES');
  const newText = `${oldText}\n\n<b>حالة الطلب: ${statusArabic[updated.status]}</b>\n<b>تم التحديث بواسطة:</b> ${escapeHtml(adminName)}`;
  try {
    await telegramCall('editMessageText', {
      chat_id: chatId,
      message_id: query.message.message_id,
      text: newText.slice(0, 3900),
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [] }
    });
  } catch (error) {
    console.error('Telegram order message update failed:', error.message);
    await telegramCall('editMessageReplyMarkup', {
      chat_id: chatId,
      message_id: query.message.message_id,
      reply_markup: { inline_keyboard: [] }
    }).catch(() => {});
  }
  await logNotification(action.orderId, userId, 'order_status_callback', 'success', `${updated.status}; administrator=${member.status}`);
}

/**
 * Local development cannot receive Telegram webhooks on localhost. When no webhook is
 * configured, use Bot API long polling locally. On deployed production hosts, webhooks
 * remain authoritative. If a webhook already exists, local polling is deliberately skipped.
 */
async function startLocalTelegramPolling() {
  const explicitlyPolling = process.env.TELEGRAM_UPDATE_MODE === 'polling';
  if (telegramPollingActive || (isProd && !explicitlyPolling)) return;
  telegramPollingActive = true;
  try {
    const config = await getTelegramConfig();
    if (!config.token || !config.notifications_enabled) return;
    const webhookInfo = await telegramCall('getWebhookInfo');
    if (webhookInfo?.url) {
      console.log('[Telegram] Active webhook detected; local long polling skipped.');
      return;
    }
    console.log('[Telegram] Local long polling enabled; Telegram buttons will update PostgreSQL.');
    while (!telegramPollingStop) {
      const updates = await telegramCall('getUpdates', {
        offset: telegramPollingOffset,
        timeout: 20,
        allowed_updates: ['callback_query']
      }, 30000);
      for (const update of updates || []) {
        if (update.callback_query) await processTelegramCallbackQuery(update.callback_query);
        telegramPollingOffset = Number(update.update_id) + 1;
      }
    }
  } catch (error) {
    if (!telegramPollingStop) {
      console.error('[Telegram] Local polling stopped temporarily:', error.message);
      setTimeout(() => {
        telegramPollingActive = false;
        void startLocalTelegramPolling();
      }, 7000).unref?.();
      return;
    }
  } finally {
    if (!telegramPollingStop) telegramPollingActive = false;
  }
}

app.get('/api/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); json(res, { ok: true, database: 'connected', appVersion: '3.3.4' }); }
  catch { json(res, { ok: false, database: 'unavailable' }, 503); }
});

app.post('/api/analytics/event', async (req,res,next)=>{
  try {
    const body=req.body||{},visitorId=String(body.visitorId||'').slice(0,80),eventType=String(body.eventType||'');
    if(!/^[A-Za-z0-9_-]{8,80}$/.test(visitorId)||!['page_view','product_view'].includes(eventType))return json(res,{error:'بيانات الزيارة غير صالحة'},400);
    const rawSource=String(body.source||'direct').toLowerCase().slice(0,120),source=/^(direct|[a-z0-9.-]{1,110})$/.test(rawSource)?rawSource:'direct';
    let pagePath=String(body.path||'/').slice(0,240);if(!pagePath.startsWith('/')||pagePath.startsWith('//'))pagePath='/';
    const productId=Number.isSafeInteger(Number(body.productId))&&Number(body.productId)>0?Number(body.productId):null;
    await pool.query('INSERT INTO store_analytics_events(visitor_id,event_type,source,page_path,product_id) VALUES($1,$2,$3,$4,$5)',[visitorId,eventType,source,pagePath,productId]);
    res.status(204).end();
  } catch(error){next(error);}
});
app.get('/api/storefront', async (_req, res, next) => {
  try {
    const [p, settings] = await Promise.all([
      pool.query('SELECT id,title,description,category,price,compare_at_price,colors,images,offers,option_groups,translations,featured FROM products WHERE active=true ORDER BY featured DESC,created_at DESC'),
      pool.query("SELECT key,value FROM store_settings WHERE key IN ('hero_title','hero_subtitle','announcement_messages','hero_slides','store_name','store_description','store_logo','logo_shape','social_tiktok','social_instagram','social_facebook','social_whatsapp','product_categories')")
    ]);
    const mapped = Object.fromEntries(settings.rows.map(r=>[r.key,r.value]));
    const usedCategories = [...new Set(p.rows.map(row => String(row.category || '').trim()).filter(Boolean))];
    mapped.product_categories = normalizeCategoryCatalog(mapped.product_categories, usedCategories);
    const activeCategories = new Set(mapped.product_categories.filter(item => item.active).map(item => item.name));
    const visibleProducts = p.rows.filter(row => activeCategories.has(String(row.category || '').trim()) || !mapped.product_categories.length);
    json(res, { products:visibleProducts, settings:mapped });
  } catch (e) { next(e); }
});
app.get('/api/products/:id', async (req, res, next) => {
  try {
    const r = await pool.query('SELECT id,title,description,category,price,compare_at_price,colors,images,offers,option_groups,translations FROM products WHERE id=$1 AND active=true', [req.params.id]);
    if (!r.rowCount) return json(res,{error:'المنتج غير موجود'},404);
    json(res,r.rows[0]);
  } catch(e){next(e);}
});
// Public reviews: pending reviews are never visible to visitors.
app.get('/api/reviews', async (req, res, next) => {
  try {
    const scope = String(req.query.scope || 'store');
    if (scope === 'store') {
      const r = await pool.query("SELECT id,customer_name,rating,comment,created_at FROM product_reviews WHERE approved=TRUE AND product_id IS NULL ORDER BY created_at DESC LIMIT 30");
      return json(res, r.rows);
    }
    return json(res, { error: 'نطاق التقييم غير صالح' }, 400);
  } catch (e) { next(e); }
});
app.get('/api/products/:id/reviews', async (req, res, next) => {
  try {
    if (!/^\d+$/.test(String(req.params.id))) return json(res, { error: 'معرّف المنتج غير صالح' }, 400);
    const r = await pool.query("SELECT id,customer_name,rating,comment,created_at FROM product_reviews WHERE approved=TRUE AND product_id=$1 ORDER BY created_at DESC LIMIT 30", [req.params.id]);
    json(res, r.rows);
  } catch (e) { next(e); }
});
app.post('/api/reviews', async (req, res, next) => {
  try {
    // Honeypot field: silently accept automated form submissions without storing them.
    if (String(req.body?.website || '').trim()) return json(res, { ok: true, message: 'شكراً لمشاركتك رأيك.' }, 202);
    const normalized = validateReviewInput(req.body || {});
    if (!normalized.ok) return json(res, { error: normalized.error }, 400);
    const { name, rating, comment, productId } = normalized.value;
    if (productId !== null) {
      const product = await pool.query('SELECT id FROM products WHERE id=$1 AND active=TRUE', [productId]);
      if (!product.rowCount) return json(res, { error: 'المنتج غير متاح للتقييم.' }, 404);
    }
    await pool.query('INSERT INTO product_reviews(product_id,customer_name,rating,comment) VALUES($1,$2,$3,$4)', [productId, name, rating, comment]);
    json(res, { ok: true, message: 'شكراً لك! تم استلام تقييمك وسيظهر بعد مراجعته من الإدارة.' }, 201);
  } catch (e) { next(e); }
});

app.get('/api/locations/wilayas', async (_req,res,next)=>{
  try { const r=await pool.query('SELECT code,name_ar FROM wilayas ORDER BY sort_order'); json(res,r.rows); } catch(e){next(e);}
});
app.get('/api/locations/communes', async (req,res,next)=>{
  try {
    if (!/^\d{2}$/.test(String(req.query.wilaya||''))) return json(res,{error:'رمز الولاية غير صالح'},400);
    const r=await pool.query('SELECT name_ar FROM communes WHERE wilaya_code=$1 ORDER BY name_ar',[req.query.wilaya]);
    json(res,r.rows.map(x=>x.name_ar));
  } catch(e){next(e);}
});
app.get('/api/delivery-rate', async(req,res,next)=>{try{const code=String(req.query.wilayaCode||'');const commune=String(req.query.communeName||'').trim();const type=req.query.type==='office'?'office':'home';if(!/^\d{2}$/.test(code)||!commune)return json(res,{available:false},200);const exact=await pool.query('SELECT home_price,office_price FROM delivery_rates WHERE wilaya_code=$1 AND commune_name=$2',[code,commune]);const general=await pool.query("SELECT home_price,office_price FROM delivery_rates WHERE wilaya_code=$1 AND commune_name=''",[code]);const row=exact.rowCount?exact.rows[0]:general.rows[0];const field=type+'_price';const value=exact.rows[0]?.[field] ?? general.rows[0]?.[field];json(res,{available:value!==null&&value!==undefined,price:value??null});}catch(e){next(e);}});

app.post('/api/orders', async (req,res,next)=>{
  const client=await pool.connect();
  try {
    const body = req.body || {};
    const customerName = String(body.customerName || '').trim();
    const phone = normalizeAlgerianPhone(body.phone);
    const wilayaCode = String(body.wilayaCode || '');
    const communeName = String(body.communeName || '').trim();
    const address = String(body.address || '');
    const deliveryType = body.deliveryType || 'home';
    const items = body.items || [];
    const notes = String(body.notes || '');
    if (customerName.length < 3 || customerName.length > 120 || !phone || !/^\d{2}$/.test(wilayaCode) || !communeName || !['home','office'].includes(deliveryType) || !Array.isArray(items) || !items.length || items.length > 30 || !items.every(line => line && typeof line === 'object')) {
      return json(res,{error:'تحقق من الاسم والهاتف والولاية والبلدية والمنتجات'},400);
    }
    const cleanPhone=phone;
    await client.query('BEGIN');
    const location=await client.query('SELECT w.name_ar FROM wilayas w JOIN communes c ON c.wilaya_code=w.code WHERE w.code=$1 AND c.name_ar=$2',[wilayaCode,communeName.trim()]);
    if(!location.rowCount) throw Object.assign(new Error('البلدية لا تتبع الولاية المختارة'),{status:400});
    const ids=items.map(x=>Number(x.productId));
    if(ids.some(x=>!Number.isInteger(x)||x<=0)) throw Object.assign(new Error('منتج غير صالح'),{status:400});
    const products=await client.query('SELECT * FROM products WHERE id=ANY($1::bigint[]) AND active=true FOR UPDATE',[ids]);
    if(products.rowCount!==new Set(ids).size) throw Object.assign(new Error('أحد المنتجات لم يعد متاحاً'),{status:400});
    const byId=new Map(products.rows.map(p=>[String(p.id),p]));
    let subtotal=0; const itemSnapshots=[]; let freeShip=false;
    for(const line of items){
      const p=byId.get(String(line.productId));
      const quantity = Number(line.quantity);
      if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) throw Object.assign(new Error('الكمية يجب أن تكون بين 1 و99 قطعة'), { status: 400 });
      const offerIndex = line.offerIndex === undefined ? -1 : Number(line.offerIndex);
      if (!Number.isInteger(offerIndex) || offerIndex < -1) throw Object.assign(new Error('العرض المحدد غير صالح'), { status: 400 });
      const calc=calculateItem(p, quantity, offerIndex);
      const color=String(line.color||'').trim();
      const colors=Array.isArray(p.colors)?p.colors:[];
      const submittedOptions=line.options&&typeof line.options==='object'&&!Array.isArray(line.options)?line.options:{};
      const optionGroups=Array.isArray(p.option_groups)?p.option_groups:[];
      const submittedUnitOptions=Array.isArray(line.unitOptions)?line.unitOptions:null;
      const cleanUnitOptions=optionGroups.length?cleanProductUnitOptions(optionGroups,submittedUnitOptions,calc.quantity+calc.freeQty,p.title):null;
      const cleanOptions=optionGroups.length?{}:cleanProductOptions(optionGroups,submittedOptions,p.title);
      if (colors.length && !color) throw Object.assign(new Error(`اختر لون المنتج ${p.title}`), { status: 400 });
      if(color && !colors.some(c=>c.name===color)) throw Object.assign(new Error(`اللون المحدد غير متوفر للمنتج ${p.title}`),{status:400});
      const fulfilledQuantity = calc.quantity + calc.freeQty;
      if (p.stock !== null && p.stock !== undefined) {
        const stockUpdate = await client.query('UPDATE products SET stock=stock-$1,updated_at=NOW() WHERE id=$2 AND stock >= $1 RETURNING stock', [fulfilledQuantity, p.id]);
        if (!stockUpdate.rowCount) throw Object.assign(new Error(`الكمية المتاحة من ${p.title} غير كافية`), { status: 409 });
        p.stock = stockUpdate.rows[0].stock;
      }
      subtotal+=calc.total; freeShip ||= isFreeShipping([{product:p,quantity:calc.quantity,offerIndex}]);
      itemSnapshots.push({productId:p.id,title:p.title,quantity:calc.quantity,totalQuantity:fulfilledQuantity,color,options:cleanOptions,...(cleanUnitOptions?{unitOptions:cleanUnitOptions}:{}),unitPrice:calc.unitPrice,total:calc.total,freeQty:calc.freeQty,offerLabel:calc.offer?.label||null,offerIndex:calc.offerIndex,images:p.images||[]});
    }
    const specific=await client.query('SELECT home_price,office_price FROM delivery_rates WHERE wilaya_code=$1 AND commune_name=$2',[wilayaCode,communeName.trim()]);
    const general=await client.query("SELECT home_price,office_price FROM delivery_rates WHERE wilaya_code=$1 AND commune_name=''",[wilayaCode]);
    const rate=specific.rowCount?specific.rows[0]:general.rows[0];
    const rateField=deliveryType==='home'?'home_price':'office_price';const shippingValue=(specific.rows[0]?.[rateField] ?? general.rows[0]?.[rateField]);
    if(shippingValue===null||shippingValue===undefined) throw Object.assign(new Error('لم تحدد الإدارة سعر التوصيل لهذه البلدية بعد، تواصل معنا أو اختر بلدية أخرى'),{status:409});
    const shipping=freeShip?0:Number(shippingValue);
    const promoInput=String(body.promoCode||'').trim().toUpperCase(); let promoCode=null, discountAmount=0;
    if(promoInput){
      const pr=await client.query("SELECT * FROM promo_codes WHERE code=$1 AND active=TRUE AND (starts_at IS NULL OR starts_at<=NOW()) AND (expires_at IS NULL OR expires_at>=NOW()) FOR UPDATE",[promoInput]);
      if(!pr.rowCount)throw Object.assign(new Error('رمز التخفيض غير صالح أو منتهي الصلاحية'),{status:400});
      const promo=pr.rows[0]; if(subtotal<Number(promo.minimum_subtotal))throw Object.assign(new Error(`الحد الأدنى لاستخدام الرمز هو ${money(promo.minimum_subtotal)}`),{status:400});
      discountAmount=promo.discount_type==='percent'?Math.floor(subtotal*Math.min(100,Number(promo.discount_value))/100):Math.min(subtotal,Number(promo.discount_value)); promoCode=promo.code;
    }
    const finalTotal=Math.max(0,subtotal+shipping-discountAmount);
    const orderNo=`SA-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const saved=await client.query(`INSERT INTO orders(order_no,customer_name,phone,wilaya_code,wilaya_name,commune_name,address,delivery_type,subtotal,shipping_cost,total,items,notes,promo_code,discount_amount)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15) RETURNING *`,
      [orderNo,customerName.trim().slice(0,120),cleanPhone,wilayaCode,location.rows[0].name_ar,communeName.trim(),String(address).slice(0,500),deliveryType,subtotal,shipping,finalTotal,JSON.stringify(itemSnapshots),String(notes).slice(0,500),promoCode,discountAmount]);
    await client.query('COMMIT');
    const telegramTask = notifyOrder(saved.rows[0]).catch(async e => {
      console.error('Telegram notification failure:', e.message);
      await logNotification(saved.rows[0].id, 'telegram-config', 'new_order', 'failed', e.message).catch(() => {});
    });
    if (process.env.VERCEL) waitUntil(telegramTask);
    else await telegramTask;
    json(res,{ok:true,orderNo,subtotal,shipping,total:subtotal+shipping},201);
  } catch(e) {
    await client.query('ROLLBACK').catch(()=>{});
    json(res,{error:e.status?e.message:'تعذر تسجيل الطلب الآن، حاول مجدداً'},e.status||500);
    if(!e.status) console.error('Order creation error:',e);
  } finally {client.release();}
});

app.post('/api/admin/login', async (req,res,next)=>{
  try {
    const email=String(req.body?.email||'').trim().toLowerCase(); const password=String(req.body?.password||'');
    const r=await pool.query('SELECT id,email,password_hash FROM admins WHERE email=$1',[email]);
    if(!r.rowCount || !(await bcrypt.compare(password,r.rows[0].password_hash))) return json(res,{error:'بيانات الدخول غير صحيحة'},401);
    const token=crypto.randomBytes(32).toString('base64url'); const csrf=crypto.randomBytes(24).toString('base64url');
    await pool.query('INSERT INTO admin_sessions(token_hash,admin_id,csrf_token,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL \'12 hours\')',[sha256(token),r.rows[0].id,csrf]);
    res.cookie(COOKIE,token,{httpOnly:true,secure:isProd,sameSite:'lax',path:'/',maxAge:12*60*60*1000});
    json(res,{ok:true,email:r.rows[0].email,csrfToken:csrf});
  } catch(e){next(e);}
});
app.post('/api/admin/logout',adminAuth,async(req,res,next)=>{
  try {await pool.query('DELETE FROM admin_sessions WHERE token_hash=$1',[sha256(req.cookies[COOKIE])]);res.clearCookie(COOKIE,{httpOnly:true,secure:isProd,sameSite:'lax',path:'/'});json(res,{ok:true});}catch(e){next(e);}
});
app.get('/api/admin/me',adminAuth,(req,res)=>json(res,{email:req.admin.email,csrfToken:req.admin.csrf_token}));

async function readCategoryCatalog() {
  const [saved, used] = await Promise.all([
    pool.query("SELECT value FROM store_settings WHERE key='product_categories'"),
    pool.query('SELECT category,COUNT(*)::int AS product_count FROM products GROUP BY category ORDER BY category')
  ]);
  const fallback = used.rows.map(row => row.category);
  const categories = normalizeCategoryCatalog(saved.rows[0]?.value, fallback);
  if (!saved.rowCount || categories.length !== (Array.isArray(saved.rows[0]?.value) ? saved.rows[0].value.length : 0)) {
    await pool.query("INSERT INTO store_settings(key,value,updated_at) VALUES('product_categories',$1::jsonb,NOW()) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=NOW()", [JSON.stringify(categories)]);
  }
  const counts = new Map(used.rows.map(row => [row.category, Number(row.product_count || 0)]));
  return categories.map(item => ({ ...item, productCount: counts.get(item.name) || 0 }));
}
async function saveCategoryCatalog(categories) {
  const normalized = normalizeCategoryCatalog(categories);
  await pool.query("INSERT INTO store_settings(key,value,updated_at) VALUES('product_categories',$1::jsonb,NOW()) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=NOW()", [JSON.stringify(normalized)]);
  return normalized;
}
app.get('/api/admin/categories', adminAuth, async (_req,res,next) => {
  try { json(res, await readCategoryCatalog()); } catch (e) { next(e); }
});
app.post('/api/admin/categories', adminAuth, async (req,res,next) => {
  try {
    const name = String(req.body?.name || '').trim().replace(/\s+/g,' ').slice(0,80);
    if (name.length < 2) return json(res,{error:'اكتب اسماً واضحاً للتصنيف (حرفان على الأقل).'},400);
    const categories = await readCategoryCatalog();
    const existing = categories.find(item => item.name.toLocaleLowerCase('ar') === name.toLocaleLowerCase('ar'));
    const next = existing
      ? categories.map(item => item.name === existing.name ? { ...item, active:true } : item)
      : [...categories, { name, active:true }];
    await saveCategoryCatalog(next);
    json(res, await readCategoryCatalog(), 201);
  } catch (e) { next(e); }
});
app.patch('/api/admin/categories', adminAuth, async (req,res,next) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (!name || typeof req.body?.active !== 'boolean') return json(res,{error:'بيانات التصنيف غير صحيحة.'},400);
    const categories = await readCategoryCatalog();
    const next = setCategoryActive(categories, name, req.body.active);
    if (!next) return json(res,{error:'التصنيف غير موجود.'},404);
    await saveCategoryCatalog(next);
    json(res, await readCategoryCatalog());
  } catch (e) { next(e); }
});
app.delete('/api/admin/categories', adminAuth, async (req,res,next) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (!name) return json(res,{error:'اسم التصنيف مطلوب.'},400);
    const usage = await pool.query('SELECT COUNT(*)::int AS count FROM products WHERE category=$1',[name]);
    const categories = await readCategoryCatalog();
    const next = removeUnusedCategory(categories, name, Number(usage.rows[0]?.count || 0));
    if (!next) return json(res,{error:Number(usage.rows[0]?.count || 0)>0?'هذا التصنيف مرتبط بمنتجات. استخدم زر الإخفاء بدلاً من حذفه.':'التصنيف غير موجود.'},409);
    await saveCategoryCatalog(next);
    json(res, await readCategoryCatalog());
  } catch (e) { next(e); }
});

app.get('/api/admin/products',adminAuth,async(_req,res,next)=>{try{const r=await pool.query('SELECT * FROM products ORDER BY created_at DESC');json(res,r.rows);}catch(e){next(e);}});
function normalizeProduct(body){
  const title=String(body.title||'').trim(); const price=Number(body.price);
  if(!title||title.length>180||!Number.isSafeInteger(price)||price<0) throw Object.assign(new Error('أدخل اسم المنتج وسعراً صحيحاً بالدينار'),{status:400});
  const compareRaw=body.compareAtPrice===''||body.compareAtPrice==null?null:Number(body.compareAtPrice);
  if(compareRaw!==null&&(!Number.isSafeInteger(compareRaw)||compareRaw<0)) throw Object.assign(new Error('السعر قبل التخفيض يجب أن يكون رقماً صحيحاً'),{status:400});
  const stockRaw=body.stock===''||body.stock==null?null:Number(body.stock);
  if(stockRaw!==null&&(!Number.isSafeInteger(stockRaw)||stockRaw<0)) throw Object.assign(new Error('المخزون يجب أن يكون عدداً صحيحاً غير سالب'),{status:400});
  const colors=Array.isArray(body.colors)?body.colors.map(c=>({name:String(c.name||'').trim().slice(0,40),hex:/^#[0-9a-f]{6}$/i.test(c.hex)?c.hex:'#777777'})).filter(c=>c.name).slice(0,30):[];
  const images=Array.isArray(body.images)?body.images.filter(x=>typeof x==='string'&&/^\/api\/media\/\d+$/.test(x)).slice(0,8):[];const translations=normalizeProductTranslations(body.translations);
  const optionGroups=normalizeOptionGroups(body.optionGroups);
  const offers=Array.isArray(body.offers)?body.offers.filter(o=>['quantity','buy_get','free_shipping'].includes(o.type)).slice(0,20).map(o=>{
    const int=(value,fallback,min=1)=>{const n=Number(value);return Number.isSafeInteger(n)&&n>=min?n:fallback;};
    const base={type:o.type,label:String(o.label||'').slice(0,100)};
    if(o.type==='quantity')return {...base,minQty:int(o.minQty,2),unitPrice:int(o.unitPrice,0,0)};
    if(o.type==='buy_get')return {...base,buyQty:int(o.buyQty,4),freeQty:int(o.freeQty,1)};
    return {...base,minQty:int(o.minQty,3)};
  }):[];
  return {title,description:String(body.description||'').slice(0,5000),translations,option_groups:optionGroups,category:String(body.category||'عام').trim().slice(0,80)||'عام',price,compare_at_price:compareRaw,stock:stockRaw,colors,images,offers,featured:Boolean(body.featured),active:body.active!==false};
}
app.post('/api/admin/products',adminAuth,async(req,res,next)=>{
  try{const p=normalizeProduct(req.body);const r=await pool.query(`INSERT INTO products(title,description,category,price,compare_at_price,stock,colors,images,offers,option_groups,translations,featured,active) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,$12,$13) RETURNING *`,[p.title,p.description,p.category,p.price,p.compare_at_price,p.stock,JSON.stringify(p.colors),JSON.stringify(p.images),JSON.stringify(p.offers),JSON.stringify(p.option_groups),JSON.stringify(p.translations),p.featured,p.active]);json(res,r.rows[0],201);}catch(e){json(res,{error:e.status?e.message:'تعذر حفظ المنتج'},e.status||500);if(!e.status)console.error(e);}
});
app.put('/api/admin/products/:id',adminAuth,async(req,res,next)=>{
  try{const p=normalizeProduct(req.body);const r=await pool.query(`UPDATE products SET title=$1,description=$2,category=$3,price=$4,compare_at_price=$5,stock=$6,colors=$7::jsonb,images=$8::jsonb,offers=$9::jsonb,option_groups=$10::jsonb,translations=$11::jsonb,featured=$12,active=$13,updated_at=NOW() WHERE id=$14 RETURNING *`,[p.title,p.description,p.category,p.price,p.compare_at_price,p.stock,JSON.stringify(p.colors),JSON.stringify(p.images),JSON.stringify(p.offers),JSON.stringify(p.option_groups),JSON.stringify(p.translations),p.featured,p.active,req.params.id]);if(!r.rowCount)return json(res,{error:'المنتج غير موجود'},404);json(res,r.rows[0]);}catch(e){json(res,{error:e.status?e.message:'تعذر تعديل المنتج'},e.status||500);if(!e.status)console.error(e);}
});
app.delete('/api/admin/products/:id',adminAuth,async(req,res,next)=>{try{const r=await pool.query('UPDATE products SET active=false,updated_at=NOW() WHERE id=$1 RETURNING id',[req.params.id]);if(!r.rowCount)return json(res,{error:'المنتج غير موجود'},404);json(res,{ok:true});}catch(e){next(e);}});
app.delete('/api/admin/products/:id/permanent', adminAuth, async (req,res,next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const product = await client.query('SELECT id,title,images FROM products WHERE id=$1 FOR UPDATE',[req.params.id]);
    if (!product.rowCount) { await client.query('ROLLBACK'); return json(res,{error:'المنتج غير موجود.'},404); }
    // Keep order item snapshots and reviews for historical records. Unpublish linked landing pages
    // before detaching the product so no public page points to a deleted product.
    const pages = await client.query("UPDATE landing_pages SET active=false,product_id=NULL,updated_at=NOW() WHERE product_id=$1 RETURNING id",[req.params.id]);
    const reviews = await client.query('DELETE FROM product_reviews WHERE product_id=$1 RETURNING id',[req.params.id]);
    await client.query('DELETE FROM products WHERE id=$1',[req.params.id]);
    let removedMedia = 0;
    const imageUrls = Array.isArray(product.rows[0].images) ? product.rows[0].images : [];
    for (const url of imageUrls) {
      const match = /^\/api\/media\/(\d+)$/.exec(String(url));
      if (!match) continue;
      const used = await client.query(`SELECT
        EXISTS(SELECT 1 FROM products p, jsonb_array_elements_text(COALESCE(p.images,'[]'::jsonb)) img WHERE img.value=$1) OR
        EXISTS(SELECT 1 FROM landing_pages l WHERE l.image_url=$1 OR COALESCE(l.design->'images','[]'::jsonb) ? $1) OR
        EXISTS(SELECT 1 FROM orders o, jsonb_array_elements(COALESCE(o.items,'[]'::jsonb)) item WHERE item->>'image'=$1) AS used`,[url]);
      if (!used.rows[0]?.used) { const deleted = await client.query('DELETE FROM media WHERE id=$1',[match[1]]); removedMedia += deleted.rowCount; }
    }
    await client.query('COMMIT');
    json(res,{ok:true,deletedProductId:Number(req.params.id),unpublishedLandingPages:pages.rowCount,deletedProductReviews:reviews.rowCount,removedUnusedMedia:removedMedia,historyPreserved:true});
  } catch (e) { await client.query('ROLLBACK').catch(()=>{}); next(e); }
  finally { client.release(); }
});
function validImageBytes(file){
  const b=file.buffer;
  if(file.mimetype==='image/jpeg')return b.length>=3&&b[0]===0xff&&b[1]===0xd8&&b[2]===0xff;
  if(file.mimetype==='image/png')return b.length>=8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if(file.mimetype==='image/gif')return b.length>=6&&['GIF87a','GIF89a'].includes(b.subarray(0,6).toString('ascii'));
  if(file.mimetype==='image/webp')return b.length>=12&&b.subarray(0,4).toString('ascii')==='RIFF'&&b.subarray(8,12).toString('ascii')==='WEBP';
  if(file.mimetype==='image/avif')return b.length>=12&&b.subarray(4,8).toString('ascii')==='ftyp'&&/^(avif|avis|mif1)$/.test(b.subarray(8,12).toString('ascii'));
  return false;
}
app.post('/api/admin/media',adminAuth,mediaUpload.array('images',8),async(req,res,next)=>{
  try{if(!req.files?.length)return json(res,{error:'اختر صورة واحدة على الأقل'},400);const invalid=req.files.find(file=>!validImageBytes(file));if(invalid)return json(res,{error:`محتوى الملف ${invalid.originalname} لا يبدو صورة صالحة.`},400);const saved=[];for(const file of req.files){const r=await pool.query('INSERT INTO media(mime_type,data) VALUES($1,$2) RETURNING id',[file.mimetype,file.buffer]);saved.push({url:`/api/media/${r.rows[0].id}`,mimeType:file.mimetype,size:file.size});}json(res,{images:saved},201);}catch(e){next(e);}
});
app.get('/api/media/:id',async(req,res,next)=>{try{const r=await pool.query('SELECT mime_type,data FROM media WHERE id=$1',[req.params.id]);if(!r.rowCount)return res.sendStatus(404);res.set('Content-Type',r.rows[0].mime_type);res.set('Cache-Control','public,max-age=31536000,immutable');res.send(r.rows[0].data);}catch(e){next(e);}});

app.get('/api/admin/orders',adminAuth,async(req,res,next)=>{try{const r=await pool.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 500');json(res,r.rows);}catch(e){next(e);}});
app.get('/api/admin/analytics',adminAuth,async(_req,res,next)=>{
  try {
    const totals=await pool.query(`SELECT COUNT(*) FILTER (WHERE created_at >= date_trunc('day', NOW() AT TIME ZONE 'Africa/Algiers') AT TIME ZONE 'Africa/Algiers')::int AS today_page_views,COUNT(DISTINCT visitor_id) FILTER (WHERE created_at >= date_trunc('day', NOW() AT TIME ZONE 'Africa/Algiers') AT TIME ZONE 'Africa/Algiers')::int AS today_sessions,COUNT(*) FILTER (WHERE created_at >= NOW()-INTERVAL '7 days')::int AS week_page_views,COUNT(*) FILTER (WHERE created_at >= NOW()-INTERVAL '30 days')::int AS month_page_views FROM store_analytics_events WHERE event_type='page_view'`);
    const sources=await pool.query("SELECT source,COUNT(*)::int AS views FROM store_analytics_events WHERE event_type='page_view' AND created_at>=NOW()-INTERVAL '30 days' GROUP BY source ORDER BY views DESC LIMIT 8");
    json(res,{...(totals.rows[0]||{}),sources:sources.rows});
  } catch(e){next(e);}
});
app.get('/api/admin/dashboard-stats', adminAuth, async (_req,res,next) => {
  try {
    const r = await pool.query(`WITH bounds AS (
      SELECT
        (date_trunc('day', NOW() AT TIME ZONE 'Africa/Algiers') AT TIME ZONE 'Africa/Algiers') AS day_start,
        (date_trunc('week', NOW() AT TIME ZONE 'Africa/Algiers') AT TIME ZONE 'Africa/Algiers') AS week_start,
        (date_trunc('month', NOW() AT TIME ZONE 'Africa/Algiers') AT TIME ZONE 'Africa/Algiers') AS month_start,
        (date_trunc('year', NOW() AT TIME ZONE 'Africa/Algiers') AT TIME ZONE 'Africa/Algiers') AS year_start
    )
    SELECT
      COUNT(*)::int AS total_count,
      COUNT(*) FILTER (WHERE o.status='new')::int AS new_count,
      COUNT(*) FILTER (WHERE o.created_at >= b.day_start)::int AS today_count,
      COUNT(*) FILTER (WHERE o.created_at >= b.week_start)::int AS week_count,
      COUNT(*) FILTER (WHERE o.created_at >= b.month_start)::int AS month_count,
      COUNT(*) FILTER (WHERE o.created_at >= b.year_start)::int AS year_count,
      COALESCE(SUM(o.total) FILTER (WHERE o.created_at >= b.day_start),0)::bigint AS today_total,
      COALESCE(SUM(o.total) FILTER (WHERE o.created_at >= b.week_start),0)::bigint AS week_total,
      COALESCE(SUM(o.total) FILTER (WHERE o.created_at >= b.month_start),0)::bigint AS month_total,
      COALESCE(SUM(o.total) FILTER (WHERE o.created_at >= b.year_start),0)::bigint AS year_total
    FROM orders o CROSS JOIN bounds b`);
    json(res, r.rows[0] || {});
  } catch (e) { next(e); }
});
app.delete('/api/admin/orders/:id', adminAuth, async (req,res,next) => {
  try {
    if (!/^\d+$/.test(String(req.params.id))) return json(res,{error:'رقم الطلب غير صالح.'},400);
    const r = await pool.query('DELETE FROM orders WHERE id=$1 RETURNING id',[req.params.id]);
    if (!r.rowCount) return json(res,{error:'الطلب غير موجود.'},404);
    json(res,{ok:true,deleted:1});
  } catch (e) { next(e); }
});
app.delete('/api/admin/orders', adminAuth, async (req,res,next) => {
  try {
    const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(Number).filter(id => Number.isSafeInteger(id) && id > 0))];
    if (!ids.length || ids.length > 500) return json(res,{error:'حدد من طلب واحد إلى 500 طلب لحذفها.'},400);
    const r = await pool.query('DELETE FROM orders WHERE id=ANY($1::bigint[]) RETURNING id',[ids]);
    json(res,{ok:true,deleted:r.rowCount});
  } catch (e) { next(e); }
});
app.get('/api/admin/reviews', adminAuth, async (_req, res, next) => {
  try {
    const r = await pool.query(`SELECT r.id,r.product_id,r.customer_name,r.rating,r.comment,r.approved,r.created_at,p.title AS product_title
      FROM product_reviews r LEFT JOIN products p ON p.id=r.product_id ORDER BY r.approved ASC,r.created_at DESC LIMIT 500`);
    json(res, r.rows);
  } catch (e) { next(e); }
});
app.patch('/api/admin/reviews/:id', adminAuth, async (req, res, next) => {
  try {
    if (typeof req.body?.approved !== 'boolean') return json(res, { error: 'حالة المراجعة غير صحيحة' }, 400);
    const r = await pool.query('UPDATE product_reviews SET approved=$1,moderated_at=NOW() WHERE id=$2 RETURNING id,approved', [req.body.approved, req.params.id]);
    if (!r.rowCount) return json(res, { error: 'التقييم غير موجود' }, 404);
    json(res, { ok: true, ...r.rows[0] });
  } catch (e) { next(e); }
});
app.delete('/api/admin/reviews/:id', adminAuth, async (req, res, next) => {
  try {
    const r = await pool.query('DELETE FROM product_reviews WHERE id=$1 RETURNING id', [req.params.id]);
    if (!r.rowCount) return json(res, { error: 'التقييم غير موجود' }, 404);
    json(res, { ok: true });
  } catch (e) { next(e); }
});

app.patch('/api/admin/orders/:id/status',adminAuth,async(req,res,next)=>{try{const status=String(req.body?.status||'');if(!statuses.has(status))return json(res,{error:'حالة الطلب غير صالحة'},400);const r=await pool.query('UPDATE orders SET status=$1,updated_at=NOW() WHERE id=$2 RETURNING *',[status,req.params.id]);if(!r.rowCount)return json(res,{error:'الطلب غير موجود'},404);json(res,r.rows[0]);}catch(e){next(e);}});

app.get('/api/admin/delivery',adminAuth,async(_req,res,next)=>{try{const w=await pool.query('SELECT code,name_ar FROM wilayas ORDER BY sort_order');const rates=await pool.query('SELECT wilaya_code,commune_name,home_price,office_price FROM delivery_rates');json(res,{wilayas:w.rows,rates:rates.rows});}catch(e){next(e);}});
app.put('/api/admin/delivery',adminAuth,async(req,res,next)=>{try{
  const code=String(req.body?.wilayaCode||'');const commune=String(req.body?.communeName||'').trim();const home=req.body?.homePrice===''||req.body?.homePrice==null?null:Number(req.body.homePrice);const office=req.body?.officePrice===''||req.body?.officePrice==null?null:Number(req.body.officePrice);
  if(!/^\d{2}$/.test(code)||[home,office].some(v=>v!==null&&(!Number.isInteger(v)||v<0||v>100000)))return json(res,{error:'تحقق من رمز الولاية وأسعار التوصيل'},400);
  if(commune){const c=await pool.query('SELECT 1 FROM communes WHERE wilaya_code=$1 AND name_ar=$2',[code,commune]);if(!c.rowCount)return json(res,{error:'البلدية غير تابعة لهذه الولاية'},400);}
  const r=await pool.query(`INSERT INTO delivery_rates(wilaya_code,commune_name,home_price,office_price) VALUES($1,$2,$3,$4) ON CONFLICT(wilaya_code,commune_name) DO UPDATE SET home_price=EXCLUDED.home_price,office_price=EXCLUDED.office_price,updated_at=NOW() RETURNING *`,[code,commune,home,office]);json(res,r.rows[0]);
}catch(e){next(e);}});
app.delete('/api/admin/delivery',adminAuth,async(req,res,next)=>{try{await pool.query('DELETE FROM delivery_rates WHERE wilaya_code=$1 AND commune_name=$2',[req.body.wilayaCode,req.body.communeName||'']);json(res,{ok:true});}catch(e){next(e);}});
app.get('/api/admin/communes',adminAuth,async(req,res,next)=>{try{const r=await pool.query('SELECT name_ar FROM communes WHERE wilaya_code=$1 ORDER BY name_ar',[req.query.wilaya]);json(res,r.rows.map(x=>x.name_ar));}catch(e){next(e);}});

app.get('/api/admin/telegram',adminAuth,async(_req,res,next)=>{
  try{
    const c=await getTelegramConfig();
    const configured=Boolean(c.bot_token_enc);
    const tokenReadable=Boolean(c.token);
    const encryptionKeyReady=telegramEncryptionKeyReady();
    const tokenState=describeTelegramTokenState({tokenSaved:configured,tokenReadable,encryptionKeyReady});
    json(res,{
      configured,tokenReadable,tokenNeedsReentry:tokenState.needsReentry,tokenState:tokenState.state,tokenStateMessage:tokenState.message,
      tokenMasked:tokenReadable?'•••••••• (مقروء بالمفتاح الحالي)':configured?'محفوظ لكن تعذر فك تشفيره':'غير محفوظ',
      tokenError:c.tokenError||'',groupChatId:c.group_chat_id||'',enabled:Boolean(c.notifications_enabled),
      encryptionKeyReady,webhookSecretConfigured:Boolean(process.env.TELEGRAM_WEBHOOK_SECRET),
      publicBaseUrlConfigured:/^https:\/\//i.test(String(process.env.PUBLIC_BASE_URL||''))
    });
  }catch(e){next(e);}
});
app.put('/api/admin/telegram',adminAuth,async(req,res)=>{
  const input=validateTelegramConfigInput(req.body||{});
  if(!input.ok)return json(res,{error:input.error,code:'TELEGRAM_INPUT_INVALID'},400);
  const {token,group}=input;
  try{
    const prior=await pool.query('SELECT bot_token_enc FROM telegram_config WHERE id=1');
    let encrypted=prior.rows[0]?.bot_token_enc||null;
    if(token){
      try { encrypted=encryptSecret(token); }
      catch(error){
        if(String(error.message).includes('APP_ENCRYPTION_KEY'))return json(res,{error:'مفتاح APP_ENCRYPTION_KEY غير مضبوط أو غير صالح في ملف .env. انسخ ملف .env الأصلي كاملاً ولا تنشئ مفتاحاً جديداً إذا كان لديك توكن مشفر سابقاً.',code:'ENCRYPTION_KEY_INVALID'},500);
        throw error;
      }
    }
    if(!encrypted)return json(res,{error:'لا يوجد Bot Token محفوظ. أدخل التوكن كاملاً من BotFather ثم اضغط حفظ.',code:'BOT_TOKEN_REQUIRED'},400);
    await pool.query(`INSERT INTO telegram_config(id,bot_token_enc,group_chat_id,notifications_enabled,updated_at)
      VALUES(1,$1,$2,$3,NOW())
      ON CONFLICT(id) DO UPDATE SET bot_token_enc=EXCLUDED.bot_token_enc,group_chat_id=EXCLUDED.group_chat_id,notifications_enabled=EXCLUDED.notifications_enabled,updated_at=NOW()`,
      [encrypted,group,req.body?.enabled!==false]);
    void startLocalTelegramPolling();
    return json(res,{ok:true,tokenReplaced:Boolean(token),message:token?'تم حفظ التوكن الجديد مشفراً بالمفتاح الحالي.':'تم حفظ إعدادات Telegram دون تغيير التوكن.'});
  }catch(e){
    console.error('Telegram configuration save failed:',{code:e.code||'UNKNOWN',message:e.message});
    const mapped=telegramConfigDatabaseError(e.code);
    return json(res,{error:mapped.message,code:e.code||'TELEGRAM_SAVE_FAILED'},mapped.status);
  }
});
app.post('/api/admin/telegram/test-connection',adminAuth,async(_req,res,next)=>{try{const me=await telegramCall('getMe');json(res,{ok:true,botName:me.username,firstName:me.first_name});}catch(e){json(res,{ok:false,error:e.message},400);}});
app.post('/api/admin/telegram/diagnose',adminAuth,async(_req,res)=>{
  const checks=[];
  const add=(label,ok,detail)=>checks.push({label,ok:Boolean(ok),detail:String(detail||'')});
  const keyReady=telegramEncryptionKeyReady();
  add('مفتاح التشفير في هذه البيئة',keyReady,keyReady?'المفتاح مضبوط ويعمل. لم يتم عرض قيمته.':'APP_ENCRYPTION_KEY مفقود أو غير صالح في بيئة الخادم.');
  let config;
  try{config=await getTelegramConfig();}
  catch(error){add('قراءة إعدادات Telegram',false,error.message);return json(res,{ok:false,checks,nextStep:'تحقق من اتصال قاعدة البيانات ثم أعد التشخيص.'});}
  add('وجود Bot Token محفوظ',Boolean(config.bot_token_enc),config.bot_token_enc?'يوجد توكن مشفر في قاعدة البيانات.':'لم يتم حفظ Bot Token.');
  add('فك تشفير Bot Token',Boolean(config.token),config.token?'يمكن للخادم قراءة التوكن بالمفتاح الحالي.':config.tokenError||'أدخل Bot Token في لوحة الإدارة.');
  if(!config.token){
    return json(res,{ok:false,checks,nextStep:config.bot_token_enc?'أعد إدخال Bot Token الصحيح من BotFather في حقل Telegram داخل لوحة الإدارة ثم اضغط حفظ. لا تغيّر APP_ENCRYPTION_KEY ولا ترسل التوكن لأحد.':'أدخل Bot Token وChat ID في لوحة الإدارة ثم احفظ.'});
  }
  let me=null;
  try{me=await telegramApiRequest(config.token,'getMe');add('اتصال Telegram Bot API',true,`البوت @${me.username||me.first_name||'متصل'} استجاب بنجاح.`);}
  catch(error){add('اتصال Telegram Bot API',false,error.message);return json(res,{ok:false,checks,nextStep:'تحقق من صحة التوكن أو حالة البوت واتصال الشبكة، ثم أعد الاختبار.'});}
  const groupId=String(config.group_chat_id||'');
  add('معرّف مجموعة Telegram',Boolean(groupId),groupId?'تم العثور على Chat ID محفوظ.':'أدخل Chat ID الرقمي للمجموعة في إعدادات Telegram.');
  if(groupId){
    try{
      const chat=await telegramApiRequest(config.token,'getChat',{chat_id:groupId});
      add('الوصول إلى مجموعة المتجر',true,`المجموعة ${chat.title||chat.id} متاحة للبوت (${chat.type||'chat'}).`);
      try{
        const botMember=await telegramApiRequest(config.token,'getChatMember',{chat_id:groupId,user_id:me.id});
        const botAdmin=['creator','administrator'].includes(botMember.status);
        add('صلاحية البوت داخل المجموعة',botAdmin,botAdmin?'البوت مشرف في المجموعة.':'البوت ليس مشرفاً؛ أضفه مشرفاً للمجموعة حتى يستطيع التحقق من صلاحيات مديري الطلبات.');
      }catch(error){add('صلاحية البوت داخل المجموعة',false,error.message);}
    }catch(error){add('الوصول إلى مجموعة المتجر',false,error.message);}
  }
  try{
    const info=await telegramApiRequest(config.token,'getWebhookInfo');
    const expected=String(process.env.PUBLIC_BASE_URL||'').replace(/\/$/,'')+'/api/telegram/webhook';
    const hasUrl=Boolean(info.url);
    const matching=Boolean(expected.startsWith('https://')&&info.url===expected);
    add('Webhook نشط',hasUrl,hasUrl?`عنوان الاستقبال الحالي: ${info.url}`:'لا يوجد Webhook نشط للبوت.');
    if(hasUrl&&process.env.PUBLIC_BASE_URL)add('Webhook يطابق رابط المتجر',matching,matching?'Webhook يشير إلى رابط المتجر المحدد.':`الرابط المسجل لا يطابق PUBLIC_BASE_URL الحالي (${expected}).`);
    add('سر Webhook في بيئة الاستضافة',Boolean(process.env.TELEGRAM_WEBHOOK_SECRET),process.env.TELEGRAM_WEBHOOK_SECRET?'السر مضبوط دون عرضه.':'TELEGRAM_WEBHOOK_SECRET غير مضبوط في بيئة الاستضافة.');
    if(info.last_error_message)add('آخر خطأ استقبال من Telegram',false,info.last_error_message);
    else add('آخر حالة استقبال من Telegram',true,`لا يوجد خطأ حديث مسجل. التحديثات المعلقة: ${Number(info.pending_update_count||0)}.`);
  }catch(error){add('فحص Webhook',false,error.message);}
  const ok=checks.every(check=>check.ok);
  const nextStep=ok?'الربط الأساسي سليم. اضغط «إرسال رسالة اختبارية» ثم أنشئ طلباً تجريبياً صغيراً وتحقق من ظهور أزراره.':'راجع أول خطوة تحمل علامة ✕، أصلحها، ثم أعد التشخيص. لا تغيّر مفاتيح التشفير ولا تحذف Webhook يدوياً.';
  json(res,{ok,checks,nextStep});
});
app.post('/api/admin/telegram/test-message',adminAuth,async(_req,res,next)=>{try{const c=await getTelegramConfig();if(!c.bot_token_enc)throw new Error('احفظ Bot Token من إعدادات Telegram أولاً.');if(!c.group_chat_id)throw new Error('احفظ Group Chat ID الرقمي للمجموعة أولاً.');if(!c.token)throw new Error('تعذر قراءة Bot Token؛ تحقق من APP_ENCRYPTION_KEY ولا تغيّره بعد حفظ التوكن.');const me=await telegramCall('getMe');const sent=[];try{await telegramCall('sendMessage',{chat_id:c.group_chat_id,text:`✅ رسالة اختبار من ${me.first_name}\nربط مجموعة SACI ACCESSOIRES مع Telegram يعمل.`});sent.push({id:c.group_chat_id,ok:true});}catch(e){sent.push({id:c.group_chat_id,ok:false,error:e.message});}json(res,{ok:sent.some(x=>x.ok),sent});}catch(e){json(res,{ok:false,error:e.message},400);}});
app.post('/api/admin/telegram/webhook',adminAuth,async(req,res,next)=>{try{const base=String(process.env.PUBLIC_BASE_URL||'');if(!base.startsWith('https://'))return json(res,{error:'يجب نشر الموقع على HTTPS أولاً؛ لا يمكن تفعيل Webhook على localhost'},400);if(!process.env.TELEGRAM_WEBHOOK_SECRET)return json(res,{error:'TELEGRAM_WEBHOOK_SECRET غير مضبوط'},400);const c=await getTelegramConfig();const url=`${base.replace(/\/$/,'')}/api/telegram/webhook`;await telegramCall('setWebhook',{url,secret_token:process.env.TELEGRAM_WEBHOOK_SECRET,allowed_updates:['callback_query']});process.env.TELEGRAM_UPDATE_MODE='webhook';json(res,{ok:true,url});}catch(e){json(res,{error:e.message},400);}});
app.post('/api/admin/telegram/local-polling',adminAuth,async(_req,res)=>{try{const c=await getTelegramConfig();if(!c.token)return json(res,{error:'احفظ Bot Token أولاً.'},400);await telegramCall('deleteWebhook',{drop_pending_updates:false});process.env.TELEGRAM_UPDATE_MODE='polling';telegramPollingStop=false;void startLocalTelegramPolling();json(res,{ok:true,message:'تم تحويل البوت إلى الاستقبال المحلي. سيتم تحديث الطلبات من Telegram إلى قاعدة البيانات.'});}catch(e){json(res,{error:e.message},400);}});
app.get('/api/admin/telegram/logs',adminAuth,async(_req,res,next)=>{try{const r=await pool.query('SELECT id,order_id,recipient,event,status,details,created_at FROM notification_logs ORDER BY created_at DESC LIMIT 100');json(res,r.rows);}catch(e){next(e);}});

app.post('/api/telegram/webhook',async(req,res)=>{
  if(!process.env.TELEGRAM_WEBHOOK_SECRET || req.headers['x-telegram-bot-api-secret-token']!==process.env.TELEGRAM_WEBHOOK_SECRET)return res.sendStatus(401);
  const q=req.body?.callback_query;
  if(!q)return res.sendStatus(200);
  try {
    await processTelegramCallbackQuery(q);
    return res.sendStatus(200);
  } catch(error) {
    // A 5xx response makes Telegram retry transient database failures instead of losing the action.
    console.error('Telegram webhook processing failed:',error.message);
    return res.sendStatus(500);
  }
});


// Promotion codes: validated and calculated on the server, never trusted from the browser.
app.get('/api/admin/promos',adminAuth,async(_req,res,next)=>{try{const r=await pool.query('SELECT * FROM promo_codes ORDER BY created_at DESC');json(res,r.rows);}catch(e){next(e);}});
app.post('/api/admin/promos',adminAuth,async(req,res,next)=>{try{const b=req.body||{},code=String(b.code||'').trim().toUpperCase(),type=b.discountType==='fixed'?'fixed':'percent',value=Number(b.discountValue),minimum=Number(b.minimumSubtotal||0);if(!/^[A-Z0-9_-]{3,32}$/.test(code)||!Number.isSafeInteger(value)||value<1||value>(type==='percent'?100:10000000)||!Number.isSafeInteger(minimum)||minimum<0)return json(res,{error:'تحقق من الرمز ونوع وقيمة التخفيض والحد الأدنى'},400);const r=await pool.query(`INSERT INTO promo_codes(code,description,discount_type,discount_value,minimum_subtotal,active,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,[code,String(b.description||'').slice(0,200),type,value,minimum,b.active!==false,b.expiresAt||null]);json(res,r.rows[0],201);}catch(e){if(e.code==='23505')return json(res,{error:'رمز الخصم موجود مسبقاً'},409);next(e);}});
app.put('/api/admin/promos/:id',adminAuth,async(req,res,next)=>{try{const b=req.body||{},code=String(b.code||'').trim().toUpperCase(),type=b.discountType==='fixed'?'fixed':'percent',value=Number(b.discountValue),minimum=Number(b.minimumSubtotal||0);if(!/^[A-Z0-9_-]{3,32}$/.test(code)||!Number.isSafeInteger(value)||value<1||value>(type==='percent'?100:10000000)||!Number.isSafeInteger(minimum)||minimum<0)return json(res,{error:'بيانات الرمز غير صالحة'},400);const r=await pool.query('UPDATE promo_codes SET code=$1,description=$2,discount_type=$3,discount_value=$4,minimum_subtotal=$5,active=$6,expires_at=$7,updated_at=NOW() WHERE id=$8 RETURNING *',[code,String(b.description||'').slice(0,200),type,value,minimum,b.active!==false,b.expiresAt||null,req.params.id]);if(!r.rowCount)return json(res,{error:'الرمز غير موجود'},404);json(res,r.rows[0]);}catch(e){if(e.code==='23505')return json(res,{error:'رمز الخصم موجود مسبقاً'},409);next(e);}});
app.delete('/api/admin/promos/:id',adminAuth,async(req,res,next)=>{try{const r=await pool.query('DELETE FROM promo_codes WHERE id=$1 RETURNING id',[req.params.id]);if(!r.rowCount)return json(res,{error:'الرمز غير موجود'},404);json(res,{ok:true});}catch(e){next(e);}});
app.post('/api/promo/validate',async(req,res,next)=>{try{const code=String(req.body?.code||'').trim().toUpperCase(),subtotal=Number(req.body?.subtotal);if(!code||!Number.isSafeInteger(subtotal)||subtotal<0)return json(res,{error:'أدخل رمزاً ومجموعاً صحيحاً'},400);const r=await pool.query("SELECT * FROM promo_codes WHERE code=$1 AND active=TRUE AND (starts_at IS NULL OR starts_at<=NOW()) AND (expires_at IS NULL OR expires_at>=NOW())",[code]);if(!r.rowCount)return json(res,{error:'رمز الخصم غير صالح أو منتهي الصلاحية'},404);const p=r.rows[0];if(subtotal<Number(p.minimum_subtotal))return json(res,{error:`الحد الأدنى ${money(p.minimum_subtotal)}`},400);const discount=p.discount_type==='percent'?Math.floor(subtotal*Math.min(100,Number(p.discount_value))/100):Math.min(subtotal,Number(p.discount_value));json(res,{ok:true,code:p.code,discount,description:p.description});}catch(e){next(e);}});
// Landing pages: legacy CRUD remains available, while the guided builder stores a design
// object and derives the slug, imagery, options, colors and offers from the linked product.
app.get('/api/admin/landings',adminAuth,async(_req,res,next)=>{try{const r=await pool.query('SELECT l.*,p.title AS product_title FROM landing_pages l LEFT JOIN products p ON p.id=l.product_id ORDER BY l.updated_at DESC');json(res,r.rows);}catch(e){next(e);}});

function cleanLandingDesign(body={}) {
  const source=body.design&&typeof body.design==='object'?body.design:body;
  const template=['premium','editorial','minimal'].includes(String(source.template))?String(source.template):'premium';
  const accent=/^#[0-9a-f]{6}$/i.test(String(source.accent||''))?String(source.accent):'#c9a44c';
  const images=normalizeLandingImages(source.images);
  return {template,accent,images};
}

async function buildLandingRecord(body, existingId=null) {
  const b=body||{}, productId=Number(b.productId);
  if(!Number.isSafeInteger(productId)||productId<=0)throw Object.assign(new Error('اختر منتجاً من قائمة المنتجات أولاً.'),{status:400});
  const productResult=await pool.query('SELECT id,title,description,images FROM products WHERE id=$1 AND active=true',[productId]);
  if(!productResult.rowCount)throw Object.assign(new Error('المنتج المحدد غير متاح أو تم إخفاؤه.'),{status:404});
  const product=productResult.rows[0];
  const title=String(b.title||product.title).trim().slice(0,180);
  if(!title)throw Object.assign(new Error('اسم صفحة الهبوط غير صالح.'),{status:400});
  const headline=String(b.headline||title).trim().slice(0,240);
  const description=String(b.description||product.description||'اكتشف المنتج واطلبه مباشرة من SACI ACCESSOIRES.').trim().slice(0,3000);
  const highlights=Array.isArray(b.highlights)?b.highlights.map(x=>String(x).trim().slice(0,160)).filter(Boolean).slice(0,12):[];
  const design=cleanLandingDesign(b);
  const validProductImages=Array.isArray(product.images)?product.images:[];
  const requestedMediaIds=[...new Set(design.images.filter(x=>/^\/api\/media\/\d+$/.test(x)).map(x=>Number(x.split('/').pop())))];
  let validExtraImages=[];
  if(requestedMediaIds.length){
    const mediaRows=await pool.query('SELECT id FROM media WHERE id = ANY($1::bigint[])',[requestedMediaIds]);
    const validIds=new Set(mediaRows.rows.map(row=>String(row.id)));
    validExtraImages=requestedMediaIds.filter(id=>validIds.has(String(id))).map(id=>`/api/media/${id}`);
  }
  const allowedLandingImages=new Set([...validProductImages,...validExtraImages]);
  design.images=design.images.filter(x=>allowedLandingImages.has(x)).slice(0,16);
  if(!design.images.length)design.images=validProductImages.slice(0,8);
  const ctaText=String(b.ctaText||'اطلب الآن').trim().slice(0,80)||'اطلب الآن';
  let slug=String(b.slug||'').trim().toLowerCase();
  if(!slug&&existingId){const old=await pool.query('SELECT slug FROM landing_pages WHERE id=$1',[existingId]);slug=old.rows[0]?.slug||'';}
  if(!slug){
    const base=landingSlug(title,productId);
    slug=base;
    let suffix=2;
    while(true){const conflict=await pool.query('SELECT id FROM landing_pages WHERE slug=$1 AND ($2::bigint IS NULL OR id<>$2)',[slug,existingId]);if(!conflict.rowCount)break;slug=`${base}-${suffix++}`;}
  }
  if(!/^[a-z0-9-]{3,80}$/.test(slug))throw Object.assign(new Error('رابط الصفحة التلقائي غير صالح. عدّل عنوان المنتج أو جرّب مرة أخرى.'),{status:400});
  return {slug,title,headline,description,highlights,productId,ctaText,design,active:b.active===true};
}

app.post('/api/admin/landing-builder',adminAuth,async(req,res,next)=>{try{
  const l=await buildLandingRecord(req.body);
  const r=await pool.query(`INSERT INTO landing_pages(slug,title,headline,description,image_url,highlights,product_id,cta_text,active,design)
    VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10::jsonb) RETURNING *`,
    [l.slug,l.title,l.headline,l.description,l.design.images[0]||'',JSON.stringify(l.highlights),l.productId,l.ctaText,l.active,JSON.stringify(l.design)]);
  json(res,r.rows[0],201);
}catch(e){if(e.code==='23505')return json(res,{error:'تعذر إنشاء رابط تلقائي فريد؛ أعد المحاولة.'},409);if(e.status)return json(res,{error:e.message},e.status);next(e);}});

app.put('/api/admin/landing-builder/:id',adminAuth,async(req,res,next)=>{try{
  const l=await buildLandingRecord(req.body,req.params.id);
  const r=await pool.query(`UPDATE landing_pages SET slug=$1,title=$2,headline=$3,description=$4,image_url=$5,highlights=$6::jsonb,product_id=$7,cta_text=$8,active=$9,design=$10::jsonb,updated_at=NOW() WHERE id=$11 RETURNING *`,
    [l.slug,l.title,l.headline,l.description,l.design.images[0]||'',JSON.stringify(l.highlights),l.productId,l.ctaText,l.active,JSON.stringify(l.design),req.params.id]);
  if(!r.rowCount)return json(res,{error:'صفحة الهبوط غير موجودة.'},404);
  json(res,r.rows[0]);
}catch(e){if(e.code==='23505')return json(res,{error:'رابط الصفحة مستخدم بالفعل.'},409);if(e.status)return json(res,{error:e.message},e.status);next(e);}});

app.get('/admin/landing-preview/:id',adminAuth,async(req,res,next)=>{try{
  const r=await pool.query(`SELECT l.*,p.id AS linked_product_id,p.title AS p_title,p.description AS p_description,p.price AS p_price,p.compare_at_price AS p_compare_at_price,p.category AS p_category,p.images AS p_images,p.colors AS p_colors,p.offers AS p_offers,p.option_groups AS p_option_groups
    FROM landing_pages l LEFT JOIN products p ON p.id=l.product_id WHERE l.id=$1`,[req.params.id]);
  if(!r.rowCount)return res.sendStatus(404);
  const row=r.rows[0],product=row.linked_product_id?{id:row.linked_product_id,title:row.p_title,description:row.p_description,price:row.p_price,compare_at_price:row.p_compare_at_price,category:row.p_category,images:row.p_images,colors:row.p_colors,offers:row.p_offers,option_groups:row.p_option_groups}:null;
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; style-src-attr 'unsafe-inline'; script-src 'self'; base-uri 'self'; frame-ancestors 'none'");
  return res.type('html').send(renderLandingPageHtml(row,product,{baseUrl:siteBase(),preview:!row.active}));
}catch(e){next(e);}});

// Legacy endpoints remain for older landing links and external integrations.
app.post('/api/admin/landings',adminAuth,async(req,res,next)=>{try{const b=req.body||{},slug=String(b.slug||'').trim().toLowerCase();if(!/^[a-z0-9-]{3,80}$/.test(slug)||!String(b.title||'').trim())return json(res,{error:'أدخل عنواناً ورابطاً إنجليزياً صالحاً (حروف وأرقام وشرطة)'},400);const highlights=Array.isArray(b.highlights)?b.highlights.map(x=>String(x).slice(0,160)).slice(0,12):[];const r=await pool.query('INSERT INTO landing_pages(slug,title,headline,description,image_url,highlights,product_id,cta_text,active) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9) RETURNING *',[slug,String(b.title).slice(0,180),String(b.headline||'').slice(0,240),String(b.description||'').slice(0,3000),String(b.imageUrl||'').slice(0,500),JSON.stringify(highlights),b.productId||null,String(b.ctaText||'اطلب الآن').slice(0,80),b.active===true]);json(res,r.rows[0],201);}catch(e){if(e.code==='23505')return json(res,{error:'الرابط مستخدم مسبقاً'},409);next(e);}});
app.put('/api/admin/landings/:id',adminAuth,async(req,res,next)=>{try{const b=req.body||{},slug=String(b.slug||'').trim().toLowerCase();if(!/^[a-z0-9-]{3,80}$/.test(slug)||!String(b.title||'').trim())return json(res,{error:'بيانات صفحة الهبوط غير صالحة'},400);const highlights=Array.isArray(b.highlights)?b.highlights.map(x=>String(x).slice(0,160)).slice(0,12):[];const r=await pool.query('UPDATE landing_pages SET slug=$1,title=$2,headline=$3,description=$4,image_url=$5,highlights=$6::jsonb,product_id=$7,cta_text=$8,active=$9,updated_at=NOW() WHERE id=$10 RETURNING *',[slug,String(b.title).slice(0,180),String(b.headline||'').slice(0,240),String(b.description||'').slice(0,3000),String(b.imageUrl||'').slice(0,500),JSON.stringify(highlights),b.productId||null,String(b.ctaText||'اطلب الآن').slice(0,80),b.active===true,req.params.id]);if(!r.rowCount)return json(res,{error:'الصفحة غير موجودة'},404);json(res,r.rows[0]);}catch(e){if(e.code==='23505')return json(res,{error:'الرابط مستخدم مسبقاً'},409);next(e);}});
app.delete('/api/admin/landings/:id',adminAuth,async(req,res,next)=>{try{const r=await pool.query('DELETE FROM landing_pages WHERE id=$1 RETURNING id',[req.params.id]);if(!r.rowCount)return json(res,{error:'الصفحة غير موجودة'},404);json(res,{ok:true});}catch(e){next(e);}});
app.get('/api/landing/:slug',async(req,res,next)=>{try{const r=await pool.query('SELECT l.*,p.title AS product_title FROM landing_pages l LEFT JOIN products p ON p.id=l.product_id AND p.active=TRUE WHERE l.slug=$1 AND l.active=TRUE',[req.params.slug]);if(!r.rowCount)return json(res,{error:'الصفحة غير موجودة'},404);json(res,r.rows[0]);}catch(e){next(e);}});
app.get('/landing/:slug',async(req,res,next)=>{try{
  const r=await pool.query(`SELECT l.*,p.id AS linked_product_id,p.title AS p_title,p.description AS p_description,p.price AS p_price,p.compare_at_price AS p_compare_at_price,p.category AS p_category,p.images AS p_images,p.colors AS p_colors,p.offers AS p_offers,p.option_groups AS p_option_groups
    FROM landing_pages l LEFT JOIN products p ON p.id=l.product_id AND p.active=TRUE WHERE l.slug=$1 AND l.active=TRUE`,[req.params.slug]);
  if(!r.rowCount)return res.sendStatus(404);
  const row=r.rows[0],product=row.linked_product_id?{id:row.linked_product_id,title:row.p_title,description:row.p_description,price:row.p_price,compare_at_price:row.p_compare_at_price,category:row.p_category,images:row.p_images,colors:row.p_colors,offers:row.p_offers,option_groups:row.p_option_groups}:null;
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; style-src-attr 'unsafe-inline'; script-src 'self'; base-uri 'self'; frame-ancestors 'none'");
  return res.type('html').send(renderLandingPageHtml(row,product,{baseUrl:siteBase()}));
}catch(e){next(e);}});

app.get('/api/admin/settings',adminAuth,async(_req,res,next)=>{try{const r=await pool.query('SELECT key,value FROM store_settings');json(res,Object.fromEntries(r.rows.map(x=>[x.key,x.value])));}catch(e){next(e);}});
app.put('/api/admin/settings',adminAuth,async(req,res,next)=>{try{
  const keys=['hero_title','hero_subtitle','announcement_messages','hero_slides','store_name','store_description','store_logo','logo_shape', ...SOCIAL_PLATFORMS.map(x=>`social_${x}`)];
  for(const key of keys){
    if(!Object.hasOwn(req.body||{},key)) continue;
    let val=req.body[key];
    if(key==='announcement_messages'&&(!Array.isArray(val)||val.length>8))return json(res,{error:'رسائل الشريط لا تتجاوز 8 رسائل'},400);
    if(key==='hero_slides'&&(!Array.isArray(val)||val.length>8))return json(res,{error:'شرائح الواجهة لا تتجاوز 8'},400);
    if(key==='store_logo'&&val&&!/^\/api\/media\/\d+$/.test(String(val)))return json(res,{error:'رابط الشعار غير صالح'},400);
    if(key==='logo_shape'&&!['circle','original'].includes(String(val)))return json(res,{error:'شكل الشعار غير صالح'},400);
    if(key.startsWith('social_')){
      const platform=key.slice(7);
      const normalized=normalizeSocialLink(platform,val);
      if(!normalized.ok) return json(res,{error:normalized.error},400);
      val=normalized.value;
    }
    await pool.query('INSERT INTO store_settings(key,value,updated_at) VALUES($1,$2::jsonb,NOW()) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=NOW()',[key,JSON.stringify(val)]);
  }
  json(res,{ok:true});
}catch(e){next(e);}});

app.use((err,_req,res,_next)=>{console.error('Unhandled request error:',err);if(res.headersSent)return;json(res,{error:'حدث خطأ غير متوقع في الخادم'},500);});
export default app;
export { app };

// Vercel invokes this Express application as a serverless function.
// Long polling is intentionally disabled there; Telegram callbacks must use the HTTPS webhook.
if (!process.env.VERCEL) {
  const port=Number(process.env.PORT||3000);
  app.listen(port,'0.0.0.0',()=>{ console.log(`SACI ACCESSOIRES V3.3.4 listening on ${port}`); void startLocalTelegramPolling(); });
}
