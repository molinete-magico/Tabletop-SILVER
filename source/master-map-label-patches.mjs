import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const file = resolve(".mesa-source/src/main.ts");
let source = readFileSync(file, "utf8");
source += `

const masterMapStorageKey = "pato.master-map-ids.v1";
function isMasterMap(mapId: string): boolean {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(masterMapStorageKey) ?? "[]");
    return Array.isArray(value) && value.includes(mapId);
  } catch { return false; }
}

function rememberMasterMap(mapId: string): void {
  if (!mapId) return;
  try {
    const value: unknown = JSON.parse(localStorage.getItem(masterMapStorageKey) ?? "[]");
    const ids = new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : []);
    ids.add(mapId);
    localStorage.setItem(masterMapStorageKey, JSON.stringify([...ids]));
  } catch { /* Local master marker is only a convenience. */ }
}

// Remember maps created in this browser and mark them in the library.
(() => {
  const readIds = (): string[] => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(masterMapStorageKey) ?? "[]");
      return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
    } catch { return []; }
  };

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const response = await originalFetch(input, init);
    if (method === "POST") {
      try {
        const path = new URL(rawUrl, location.href).pathname.replace(/\\/$/, "");
        if (/\\/maps$/.test(path)) {
          void response.clone().json().then((payload: unknown) => {
            if (!payload || typeof payload !== "object") return;
            const map = (payload as { map?: { id?: unknown } }).map;
            if (typeof map?.id !== "string" || !map.id) return;
            rememberMasterMap(map.id);
            requestAnimationFrame(decorateCards);
          }).catch(() => undefined);
        }
      } catch { /* A failed decoration must never interrupt map creation. */ }
    }
    return response;
  };

  function decorateCards(): void {
    const ids = new Set(readIds());
    document.querySelectorAll<HTMLElement>('[data-action="open-map"][data-id]').forEach((opener) => {
      const id = opener.dataset.id ?? "";
      if (!id || !ids.has(id)) return;
      const card = opener.closest<HTMLElement>(".map-card") ?? opener.parentElement?.closest<HTMLElement>(".map-card");
      const title = card?.querySelector<HTMLElement>(".map-card-name")
        ?? card?.querySelector<HTMLElement>("h1, h2, h3, [class*=title], [class*=name]");
      if (!title) return;
      title.style.color = "#e7bd55";
      title.style.fontWeight = "600";
      title.dataset.patoMasterTitle = "true";
      card?.setAttribute("data-pato-master", "true");
    });
  }

  const observer = new MutationObserver(() => requestAnimationFrame(decorateCards));
  observer.observe(document.documentElement, { childList: true, subtree: true });
  decorateCards();
})();
`;
writeFileSync(file, source);
console.log("Master map identity and library labels applied.");
