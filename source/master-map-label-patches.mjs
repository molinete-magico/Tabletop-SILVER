import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const file = resolve(".mesa-source/src/main.ts");
let source = readFileSync(file, "utf8");
source += `

// Remember which maps were created in this browser and mark them in the library.
(() => {
  const storageKey = "pato.master-map-ids.v1";
  const readIds = (): string[] => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
    } catch { return []; }
  };
  const mapIdFromUrl = (): string | null => {
    const path = location.pathname.replace(/\\/$/, "");
    const named = path.match(/\\/(?:map|maps|mesa|mesas|room|rooms)\\/([^/]+)$/i);
    return decodeURIComponent(named?.[1] ?? path.split("/").pop() ?? "") || null;
  };
  const rememberCurrentMap = (): void => {
    if (!document.querySelector("canvas")) return;
    if (sessionStorage.getItem("pato.pending-master-map") !== "1") return;
    const id = mapIdFromUrl();
    if (!id) return;
    const ids = new Set(readIds()); ids.add(id);
    localStorage.setItem(storageKey, JSON.stringify([...ids]));
    sessionStorage.removeItem("pato.pending-master-map");
  };
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest("button, a, [role=button]") : null;
    const label = target?.textContent?.trim() ?? "";
    if (/^(?:\\+\\s*)?(?:criar|nova|adicionar)\\s+(?:uma?\\s+)?(?:mesa|mapa)$/i.test(label)) {
      sessionStorage.setItem("pato.pending-master-map", "1");
    }
  }, true);

  const decorateCards = (): void => {
    if (document.querySelector("canvas")) { rememberCurrentMap(); return; }
    const ids = new Set(readIds());
    if (!ids.size) return;
    document.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((anchor) => {
      let id = "";
      try {
        const url = new URL(anchor.href, location.href);
        const match = url.pathname.replace(/\\/$/, "").match(/\\/(?:map|maps|mesa|mesas|room|rooms)\\/([^/]+)$/i);
        id = decodeURIComponent(match?.[1] ?? "");
      } catch { return; }
      if (!id || !ids.has(id) || anchor.dataset.patoMasterMarked === "true") return;
      const title = anchor.querySelector<HTMLElement>("h1, h2, h3, [class*=title], [class*=name]") ??
        anchor.querySelector<HTMLElement>("span") ?? anchor;
      title.style.color = "#e7bd55";
      title.style.fontWeight = "600";
      title.dataset.patoMasterTitle = "true";
      anchor.dataset.patoMasterMarked = "true";
    });
  };
  const observer = new MutationObserver(() => requestAnimationFrame(decorateCards));
  observer.observe(document.documentElement, { childList: true, subtree: true });
  decorateCards();
})();
`;
writeFileSync(file, source);
console.log("Master map labels applied.");
