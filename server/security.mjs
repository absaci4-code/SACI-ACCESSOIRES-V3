import crypto from 'node:crypto';

function encryptionKey() {
  const raw = process.env.APP_ENCRYPTION_KEY || '';
  if (/^[a-f0-9]{64}$/i.test(raw)) return Buffer.from(raw, 'hex');
  if (/^[A-Za-z0-9_-]{43}$/.test(raw)) { const key=Buffer.from(raw,'base64url'); if(key.length===32) return key; }
  if (raw.length >= 32) return crypto.createHash('sha256').update(raw,'utf8').digest();
  throw new Error('APP_ENCRYPTION_KEY must be a high-entropy secret of at least 32 characters.');
}
export function encryptSecret(plain) {
  if (!plain) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}:${encrypted.toString('base64url')}`;
}
export function decryptSecret(value) {
  if (!value) return null;
  const [version, iv, tag, data] = String(value).split(':');
  if (version !== 'v1' || !iv || !tag || !data) throw new Error('Encrypted secret format is invalid.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
}
export const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');
export function signCallback(value) {
  return crypto.createHmac('sha256', encryptionKey()).update(value).digest('base64url').slice(0, 10);
}
export function verifyCallback(value, signature) {
  const expected = signCallback(value);
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(signature || '').padEnd(expected.length).slice(0, expected.length)));
}
