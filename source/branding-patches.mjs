import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = resolve('.mesa-source/src/main.ts');
let source = readFileSync(file, 'utf8');
source += `

function applyPatoBranding(): void {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);

  for (const node of nodes) {
    const value = node.nodeValue?.trim();
    if (value === 'Patotabletop' || value === 'Pato tabletop') {
      node.nodeValue = node.nodeValue!.replace(value, 'Pato Tabletop');
    }
    if (value === 'Mesa') {
      const element = node.parentElement;
      if (element) element.hidden = true;
    }
    if (value === 'M') {
      const element = node.parentElement;
      if (element && !element.closest('canvas, .map-canvas, [data-map-canvas]')) {
        const rect = element.getBoundingClientRect();
        if (rect.width < 160 && rect.height < 160) element.hidden = true;
      }
    }
  }

  document.querySelectorAll<HTMLElement>(
    '.brand-mark, .logo-mark, .brand-icon, .logo-icon, .brand-symbol, .logo-symbol, [data-brand-mark], [data-logo-mark]'
  ).forEach(el => { el.hidden = true; });
  document.querySelectorAll<HTMLElement>('.login-mark').forEach(el => el.remove());
  document.querySelectorAll<HTMLElement>('body *').forEach(el => {
    if (el.children.length === 0 && el.textContent?.trim() === 'M' &&
        !el.closest('canvas, .map-canvas, [data-map-canvas]')) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 160 && rect.height < 160) el.hidden = true;
    }
  });
  document.querySelectorAll<HTMLImageElement>('img[alt="M"], img[aria-label="M"]').forEach(el => { el.hidden = true; });
  document.querySelectorAll<SVGElement>('svg[aria-label="M"], svg[title="M"]').forEach(el => { el.style.display = 'none'; });

  if (!document.querySelector('canvas') && /mesa virtual|^mesa$/i.test(document.title)) {
    document.title = 'Pato Tabletop';
  }
}

function setRoundPatoFavicon(): void {
  if (typeof patoFrames === 'undefined' || !patoFrames.length) return;
  const frame = patoFrames[patoFrame] ?? patoFrames[0]!;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><defs><clipPath id="c"><circle cx="32" cy="32" r="31"/></clipPath></defs><circle cx="32" cy="32" r="32" fill="#171717"/><image href="' + frame + '" x="0" y="0" width="64" height="64" preserveAspectRatio="xMidYMid slice" clip-path="url(#c)"/></svg>';
  let icon = document.querySelector<HTMLLinkElement>('link[data-pato-round-favicon]');
  if (!icon) {
    document.querySelectorAll('link[rel~="icon"]').forEach(el => el.remove());
    icon = document.createElement('link');
    icon.rel = 'icon';
    icon.type = 'image/svg+xml';
    icon.dataset.patoRoundFavicon = 'true';
    document.head.appendChild(icon);
  }
  icon.href = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

let brandingQueued = false;
const queuePatoBranding = (): void => {
  if (brandingQueued) return;
  brandingQueued = true;
  requestAnimationFrame(() => {
    brandingQueued = false;
    applyPatoBranding();
    setRoundPatoFavicon();
  });
};

new MutationObserver(queuePatoBranding).observe(document.documentElement, {
  childList: true,
  subtree: true,
  characterData: true
});
queuePatoBranding();
`;
writeFileSync(file, source);
console.log('Pato Tabletop branding and round favicon applied.');
