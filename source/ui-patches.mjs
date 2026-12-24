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
    '    if (!token) {',
    '      const world = screenToMap(point, this.camera);',
    '      const size = this.map.gridSize;',
    '      const x = this.map.gridOffsetX + Math.floor((world.x - this.map.gridOffsetX) / size) * size;',
    '      const y = this.map.gridOffsetY + Math.floor((world.y - this.map.gridOffsetY) / size) * size;',
    '      const occupied = this.tokens.some(t => {',
    '        const p = this.previews.get(t.id) ?? t; const extent = t.sizeCells * size;',
    '        return x < p.x + extent && x + size > p.x && y < p.y + extent && y + size > p.y;',
    '      });',
    '      if (!occupied && x >= 0 && y >= 0 && x + size <= this.map.width && y + size <= this.map.height)',
    '        this.callbacks.onEmptyCell({ x, y });',
    '      return;',
    '    }',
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

edit('src/main.ts', s => s + "\nconst patoFrames: string[] = [\"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAGFBMVEWxAQSfAQORAQR8AQRjAQNNAgM3AQIkAQH7jqAgAAAAR0lEQVR42nWNwQ2AUAyFaNMBHiu4/26/G+hFj3IkIdTFHyUAmzYAYT43wsnKACKMbDjeHQJSUwKb7bdOl4ipDiKV+R79PvMAvdgK3pdq2NYAAAAASUVORK5CYII=\",\"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAGFBMVEWxAQSdAQOPAQN9AQRjAQNNAgM2AQIkAQGnmh/0AAAAR0lEQVR42mXNsRGAMBADwX2PC3i1QP+92R2YAIhQuIGurlPY7beKFZg5j0wVr9Qpu4dStBnsXhnQ8giM73tWWGG0llcC44ve8DkLWs1R4OUAAAAASUVORK5CYII=\",\"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAGFBMVEXl9ein9LZ17otO5mmnr5WJLC6cAQImAACUxWuwAAAAfklEQVR42gXBMQ4BQRiG4ff/jEozYy8wKDQKcQDZG0g4gcbptnEBcQTJOsD2EjONjv09j12gYJEA747pGeHdfDEbEK8mpuaGuGZgU+UGYDUUSsXsHr5eAHNVL1RAAQCXIBHj2IoWM4ZtSF53jB+0XB0ev/6IYO3PU0bAfpLhD4+sJaxpySL7AAAAAElFTkSuQmCC\",\"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAGFBMVEX09fSz98Jj7Hw95VukjHtlBgeWAAIsAAD5XpvAAAAAgElEQVR42iXBMQrCMBiG4bdfM0uCjg5pN3FSdLSHsHfwVHoV0RsIroKF7iaDiyD5HXye6sCfg3JktkeUU9t+B8QjhNCecVxXyTRHpcrPRBhcDsGyt4vAUs6Y4JUtgwDw5tUkkLd1vXP6LBiWYnNrKO/oqLv7ZOwRbNPYRwTqphF+sAcrrSO4lZoAAAAASUVORK5CYII=\",\"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAGFBMVEX19fS398Zj63w95Fumt5eWQURiAwRjAAHtEAqcAAAAh0lEQVR42gXBMQrCQBBA0b+TRVBS7NoJIiSItZhebDyIXsJLaeEBBHsba4MQsM9OENsd33Mn6LUGD+8z+w2efKl5yFpoY4z1DbFr1dsw77w5TfZdqLcYsuHuHvoklZlA0gTIYIqp7cRpYBosFE05Gc/oGmH5jOQfRePKV24PCKzS5wge2I6APxj9Mji+i/YjAAAAAElFTkSuQmCC\",\"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAGFBMVEX19PDD9clv64RB5l6+sYuYSUdnAwViAAHWcSdWAAAAhklEQVR42gXBMQrCMBSA4f+9BnSSJLNImzOIk9TJiyh4Oh28gLg7ueqg4Cg0KeImfX6f7MB6Dw66PesGhx0SF6mVdwohnVCOvjOZFmdCts+sqAUiyNlBl6vaTD2PktGVYjD0XlSLh8kvqrQxRLnWyvyZmuFLtVR3G+6bscIiv7YeB9KOPPwBqiAq8ZKXQUgAAAAASUVORK5CYII=\",\"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAGFBMVEX19PDD9sts64JA5l6zinBvBgiNAAEmAAC/KAKwAAAAhUlEQVR42iXBQQ4BMRiA0a9/u7KYTIelSKdrS3Y4BHdwAdfhKsItBIkm1qYzYSWT1sJ7asufgbRntEZIB+/7gHD31vojwrlscjfGJEXM70kQLBWok3nRRO0yonm0EQpDhtS5Suq2hKJXemm+DOxlKsyCr9PH6YWYa7rtEJjH5wYEZDV08APT1CnXaVOPggAAAABJRU5ErkJggg==\",\"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAGFBMVEX19PDD98tp7IE/5V2fh3ZvBQaMAAEnAAC3sskPAAAAf0lEQVR42iXBQQ4BMQCG0W/+6QHashSZ6RGEncwhHMIF5jpcRbgGEiP20wpLWgvvVVv+DOQd0w0i70P4DIhrcC4cECc7lucMkytiec0HJYeH6mi+jLFuSlHNLUVAFMgJqzZZsHkhdd557lYsh9Dmd1OvZc750iNYxUcPAnUT4AdMGirjrGH0VwAAAABJRU5ErkJggg==\",\"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAGFBMVEX09POz98Jj7Hw95VudgnFnBAWSAAEvAAHMCaXrAAAAg0lEQVR42iXBMQ4BQRiG4Xe/nVIxE61ibScqQiduoHIDhQu4DlcRbqBGYhO9+QuNwvwKz1Nt+QtQ9oQNohzattch7iml9kjgPMmuASqVPTKpC5aSW/STvng2w1XzMjcQANGjqgyKPq1XQZ8R3VjMLkPKu6kXCtdy2yGY5+caBFr2G/gBoaksnHz7mH8AAAAASUVORK5CYII=\"];\nlet patoFrame = 0;\nconst patoIcon = document.createElement('link');\npatoIcon.rel = 'icon';\npatoIcon.type = 'image/png';\npatoIcon.href = patoFrames[0]!;\ndocument.querySelectorAll('link[rel~=\"icon\"]').forEach(el => el.remove());\ndocument.head.appendChild(patoIcon);\nwindow.setInterval(() => {\n  patoFrame = (patoFrame + 1) % patoFrames.length;\n  patoIcon.href = patoFrames[patoFrame]!;\n  document.querySelectorAll<HTMLImageElement>('[data-pato-login-icon]').forEach(img => { img.src = patoFrames[patoFrame]!; });\n}, 100);\nfunction simplifyPatoLogin(): void {\n  const input = document.querySelector<HTMLInputElement>('input[type=\"password\"], input[name=\"accessKey\"], input[name=\"key\"]');\n  if (!input || input.dataset.patoLogin) return;\n  const form = input.closest('form');\n  if (!form) return;\n  input.dataset.patoLogin = 'true';\n  const heading = document.createElement('div');\n  heading.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:10px;margin:0 0 24px;font-size:28px;font-weight:700;';\n  const img = document.createElement('img');\n  img.dataset.patoLoginIcon = 'true'; img.src = patoFrames[patoFrame]!; img.alt = ''; img.width = 32; img.height = 32;\n  heading.append(img, document.createTextNode('Patotabletop'));\n  const parent = form.parentElement;\n  if (parent) parent.querySelectorAll('h1,h2,p').forEach(el => { if (!form.contains(el)) (el as HTMLElement).hidden = true; });\n  form.querySelectorAll('h1,h2,h3,p').forEach(el => { (el as HTMLElement).hidden = true; });\n  form.prepend(heading);\n  input.placeholder = 'Senha';\n  input.setAttribute('aria-label', 'Senha');\n}\nnew MutationObserver(simplifyPatoLogin).observe(document.body, { childList: true, subtree: true });\nsimplifyPatoLogin();\n" );


edit('src/main.ts', s => {
  s = s.replace('  patoIcon.href = patoFrames[patoFrame]!;', '  if (!document.querySelector("canvas")) patoIcon.href = patoFrames[patoFrame]!;');
  return s + `
function updatePatoPageIdentity(): void {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode as Text);
  for (const node of textNodes) {
    if (node.nodeValue?.trim() === 'Patotabletop') node.nodeValue = node.nodeValue.replace('Patotabletop', 'Pato Tabletop');
  }

  const isHome = !document.querySelector('canvas');
  if (isHome) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      if (el.children.length || el.dataset.patoMesaHidden) continue;
      if (el.textContent?.trim() !== 'Mesa') continue;
      const context = el.parentElement?.parentElement?.textContent ?? '';
      if (/Pato\\s*Tabletop/i.test(context)) {
        (el.parentElement ?? el).hidden = true;
        (el.parentElement ?? el).dataset.patoMesaHidden = 'true';
      }
    }
    if (!document.title || /mesa virtual|tabletop/i.test(document.title)) document.title = 'Pato Tabletop';
    return;
  }

  const canvas = Array.from(document.querySelectorAll<HTMLCanvasElement>('canvas'))
    .filter(item => item.width > 32 && item.height > 32)
    .sort((a, b) => (b.width * b.height) - (a.width * a.height))[0];
  const candidates = [
    document.querySelector<HTMLElement>('[data-map-name]')?.textContent,
    document.querySelector<HTMLInputElement>('input[name="mapName"], input[name="name"], input[aria-label*="nome" i]')?.value,
    ...Array.from(document.querySelectorAll<HTMLElement>('h1, h2, [data-map-title]')).map(el => el.textContent)
  ];
  const mapName = candidates.map(value => value?.trim()).find(value =>
    !!value && value.length <= 100 && !/^(pato tabletop|mesa|opções|configurações)$/i.test(value)
  );
  if (mapName) document.title = mapName + ' · Pato Tabletop';
  if (canvas) {
    try {
      const iconCanvas = document.createElement('canvas');
      iconCanvas.width = 64; iconCanvas.height = 64;
      const ctx = iconCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#171717'; ctx.fillRect(0, 0, 64, 64);
        const scale = Math.max(64 / canvas.width, 64 / canvas.height);
        const w = canvas.width * scale, h = canvas.height * scale;
        ctx.drawImage(canvas, (64 - w) / 2, (64 - h) / 2, w, h);
        const href = iconCanvas.toDataURL('image/png');
        let icon = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
        if (!icon) { icon = document.createElement('link'); icon.rel = 'icon'; document.head.appendChild(icon); }
        if (icon.href !== href) icon.href = href;
      }
    } catch { /* Canvas may be temporarily unavailable while the map loads. */ }
  }
}
let patoIdentityQueued = false;
const queuePatoIdentity = (): void => {
  if (patoIdentityQueued) return;
  patoIdentityQueued = true;
  requestAnimationFrame(() => { patoIdentityQueued = false; updatePatoPageIdentity(); });
};
new MutationObserver(queuePatoIdentity).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true });
window.setInterval(queuePatoIdentity, 1500);
queuePatoIdentity();
`);
});
