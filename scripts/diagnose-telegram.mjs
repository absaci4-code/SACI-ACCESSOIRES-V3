import 'dotenv/config';
import { pool } from '../server/db.mjs';
import { encryptSecret, decryptSecret } from '../server/security.mjs';

let failed = false;
const report = (label, ok, note='') => {
  console.log(`${ok ? 'OK' : 'CHECK'}  ${label}${note ? ` — ${note}` : ''}`);
  if (!ok) failed = true;
};

try {
  let keyOk = false;
  try { const probe=encryptSecret('saci-telegram-diagnostic'); keyOk=decryptSecret(probe)==='saci-telegram-diagnostic'; } catch {}
  report('APP_ENCRYPTION_KEY', keyOk, keyOk ? 'موجود ويعمل دون عرض قيمته' : 'مفقود أو غير صالح؛ لا ترسل قيمته إلى أحد');

  const db = await pool.query('SELECT 1 AS ok');
  report('PostgreSQL connection', db.rows[0]?.ok===1);

  const columns = await pool.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='telegram_config'`);
  const names = new Set(columns.rows.map(r=>r.column_name));
  const required = ['id','bot_token_enc','group_chat_id','notifications_enabled'];
  const schemaOk = required.every(name=>names.has(name));
  report('telegram_config schema', schemaOk, schemaOk ? 'كل الحقول المطلوبة موجودة' : `حقول ناقصة: ${required.filter(name=>!names.has(name)).join(', ')}`);

  if (schemaOk) {
    const row = await pool.query('SELECT bot_token_enc,group_chat_id,notifications_enabled FROM telegram_config WHERE id=1');
    const saved = row.rows[0];
    const tokenSaved = Boolean(saved?.bot_token_enc);
    report('Bot Token saved', tokenSaved, tokenSaved ? 'التوكن مخزن مشفراً' : 'لم يُحفظ توكن بعد');
    report('Group Chat ID saved', Boolean(saved?.group_chat_id), saved?.group_chat_id ? 'المعرف محفوظ (لن تتم طباعته)' : 'لم يُحفظ معرف المجموعة بعد');
    if (tokenSaved && keyOk) {
      let decryptOk = false;
      try { decryptOk = Boolean(decryptSecret(saved.bot_token_enc)); } catch {}
      report('Saved token encryption key match', decryptOk, decryptOk ? 'يمكن فك التشفير بالمفتاح الحالي' : 'المفتاح الحالي لا يطابق التوكن المخزن؛ لا تغيّر المفتاح قبل استعادة المفتاح السابق');
    }
  }
} catch (error) {
  report('Diagnostic execution', false, `فشل الفحص (${error.code || 'UNKNOWN'}). لا توجد أسرار مطبوعة.`);
} finally {
  await pool.end();
}
if (failed) process.exitCode=1;
else console.log('Telegram settings diagnostic completed.');
