export function validateTelegramConfigInput({ botToken = '', groupChatId = '' } = {}) {
  const token = String(botToken || '').trim();
  const group = String(groupChatId || '').trim();
  if (!/^-?\d{5,20}$/.test(group) || group === '0') {
    return { ok: false, error: 'أدخل Chat ID رقمي صحيحاً للمجموعة. يجب أن يكون سالباً غالباً ويبدأ عادةً بـ -100، ولا تضع @اسم المجموعة.' };
  }
  if (token && (token.length > 256 || !/^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(token))) {
    return { ok: false, error: 'صيغة Bot Token غير صحيحة. انسخ التوكن كاملاً من BotFather بالشكل رقم:رمز، دون مسافات أو علامات اقتباس.' };
  }
  return { ok: true, token, group };
}

export function telegramConfigDatabaseError(code) {
  if (code === '42703' || code === '42P01') {
    return { status: 500, message: 'مخطط قاعدة البيانات لا يحتوي حقول Telegram المطلوبة. نفّذ npm.cmd run migrate داخل مجلد المشروع ثم أعد المحاولة.' };
  }
  if (['08000', '08003', '08006'].includes(code)) {
    return { status: 503, message: 'تعذر الاتصال بقاعدة البيانات. تحقق من DATABASE_URL واتصال Neon ثم أعد المحاولة.' };
  }
  return { status: 500, message: 'تعذر حفظ إعدادات Telegram في قاعدة البيانات. شغّل npm.cmd run diagnose:telegram وانسخ النتيجة دون مشاركة أي أسرار.' };
}

export function describeTelegramTokenState({ tokenSaved = false, tokenReadable = false, encryptionKeyReady = false } = {}) {
  if (!encryptionKeyReady) return { state: 'key_invalid', needsReentry: false, message: 'APP_ENCRYPTION_KEY غير مضبوط أو غير صالح في بيئة الخادم. استعد المفتاح الصحيح في إعدادات الاستضافة قبل حفظ التوكن.' };
  if (!tokenSaved) return { state: 'missing', needsReentry: true, message: 'لم يتم حفظ Bot Token بعد. أدخل التوكن من BotFather واحفظه.' };
  if (tokenReadable) return { state: 'ready', needsReentry: false, message: 'التوكن محفوظ ويمكن فك تشفيره بالمفتاح الحالي.' };
  return { state: 'unreadable', needsReentry: true, message: 'التوكن القديم غير قابل لفك التشفير بالمفتاح الحالي. أدخل Bot Token الصحيح من BotFather واحفظه من جديد؛ لا تغيّر APP_ENCRYPTION_KEY.' };
}
