import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');

test('iluminação é armazenada individualmente por mapa', () => {
  const migration = read('supabase/migrations/20261227215249_map_lighting.sql');
  assert.match(migration, /add column if not exists lighting_color/);
  assert.match(migration, /add column if not exists lighting_intensity/);
  assert.match(migration, /lighting_intensity between 0 and 100/);
  assert.match(migration, /'lightingColor', new\.lighting_color/);
  assert.match(migration, /'lightingIntensity', new\.lighting_intensity/);
  const realtimeMigration = read('supabase/migrations/20261227220325_map_lighting_realtime.sql');
  assert.match(realtimeMigration, /lighting_color, lighting_intensity/);
});

test('prévia de iluminação recompõe apenas o canvas visível e preserva a ordem das camadas', () => {
  const canvas = read('.mesa-source/src/canvas.ts');
  const drawNow = canvas.slice(canvas.indexOf('private drawNow(): void'), canvas.indexOf('private drawTokenDirty('));
  const image = drawNow.indexOf('drawImage(this.staticElement');
  const overlay = drawNow.indexOf("ctx.globalCompositeOperation = 'multiply'");
  const grid = drawNow.indexOf('this.drawGrid(ctx)');
  const tokens = drawNow.indexOf('this.drawToken(ctx,token)');
  assert.ok(image >= 0 && overlay > image, 'a cor deve ser composta depois da imagem base');
  assert.ok(grid > overlay && tokens > grid, 'grade e tokens devem permanecer acima da iluminação');
  assert.match(canvas, /setLighting\(color: string, intensity: number\)/);
  const lightingMethod = canvas.slice(canvas.indexOf('setLighting(color: string'), canvas.indexOf('setToken(token: TokenRecord)', canvas.indexOf('setLighting(color: string')));
  assert.doesNotMatch(lightingMethod, /drawStatic/);
  assert.match(canvas, /if \(this\.drawFrame !== null\) return/);
  assert.match(canvas, /this\.map\.imagePath !== map\.imagePath/);
});

test('prévia local é independente da gravação e salva ao soltar o controle', () => {
  const ui = read('source/lighting-ui-snippet.txt');
  const inputs = read('source/lighting-input-snippet.txt');
  assert.match(ui, /mapCanvas\?\.setLighting/);
  assert.doesNotMatch(ui, /mapCanvas\?\.setMap/);
  assert.match(ui, /}, 650\);/);
  assert.match(inputs, /root\.addEventListener\('change'/);
  assert.match(inputs, /updateMapLighting\(map\.id/);
});

test('API valida HEX e intensidade e devolve a iluminação do mapa', () => {
  const api = read('.mesa-source/src/api.ts');
  const edge = read('supabase/functions/mesa-lighting/index.ts');
  assert.match(api, /requestLighting/);
  assert.match(api, /since === undefined && 'map' in result/);
  assert.match(api, /fetch\('\/lighting-api\//);
  assert.match(edge, /group_sessions/);
  assert.match(edge, /share_token_hash/);
  assert.match(edge, /updates\.lighting_intensity = intensity/);
  assert.match(edge, /state\.changed/);
});

test('painel oferece presets, HEX, intensidade e sincronização por mapa', () => {
  const main = read('.mesa-source/src/main.ts');
  for (const label of ['Normal', 'Azul', 'Quente', 'Vermelho', 'Violeta']) assert.ok(main.includes(label));
  assert.match(main, /data-lighting-hex/);
  assert.match(main, /data-lighting-intensity/);
  assert.match(main, /updateMapLighting\(mapId, savedColor, savedIntensity\)/);
});

test('seleção de cor acompanha a iluminação atual e não deixa Normal preso', () => {
  const ui = read('source/lighting-ui-snippet.txt');
  assert.match(ui, /button\.classList\.toggle\('active', selected\)/);
  assert.match(ui, /button\.setAttribute\('aria-pressed', String\(selected\)\)/);
  assert.match(ui, /color\.toLowerCase\(\) === '#ffffff' && intensity === 0/);
  assert.match(ui, /color\.toLowerCase\(\) === '#527bce' && intensity === 42/);
  assert.match(ui, /color\.toLowerCase\(\) === '#e3a45d' && intensity === 38/);
  assert.match(ui, /color\.toLowerCase\(\) === '#ce5050' && intensity === 42/);
  assert.match(ui, /color\.toLowerCase\(\) === '#946bd1' && intensity === 42/);
});

test('controle de intensidade preserva a cor do rascunho durante o arraste', () => {
  const ui = read('source/lighting-ui-snippet.txt');
  const input = read('source/lighting-input-snippet.txt');
  assert.match(ui, /lightingDraft = \{ mapId, color: normalizedColor, intensity: safeIntensity \}/);
  assert.match(input, /lightingDraft\?\.mapId === mapId \? lightingDraft\.color/);
  assert.match(input, /updateMapLighting\(map\.id, draft\.color, draft\.intensity\)/);
});

test('sincronização realtime não substitui uma iluminação ainda em edição', () => {
  const patch = read('source/lighting-patches.mjs');
  const ui = read('source/lighting-ui-snippet.txt');
  assert.match(ui, /function withLightingDraft\(map: MapRecord\): MapRecord/);
  assert.match(patch, /preserve active lighting draft across snapshots/);
  assert.match(patch, /preserve active lighting draft across realtime deltas/);
  assert.match(patch, /preserve active lighting draft across map events/);
});


test('tokens recebem metade da intensidade da iluminação dentro do recorte circular', () => {
  const canvas = read('.mesa-source/src/canvas.ts');
  const drawToken = canvas.slice(canvas.indexOf('private drawToken(ctx:'), canvas.indexOf('private localPoint('));
  const clip = drawToken.indexOf('ctx.clip()');
  const tint = drawToken.indexOf("ctx.globalCompositeOperation = 'multiply'");
  const restore = drawToken.indexOf('ctx.restore();', clip);
  const outline = drawToken.indexOf('ctx.strokeStyle = this.selectedIds', restore);
  assert.ok(clip >= 0 && tint > clip && restore > tint && outline > restore,
    'a luz deve ser aplicada somente dentro da máscara do token, antes do contorno');
  assert.match(drawToken, /ctx\.globalAlpha = intensity \/ 100 \* 0\.72 \* 0\.5/,
    'tokens devem receber exatamente metade da força usada no mapa');
});
