import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const extracted = resolve(root, '.mesa-source');
function replaceOnce(source, before, after, label) {
  if (!source.includes(before)) throw new Error('Lighting patch target missing: ' + label);
  return source.replace(before, after);
}
function edit(file, transform) {
  const path = resolve(extracted, file);
  const before = readFileSync(path, 'utf8');
  const after = transform(before);
  if (after === before) throw new Error('Lighting patch made no change: ' + file);
  writeFileSync(path, after);
}

edit('src/types.ts', s => replaceOnce(s,
  '  gridOffsetY: number;\n  revision: number;',
  '  gridOffsetY: number;\n  lightingColor: string;\n  lightingIntensity: number;\n  revision: number;', 'MapRecord lighting fields'));

edit('src/api.ts', s => {
  s = replaceOnce(s,
    'async function request<T>(path: string, init: RequestInit = {}): Promise<T> {',
    readFileSync(resolve(root, 'source/lighting-api-request.txt'), 'utf8') + 'async function request<T>(path: string, init: RequestInit = {}): Promise<T> {',
    'lighting request transport');
  return replaceOnce(s,
    'export async function discardUploadedAsset(kind:',
    readFileSync(resolve(root, 'source/lighting-api-function.txt'), 'utf8') + 'export async function discardUploadedAsset(kind:',
    'lighting API function');
});

edit('src/api.ts', s => replaceOnce(s,
  "export async function getMap(id: string, since?: number): Promise<MapSnapshot | MapDelta> {\n  const query = since === undefined ? '' : `?since=${encodeURIComponent(String(since))}`;\n  return request<MapSnapshot | MapDelta>(`maps/${encodeURIComponent(id)}${query}`);\n}",
  readFileSync(resolve(root, 'source/lighting-get-map-function.txt'), 'utf8'),
  'hydrate initial map lighting'));

edit('src/canvas.ts', s => {
  s = replaceOnce(s,
    '    const changedImage = this.map.imageUrl !== map.imageUrl;',
    '    const changedImage = this.map.imagePath !== map.imagePath;', 'avoid reload on signed URL refresh');
  return replaceOnce(s,
    '      this.drawGrid(ctx); ctx.restore();',
    [
      '      const intensity = Math.max(0, Math.min(100, Number(this.map.lightingIntensity ?? 0)));',
      "      const color = /^#[0-9a-f]{6}$/i.test(this.map.lightingColor ?? '') ? this.map.lightingColor : '#ffffff';",
      '      if (intensity > 0) {',
      '        ctx.save();',
      "        ctx.globalCompositeOperation = 'multiply';",
      '        ctx.globalAlpha = intensity / 100 * 0.72;',
      '        ctx.fillStyle = color;',
      '        ctx.fillRect(0, 0, this.map.width, this.map.height);',
      '        ctx.restore();',
      '      }',
      '      this.drawGrid(ctx); ctx.restore();'
    ].join('\n'), 'map-only ambient overlay');
});

edit('src/main.ts', s => {
  s = replaceOnce(s,
    '  updateMapGrid, updateTokenSize, uploadMapImage, uploadTokenImage, setShareAccessToken,',
    '  updateMapGrid, updateMapLighting, updateTokenSize, uploadMapImage, uploadTokenImage, setShareAccessToken,', 'lighting API import');
  s = replaceOnce(s,
    'let tokenPlacement: { mapId: string; x: number; y: number } | null = null;',
    'let tokenPlacement: { mapId: string; x: number; y: number } | null = null;\nlet lightingSaveTimers = new Map<string, number>();', 'lighting save timers');
  s = replaceOnce(s, 'function renderTabletop(): void {',
    readFileSync(resolve(root, 'source/lighting-ui-snippet.txt'), 'utf8') + 'function renderTabletop(): void {', 'lighting UI helpers');
  s = replaceOnce(s,
    '<button class="button button-icon" type="button" data-action="tabletop-menu"',
    '<button class="button button-icon" type="button" data-action="map-lighting" aria-label="Iluminação do mapa">☼</button>\n          <button class="button button-icon" type="button" data-action="tabletop-menu"', 'lighting toolbar button');
  s = replaceOnce(s,
    "  const action = target.dataset.action;\n  if (action === 'close-modal')",
    "  const action = target.dataset.action;\n  if (action === 'map-lighting') { toggleLightingPanel(); return; }\n  if (action === 'close-lighting') { closeLightingPanel(); return; }\n  if (action === 'lighting-preset') { const color = target.dataset.color; const intensity = Number(target.dataset.intensity); if (color && Number.isFinite(intensity)) setMapLighting(color, intensity); return; }\n  if (action === 'close-modal')", 'lighting toolbar actions');
  return replaceOnce(s,
    "root.addEventListener('click', async (event) => {",
    readFileSync(resolve(root, 'source/lighting-input-snippet.txt'), 'utf8') + "root.addEventListener('click', async (event) => {",
    'lighting input handling');
});

edit('public/styles.css', s => s + '\n' + readFileSync(resolve(root, 'source/lighting-css.txt'), 'utf8'));

console.log('Per-map ambient lighting UI, rendering and API patches applied.');
execFileSync(process.execPath, ['--test', 'source/map-lighting-contract.test.mjs'], { cwd: root, stdio: 'inherit' });
