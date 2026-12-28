import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const patch = readFileSync(new URL('./tablet-point-light-toggle-patches.mjs', import.meta.url), 'utf8');
const unpack = readFileSync(new URL('../scripts/unpack-session-overrides.mjs', import.meta.url), 'utf8');

test('tablet light toggle is local to the device and does not mutate shared map lights', () => {
  assert.ok(patch.includes("localStorage.getItem('tabletop.pointLightsVisible')"));
  assert.ok(patch.includes("localStorage.setItem('tabletop.pointLightsVisible',String(visible))"));
  assert.ok(patch.includes('getPointLightsVisible():boolean'));
  assert.ok(patch.includes('setPointLightsVisible(visible:boolean)'));
  assert.ok(patch.includes('if(!this.pointLightsVisible)return;'));
  assert.ok(patch.includes('if(this.pointLightsVisible&&tokenLights)'));
  assert.ok(!patch.includes('updateMapPointLights'));
});

test('the control is shown only on touch tablets and can hide or restore the lights', () => {
  assert.ok(patch.includes("'(min-width: 600px) and (pointer: coarse)'"));
  assert.ok(patch.includes("'Ocultar luzes'"));
  assert.ok(patch.includes("'Mostrar luzes'"));
  assert.ok(patch.includes('data-tablet-point-light-toggle'));
});

test('production prebuild runs the tablet toggle patch after point-light rendering is installed', () => {
  assert.ok(unpack.includes('source/tablet-point-light-toggle-patches.mjs'));
  assert.ok(unpack.includes('source/tablet-point-light-toggle-regression.test.mjs'));
});
