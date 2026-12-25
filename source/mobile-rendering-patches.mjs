import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(process.cwd(), ".mesa-source");

function replaceOnce(source, before, after, label) {
  const index = source.indexOf(before);
  if (index < 0) throw new Error("Mobile renderer patch target missing: " + label);
  return source.slice(0, index) + after + source.slice(index + before.length);
}

const canvasPath = resolve(root, "src/canvas.ts");
let canvas = readFileSync(canvasPath, "utf8");

canvas = replaceOnce(
  canvas,
  "    host.append(this.staticElement, this.element);",
  "    host.append(this.element);",
  "single visible canvas surface",
);

canvas = replaceOnce(
  canvas,
  "    const ctx=this.ctx; ctx.setTransform(this.dpr,0,0,this.dpr,0,0); ctx.clearRect(0,0,this.width,this.height);\n    ctx.save(); ctx.translate(this.camera.x,this.camera.y); ctx.scale(this.camera.scale,this.camera.scale);",
  "    const ctx=this.ctx; ctx.setTransform(this.dpr,0,0,this.dpr,0,0); ctx.clearRect(0,0,this.width,this.height);\n    if (this.staticElement.width > 0 && this.staticElement.height > 0) ctx.drawImage(this.staticElement, 0, 0, this.width, this.height);\n    ctx.save(); ctx.translate(this.camera.x,this.camera.y); ctx.scale(this.camera.scale,this.camera.scale);",
  "composite cached map into visible canvas",
);

canvas = replaceOnce(
  canvas,
  "if(r<=l||b<=t)continue;ctx.clearRect(l,t,r-l,b-t);ctx.save();",
  "if(r<=l||b<=t)continue;ctx.clearRect(l,t,r-l,b-t);\n      if (this.staticElement.width > 0 && this.staticElement.height > 0) ctx.drawImage(this.staticElement,l*this.dpr,t*this.dpr,(r-l)*this.dpr,(b-t)*this.dpr,l,t,r-l,b-t);\n      ctx.save();",
  "restore cached background under dirty token regions",
);

// Avoid tearing and fractional dirty-rectangle seams on mobile compositors.
// Reuse the cached map, but present a complete frame for token movement.
canvas = canvas.replaceAll("desynchronized: true", "desynchronized: false");
const dirtyStart = canvas.indexOf("  private drawTokenDirty(");
const dirtyEnd = canvas.indexOf("  private drawGrid(", dirtyStart);
if (dirtyStart < 0 || dirtyEnd < 0) throw new Error("Mobile dirty renderer target missing");
canvas = canvas.slice(0, dirtyStart) + `  private drawTokenDirty(_token: TokenRecord, _before: Point, _after: Point): void {
    if (this.drawFrame !== null) return;
    this.drawFrame = requestAnimationFrame(() => {
      this.drawFrame = null;
      this.drawNow();
    });
  }
` + canvas.slice(dirtyEnd);

writeFileSync(canvasPath, canvas);

const stylesPath = resolve(root, "public/styles.css");
let styles = readFileSync(stylesPath, "utf8");
const layeredStyles = "#map-background, #map-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }\n#map-background { z-index: 0; pointer-events: none; background: #000000; }\n#map-canvas { z-index: 1; touch-action: none; cursor: grab; }";
if (!styles.includes(layeredStyles)) throw new Error("Mobile renderer CSS target missing");
styles = styles.replace(
  layeredStyles,
  "#map-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; z-index: 1; background: #000000; touch-action: none; cursor: grab; }",
);
writeFileSync(stylesPath, styles);

const testPath = resolve(root, "tests/realtime-contract.test.mjs");
let tests = readFileSync(testPath, "utf8");
tests = tests.replace('private drawDirty(): void', 'private drawTokenDirty(_token: TokenRecord');
tests = replaceOnce(
  tests,
  '  assert.ok(canvas.includes("contextrestored"));',
  [
    '  assert.ok(canvas.includes("contextrestored"));',
    '  assert.ok(canvas.includes("host.append(this.element);"));',
    '  assert.ok(!canvas.includes("host.append(this.staticElement, this.element);"));',
    '  assert.ok(canvas.includes("ctx.drawImage(this.staticElement, 0, 0, this.width, this.height);"));',
    '  assert.ok(canvas.includes("private drawTokenDirty(_token: TokenRecord"));',
    '  const styles = await readFile(new URL("../public/styles.css", import.meta.url), "utf8");',
    '  assert.ok(styles.includes("background: #000000"));',
    '  assert.ok(!styles.includes("#map-background {"));',
  ].join("\n"),
  "single visible canvas regression assertions",
);
writeFileSync(testPath, tests);

console.log("Mobile-safe single-surface renderer applied; static map remains cached off-screen.");
