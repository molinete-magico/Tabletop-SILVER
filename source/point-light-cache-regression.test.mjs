import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const patch = readFileSync(new URL('./point-light-cache-patches.mjs', import.meta.url), 'utf8');
const unpack = readFileSync(new URL('../scripts/unpack-session-overrides.mjs', import.meta.url), 'utf8');

test('map glow and token illumination are rasterized into reusable per-map buffers', () => {
  assert.ok(patch.includes("const buffersAfter = 'private pointLightBuffers:{glow:HTMLCanvasElement;restored:HTMLCanvasElement;tokens:HTMLCanvasElement;signature:string}|null=null;'"));
  assert.ok(patch.includes("glow:document.createElement('canvas')"));
  assert.ok(patch.includes('glowCtx.createRadialGradient'));
  assert.ok(patch.includes('tokenCtx.createRadialGradient'));
  assert.ok(patch.includes('buffers.signature!==signature'));
  assert.ok(patch.includes('ctx.drawImage(buffers.glow,0,0,width,height)'));
  assert.ok(patch.includes('ctx.drawImage(buffers.restored,0,0,width,height)'));
  assert.ok(patch.includes('if(!lights.length){this.pointLightBuffers=null;return;}'));
});

test('pan, zoom and token frames only composite cached lighting layers', () => {
  const start = patch.indexOf('// Normal frames only composite cached bitmaps');
  const end = patch.indexOf('const preview=this.pointLightPreview', start);
  assert.ok(start >= 0 && end > start);
  const framePath = patch.slice(start, end);
  assert.doesNotMatch(framePath, /createRadialGradient|for\s*\(const light of lights\)/);
  assert.match(framePath, /drawImage\(buffers\.glow/);
  assert.match(framePath, /drawImage\(buffers\.restored/);
});

test('the production prebuild inserts the cache patch after point-light generation', () => {
  assert.ok(unpack.includes("source/point-light-cache-patches.mjs"));
});
