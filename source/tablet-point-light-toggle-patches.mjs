import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(process.cwd(), '.mesa-source');
function edit(file, fn) {
  const path = resolve(root, file);
  const before = readFileSync(path, 'utf8');
  const after = fn(before);
  if (before === after) throw new Error('Tablet light toggle patch made no changes: ' + file);
  writeFileSync(path, after);
}
function once(source, before, after, label) {
  const index = source.indexOf(before);
  if (index < 0) throw new Error('Tablet light toggle target missing: ' + label);
  return source.slice(0, index) + after + source.slice(index + before.length);
}

edit('src/canvas.ts', source => {
  source = once(
    source,
    '  private pointLightBuffers:{mask:HTMLCanvasElement;restored:HTMLCanvasElement;tokens:HTMLCanvasElement;signature:string}|null=null;',
    "  private pointLightBuffers:{mask:HTMLCanvasElement;restored:HTMLCanvasElement;tokens:HTMLCanvasElement;signature:string}|null=null;\n  private pointLightsVisible = (() => { try { return localStorage.getItem('tabletop.pointLightsVisible') !== 'false'; } catch { return true; } })();",
    'device-local visibility state',
  );
  source = once(
    source,
    '  setPointLights(pointLights:import(\'./types.js\').MapPointLight[]):void{',
    "  getPointLightsVisible():boolean{return this.pointLightsVisible;}\n  setPointLightsVisible(visible:boolean):void{if(this.pointLightsVisible===visible)return;this.pointLightsVisible=visible;try{localStorage.setItem('tabletop.pointLightsVisible',String(visible));}catch{}this.drawStatic();this.draw();}\n  setPointLights(pointLights:import('./types.js').MapPointLight[]):void{",
    'canvas visibility API',
  );
  source = once(
    source,
    '  private drawPointLights(ctx:CanvasRenderingContext2D):void{',
    '  private drawPointLights(ctx:CanvasRenderingContext2D):void{\n    if(!this.pointLightsVisible)return;',
    'skip map light composition when locally hidden',
  );
  source = once(
    source,
    '    if(tokenLights){',
    '    if(this.pointLightsVisible&&tokenLights){',
    'skip token illumination when locally hidden',
  );
  return source;
});

edit('src/main.ts', source => source + `

// Tablet-only, device-local switch. Hiding lights here never changes the shared map data.
function syncTabletPointLightToggle(): void {
  const canvas = document.querySelector('#tabletop canvas');
  let button = document.querySelector<HTMLButtonElement>('[data-tablet-point-light-toggle]');
  const isTablet = window.matchMedia('(min-width: 600px) and (pointer: coarse)').matches
    || (navigator.maxTouchPoints > 0 && window.innerWidth >= 600);
  if (!canvas || !isTablet) {
    button?.remove();
    return;
  }
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.dataset.tabletPointLightToggle = 'true';
    button.style.cssText = 'position:fixed;right:14px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:10000;padding:10px 14px;border:1px solid rgba(255,255,255,.18);border-radius:999px;background:rgba(24,24,24,.94);color:#fff;font:600 13px/1.2 system-ui,sans-serif;box-shadow:0 3px 14px rgba(0,0,0,.28);touch-action:manipulation;cursor:pointer;pointer-events:auto;';
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      const next = !(mapCanvas?.getPointLightsVisible() ?? true);
      mapCanvas?.setPointLightsVisible(next);
      syncTabletPointLightToggle();
    });
    document.body.append(button);
  }
  const visible = mapCanvas?.getPointLightsVisible() ?? true;
  button.textContent = visible ? 'Ocultar luzes' : 'Mostrar luzes';
  button.setAttribute('aria-label', visible ? 'Ocultar luzes neste tablet' : 'Mostrar luzes neste tablet');
  button.setAttribute('aria-pressed', String(visible));
}
const tabletPointLightToggleObserver = new MutationObserver(syncTabletPointLightToggle);
tabletPointLightToggleObserver.observe(document.body, { childList: true, subtree: true });
window.addEventListener('resize', syncTabletPointLightToggle);
window.addEventListener('orientationchange', syncTabletPointLightToggle);
syncTabletPointLightToggle();
`);
console.log('Tablet-local point-light visibility toggle applied.');
