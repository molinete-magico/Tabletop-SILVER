import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(process.cwd(), ".mesa-source");

function replaceOnce(source, pattern, replacement, label) {
  if (!(typeof pattern === "string" ? source.includes(pattern) : pattern.test(source))) throw new Error("Patch target not found: " + label);
  return source.replace(pattern, replacement);
}

let main = readFileSync(resolve(root, "src/main.ts"), "utf8");
const apiSource = readFileSync(resolve(root, "src/api.ts"), "utf8");
const apiIndex = apiSource.indexOf("moveToken");
console.log("API_MOVE:" + (apiIndex < 0 ? "NOT_FOUND" : apiSource.slice(Math.max(0,apiIndex-300),apiIndex+1800).replaceAll(String.fromCharCode(10)," | ")));
const edgePath = resolve(root, "supabase/functions/mesa-api/index.ts");
const edgeSource = readFileSync(edgePath, "utf8");
for (const term of ["move-token", "move_token", "token.move", "moveToken"]) {
  const i = edgeSource.indexOf(term);
  if (i >= 0) console.log("EDGE_MOVE_" + term + ":" + edgeSource.slice(Math.max(0,i-250),Math.min(edgeSource.length,i+1500)).replaceAll(String.fromCharCode(10)," | "));
}
for (const term of ["function applyEvent", "function handleRealtimeEvent", "onCommitMove:", "moveToken(", "state.changed", "realtime?.send"]) {
  const i = main.indexOf(term);
  console.log("SNIPPET_" + term + ":" + (i < 0 ? "NOT_FOUND" : main.slice(Math.max(0,i-250),Math.min(main.length,i+1050)).replaceAll(String.fromCharCode(10)," | ")));
}
main = replaceOnce(main, /let zoomRefreshInterval: number \| null = null;\n/, (match) => match + [
  "let realtimeSyncInterval: number | null = null;",
  "let syncInFlight: Promise<void> | null = null;",
  "let syncQueued = false;",
  ""
].join("\n"), "sync state variables");

main = replaceOnce(main, /  if \(zoomRefreshInterval !== null\) window\.clearInterval\(zoomRefreshInterval\);\n  zoomRefreshInterval = null;\n/, () => [
  "  if (zoomRefreshInterval !== null) window.clearInterval(zoomRefreshInterval);",
  "  if (realtimeSyncInterval !== null) window.clearInterval(realtimeSyncInterval);",
  "  zoomRefreshInterval = null;",
  "  realtimeSyncInterval = null;",
  "  syncQueued = false;",
  "  syncInFlight = null;",
  ""
].join("\n"), "clear reconciliation timer");

main = replaceOnce(main, /function applyDelta\(delta: MapDelta\): void \{[\s\S]*?\n\}/, () => [
  "function applyDelta(delta: MapDelta): boolean {",
  "  if (delta.revision < activeRevision) return true;",
  "  for (const event of delta.events) {",
  "    if (event.revision <= activeRevision) continue;",
  "    if (event.revision !== activeRevision + 1) return false;",
  "    applyEvent(event);",
  "    activeRevision = event.revision;",
  "  }",
  "  if (activeRevision !== delta.revision) return false;",
  "  if (activeMap) activeMap = { ...activeMap, revision: activeRevision, realtimeTopic: delta.realtimeTopic };",
  "  mapCanvas?.setMap(activeMap!);",
  "  mapCanvas?.setTokens(activeTokens);",
  "  return true;",
  "}"
].join("\n"), "revision gap detection");

main = replaceOnce(main, /async function syncState\(\): Promise<void> \{[\s\S]*?\n\}/, () => [
  "async function syncState(): Promise<void> {",
  "  if (!activeMap) return;",
  "  if (syncInFlight) { syncQueued = true; return syncInFlight; }",
  "  const task = (async () => {",
  "    do {",
  "      syncQueued = false;",
  "      const mapId: string | undefined = activeMap?.id;",
  "      if (!mapId) return;",
  "      const response = shareToken",
  "        ? await getShareState(shareToken, activeRevision)",
  "        : await getMap(mapId, activeRevision);",
  "      if (!activeMap || activeMap.id !== mapId) return;",
  "      if ('map' in response) { applySnapshot(response); continue; }",
  "      if (applyDelta(response)) continue;",
  "      const fullState = shareToken ? await getShareState(shareToken) : await getMap(mapId);",
  "      if ('map' in fullState && activeMap?.id === mapId) applySnapshot(fullState);",
  "    } while (syncQueued);",
  "  })();",
  "  syncInFlight = task;",
  "  try { await task; }",
  "  finally {",
  "    if (syncInFlight === task) syncInFlight = null;",
  "    if (syncQueued && activeMap) { syncQueued = false; void syncState().catch(() => undefined); }",
  "  }",
  "}",
  "",
  "function configureSyncFallback(state: ConnectionState): void {",
  "  if (realtimeSyncInterval !== null) window.clearInterval(realtimeSyncInterval);",
  "  const cadence = state === 'connected' ? 8000 : 450;",
  "  realtimeSyncInterval = window.setInterval(() => {",
  "    if (!activeMap || document.visibilityState !== 'visible') return;",
  "    syncState().catch(() => undefined);",
  "  }, cadence);",
  "}"
].join("\n"), "coalesced sync and revision recovery");

main = replaceOnce(main, "  if (event.event === 'access.revoked') {", "  if (event.event === 'token.committed') {\n    const tokenId = String(event.payload.tokenId ?? '');\n    const x = Number(event.payload.x);\n    const y = Number(event.payload.y);\n    const version = Number(event.payload.version);\n    const existing = activeTokens.find((token) => token.id === tokenId);\n    if (!tokenId || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(version)) return;\n    if (existing && version >= existing.version) {\n      activeTokens = activeTokens.map((token) => token.id === tokenId ? { ...token, x, y, version } : token);\n      mapCanvas?.setTokens(activeTokens);\n    } else if (!existing) {\n      syncState().catch(() => undefined);\n    }\n    return;\n  }\n  if (event.event === 'access.revoked') {", "apply authoritative token broadcast");
main = replaceOnce(main, "        const updated = await moveToken(activeMap!.id, token.id, x, y);\n", "        realtime?.send('token.preview', { tokenId: token.id, x, y });\n        const updated = await moveToken(activeMap!.id, token.id, x, y);\n", "one-shot move preview before persistence");
main = replaceOnce(main, "          mapCanvas?.setToken(updated);\n        }\n      } catch (error) {", "          mapCanvas?.setToken(updated);\n        }\n        realtime?.send('token.committed', { tokenId: updated.id, x: updated.x, y: updated.y, version: updated.version });\n      } catch (error) {", "broadcast authoritative committed token position");
main = replaceOnce(main, "  realtime = new RealtimeRoom(config.supabaseUrl, config.publishableKey, topic, handleRealtimeEvent, handleConnectionState);\n", "  handleConnectionState('connecting');\n  realtime = new RealtimeRoom(config.supabaseUrl, config.publishableKey, topic, handleRealtimeEvent, handleConnectionState);\n", "initial connection state");
main = replaceOnce(main, "function handleConnectionState(state: ConnectionState): void {\n  currentConnection = state;\n", "function handleConnectionState(state: ConnectionState): void {\n  currentConnection = state;\n  configureSyncFallback(state);\n", "fallback on connection changes");
writeFileSync(resolve(root, "src/main.ts"), main);

let canvas = readFileSync(resolve(root, "src/canvas.ts"), "utf8");
canvas = replaceOnce(canvas, "  private previews = new Map<string, Point>();\n", "  private previews = new Map<string, Point>();\n  private previewTimers = new Map<string, number>();\n  private animations = new Map<string, { from: Point; to: Point; startedAt: number; duration: number }>();\n  private animationFrame: number | null = null;\n  private drawFrame: number | null = null;\n", "shared token animation state");

canvas = replaceOnce(canvas, /  setTokens\(tokens: TokenRecord\[\]\): void \{[\s\S]*?\n  \}/, () => [
  "  setTokens(tokens: TokenRecord[]): void {",
  "    const previous = new Map(this.tokens.map((token) => [token.id, token]));",
  "    this.tokens = tokens;",
  "    const ids = new Set(tokens.map((token) => token.id));",
  "    for (const id of this.tokenImages.keys()) if (!ids.has(id)) this.tokenImages.delete(id);",
  "    for (const id of this.previews.keys()) if (!ids.has(id)) this.clearPreview(id);",
  "    for (const token of tokens) {",
  "      const old = previous.get(token.id);",
  "      if (old && token.version > old.version) {",
  "        const visualStart = this.previews.get(token.id) ?? { x: old.x, y: old.y };",
  "        const target = { x: token.x, y: token.y };",
  "        const moved = Math.abs(target.x - visualStart.x) > 0.5 || Math.abs(target.y - visualStart.y) > 0.5;",
  "        if (moved) this.animatePreview(token.id, visualStart, target, 140);",
  "        else this.clearPreview(token.id);",
  "      }",
  "    }",
  "    this.loadTokenImages(tokens);",
  "    this.draw();",
  "  }"
].join("\n"), "clear stale previews on authoritative token updates");

canvas = replaceOnce(canvas, "    this.previews.delete(token.id);\n    this.loadTokenImages([token]);\n", "    this.clearPreview(token.id);\n    this.loadTokenImages([token]);\n", "clear preview on local token commit");
canvas = replaceOnce(canvas, "    this.tokenImages.delete(tokenId);\n    this.previews.delete(tokenId);\n", "    this.tokenImages.delete(tokenId);\n    this.clearPreview(tokenId);\n", "clear preview on token removal");

canvas = replaceOnce(canvas, /  setPreview\(tokenId: string, x: number, y: number\): void \{[\s\S]*?\n  \}\n\n  clearPreview\(tokenId: string\): void \{[\s\S]*?\n  \}/, () => [
  "  setPreview(tokenId: string, x: number, y: number): void {",
  "    this.animations.delete(tokenId);",
  "    if (this.animations.size === 0 && this.animationFrame !== null) {",
  "      cancelAnimationFrame(this.animationFrame);",
  "      this.animationFrame = null;",
  "    }",
  "    const gridSize = this.map.gridSize;",
  "    const snapped = { x: Math.round(x / gridSize) * gridSize, y: Math.round(y / gridSize) * gridSize };",
  "    this.previews.set(tokenId, snapped);",
  "    const previous = this.previewTimers.get(tokenId);",
  "    if (previous !== undefined) window.clearTimeout(previous);",
  "    const timer = window.setTimeout(() => {",
  "      this.previewTimers.delete(tokenId);",
  "      this.previews.delete(tokenId);",
  "      this.draw();",
  "    }, 5000);",
  "    this.previewTimers.set(tokenId, timer);",
  "    this.draw();",
  "  }",
  "",
  "  clearPreview(tokenId: string): void {",
  "    const timer = this.previewTimers.get(tokenId);",
  "    if (timer !== undefined) window.clearTimeout(timer);",
  "    this.previewTimers.delete(tokenId);",
  "    this.animations.delete(tokenId);",
  "    if (this.animations.size === 0 && this.animationFrame !== null) {",
  "      cancelAnimationFrame(this.animationFrame);",
  "      this.animationFrame = null;",
  "    }",
  "    this.previews.delete(tokenId);",
  "    this.draw();",
  "  }",
  "",
  "  private animatePreview(tokenId: string, from: Point, to: Point, duration: number): void {",
  "    const timer = this.previewTimers.get(tokenId);",
  "    if (timer !== undefined) window.clearTimeout(timer);",
  "    this.previewTimers.delete(tokenId);",
  "    this.animations.set(tokenId, { from, to, startedAt: performance.now(), duration });",
  "    this.previews.set(tokenId, from);",
  "    if (this.animationFrame === null) {",
  "      this.animationFrame = requestAnimationFrame((now) => this.animateFrames(now));",
  "    }",
  "  }",
  "",
  "  private animateFrames(now: number): void {",
  "    this.animationFrame = null;",
  "    for (const [tokenId, animation] of this.animations) {",
  "      const progress = Math.min(1, (now - animation.startedAt) / animation.duration);",
  "      const eased = 1 - Math.pow(1 - progress, 3);",
  "      this.previews.set(tokenId, {",
  "        x: animation.from.x + (animation.to.x - animation.from.x) * eased,",
  "        y: animation.from.y + (animation.to.y - animation.from.y) * eased,",
  "      });",
  "      if (progress >= 1) {",
  "        this.animations.delete(tokenId);",
  "        this.previews.delete(tokenId);",
  "      }",
  "    }",
  "    this.drawNow();",
  "    if (this.animations.size > 0) {",
  "      this.animationFrame = requestAnimationFrame((nextNow) => this.animateFrames(nextNow));",
  "    }",
  "  }"
].join("\n"), "shared 140ms eased token movement");

canvas = replaceOnce(canvas, "    this.resizeObserver.disconnect();\n", "    this.resizeObserver.disconnect();\n    for (const timer of this.previewTimers.values()) window.clearTimeout(timer);\n    this.previewTimers.clear();\n    if (this.animationFrame !== null) cancelAnimationFrame(this.animationFrame);\n    this.animationFrame = null;\n    this.animations.clear();\n", "cleanup preview timers and animation loop");
canvas = replaceOnce(canvas, /  (?:private )?draw\(\): void \{/, (match) => [
  "  private draw(): void {",
  "    if (this.drawFrame !== null) return;",
  "    this.drawFrame = requestAnimationFrame(() => {",
  "      this.drawFrame = null;",
  "      this.drawNow();",
  "    });",
  "  }",
  "",
  "  private drawNow(): void {"
].join("\n"), "frame-coalesced canvas drawing");
canvas = replaceOnce(canvas, "    this.resizeObserver.disconnect();\n", "    this.resizeObserver.disconnect();\n    if (this.drawFrame !== null) cancelAnimationFrame(this.drawFrame);\n    this.drawFrame = null;\n", "cancel pending draw on destroy");
canvas = replaceOnce(canvas, "      if (now - this.lastPreviewAt >= 65) {\n", "      if (now - this.lastPreviewAt >= 8) {\n", "high-frequency local drag preview");

canvas = replaceOnce(canvas, /        const position = this\.previews\.get\(token\.id\) \?\? drag\.startPosition;\n        this\.callbacks\.onPreviewEnd\(token\.id\);\n        this\.callbacks\.onCommitMove\(token, position\.x, position\.y\);/, [
  "        const position = this.previews.get(token.id) ?? drag.startPosition;",
  "        this.callbacks.onCommitMove(token, position.x, position.y);"
].join("\n"), "retain remote preview until authoritative commit");
writeFileSync(resolve(root, "src/canvas.ts"), canvas);
console.log("Realtime sync and canvas latency patches applied.");
