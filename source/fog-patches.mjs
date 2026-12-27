import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(".mesa-source");
function replaceOnce(source, pattern, replacement, label) {
  if (!(typeof pattern === "string" ? source.includes(pattern) : pattern.test(source))) {
    throw new Error("Patch target not found: " + label);
  }
  return source.replace(pattern, replacement);
}

let canvas = readFileSync(resolve(root, "src/canvas.ts"), "utf8");
canvas = replaceOnce(canvas,
  "  onSelectToken: (token: TokenRecord | null, screenPoint?: Point) => void;\n",
  "  onSelectToken: (token: TokenRecord | null, screenPoint?: Point) => void;\n  onFogChange: (hiddenCells: string[]) => void;\n",
  "fog canvas callback");
canvas = replaceOnce(canvas,
  "  private previews = new Map<string, Point>();\n",
  "  private previews = new Map<string, Point>();\n  private hiddenFogCells = new Set<string>();\n  private fogTool: 'hide' | 'reveal' | null = null;\n  private fogPointerId: number | null = null;\n  private fogChanged = false;\n",
  "fog canvas state");
canvas = replaceOnce(canvas,
  "  clearPreview(tokenId: string): void {\n    this.previews.delete(tokenId);\n    this.draw();\n  }\n",
  "  clearPreview(tokenId: string): void {\n    this.previews.delete(tokenId);\n    this.draw();\n  }\n\n  setFogCells(cells: string[]): void {\n    this.hiddenFogCells = new Set(cells.filter((cell) => /^\\d+,\\d+$/.test(cell)));\n    this.draw();\n  }\n\n  setFogTool(tool: 'hide' | 'reveal' | null): void {\n    this.fogTool = tool;\n    this.fogPointerId = null;\n    this.fogChanged = false;\n    this.element.style.cursor = tool ? 'crosshair' : '';\n  }\n",
  "fog canvas controls");
canvas = replaceOnce(canvas,
  "      this.drawGrid(ctx);\n      for (const token of this.tokens) this.drawToken(ctx, token);",
  "      this.drawGrid(ctx);\n      this.drawFog(ctx);\n      for (const token of this.tokens) this.drawToken(ctx, token);",
  "draw fog before tokens");
canvas = replaceOnce(canvas,
  "  private drawToken(ctx: CanvasRenderingContext2D, token: TokenRecord): void {",
  "  private drawFog(ctx: CanvasRenderingContext2D): void {\n    const size = this.map.gridSize;\n    if (size <= 0 || this.hiddenFogCells.size === 0) return;\n    ctx.save();\n    ctx.fillStyle = 'rgba(0, 0, 0, 0.94)';\n    for (const key of this.hiddenFogCells) {\n      const [columnText, rowText] = key.split(',');\n      const column = Number(columnText);\n      const row = Number(rowText);\n      if (!Number.isInteger(column) || !Number.isInteger(row)) continue;\n      const x = this.map.gridOffsetX + column * size;\n      const y = this.map.gridOffsetY + row * size;\n      if (x >= this.map.width || y >= this.map.height || x + size <= 0 || y + size <= 0) continue;\n      ctx.fillRect(Math.max(0, x), Math.max(0, y), Math.min(size, this.map.width - Math.max(0, x)), Math.min(size, this.map.height - Math.max(0, y)));\n    }\n    ctx.restore();\n  }\n\n  private paintFog(point: Point): void {\n    if (!this.fogTool) return;\n    const world = screenToMap(point, this.camera);\n    const size = this.map.gridSize;\n    const column = Math.floor((world.x - this.map.gridOffsetX) / size);\n    const row = Math.floor((world.y - this.map.gridOffsetY) / size);\n    const x = this.map.gridOffsetX + column * size;\n    const y = this.map.gridOffsetY + row * size;\n    if (column < 0 || row < 0 || x >= this.map.width || y >= this.map.height) return;\n    const key = column + ',' + row;\n    const changed = this.fogTool === 'hide' ? !this.hiddenFogCells.has(key) : this.hiddenFogCells.has(key);\n    if (!changed) return;\n    if (this.fogTool === 'hide') this.hiddenFogCells.add(key);\n    else this.hiddenFogCells.delete(key);\n    this.fogChanged = true;\n    this.draw();\n  }\n\n  private drawToken(ctx: CanvasRenderingContext2D, token: TokenRecord): void {",
  "fog draw and painting");
canvas = replaceOnce(canvas,
  "    this.pointers.set(event.pointerId, point);\n\n    if (this.pointers.size >= 2) {",
  "    this.pointers.set(event.pointerId, point);\n\n    if (this.fogTool && (event.button === 0 || event.pointerType !== 'mouse')) {\n      this.fogPointerId = event.pointerId;\n      this.fogChanged = false;\n      this.paintFog(point);\n      return;\n    }\n\n    if (this.pointers.size >= 2) {",
  "fog pointer start");
canvas = replaceOnce(canvas,
  "    if (this.pointers.has(event.pointerId)) this.pointers.set(event.pointerId, point);\n\n    if (this.pinch && this.pointers.size >= 2) {",
  "    if (this.pointers.has(event.pointerId)) this.pointers.set(event.pointerId, point);\n\n    if (this.fogPointerId === event.pointerId) { this.paintFog(point); return; }\n\n    if (this.pinch && this.pointers.size >= 2) {",
  "fog pointer move");
canvas = replaceOnce(canvas,
  "    this.pointers.delete(event.pointerId);\n    if (this.pinch) {",
  "    this.pointers.delete(event.pointerId);\n    if (this.fogPointerId === event.pointerId) {\n      this.fogPointerId = null;\n      if (this.fogChanged) this.callbacks.onFogChange([...this.hiddenFogCells]);\n      this.fogChanged = false;\n      return;\n    }\n    if (this.pinch) {",
  "fog pointer commit");
canvas = replaceOnce(canvas,
  "  private onPointerCancel = (event: PointerEvent): void => {\n    this.pointers.delete(event.pointerId);",
  "  private onPointerCancel = (event: PointerEvent): void => {\n    this.pointers.delete(event.pointerId);\n    if (this.fogPointerId === event.pointerId) {\n      this.fogPointerId = null;\n      if (this.fogChanged) this.callbacks.onFogChange([...this.hiddenFogCells]);\n      this.fogChanged = false;\n      return;\n    }",
  "fog pointer cancel");
writeFileSync(resolve(root, "src/canvas.ts"), canvas);

let main = readFileSync(resolve(root, "src/main.ts"), "utf8");
main = replaceOnce(main,
  "      <div class=\"canvas-tools\">",
  "      ${isMasterMap(activeMap.id) ? `<div class=\"fog-tools\"><button class=\"button\" type=\"button\" data-action=\"fog-hide\">Ocultar</button><button class=\"button\" type=\"button\" data-action=\"fog-reveal\">Revelar</button></div>` : ''}\n      <div class=\"canvas-tools\">",
  "master fog controls");
main = replaceOnce(main,
  "    onSelectToken: (token, point) => {\n",
  "    onFogChange: (cells) => { void saveFogState(cells); },\n    onSelectToken: (token, point) => {\n",
  "fog save callback");
main = replaceOnce(main,
  "  connectRoom(snapshot.realtimeTopic);\n}\n\nfunction renderTabletop(): void {",
  "  connectRoom(snapshot.realtimeTopic);\n  void loadFogState();\n}\n\nfunction renderTabletop(): void {",
  "load fog after opening map");
main = replaceOnce(main,
  "function handleRealtimeEvent(event: RealtimeEvent): void {\n",
  "function handleRealtimeEvent(event: RealtimeEvent): void {\n  if (event.event === 'fog.changed') {\n    const cells = event.payload.hiddenCells;\n    if (Array.isArray(cells) && cells.every((cell) => typeof cell === 'string')) mapCanvas?.setFogCells(cells);\n    return;\n  }\n",
  "receive fog broadcast");
main = replaceOnce(main,
  "  const action = target.dataset.action;\n",
  "  const action = target.dataset.action;\n  if (action === 'fog-hide' || action === 'fog-reveal') {\n    const next = action === 'fog-hide' ? 'hide' : 'reveal';\n    activeFogTool = activeFogTool === next ? null : next;\n    mapCanvas?.setFogTool(activeFogTool);\n    document.querySelector('[data-action=\\"fog-hide\\"]')?.classList.toggle('button-primary', activeFogTool === 'hide');\n    document.querySelector('[data-action=\\"fog-reveal\\"]')?.classList.toggle('button-primary', activeFogTool === 'reveal');\n    return;\n  }\n",
  "fog tool actions");
main += `

// Fog is stored once per map and broadcast to everyone currently viewing it.
let activeFogTool: 'hide' | 'reveal' | null = null;

async function loadFogState(): Promise<void> {
  if (!activeMap) return;
  const mapId = activeMap.id;
  try {
    const headers: Record<string, string> = {};
    if (shareToken) headers['x-share-token'] = shareToken;
    const response = await fetch('/api/maps/' + encodeURIComponent(mapId) + '/fog', {
      method: 'GET', credentials: 'same-origin', headers,
    });
    if (!response.ok) throw new Error('Não foi possível carregar a névoa.');
    const result = await response.json() as { hiddenCells?: unknown };
    if (activeMap?.id === mapId && Array.isArray(result.hiddenCells)
      && result.hiddenCells.every((cell) => typeof cell === 'string')) {
      mapCanvas?.setFogCells(result.hiddenCells);
    }
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Não foi possível carregar a névoa.');
  }
}

async function saveFogState(cells: string[]): Promise<void> {
  if (!activeMap || !isMasterMap(activeMap.id)) return;
  const mapId = activeMap.id;
  try {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (shareToken) headers['x-share-token'] = shareToken;
    const response = await fetch('/api/maps/' + encodeURIComponent(mapId) + '/fog', {
      method: 'PUT', credentials: 'same-origin', headers, body: JSON.stringify({ hiddenCells: cells }),
    });
    if (!response.ok) throw new Error('Não foi possível salvar a névoa.');
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Não foi possível salvar a névoa.');
  }
}
`;
writeFileSync(resolve(root, "src/main.ts"), main);

appendFileSync(resolve(root, "public/styles.css"), `

.fog-tools { position: absolute; z-index: 6; left: 16px; bottom: max(16px, env(safe-area-inset-bottom)); display: flex; gap: 5px; padding: 5px; border: 1px solid #242424; border-radius: 8px; background: rgba(13,13,13,.94); }
.fog-tools .button { min-width: 66px; }
@media (max-width: 720px) { .fog-tools { left: 10px; bottom: max(10px, env(safe-area-inset-bottom)); } }
`);
console.log("Shared fog-of-war tools and canvas rendering applied.");
