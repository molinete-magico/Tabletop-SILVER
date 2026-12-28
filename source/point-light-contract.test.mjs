import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const point = readFileSync(new URL('./point-light-patches.mjs', import.meta.url), 'utf8');
const mobile = readFileSync(new URL('./mobile-rendering-patches.mjs', import.meta.url), 'utf8');

test('tokens reutilizam uma máscara luminosa calculada uma vez por mapa', () => {
  assert.match(point, /tokens:HTMLCanvasElement/);
  assert.match(point, /tokens:document\\.createElement\\('canvas'\\)/);
  assert.match(point, /tokenCtx\\.createRadialGradient/);
  const tokenDraw = point.slice(point.indexOf('const tokenGlow='), point.indexOf('s=slice(0,restoreAt)'));
  assert.match(tokenDraw, /ctx\\.drawImage\\(tokenLights,left,top,size,size,left,top,size,size\\)/);
  assert.doesNotMatch(tokenDraw, /createRadialGradient|filter\\(light/);
});

test('alterar luzes recompõe o mapa estático antes de redesenhar a superfície mobile', () => {
  assert.match(point, /setPointLights\\(pointLights\\).*?this\\.drawStatic\\(\\);this\\.draw\\(\\)/);
  assert.match(point, /setPointLightPreview\\(light:.*?this\\.drawStatic\\(\\);this\\.draw\\(\\)/);
  assert.match(mobile, /host\\.append\\(this\\.element\\)/);
  assert.match(mobile, /ctx\\.drawImage\\(this\\.staticElement, 0, 0, this\\.width, this\\.height\\)/);
});
