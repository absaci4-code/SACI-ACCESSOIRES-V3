import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
process.env.APP_ENCRYPTION_KEY=crypto.randomBytes(32).toString('hex');
const {encryptSecret,decryptSecret,signCallback,verifyCallback}=await import('../server/security.mjs');
test('AES-GCM secret round trip',()=>{const token='123456789:EXAMPLE_TOKEN_STRING_NOT_REAL_123456789';const encrypted=encryptSecret(token);assert.notEqual(encrypted,token);assert.equal(decryptSecret(encrypted),token)});
test('callback signatures validate and reject modified payload',()=>{const payload='42.confirmed';const sig=signCallback(payload);assert.equal(verifyCallback(payload,sig),true);assert.equal(verifyCallback('42.rejected',sig),false)});
