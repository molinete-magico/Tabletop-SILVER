import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const canvas = read('../.mesa-source/src/canvas.ts');
const main = read('../.mesa-source/src/main.ts');
const api = read('../.mesa-source/src/api.ts');
const types = read('../.mesa-source/src/types.ts');
const edge = read('../supabase/functions/mesa-lighting/index.ts');
const migration = read('../supabase/migrations/20261228014339_map_point_lights.sql');
const patch = read('./point-light-patches.mjs');

test('luzes pontuais têm dados tipados e controles completos por mapa', () => {
  assert.match(types, /interface MapPointLight/);
  assert.match(types, /pointLights\?: MapPointLight\[\]/);
  assert.match(main, /data-point-light-field="color"/);
  assert.match(main, /data-point-light-field="radius"/);
  assert.match(main, /data-point-light-field="intensity"/);
  assert.match(main, /data-point-light-field="enabled"/);
  assert.match(main, /updateMapPointLights/);
  assert.match(main, /pointLightsSaveTimers=new Map/);
  assert.match(main, /point-light-place/);
  assert.match(main, /startPointLightPlacement\(light\.id\)/);
  assert.match(patch, /canvas\.addEventListener\('pointerdown',onDown,true\)/);
});

test('restauração local e brilho dos tokens reutilizam buffers', () => {
  assert.match(canvas, /this\\.drawPointLights\\(ctx\\)/);
  assert.match(canvas, /pointLightBuffers/);
  assert.match(patch, /tokens:HTMLCanvasElement/);
  assert.match(patch, /tokens:document\\.createElement\\('canvas'\\)/);
  assert.match(patch, /tokenCtx\\.createRadialGradient/);
  assert.match(patch, /setPointLights\\(pointLights\\).*?this\\.drawStatic\\(\\);this\\.draw\\(\\)/);
  assert.match(patch, /setPointLightPreview\\(light:.*?this\\.drawStatic\\(\\);this\\.draw\\(\\)/);
  const tokenDraw = patch.slice(patch.indexOf('const tokenGlow='), patch.indexOf('s=slice(0,restoreAt)'));
  assert.match(tokenDraw, /ctx\\.drawImage\\(tokenLights,left,top,size,size,left,top,size,size\\)/);
  assert.doesNotMatch(tokenDraw, /createRadialGradient|filter\\(light/);
});

test('luzes são persistidas e transmitidas por eventos realtime', () => {
  assert.match(api, /updateMapPointLights/);
  assert.match(api, /pointLights\?:import\('\.\/types\.js'\)\.MapPointLight\[\]/);
  assert.match(edge, /updates\.point_lights = pointLights/);
  assert.match(edge, /input\.pointLights\.length > 32/);
  assert.match(migration, /point_lights jsonb not null default '\[\]'::jsonb/);
  assert.match(migration, /'pointLights', new\.point_lights/);
  assert.match(migration, /lighting_intensity, point_lights/);
});

test('estado inicial de sessões e links compartilhados hidrata as luzes', () => {
  assert.match(api, /getSession\(id: string\)[\s\S]*?requestLighting[\s\S]*?pointLights/);
  assert.match(api, /getShareState\(token: string\)[\s\S]*?requestLighting[\s\S]*?pointLights/);
});
