import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const point = readFileSync(new URL('./point-light-patches.mjs', import.meta.url), 'utf8');
const mobile = readFileSync(new URL('./mobile-rendering-patches.mjs', import.meta.url), 'utf8');

test('tokens reutilizam uma máscara luminosa calculada uma vez por mapa', () => {
  assert.ok(point.includes('tokens:HTMLCanvasElement'));
  assert.ok(point.includes("tokens:document.createElement('canvas')"));
  assert.ok(point.includes('tokenCtx.createRadialGradient'));
  const tokenDraw = point.slice(point.indexOf('const tokenGlow='), point.indexOf('s=slice(0,restoreAt)'));
  assert.ok(tokenDraw.includes('ctx.drawImage(tokenLights,left,top,size,size,left,top,size,size)'));
  assert.ok(!tokenDraw.includes('createRadialGradient'));
  assert.ok(!tokenDraw.includes('filter(light'));
});

test('alterar luzes recompõe o mapa estático antes de redesenhar a superfície mobile', () => {
  assert.ok(point.includes('setPointLights(pointLights):void{this.map={...this.map,pointLights};this.pointLightPreview=null;this.pointLightBuffers=null;this.drawStatic();this.draw();}'));
  assert.ok(point.includes('setPointLightPreview(light:import(\'./types.js\').MapPointLight|null):void{this.pointLightPreview=light;this.drawStatic();this.draw();}'));
  assert.ok(mobile.includes('host.append(this.element);'));
  assert.ok(mobile.includes('ctx.drawImage(this.staticElement, 0, 0, this.width, this.height);'));
});
