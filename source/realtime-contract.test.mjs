import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const realtime = await readFile(new URL('../src/realtime.ts', import.meta.url), 'utf8');

test('Realtime usa o formato de protocolo declarado e canal público com publishable key', () => {
  assert.match(realtime, /vsn=2\.0\.0/);
  assert.match(realtime, /JSON\.stringify\(\[\s*this\.joinRef,[\s\S]*?'phx_join'/);
  assert.match(realtime, /private: false/);
  assert.doesNotMatch(realtime, /access_token:\s*this\.publishableKey/);
  assert.match(realtime, /packet\[0\] === this\.joinRef/);
});
