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
  s = replaceOnce(s,
    '  setToken(token: TokenRecord): void {',
    '  setLighting(color: string, intensity: number): void {\n    if (!/^#[0-9a-f]{6}$/i.test(color)) return;\n    this.map = { ...this.map, lightingColor: color.toLowerCase(), lightingIntensity: Math.max(0, Math.min(100, Math.round(intensity))) };\n    this.draw();\n  }\n\n  setToken(token: TokenRecord): void {', 'lighting-only canvas update');
  s = replaceOnce(s,
    '  private draw(): void {\n    if (this.drawFrame !== null) cancelAnimationFrame(this.drawFrame);',
    '  private draw(): void {\n    if (this.drawFrame !== null) return;', 'coalesce visible canvas frames');
  s = replaceOnce(s,
    '      this.drawGrid(ctx); ctx.restore();',
    '      ctx.restore();', 'keep grid out of the cached map bitmap');
  return replaceOnce(s,
    '    if (this.staticElement.width > 0 && this.staticElement.height > 0) ctx.drawImage(this.staticElement, 0, 0, this.width, this.height);\n    ctx.save(); ctx.translate(this.camera.x,this.camera.y); ctx.scale(this.camera.scale,this.camera.scale);',
    "    if (this.staticElement.width > 0 && this.staticElement.height > 0) ctx.drawImage(this.staticElement, 0, 0, this.width, this.height);\n    const intensity = Math.max(0, Math.min(100, Number(this.map.lightingIntensity ?? 0)));\n    const color = /^#[0-9a-f]{6}$/i.test(this.map.lightingColor ?? '') ? this.map.lightingColor : '#ffffff';\n    if (intensity > 0) {\n      ctx.save();\n      ctx.translate(this.camera.x, this.camera.y);\n      ctx.scale(this.camera.scale, this.camera.scale);\n      ctx.globalCompositeOperation = 'multiply';\n      ctx.globalAlpha = intensity / 100 * 0.72;\n      ctx.fillStyle = color;\n      ctx.fillRect(0, 0, this.map.width, this.map.height);\n      ctx.restore();\n    }\n    ctx.save(); ctx.translate(this.camera.x,this.camera.y); ctx.scale(this.camera.scale,this.camera.scale);\n    this.drawGrid(ctx);", 'composite lighting before grid and tokens');
});
edit('src/canvas.ts', s => replaceOnce(s,
  `    }\n    ctx.restore();\n\n    ctx.save();\n    ctx.beginPath();\n    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);\n    ctx.strokeStyle = this.selectedIds.has(token.id)`,
  `    }\n    const intensity = Math.max(0, Math.min(100, Number(this.map.lightingIntensity ?? 0)));\n    const color = /^#[0-9a-f]{6}$/i.test(this.map.lightingColor ?? '') ? this.map.lightingColor : '#ffffff';\n    if (intensity > 0) {\n      ctx.globalCompositeOperation = 'multiply';\n      ctx.globalAlpha = intensity / 100 * 0.72 * 0.5;\n      ctx.fillStyle = color;\n      ctx.fillRect(centerX - size / 2, centerY - size / 2, size, size);\n    }\n    ctx.restore();\n\n    ctx.save();\n    ctx.beginPath();\n    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);\n    ctx.strokeStyle = this.selectedIds.has(token.id)`,
  'apply half-strength lighting inside token mask'));
edit('src/main.ts', s => {
  s = replaceOnce(s,
    'const nextMap = sameMapRender && current ? { ...snapshot.map, imageUrl: current.imageUrl } : snapshot.map;',
    'const nextMap = withLightingDraft(sameMapRender && current ? { ...snapshot.map, imageUrl: current.imageUrl } : snapshot.map);',
    'preserve active lighting draft across snapshots');
  s = replaceOnce(s,
    'if (activeMap) activeMap = { ...activeMap, revision: activeRevision, realtimeTopic: delta.realtimeTopic };',
    'if (activeMap) activeMap = withLightingDraft({ ...activeMap, revision: activeRevision, realtimeTopic: delta.realtimeTopic });',
    'preserve active lighting draft across realtime deltas');
  s = replaceOnce(s,
    'activeMap = { ...activeMap, ...(event.payload as Partial<MapRecord>) };',
    'activeMap = withLightingDraft({ ...activeMap, ...(event.payload as Partial<MapRecord>) });',
    'preserve active lighting draft across map events');
  s = replaceOnce(s,
    '  updateMapGrid, updateTokenSize, uploadMapImage, uploadTokenImage, setShareAccessToken,',
    '  updateMapGrid, updateMapLighting, updateTokenSize, uploadMapImage, uploadTokenImage, setShareAccessToken,', 'lighting API import');
  s = replaceOnce(s,
    'let tokenPlacement: { mapId: string; x: number; y: number } | null = null;',
    'let tokenPlacement: { mapId: string; x: number; y: number } | null = null;\nlet lightingSaveTimers = new Map<string, number>();\nlet lightingDraft: { mapId: string; color: string; intensity: number } | null = null;', 'lighting save timers and draft');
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
