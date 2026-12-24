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
      if (element && !element.dataset.patoSubtitleRemoved) {
        element.hidden = true;
        element.dataset.patoSubtitleRemoved = 'true';
      }
    }
  }

  if (!document.querySelector('canvas') && /mesa virtual|^mesa$/i.test(document.title)) {
    document.title = 'Pato Tabletop';
  }
}

let brandingQueued = false;
const queuePatoBranding = (): void => {
  if (brandingQueued) return;
  brandingQueued = true;
  requestAnimationFrame(() => {
    brandingQueued = false;
    applyPatoBranding();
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
console.log('Pato Tabletop branding applied.');
