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

test('restauração local e brilho reutilizam buffers em vez de um canvas por luz', () => {
  assert.match(canvas, /createRadialGradient/);
  assert.equal((canvas.match(/this\.drawPointLights\(ctx\)/g) ?? []).length, 1);
  assert.match(canvas, /globalCompositeOperation='screen'/);
  assert.match(canvas, /intensity\)\)\/100\*\.52/);
  assert.match(canvas, /mask\.globalCompositeOperation='source-over'/);
  assert.doesNotMatch(canvas, /mask\.globalCompositeOperation='lighter'/);
  assert.match(canvas, /power\*\.07/);
  assert.match(canvas, /power\*\.025/);
  assert.match(canvas, /coreRadius=Math\.max\(2,r\*\.16\)/);
  assert.match(canvas, /power\*\.13/);
  assert.match(canvas, /ctx\.arc\(x,y,r\*1\.3/);
  assert.doesNotMatch(canvas, /power\*\.42|power\*\.25/);
  assert.match(canvas, /pointLightBuffers/);
  assert.match(canvas, /destination-in/);
  assert.match(canvas, /getPointLightCell/);
  assert.match(canvas, /const point=\{x:clientX-rect\.left,y:clientY-rect\.top\}/);
  assert.doesNotMatch(canvas, /clientX-rect\.left\)\*this\.element\.width/);
  assert.match(canvas, /setPointLights\(/);
  assert.match(canvas, /setPointLightPreview/);
  assert.match(canvas, /pointLightPreview/);
  assert.match(canvas, /const width=this\.map\.width,height=this\.map\.height/);
  assert.match(canvas, /restored\.drawImage\(this\.mapImage,0,0,width,height\)/);
  assert.match(canvas, /tokens:HTMLCanvasElement/);
  assert.match(canvas, /tokens:document\.createElement\('canvas'\)/);
  assert.match(canvas, /tokenCtx\.createRadialGradient/);
  assert.match(canvas, /setPointLights\(pointLights\):void\{this\.map=.*?this\.drawStatic\(\);this\.draw\(\);\}/);
  assert.match(canvas, /setPointLightPreview\(light:.*?this\.drawStatic\(\);this\.draw\(\);\}/);
  const drawToken = canvas.slice(canvas.indexOf('private drawToken(ctx:'), canvas.indexOf('private localPoint('));
  assert.match(drawToken, /const tokenLights=this\.pointLightBuffers\?\.tokens/);
  assert.match(drawToken, /ctx\.drawImage\(tokenLights,left,top,size,size,left,top,size,size\)/);
  assert.doesNotMatch(drawToken, /createRadialGradient|this\.map\.pointLights|filter\(light/);
  assert.match(patch, /tokens:document\.createElement\('canvas'\)/);
  assert.match(patch, /this\.drawStatic\(\);this\.draw\(\)/);
  assert.match(patch, /requestAnimationFrame\(paint\)/);
  assert.match(patch, /addEventListener\('pointermove',onMove,true\)/);
  assert.match(patch, /addEventListener\('pointerup',onUp,true\)/);
  assert.match(patch, /setPointLights\(updated,true\)/);
  assert.match(patch, /setPointLightPreview\(\{\.\.\.original,\.\.\.pending\}\)/);
  assert.match(patch, /if\(!persist\)return/);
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
