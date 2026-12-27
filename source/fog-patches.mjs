import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(".mesa-source");
function replaceOnce(source, before, after, label) {
  const index = source.indexOf(before);
  if (index < 0) throw new Error("Patch target not found: " + label);
  return source.slice(0, index) + after + source.slice(index + before.length);
}

let canvas = readFileSync(resolve(root, "src/canvas.ts"), "utf8");

// The fog is rendered with the cached map, but input belongs to a separate,
// transparent DOM surface. It never shares pointer events with the token canvas.
canvas = replaceOnce(
  canvas,
  "  private previews = new Map<string, Point>();\n",
  "  private previews = new Map<string, Point>();\n  private hiddenFogCells = new Set<string>();\n  private fogTool: 'hide' | 'reveal' | null = null;\n  private fogPointerId: number | null = null;\n  private fogChanged = false;\n  private fogInput: HTMLDivElement;\n",
  "fog state and independent input surface",
);

canvas = replaceOnce(
  canvas,
  "    this.ctx = context;\n    host.append(this.element);",
  "    this.ctx = context;\n    this.fogInput = document.createElement('div');\n    this.fogInput.className = 'fog-input-layer';\n    this.fogInput.setAttribute('aria-label', 'Pintura da névoa de guerra');\n    this.fogInput.style.pointerEvents = 'none';\n    host.append(this.element);\n    host.append(this.fogInput);",
  "create transparent fog input surface",
);

canvas = replaceOnce(
  canvas,
  "    this.element.addEventListener('pointercancel', this.onPointerCancel);",
  "    this.element.addEventListener('pointercancel', this.onPointerCancel);\n    this.fogInput.addEventListener('pointerdown', this.onFogPointerDown);\n    this.fogInput.addEventListener('pointermove', this.onFogPointerMove);\n    this.fogInput.addEventListener('pointerup', this.onFogPointerUp);\n    this.fogInput.addEventListener('pointercancel', this.onFogPointerCancel);\n    this.fogInput.addEventListener('wheel', this.onFogWheel, { passive: false });",
  "bind independent fog input events",
);

const controlsAnchor = "  getSelectedToken(): TokenRecord | null {";
canvas = replaceOnce(
  canvas,
  controlsAnchor,
  `  setFogCells(cells: string[]): void {
    this.hiddenFogCells = new Set(cells.filter((cell) => /^-?\\d+,-?\\d+$/.test(cell)));
    this.drawStatic();
    this.draw();
  }

  setFogTool(tool: 'hide' | 'reveal' | null): void {
    this.fogTool = tool;
    this.fogPointerId = null;
    this.fogChanged = false;
    this.pointers.clear();
    this.drag = null;
    this.pan = null;
    this.pinch = null;
    this.element.classList.remove('dragging');
    this.fogInput.style.pointerEvents = tool ? 'auto' : 'none';
    this.fogInput.classList.toggle('active', tool !== null);
  }

  private fogLocalPoint(event: PointerEvent): Point {
    const rect = this.fogInput.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private onFogPointerDown = (event: PointerEvent): void => {
    if (!this.fogTool || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    event.stopPropagation();
    this.fogPointerId = event.pointerId;
    this.fogChanged = false;
    this.fogInput.setPointerCapture(event.pointerId);
    this.paintFog(this.fogLocalPoint(event));
  };

  private onFogPointerMove = (event: PointerEvent): void => {
    if (!this.fogTool || this.fogPointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    this.paintFog(this.fogLocalPoint(event));
  };

  private commitFogStroke(): void {
    if (this.fogChanged) {
      window.dispatchEvent(new CustomEvent('mesa-fog-change', { detail: [...this.hiddenFogCells] }));
    }
    this.fogChanged = false;
    this.fogPointerId = null;
  }

  private onFogPointerUp = (event: PointerEvent): void => {
    if (this.fogPointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    this.commitFogStroke();
  };

  private onFogPointerCancel = (event: PointerEvent): void => {
    if (this.fogPointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    this.commitFogStroke();
  };

  private onFogWheel = (event: WheelEvent): void => {
    if (!this.fogTool) return;
    event.preventDefault();
    event.stopPropagation();
  };

  private paintFog(point: Point): void {
    if (!this.fogTool) return;
    const size = this.map.gridSize;
    if (size <= 0) return;
    const world = screenToMap(point, this.camera);
    const column = Math.floor((world.x - this.map.gridOffsetX) / size);
    const row = Math.floor((world.y - this.map.gridOffsetY) / size);
    const x = this.map.gridOffsetX + column * size;
    const y = this.map.gridOffsetY + row * size;
    if (x >= this.map.width || y >= this.map.height || x + size <= 0 || y + size <= 0) return;
    const key = column + ',' + row;
    const changed = this.fogTool === 'hide' ? !this.hiddenFogCells.has(key) : this.hiddenFogCells.has(key);
    if (!changed) return;
    if (this.fogTool === 'hide') this.hiddenFogCells.add(key);
    else this.hiddenFogCells.delete(key);
    this.fogChanged = true;
    this.drawStatic();
    this.draw();
  }

  getSelectedToken(): TokenRecord | null {`,
  "fog tool controls and independent pointer handlers",
);

canvas = replaceOnce(
  canvas,
  "    this.element.removeEventListener('pointercancel', this.onPointerCancel);",
  "    this.element.removeEventListener('pointercancel', this.onPointerCancel);\n    this.fogInput.removeEventListener('pointerdown', this.onFogPointerDown);\n    this.fogInput.removeEventListener('pointermove', this.onFogPointerMove);\n    this.fogInput.removeEventListener('pointerup', this.onFogPointerUp);\n    this.fogInput.removeEventListener('pointercancel', this.onFogPointerCancel);\n    this.fogInput.removeEventListener('wheel', this.onFogWheel);",
  "remove fog input listeners",
);
canvas = replaceOnce(canvas, "    this.element.remove();", "    this.element.remove();\n    this.fogInput.remove();", "remove fog input surface");

canvas = replaceOnce(
  canvas,
  "      this.drawGrid(ctx); ctx.restore();",
  "      this.drawGrid(ctx); this.drawFog(ctx); ctx.restore();",
  "draw fog into cached map layer",
);
canvas = replaceOnce(
  canvas,
  "  private drawGrid(ctx: CanvasRenderingContext2D): void {",
  `  private drawFog(ctx: CanvasRenderingContext2D): void {
    const size = this.map.gridSize;
    if (size <= 0 || this.hiddenFogCells.size === 0) return;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.94)';
    for (const key of this.hiddenFogCells) {
      const [columnText, rowText] = key.split(',');
      const column = Number(columnText);
      const row = Number(rowText);
      if (!Number.isInteger(column) || !Number.isInteger(row)) continue;
      const x = this.map.gridOffsetX + column * size;
      const y = this.map.gridOffsetY + row * size;
      if (x >= this.map.width || y >= this.map.height || x + size <= 0 || y + size <= 0) continue;
      const left = Math.max(0, x);
      const top = Math.max(0, y);
      ctx.fillRect(left, top, Math.min(size, this.map.width - left), Math.min(size, this.map.height - top));
    }
    ctx.restore();
  }

  private drawGrid(ctx: CanvasRenderingContext2D): void {`,
  "draw fog under the token layer",
);
writeFileSync(resolve(root, "src/canvas.ts"), canvas);

let main = readFileSync(resolve(root, "src/main.ts"), "utf8");
main = replaceOnce(
  main,
  "      <div class=\"canvas-tools\">",
  "      <div class=\"fog-tools\"><button class=\"button\" type=\"button\" data-action=\"fog-hide\">Ocultar</button><button class=\"button\" type=\"button\" data-action=\"fog-reveal\">Revelar</button></div>\\n      <div class=\"canvas-tools\">",
  "fog controls",
);
main = replaceOnce(
  main,
  "  connectRoom(snapshot.realtimeTopic);\n}\n\nfunction renderTabletop(): void {",
  "  connectRoom(snapshot.realtimeTopic);\n  void loadFogState();\n}\n\nfunction renderTabletop(): void {",
  "load saved fog when map opens",
);
main = replaceOnce(
  main,
  "function handleRealtimeEvent(event: RealtimeEvent): void {\n",
  "function handleRealtimeEvent(event: RealtimeEvent): void {\n  if (event.event === 'fog.changed') {\n    const cells = event.payload.hiddenCells;\n    if (Array.isArray(cells) && cells.every((cell) => typeof cell === 'string')) mapCanvas?.setFogCells(cells);\n    return;\n  }\n",
  "receive fog broadcasts",
);
main = replaceOnce(
  main,
  "  const action = target.dataset.action;\n",
  "  const action = target.dataset.action;\n  if (action === 'fog-hide' || action === 'fog-reveal') {\n    const next = action === 'fog-hide' ? 'hide' : 'reveal';\n    activeFogTool = activeFogTool === next ? null : next;\n    mapCanvas?.setFogTool(activeFogTool);\n    document.querySelector('[data-action=fog-hide]')?.classList.toggle('button-primary', activeFogTool === 'hide');\n    document.querySelector('[data-action=fog-reveal]')?.classList.toggle('button-primary', activeFogTool === 'reveal');\n    return;\n  }\n",
  "toggle fog tools",
);
main += `

try { localStorage.removeItem("pato.master-map-ids.v1"); } catch { /* Storage may be unavailable. */ }

let activeFogTool: 'hide' | 'reveal' | null = null;
window.addEventListener('mesa-fog-change', (event) => {
  const cells = (event as CustomEvent<unknown>).detail;
  if (Array.isArray(cells) && cells.every((cell) => typeof cell === 'string')) void saveFogState(cells);
});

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
  if (!activeMap) return;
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
.fog-input-layer { position: absolute; inset: 0; z-index: 2; pointer-events: none; touch-action: none; cursor: crosshair; }
.fog-input-layer.active { pointer-events: auto; }
@media (max-width: 720px) { .fog-tools { left: 10px; bottom: max(10px, env(safe-area-inset-bottom)); } }
`);
console.log("Fog input refactored to an independent pointer surface.");
