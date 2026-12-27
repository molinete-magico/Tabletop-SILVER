import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { RealtimeRoom } from "../dist/src/realtime.js";

class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances = [];
  constructor(url) {
    this.url = url;
    this.readyState = MockWebSocket.CONNECTING;
    this.listeners = new Map();
    this.sent = [];
    MockWebSocket.instances.push(this);
  }
  addEventListener(type, callback) {
    const list = this.listeners.get(type) ?? [];
    list.push(callback);
    this.listeners.set(type, list);
  }
  emit(type, event = {}) {
    for (const callback of this.listeners.get(type) ?? []) callback(event);
  }
  open() {
    this.readyState = MockWebSocket.OPEN;
    this.emit("open");
  }
  send(value) { this.sent.push(JSON.parse(value)); }
  receive(value) { this.emit("message", { data: JSON.stringify(value) }); }
  close() {
    this.readyState = MockWebSocket.CLOSED;
    this.emit("close");
  }
}

test("Realtime usa V1 em todos os frames e recebe broadcasts", () => {
  const intervals = new Map();
  let nextTimer = 0;
  globalThis.WebSocket = MockWebSocket;
  globalThis.document = {
    visibilityState: "visible",
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.window = {
    setInterval(callback) { const id = ++nextTimer; intervals.set(id, callback); return id; },
    clearInterval(id) { intervals.delete(id); },
    setTimeout() { return ++nextTimer; },
    clearTimeout() {},
  };

  const received = [];
  const states = [];
  const room = new RealtimeRoom(
    "https://example.supabase.co", "sb_publishable_test", "room-topic",
    (event) => received.push(event), (state) => states.push(state),
  );
  const socket = MockWebSocket.instances.at(-1);
  assert.ok(socket);
  assert.match(socket.url, /vsn=1\.0\.0/);
  socket.open();

  const join = socket.sent[0];
  assert.ok(join && !Array.isArray(join));
  assert.equal(join.event, "phx_join");
  assert.equal(join.topic, "realtime:mesa:room-topic");
  assert.equal(join.payload.config.private, false);
  assert.equal(join.join_ref, join.ref);
  assert.equal("access_token" in join.payload, false);

  socket.receive({
    topic: join.topic, event: "phx_reply", payload: { status: "ok" },
    ref: join.ref, join_ref: join.join_ref,
  });
  assert.equal(states.at(-1), "connected");
  const sentAfterJoin = socket.sent.length;
  assert.equal(room.send("token.preview", { tokenId: "t1", x: 10, y: 20 }), true);
  assert.equal(socket.sent.length, sentAfterJoin + 1, "one-shot drop preview is broadcast");
  assert.equal(socket.sent.at(-1).event, "broadcast");
  assert.equal(socket.sent.at(-1).payload.event, "token.preview");

  socket.receive({
    topic: join.topic, event: "broadcast",
    payload: { type: "broadcast", event: "token.preview", payload: { tokenId: "t2", x: 40, y: 50 } },
    ref: null, join_ref: join.join_ref,
  });
  assert.deepEqual(received, [{ topic: "room-topic", event: "token.preview", payload: { tokenId: "t2", x: 40, y: 50 } }]);

  socket.receive({
    topic: join.topic, event: "broadcast",
    payload: { type: "broadcast", event: "state.changed", payload: { revision: 12 } },
    ref: null, join_ref: join.join_ref,
  });
  assert.deepEqual(received, [
    { topic: "room-topic", event: "token.preview", payload: { tokenId: "t2", x: 40, y: 50 } },
    { topic: "room-topic", event: "state.changed", payload: { revision: 12 } },
  ]);

  room.close();
  assert.equal(socket.readyState, MockWebSocket.CLOSED);
  assert.equal(intervals.size, 0);
});

test("clientes recuperam revisões perdidas e preservam preview até o commit", async () => {
  const main = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
  const canvas = await readFile(new URL("../src/canvas.ts", import.meta.url), "utf8");
  assert.ok(main.includes("state.changed"));
  assert.ok(main.includes("revision !== activeRevision + 1"));
  assert.ok(main.includes("8000 : 450"));
  assert.ok(canvas.includes("private groupStarts = new Map<string, Point>()"));
  assert.ok(canvas.includes("Math.round(x/gridSize)*gridSize"));
  assert.ok(canvas.includes("Math.round(y/gridSize)*gridSize"));
  assert.ok(canvas.includes("animatePreview(token.id, visualStart, target, 140)"));
  assert.ok(canvas.includes("const eased = 1 - Math.pow(1 - progress, 3);"));
  assert.ok(canvas.includes("private animationFrame: number | null = null;"));
  assert.ok(canvas.includes("this.animationFrame = requestAnimationFrame"));
  assert.ok(canvas.includes("private drawFrame: number | null = null;"));
  assert.ok(canvas.includes("private drawNow(): void"));
  assert.ok(canvas.includes("if (this.drawFrame !== null) cancelAnimationFrame(this.drawFrame);"));
  assert.ok(canvas.includes("private staticCtx: CanvasRenderingContext2D;"));
  assert.ok(canvas.includes("private drawStatic(): void"));
  assert.ok(canvas.includes("this.mapImage.decoding = 'async';"));
  assert.ok(canvas.includes("this.mapImage.fetchPriority = 'high';"));
  assert.ok(canvas.includes("this.mapImage.decode().then(redraw).catch(redraw)"));
  assert.ok(canvas.includes("contextrestored"));
  assert.ok(canvas.includes("ctx.clearRect(0,0,this.width,this.height)"));
  assert.ok(canvas.includes("if (this.mapImage.complete && this.mapImage.naturalWidth)"));
  assert.ok(!canvas.includes("ctx.fillStyle='#000'"));
  assert.ok(canvas.includes("private drawDirty(): void"));
  assert.ok(canvas.includes("const next={x:start.x+dx,y:start.y+dy}"));
  assert.ok(main.includes("onPreview: () => {},"));
  assert.equal(main.split("realtime?.send('token.preview'").length - 1, 1, "only one preview is sent per drop");
  assert.ok(main.includes("onPreview: () => {},"));
  assert.ok(canvas.includes("this.callbacks.onCommitMove(token,pos.x,pos.y)"));
  assert.ok(canvas.includes("5000"));
  const commit = main.indexOf("onCommitMove: async (token, x, y) =>");
  const preview = main.indexOf("realtime?.send('token.preview', { tokenId: token.id, x, y });", commit);
  const persist = main.indexOf("await moveToken(activeMap!.id, token.id, x, y);", commit);
  assert.ok(commit >= 0 && preview > commit && persist > preview, "broadcast target before waiting for persistence");
  assert.ok(main.includes("realtime?.send('token.committed', { tokenId: updated.id, x: updated.x, y: updated.y, version: updated.version });"));
  assert.ok(main.includes("event.event === 'token.committed'"));
  assert.ok(canvas.includes("private hiddenFogCells = new Set<string>();"));
  assert.ok(canvas.includes("this.drawGrid(ctx); this.drawFog(ctx); ctx.restore();"));
  assert.ok(canvas.includes("private fogInput: HTMLDivElement;"), "fog owns a dedicated DOM input surface");
  assert.ok(canvas.includes("host.append(this.element);") && canvas.includes("host.append(this.fogInput);"), "fog input is a sibling overlay, not the token canvas");
  assert.ok(canvas.includes("this.fogInput.addEventListener('pointerdown', this.onFogPointerDown);"));
  assert.ok(canvas.includes("this.fogInput.setPointerCapture(event.pointerId);"), "fog captures its own pointer stream");
  assert.ok(canvas.includes("this.fogInput.style.pointerEvents = tool ? 'auto' : 'none';"), "the overlay receives input only while a fog tool is active");
  assert.ok(canvas.includes("this.fogInput.addEventListener('pointermove', this.onFogPointerMove);"));
  assert.ok(canvas.includes("this.fogInput.addEventListener('pointerup', this.onFogPointerUp);"));
  assert.ok(canvas.includes("this.fogInput.remove();"), "the input surface is cleaned up with the map canvas");
  assert.ok(canvas.includes("this.drawStatic();\n    this.draw();"), "loading saved fog redraws the map layer");
  const drawNowStart = canvas.indexOf("private drawNow(): void");
  const backgroundComposite = canvas.indexOf("ctx.drawImage(this.staticElement, 0, 0, this.width, this.height);", drawNowStart);
  const tokenLayer = canvas.indexOf("for(const token of this.tokens)", drawNowStart);
  assert.ok(drawNowStart >= 0 && backgroundComposite > drawNowStart && tokenLayer > backgroundComposite,
    "fogged map is composited before the independent foreground token layer");
  assert.ok(main.includes("action === 'fog-hide' || action === 'fog-reveal'"));
  assert.ok(main.includes("fetch('/api/maps/' + encodeURIComponent(mapId) + '/fog'"));

});
