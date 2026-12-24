import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(process.cwd(), ".mesa-source");

function once(source, before, after, label) {
  if (!source.includes(before)) throw new Error("Movement handoff patch target missing: " + label);
  return source.replace(before, after);
}

const mainPath = resolve(root, "src/main.ts");
let main = readFileSync(mainPath, "utf8");

main = once(
  main,
  "let syncQueued = false;",
  "let syncQueued = false;\nlet tokenPositionEpoch = 0;",
  "position epoch state",
);

main = once(
  main,
  "      const response = shareToken",
  "      const requestEpoch = tokenPositionEpoch;\n      const response = shareToken",
  "capture sync epoch before request",
);

main = once(
  main,
  "      if (!activeMap || activeMap.id !== mapId) return;",
  "      if (!activeMap || activeMap.id !== mapId) return;\n      if (requestEpoch !== tokenPositionEpoch) { syncQueued = true; continue; }",
  "discard stale in-flight response",
);

main = once(
  main,
  "      const fullState = shareToken ? await getShareState(shareToken) : await getMap(mapId);",
  "      const fallbackEpoch = tokenPositionEpoch;\n      const fullState = shareToken ? await getShareState(shareToken) : await getMap(mapId);\n      if (fallbackEpoch !== tokenPositionEpoch) { syncQueued = true; continue; }",
  "guard fallback snapshot from stale response",
);

main = once(
  main,
  "  if (event.event === 'token.committed') {",
  "  if (event.event === 'token.preview' || event.event === 'token.preview.end' || event.event === 'token.committed') tokenPositionEpoch += 1;\n  if (event.event === 'token.committed') {",
  "invalidate in-flight sync after token events",
);

main = once(
  main,
  "        realtime?.send('token.preview', { tokenId: token.id, x, y });\n        const updated = await moveToken(activeMap!.id, token.id, x, y);",
  "        tokenPositionEpoch += 1;\n        realtime?.send('token.preview', { tokenId: token.id, x, y });\n        const updated = await moveToken(activeMap!.id, token.id, x, y);",
  "invalidate in-flight sync before optimistic move",
);

writeFileSync(mainPath, main);

const canvasPath = resolve(root, "src/canvas.ts");
let canvas = readFileSync(canvasPath, "utf8");
const setTokensStart = canvas.indexOf("  setTokens(tokens: TokenRecord[]): void {");
if (setTokensStart < 0) throw new Error("Movement handoff patch target missing: setTokens method");
const assignment = canvas.indexOf("    this.tokens = tokens;", setTokensStart);
const methodEnd = canvas.indexOf("\n  }", setTokensStart);
if (assignment < 0 || methodEnd < 0 || assignment > methodEnd) {
  throw new Error("Movement handoff patch target missing: setTokens assignment");
}
const monotonicAssignment = [
  "    this.tokens = tokens.map((incoming) => {",
  "      const old = previous.get(incoming.id);",
  "      if (!old || incoming.version >= old.version) return incoming;",
  "      return { ...incoming, x: old.x, y: old.y, version: old.version };",
  "    });",
].join("\n");
canvas = canvas.slice(0, assignment) + monotonicAssignment + canvas.slice(assignment + "    this.tokens = tokens;".length);
writeFileSync(canvasPath, canvas);

const testPath = resolve(root, "tests/realtime-contract.test.mjs");
let test = readFileSync(testPath, "utf8");
test = once(
  test,
  '  assert.ok(main.includes("event.event === \'token.committed\'"));',
  [
    '  assert.ok(main.includes("event.event === \'token.committed\'"));',
    '  assert.ok(main.includes("let tokenPositionEpoch = 0;"));',
    '  assert.ok(main.includes("requestEpoch !== tokenPositionEpoch"));',
    '  assert.ok(main.includes("fallbackEpoch !== tokenPositionEpoch"));',
    '  assert.ok(main.includes("tokenPositionEpoch += 1;"));',
    '  assert.ok(canvas.includes("incoming.version >= old.version"));',
    '  assert.ok(canvas.includes("incoming.version < old.version"));',
  ].join("\n"),
  "stale token handoff regression assertions",
);
writeFileSync(testPath, test);

console.log("Token handoff guard applied: stale snapshots are discarded and older token versions cannot roll back the canvas.");
