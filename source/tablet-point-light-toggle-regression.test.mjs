import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const patch = readFileSync(new URL('./tablet-point-light-toggle-patches.mjs', import.meta.url), 'utf8');
const unpack = readFileSync(new URL('../scripts/unpack-session-overrides.mjs', import.meta.url), 'utf8');

test('local toggle disables ambient, point and token lighting without changing shared map data', () => {
  assert.ok(patch.includes("localStorage.getItem('tabletop.pointLightsVisible')"));
  assert.ok(patch.includes("localStorage.setItem('tabletop.pointLightsVisible',String(visible))"));
  assert.ok(patch.includes('getPointLightsVisible():boolean'));
  assert.ok(patch.includes('setPointLightsVisible(visible:boolean)'));
  assert.ok(patch.includes("this.pointLightBuffers=null;this.drawStatic();this.draw();"));
  assert.ok(patch.includes('if(!this.pointLightsVisible)return;'));
  assert.ok(patch.includes('if(this.pointLightsVisible&&tokenLights)'));
  assert.ok(patch.includes('this.pointLightsVisible ? Math.max(0, Math.min(100, Number(this.map.lightingIntensity ?? 0))) : 0'));
  assert.ok(!patch.includes('updateMapPointLights'));
});

test('the control is available on every device and updates without observer loops', () => {
  assert.ok(patch.includes("if (!canvas) {"));
  assert.ok(!patch.includes('isTouchClient'));
  assert.ok(patch.includes('left:14px;bottom:calc(14px + env(safe-area-inset-bottom))'));
  assert.ok(!patch.includes('right:14px;bottom:calc(14px + env(safe-area-inset-bottom))'));
  assert.ok(patch.includes("'Desligar iluminação'"));
  assert.ok(patch.includes("'Ligar iluminação'"));
  assert.ok(patch.includes('if (button.textContent !== label) button.textContent = label;'));
  assert.ok(patch.includes('data-tablet-point-light-toggle'));
});

test('production prebuild runs the local toggle patch after point-light rendering is installed', () => {
  assert.ok(unpack.includes('source/tablet-point-light-toggle-patches.mjs'));
  assert.ok(unpack.includes('source/tablet-point-light-toggle-regression.test.mjs'));
});

test('button label is not rewritten when unchanged, so its observer cannot retrigger itself forever', () => {
  assert.ok(patch.includes('if (button.textContent !== label) button.textContent = label;'));
  assert.doesNotMatch(patch, /button\.textContent = visible \?/);
});
