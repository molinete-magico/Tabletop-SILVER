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
  "  private previews = new Map<string, Point>();\n",
  "  private previews = new Map<string, Point>();\n  private hiddenFogCells = new Set<string>();\n  private fogTool: 'hide' | 'reveal' | null = null;\n  private fogPointerId: number | null = null;\n  private fogChanged = false;\n",
  "fog canvas state");
const clearPreviewPattern = /  clearPreview\(tokenId: string\): void \{[\s\S]*?\n  \}/;
const clearPreviewMatch = canvas.match(clearPreviewPattern);
if (!clearPreviewMatch) throw new Error("Patch target not found: fog canvas controls");
canvas = canvas.replace(clearPreviewPattern, clearPreviewMatch[0] + `

  setFogCells(cells: string[]): void {
    this.hiddenFogCells = new Set(cells.filter((cell) => /^\\d+,\\d+$/.test(cell)));
    this.draw();
  }

  setFogTool(tool: 'hide' | 'reveal' | null): void {
    this.fogTool = tool;
    this.fogPointerId = null;
    this.fogChanged = false;
    this.element.style.cursor = tool ? 'crosshair' : '';
  }
`);

canvas = replaceOnce(canvas,
  "      this.drawGrid(ctx); ctx.restore();",
  "      this.drawGrid(ctx); this.drawFog(ctx); ctx.restore();",
  "draw fog into cached map layer");
canvas = replaceOnce(canvas,
  "  private drawToken(ctx: CanvasRenderingContext2D, token: TokenRecord): void {",
  "  private drawFog(ctx: CanvasRenderingContext2D): void {\n    const size = this.map.gridSize;\n    if (size <= 0 || this.hiddenFogCells.size === 0) return;\n    ctx.save();\n    ctx.fillStyle = 'rgba(0, 0, 0, 0.94)';\n    for (const key of this.hiddenFogCells) {\n      const [columnText, rowText] = key.split(',');\n      const column = Number(columnText);\n      const row = Number(rowText);\n      if (!Number.isInteger(column) || !Number.isInteger(row)) continue;\n      const x = this.map.gridOffsetX + column * size;\n      const y = this.map.gridOffsetY + row * size;\n      if (x >= this.map.width || y >= this.map.height || x + size <= 0 || y + size <= 0) continue;\n      ctx.fillRect(Math.max(0, x), Math.max(0, y), Math.min(size, this.map.width - Math.max(0, x)), Math.min(size, this.map.height - Math.max(0, y)));\n    }\n    ctx.restore();\n  }\n\n  private paintFog(point: Point): void {\n    if (!this.fogTool) return;\n    const world = screenToMap(point, this.camera);\n    const size = this.map.gridSize;\n    const column = Math.floor((world.x - this.map.gridOffsetX) / size);\n    const row = Math.floor((world.y - this.map.gridOffsetY) / size);\n    const x = this.map.gridOffsetX + column * size;\n    const y = this.map.gridOffsetY + row * size;\n    if (column < 0 || row < 0 || x >= this.map.width || y >= this.map.height) return;\n    const key = column + ',' + row;\n    const changed = this.fogTool === 'hide' ? !this.hiddenFogCells.has(key) : this.hiddenFogCells.has(key);\n    if (!changed) return;\n    if (this.fogTool === 'hide') this.hiddenFogCells.add(key);\n    else this.hiddenFogCells.delete(key);\n    this.fogChanged = true;\n    this.drawStatic();\n    this.draw();\n  }\n\n  private drawToken(ctx: CanvasRenderingContext2D, token: TokenRecord): void {",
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
  "    this.pointers.delete(event.pointerId);\n    if (this.fogPointerId === event.pointerId) {\n      this.fogPointerId = null;\n      if (this.fogChanged) window.dispatchEvent(new CustomEvent('mesa-fog-change', { detail: [...this.hiddenFogCells] }));\n      this.fogChanged = false;\n      return;\n    }\n    if (this.pinch) {",
  "fog pointer commit");

writeFileSync(resolve(root, "src/canvas.ts"), canvas);

let main = readFileSync(resolve(root, "src/main.ts"), "utf8");