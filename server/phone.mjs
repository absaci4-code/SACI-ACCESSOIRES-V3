/** Normalize Algerian contact numbers to the local 0XXXXXXXXX format. */
export function normalizeAlgerianPhone(value) {
  let phone = String(value ?? '').normalize('NFKC').trim();
  if (!phone) return null;

  const digitMap = {
    '٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9',
    '۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9'
  };
  phone = phone.replace(/[٠-٩۰-۹]/g, digit => digitMap[digit]);
  phone = phone.replace(/[\u200e\u200f\u202a-\u202e]/g, '');
  phone = phone.replace(/[\s().-]/g, '');

  // Common international prefixes: +213, 00213, or 213.
  let international = false;
  if (phone.startsWith('+213')) {
    phone = phone.slice(4);
    international = true;
  } else if (phone.startsWith('00213')) {
    phone = phone.slice(5);
    international = true;
  } else if (phone.startsWith('213') && phone.length === 12) {
    phone = phone.slice(3);
    international = true;
  }

  // Some users type the national leading zero even after +213.
  if (international && /^0[1-9]\d{8}$/.test(phone)) return phone;
  if (international && /^[1-9]\d{8}$/.test(phone)) phone = `0${phone}`;

  return /^0[1-9]\d{8}$/.test(phone) ? phone : null;
}
