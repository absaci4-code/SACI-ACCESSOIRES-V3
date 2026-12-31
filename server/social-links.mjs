const HOSTS = {
  tiktok: new Set(['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com']),
  instagram: new Set(['instagram.com', 'www.instagram.com']),
  facebook: new Set(['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.watch']),
  whatsapp: new Set(['wa.me', 'api.whatsapp.com', 'whatsapp.com', 'www.whatsapp.com'])
};

function digitsOnly(value) {
  const map = {'٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9','۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9'};
  return String(value).replace(/[٠-٩۰-۹]/g, ch => map[ch]).replace(/[^0-9]/g, '');
}

function handleUrl(platform, raw) {
  const handle = String(raw).trim().replace(/^@/, '');
  if (!/^[A-Za-z0-9._]{2,30}$/.test(handle) || handle.startsWith('.') || handle.endsWith('.')) return null;
  if (platform === 'tiktok') return `https://www.tiktok.com/@${handle}`;
  if (platform === 'instagram') return `https://www.instagram.com/${handle}/`;
  return null;
}

export function normalizeSocialLink(platform, input) {
  if (!Object.hasOwn(HOSTS, platform)) return { ok: false, error: 'منصة التواصل غير معروفة.' };
  const raw = String(input ?? '').trim();
  if (!raw) return { ok: true, value: '' };

  if (platform === 'whatsapp' && !/^https?:\/\//i.test(raw)) {
    let digits = digitsOnly(raw);
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.length === 10 && digits.startsWith('0')) digits = `213${digits.slice(1)}`;
    if (digits.length < 10 || digits.length > 15 || digits.startsWith('0')) {
      return { ok: false, error: 'أدخل رقم WhatsApp دولياً مثل 213550123456 أو رابط wa.me صالحاً.' };
    }
    return { ok: true, value: `https://wa.me/${digits}` };
  }

  if ((platform === 'tiktok' || platform === 'instagram') && !/^https?:\/\//i.test(raw)) {
    const value = handleUrl(platform, raw);
    return value ? { ok: true, value } : { ok: false, error: `أدخل رابط ${platform} صحيحاً أو اسم الحساب فقط.` };
  }

  let url;
  try { url = new URL(raw); } catch { return { ok: false, error: 'الرابط غير صالح.' }; }
  if (url.protocol !== 'https:' || url.username || url.password || !HOSTS[platform].has(url.hostname.toLowerCase())) {
    return { ok: false, error: `استخدم رابط HTTPS رسمي لحساب ${platform}.` };
  }
  if (platform === 'whatsapp') {
    const phone = url.hostname === 'api.whatsapp.com' ? url.searchParams.get('phone') : url.pathname.split('/').filter(Boolean)[0];
    const digits = digitsOnly(phone || '');
    if (digits.length < 10 || digits.length > 15) return { ok: false, error: 'رابط WhatsApp لا يحتوي على رقم دولي صالح.' };
  }
  return { ok: true, value: url.toString() };
}

export const SOCIAL_PLATFORMS = ['tiktok', 'instagram', 'facebook', 'whatsapp'];
