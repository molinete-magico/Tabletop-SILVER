import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const root = resolve('.mesa-source');
function edit(file, fn) {
  const path = resolve(root, file);
  writeFileSync(path, fn(readFileSync(path, 'utf8')));
}
function replace(s, a, b) {
  if (!s.includes(a)) throw new Error('Missing UI patch target: ' + a.slice(0, 100));
  return s.replace(a, b);
}
edit('src/canvas.ts', s => {
  s = replace(s, '  onSelectToken: (token: TokenRecord | null, screenPoint?: Point) => void;', '  onSelectToken: (token: TokenRecord | null, screenPoint?: Point) => void;\n  onTokenMenu: (token: TokenRecord, screenPoint: Point) => void;\n  onEmptyCell: (position: Point) => void;');
  s = replace(s, '  private selectedId: string | null = null;', '  private selectedId: string | null = null;\n  private holdTimer: number | null = null;\n  private holdPointer: number | null = null;');
  s = replace(s, "    this.element.addEventListener('pointerdown', this.onPointerDown);", "    this.element.addEventListener('contextmenu', this.onContextMenu);\n    this.element.addEventListener('pointerdown', this.onPointerDown);");
  s = replace(s, "    this.element.removeEventListener('pointerdown', this.onPointerDown);", "    this.clearHold();\n    this.element.removeEventListener('contextmenu', this.onContextMenu);\n    this.element.removeEventListener('pointerdown', this.onPointerDown);");
  s = replace(s, '  private onPointerDown = (event: PointerEvent): void => {', [
    '  private clearHold(): void {',
    '    if (this.holdTimer !== null) window.clearTimeout(this.holdTimer);',
    '    this.holdTimer = null; this.holdPointer = null;',
    '  }',
    '  private onContextMenu = (event: MouseEvent): void => {',
    '    event.preventDefault();',
    '    const rect = this.element.getBoundingClientRect();',
    '    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };',
    '    const token = this.hitToken(point);',
    '    if (!token) return;',
    '    this.clearHold(); this.select(token);',
    '    this.callbacks.onTokenMenu(token, point);',
    '  };',
    '  private onPointerDown = (event: PointerEvent): void => {'
  ].join('\n'));
  s = replace(s, '      this.select(token, point);', [
    '      this.select(token);',
    '      if (event.pointerType === "touch" || event.pointerType === "pen") {',
    '        this.clearHold(); this.holdPointer = event.pointerId;',
    '        this.holdTimer = window.setTimeout(() => {',
    '          this.holdTimer = null; this.holdPointer = null;',
    '          if (this.drag?.pointerId !== event.pointerId || this.drag.moved) return;',
    '          this.drag = null; this.element.classList.remove("dragging");',
    '          this.callbacks.onTokenMenu(token, point);',
    '        }, 550);',
    '      }'
  ].join('\n'));
  s = replace(s, '    if (this.pointers.size >= 2) {', '    if (this.pointers.size >= 2) {\n      this.clearHold();');
  s = replace(s, '      if (distance > 3) this.drag.moved = true;', '      if (distance > 3) { this.drag.moved = true; this.clearHold(); }');
  s = replace(s, '    const point = this.localPoint(event);\n    this.pointers.delete(event.pointerId);', '    const point = this.localPoint(event);\n    if (this.holdPointer === event.pointerId) this.clearHold();\n    this.pointers.delete(event.pointerId);');
  s = replace(s, '      } else {\n        this.callbacks.onSelectToken(token, point);\n      }', '      }');
  s = replace(s, '    if (this.pan && this.pan.pointerId === event.pointerId) {\n      this.pan = null;', [
    '    if (this.pan && this.pan.pointerId === event.pointerId) {',
    '      const distance = Math.hypot(point.x - this.pan.start.x, point.y - this.pan.start.y);',
    '      if (distance <= 4) {',
    '        const world = screenToMap(point, this.camera);',
    '        const size = this.map.gridSize;',
    '        const x = this.map.gridOffsetX + Math.floor((world.x - this.map.gridOffsetX) / size) * size;',
    '        const y = this.map.gridOffsetY + Math.floor((world.y - this.map.gridOffsetY) / size) * size;',
    '        const occupied = this.tokens.some(t => {',
    '          const p = this.previews.get(t.id) ?? t; const extent = t.sizeCells * size;',
    '          return x < p.x + extent && x + size > p.x && y < p.y + extent && y + size > p.y;',
    '        });',
    '        if (!occupied && x >= 0 && y >= 0 && x + size <= this.map.width && y + size <= this.map.height)',
    '          this.callbacks.onEmptyCell({ x, y });',
    '      }',
    '      this.pan = null;'
  ].join('\n'));
  s = replace(s, '  private onPointerCancel = (event: PointerEvent): void => {', '  private onPointerCancel = (event: PointerEvent): void => {\n    this.clearHold();');
  return s;
});
edit('src/main.ts', s => {
  s = replace(s, "let currentConnection: ConnectionState = 'connecting';", "let currentConnection: ConnectionState = 'connecting';\nlet tokenPlacement: { mapId: string; x: number; y: number } | null = null;");
  s = replace(s, "  const dot = document.querySelector<HTMLElement>('#connection-dot');\n  const label = document.querySelector<HTMLElement>('#connection-label');\n  if (dot) dot.classList.toggle('offline', state !== 'connected');\n  if (label) label.textContent = state === 'connected' ? 'Conectado' : state === 'connecting' ? 'Conectando' : 'Reconectando';\n", '');
  s = replace(s, '          <span class="status-dot" id="connection-dot"></span>\n          <span class="connection-label" id="connection-label">Conectando</span>\n', '');
  s = replace(s, '    onSelectToken: (token, point) => {\n      if (token && point) showTokenPopover(token, point);\n      else closeTokenPopover();\n    },', [
    '    onSelectToken: () => { closeTokenPopover(); },',
    '    onTokenMenu: (token, point) => { showTokenPopover(token, point); },',
    '    onEmptyCell: (position) => {',
    '      if (!activeMap) return;',
    '      tokenPlacement = { mapId: activeMap.id, ...position };',
    '      tokenFileInput!.click();',
    '    },'
  ].join('\n'));
  s = replace(s, "  if (action === 'add-token') { tokenFileInput!.click(); return; }", "  if (action === 'add-token') { tokenPlacement = null; tokenFileInput!.click(); return; }");
  s = replace(s, "  let uploadedPath = '';\n  try {\n    toast('Enviando token…');", "  const placement = tokenPlacement;\n  tokenPlacement = null;\n  let uploadedPath = '';\n  try {\n    toast('Enviando token…');");
  s = replace(s, '    const center = { x: activeMap.width / 2, y: activeMap.height / 2 };', '    const center = placement?.mapId === activeMap.id ? placement : { x: activeMap.width / 2, y: activeMap.height / 2 };');
  s = replace(s, "  tokenFileInput.value = '';\n  if (file) void selectTokenFile(file);", "  tokenFileInput.value = '';\n  if (file) void selectTokenFile(file);\n  else tokenPlacement = null;");
  return s;
});
console.log('Contextual token interactions patched.');

edit("src/main.ts", s => {
  s = replace(s, "  const cards = maps.map((map) =>", "  const cardsFor = (items: MapRecord[]) => items.map((map) =>");
  s = replace(s, "  root!.innerHTML = `\n    <main class=\"app-shell\">\n      <section class=\"library\">\n        <header class=\"library-header\">", "  const lastUsed = (map: MapRecord) => Date.parse(map.updatedAt ?? map.createdAt ?? \"\") || 0;\n  const sorted = [...maps].sort((a, b) => lastUsed(b) - lastUsed(a));\n  const cutoff = Date.now() - 86400000;\n  const recent = sorted.filter(map => lastUsed(map) >= cutoff);\n  const previous = sorted.filter(map => lastUsed(map) < cutoff);\n  root!.innerHTML = `\n    <main class=\"app-shell\">\n      <section class=\"library\">\n        <header class=\"library-header\">");
  s = replace(s, "${maps.length ? `<div class=\"map-grid\">${cards}</div>` :", "${maps.length ? `${recent.length ? `<h2 class=\"section-title\">Recentes</h2><div class=\"map-grid\">${cardsFor(recent)}</div>` : \"\"}${previous.length ? `<h2 class=\"section-title\">Mesas anteriores</h2><div class=\"map-grid\">${cardsFor(previous)}</div>` : \"\"}` :");
  return s;
});
