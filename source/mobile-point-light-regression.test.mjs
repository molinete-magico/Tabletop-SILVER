import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const point = readFileSync(new URL('./point-light-patches.mjs', import.meta.url), 'utf8');
const mobile = readFileSync(new URL('./mobile-rendering-patches.mjs', import.meta.url), 'utf8');

test('a iluminação dos tokens usa um buffer compartilhado, não gradientes por token', () => {
  assert.match(point, /tokens:HTMLCanvasElement/);
  assert.match(point, /tokens:document\.createElement\('canvas'\)/);
  assert.match(point, /tokenCtx\.createRadialGradient/);
  assert.match(point, /ctx\.drawImage\(tokenLights,left,top,size,size,left,top,size,size\)/);
  const tokenDraw = point.slice(point.indexOf('const tokenGlow='), point.indexOf('s=slice(0,restoreAt)'));
  assert.doesNotMatch(tokenDraw, /createRadialGradient|filter\(light/);
});

test('alterações e prévias invalidam a camada estática antes de apresentar o quadro', () => {
  assert.match(point, /setPointLights\(pointLights\):void\{this\.map=.*?this\.drawStatic\(\);this\.draw\(\);\}/);
  assert.match(point, /setPointLightPreview\(light:.*?this\.drawStatic\(\);this\.draw\(\);\}/);
  assert.match(mobile, /host\.append\(this\.element\);/);
  assert.match(mobile, /ctx\.drawImage\(this\.staticElement, 0, 0, this\.width, this\.height\);/);
});
