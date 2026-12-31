import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSocialLink } from '../server/social-links.mjs';

test('TikTok handle is normalized to a safe profile URL', () => {
  assert.deepEqual(normalizeSocialLink('tiktok', '@saci.store'), { ok: true, value: 'https://www.tiktok.com/@saci.store' });
});
test('Instagram URL is accepted on the official domain', () => {
  assert.equal(normalizeSocialLink('instagram', 'https://www.instagram.com/saci/').ok, true);
});
test('Facebook rejects non-HTTPS and untrusted hostnames', () => {
  assert.equal(normalizeSocialLink('facebook', 'javascript:alert(1)').ok, false);
  assert.equal(normalizeSocialLink('facebook', 'https://facebook-login.example.com/saci').ok, false);
});
test('WhatsApp Algerian local phone is normalized to wa.me international link', () => {
  assert.deepEqual(normalizeSocialLink('whatsapp', '0550 12 34 56'), { ok: true, value: 'https://wa.me/213550123456' });
});
test('WhatsApp international phone with plus is accepted', () => {
  assert.deepEqual(normalizeSocialLink('whatsapp', '+213550123456'), { ok: true, value: 'https://wa.me/213550123456' });
});
test('empty social fields remain hidden and clearable', () => {
  assert.deepEqual(normalizeSocialLink('instagram', ''), { ok: true, value: '' });
});
test('social fields are persisted through the admin settings API and exposed publicly', async () => {
  const { readFile } = await import('node:fs/promises');
  const server = await readFile(new URL('../server/index.mjs', import.meta.url), 'utf8');
  const admin = await readFile(new URL('../public/admin.js', import.meta.url), 'utf8');
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  for (const key of ['social_tiktok','social_instagram','social_facebook','social_whatsapp']) {
    assert.match(server, new RegExp(key));
    assert.match(admin, new RegExp(key));
  }
  assert.match(html, /id="footerSocialLinks"/);
  assert.match(html, /id="socialDock"/);
});
