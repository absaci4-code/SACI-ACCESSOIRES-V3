import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAlgerianPhone } from '../server/phone.mjs';

test('accepts an Algerian mobile number in national format', () => {
  assert.equal(normalizeAlgerianPhone('0550123456'), '0550123456');
});

test('normalizes +213 international format to national format', () => {
  assert.equal(normalizeAlgerianPhone('+213 550 123 456'), '0550123456');
});

test('normalizes 00213 international prefix', () => {
  assert.equal(normalizeAlgerianPhone('00213 (550) 123-456'), '0550123456');
});

test('normalizes 213 international prefix without plus', () => {
  assert.equal(normalizeAlgerianPhone('213550123456'), '0550123456');
});

test('accepts international input with a redundant national zero', () => {
  assert.equal(normalizeAlgerianPhone('+213 0550 123 456'), '0550123456');
});

test('normalizes Arabic-Indic and Eastern Arabic digits', () => {
  assert.equal(normalizeAlgerianPhone('٠٥٥٠١٢٣٤٥٦'), '0550123456');
  assert.equal(normalizeAlgerianPhone('۰۵۵۰۱۲۳۴۵۶'), '0550123456');
});

test('rejects unsupported country prefixes and malformed lengths', () => {
  assert.equal(normalizeAlgerianPhone('+33123456789'), null);
  assert.equal(normalizeAlgerianPhone('055012345'), null);
  assert.equal(normalizeAlgerianPhone(''), null);
});
