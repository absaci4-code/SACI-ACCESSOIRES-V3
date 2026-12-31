import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const dataUrl = new URL('../src/data/algeria-58-compact.json', import.meta.url);

test('Algeria legacy administrative dataset contains 58 wilayas and 1541 unique communes', async () => {
  const data = JSON.parse(await readFile(dataUrl, 'utf8'));
  assert.equal(data.length, 58);
  assert.equal(new Set(data.map(row => row[0])).size, 58);
  const pairs = data.flatMap(([code, , joined]) => joined.split('|').map(name => `${code}|${name.trim()}`));
  assert.equal(pairs.length, 1541);
  assert.equal(new Set(pairs).size, 1541);
  assert.ok(data.some(([code]) => code === '31'));
});
