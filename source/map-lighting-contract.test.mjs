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

test('renderização tinge somente a imagem base, antes da grade e dos tokens', () => {
  const canvas = read('.mesa-source/src/canvas.ts');
  const overlay = canvas.indexOf("ctx.globalCompositeOperation = 'multiply'");
  const grid = canvas.indexOf('this.drawGrid(ctx);', overlay);
  assert.ok(overlay >= 0, 'overlay de iluminação ausente');
  assert.ok(grid > overlay, 'grade deve ser desenhada depois da camada de cor');
  assert.match(canvas, /this\.map\.lightingIntensity/);
  assert.match(canvas, /this\.map\.imagePath !== map\.imagePath/);
});

test('API valida HEX e intensidade e devolve a iluminação do mapa', () => {
  const api = read('.mesa-source/src/api.ts');
  const edge = read('supabase/functions/mesa-lighting/index.ts');
  assert.match(api, /requestLighting/);
  assert.match(api, /since === undefined && 'map' in result/);
  assert.match(api, /fetch\('\/lighting-api\//);
  assert.match(edge, /group_sessions/);
  assert.match(edge, /share_token_hash/);
  assert.match(edge, /lighting_intensity: intensity/);
  assert.match(edge, /state\.changed/);
});

test('painel oferece presets, HEX, intensidade e sincronização por mapa', () => {
  const main = read('.mesa-source/src/main.ts');
  for (const label of ['Normal', 'Azul', 'Quente', 'Vermelho', 'Violeta']) assert.ok(main.includes(label));
  assert.match(main, /data-lighting-hex/);
  assert.match(main, /data-lighting-intensity/);
  assert.match(main, /updateMapLighting\(mapId, savedColor, savedIntensity\)/);
});
