import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const root = resolve(process.cwd(), '.mesa-source');
const file = resolve(root, 'src/canvas.ts');
let s = readFileSync(file, 'utf8');
function once(a,b,label) {
  if (!s.includes(a)) throw new Error('Renderer patch target missing: '+label);
  s=s.replace(a,b);
}
once('  private ctx: CanvasRenderingContext2D;\n',
'  private ctx: CanvasRenderingContext2D;\n  private staticElement: HTMLCanvasElement;\n  private staticCtx: CanvasRenderingContext2D;\n  private staticFrame: number | null = null;\n  private dirtyRects: Array<{ x: number; y: number; width: number; height: number }> = [];\n','fields');
once(`    this.element = document.createElement('canvas');
    this.element.id = 'map-canvas';
    this.element.setAttribute('aria-label', 'Área interativa do mapa');
    const context = this.element.getContext('2d', { alpha: false, desynchronized: true });
    if (!context) throw new Error('Este navegador não oferece suporte ao canvas necessário para a mesa.');
    this.ctx = context;
    host.append(this.element);`,`    this.staticElement = document.createElement('canvas');
    this.staticElement.id = 'map-background';
    this.staticElement.setAttribute('aria-hidden', 'true');
    const staticContext = this.staticElement.getContext('2d', { alpha: true, desynchronized: true });
    if (!staticContext) throw new Error('Este navegador não oferece suporte ao canvas necessário para a mesa.');
    this.staticCtx = staticContext;
    this.staticElement.addEventListener("contextlost", (event) => { event.preventDefault(); });
    this.staticElement.addEventListener("contextrestored", () => {
      const restored = this.staticElement.getContext("2d", { alpha: true, desynchronized: true });
      if (restored) { this.staticCtx = restored; this.drawStatic(); }
    });
    this.element = document.createElement('canvas');
    this.element.id = 'map-canvas';
    this.element.setAttribute('aria-label', 'Área interativa do mapa');
    const context = this.element.getContext('2d', { alpha: true, desynchronized: true });
    if (!context) throw new Error('Este navegador não oferece suporte ao canvas necessário para a mesa.');
    this.ctx = context;
    host.append(this.staticElement, this.element);`,'construct layers');
if (!s.includes('this.mapImage.onload = () => { this.fit(); this.draw(); };')) throw new Error('Map image load hook not found');
s=s.replaceAll('this.mapImage.onload = () => { this.fit(); this.draw(); };', `this.mapImage.decoding = 'async';
    this.mapImage.fetchPriority = 'high';
    this.mapImage.onload = () => {
      const redraw = () => { this.fit(); this.drawStatic(); this.draw(); };
      if (typeof this.mapImage.decode === 'function') this.mapImage.decode().then(redraw).catch(redraw);
      else redraw();
    };
    this.mapImage.onerror = () => { this.drawStatic(); };`);
once('    this.draw();\n  }\n\n  setToken(token: TokenRecord)',
'    this.drawStatic();\n    this.draw();\n  }\n\n  setToken(token: TokenRecord)','map update');
once('    this.camera = zoomAt(this.camera, { x: this.width / 2, y: this.height / 2 }, this.camera.scale * factor);\n    this.draw();',
'    this.camera = zoomAt(this.camera, { x: this.width / 2, y: this.height / 2 }, this.camera.scale * factor);\n    this.drawStatic();\n    this.draw();','zoomBy');
once('    this.camera = zoomAt(this.camera, { x: this.width / 2, y: this.height / 2 }, scale);\n    this.draw();',
'    this.camera = zoomAt(this.camera, { x: this.width / 2, y: this.height / 2 }, scale);\n    this.drawStatic();\n    this.draw();','zoomTo');
once('  reframe(): void { this.fit(); this.draw(); }','  reframe(): void { this.fit(); this.drawStatic(); this.draw(); }','reframe');
once('    this.resizeObserver.disconnect();\n    if (this.drawFrame !== null)',
'    this.resizeObserver.disconnect();\n    if (this.staticFrame !== null) cancelAnimationFrame(this.staticFrame);\n    this.staticFrame = null;\n    if (this.drawFrame !== null)','destroy');
once('    this.element.height = Math.round(this.height * this.dpr);\n    this.fit();\n    this.draw();',
'    this.element.height = Math.round(this.height * this.dpr);\n    this.staticElement.width = this.element.width;\n    this.staticElement.height = this.element.height;\n    this.fit();\n    this.drawStatic();\n    this.draw();','resize');
once('      this.camera = { scale, x: center.x - world.x * scale, y: center.y - world.y * scale };\n      this.draw();',
'      this.camera = { scale, x: center.x - world.x * scale, y: center.y - world.y * scale };\n      this.drawStatic();\n      this.draw();','pinch');
once('        y: this.pan.camera.y + point.y - this.pan.start.y,\n      };\n      this.draw();',
'        y: this.pan.camera.y + point.y - this.pan.start.y,\n      };\n      this.drawStatic();\n      this.draw();','pan');
once('    this.camera = zoomAt(this.camera, point, this.camera.scale * factor);\n    this.draw();',
'    this.camera = zoomAt(this.camera, point, this.camera.scale * factor);\n    this.drawStatic();\n    this.draw();','wheel');
const a=s.indexOf('  private draw(): void {'), b=s.indexOf('  private drawGrid(ctx: CanvasRenderingContext2D): void {');
if(a<0||b<0) throw new Error('draw methods missing');
s=s.slice(0,a)+`  private draw(): void {
    if (this.drawFrame !== null) cancelAnimationFrame(this.drawFrame);
    this.dirtyRects.length = 0;
    this.drawFrame = requestAnimationFrame(() => { this.drawFrame = null; this.drawNow(); });
  }
  private drawStatic(): void {
    if (this.staticFrame !== null) return;
    this.staticFrame = requestAnimationFrame(() => {
      this.staticFrame = null; const ctx = this.staticCtx;
      ctx.setTransform(this.dpr,0,0,this.dpr,0,0); ctx.clearRect(0,0,this.width,this.height);
      ctx.save(); ctx.translate(this.camera.x,this.camera.y); ctx.scale(this.camera.scale,this.camera.scale);
      if (this.mapImage.complete && this.mapImage.naturalWidth) {
        ctx.drawImage(this.mapImage,0,0,this.map.width,this.map.height);
      }
      this.drawGrid(ctx); ctx.restore();
    });
  }
  private drawNow(): void {
    const ctx=this.ctx; ctx.setTransform(this.dpr,0,0,this.dpr,0,0); ctx.clearRect(0,0,this.width,this.height);
    ctx.save(); ctx.translate(this.camera.x,this.camera.y); ctx.scale(this.camera.scale,this.camera.scale);
    for(const token of this.tokens) this.drawToken(ctx,token); ctx.restore();
  }
`+s.slice(b);
s=s.replace('  private drawGrid(ctx: CanvasRenderingContext2D): void {',`  private drawTokenDirty(token: TokenRecord, before: Point, after: Point): void {
    const size=token.sizeCells*this.map.gridSize, pad=(size*.52+4/this.camera.scale)*this.camera.scale;
    for(const point of [before,after]) { const q=mapToScreen(point,this.camera);
      this.dirtyRects.push({x:q.x-pad,y:q.y-pad,width:size*this.camera.scale+pad*2,height:size*this.camera.scale+pad*2}); }
    if(this.dirtyRects.length>48) { this.draw(); return; }
    if(this.drawFrame===null) this.drawFrame=requestAnimationFrame(()=>{this.drawFrame=null;this.drawDirty();});
  }
  private drawDirty(): void {
    const rects=this.dirtyRects.splice(0); if(!rects.length)return;
    const ctx=this.ctx;ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
    for(const q of rects) {
      const l=Math.max(0,q.x),t=Math.max(0,q.y),r=Math.min(this.width,q.x+q.width),b=Math.min(this.height,q.y+q.height);
      if(r<=l||b<=t)continue;ctx.clearRect(l,t,r-l,b-t);ctx.save();ctx.beginPath();ctx.rect(l,t,r-l,b-t);ctx.clip();
      ctx.translate(this.camera.x,this.camera.y);ctx.scale(this.camera.scale,this.camera.scale);
      const wl=(l-this.camera.x)/this.camera.scale,wt=(t-this.camera.y)/this.camera.scale;
      const wr=(r-this.camera.x)/this.camera.scale,wb=(b-this.camera.y)/this.camera.scale;
      for(const item of this.tokens){const pos=this.previews.get(item.id)??{x:item.x,y:item.y},size=item.sizeCells*this.map.gridSize;
        if(pos.x+size<wl||pos.x>wr||pos.y+size<wt||pos.y>wb)continue;this.drawToken(ctx,item);}
      ctx.restore();
    }
  }
  private drawGrid(ctx: CanvasRenderingContext2D): void {`);
const dprMatch = s.match(/(\\bdpr\\s*=\\s*)([^;]+);/);
if (!dprMatch) throw new Error('Canvas DPR assignment not found');
s = s.replace(dprMatch[0], `${dprMatch[1]}Math.min((${dprMatch[2]}), 1.5);`);
writeFileSync(file,s);
const css=resolve(root,'public/styles.css'); let styles=readFileSync(css,'utf8');
const old='#map-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; cursor: grab; }';
if(!styles.includes(old))throw new Error('canvas CSS missing');
styles=styles.replace(old,'#map-background, #map-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }\n#map-background { z-index: 0; pointer-events: none; background: #000000; }\n#map-canvas { z-index: 1; touch-action: none; cursor: grab; }');
writeFileSync(css,styles);
console.log('Hybrid renderer applied.');
const preview=`    const gridSize = this.map.gridSize;
    const snapped = { x: Math.round(x / gridSize) * gridSize, y: Math.round(y / gridSize) * gridSize };
    this.previews.set(tokenId, snapped);
    const previous = this.previewTimers.get(tokenId);`;
const previewNext=`    const token=this.tokens.find((item)=>item.id===tokenId);
    const before=this.previews.get(tokenId)??(token?{x:token.x,y:token.y}:null);
    const gridSize=this.map.gridSize;
    const snapped={x:Math.round(x/gridSize)*gridSize,y:Math.round(y/gridSize)*gridSize};
    this.previews.set(tokenId,snapped);
    if(token&&before)this.drawTokenDirty(token,before,snapped);
    const previous = this.previewTimers.get(tokenId);`;
if(!s.includes(preview))throw new Error('preview target missing');
s=s.replace(preview,previewNext).replace('    this.previewTimers.set(tokenId, timer);\n    this.draw();','    this.previewTimers.set(tokenId, timer);');
const drag=`      this.previews.set(token.id, { x, y });
      this.draw();`;
if(!s.includes(drag))throw new Error('drag target missing');
s=s.replace(drag,`      const previous=this.previews.get(token.id)??{x:token.x,y:token.y};
      const gridSize=this.map.gridSize;
      const snapped={x:Math.round(x/gridSize)*gridSize,y:Math.round(y/gridSize)*gridSize};
      this.previews.set(token.id,snapped);
      this.drawTokenDirty(token,previous,snapped);`);
const anim=`      const progress = Math.min(1, (now - animation.startedAt) / animation.duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      this.previews.set(tokenId, {
        x: animation.from.x + (animation.to.x - animation.from.x) * eased,
        y: animation.from.y + (animation.to.y - animation.from.y) * eased,
      });`;
if(!s.includes(anim))throw new Error('animation target missing');
s=s.replace(anim,`      const token=this.tokens.find((item)=>item.id===tokenId);
      const previous=this.previews.get(tokenId)??animation.from;
      const progress=Math.min(1,(now-animation.startedAt)/animation.duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next={x:animation.from.x+(animation.to.x-animation.from.x)*eased,y:animation.from.y+(animation.to.y-animation.from.y)*eased};
      this.previews.set(tokenId,next);
      if(token)this.drawTokenDirty(token,previous,next);`);
if(!s.includes('    this.drawNow();\n    if (this.animations.size > 0) {'))throw new Error('animation draw missing');
s=s.replace('    this.drawNow();\n    if (this.animations.size > 0) {','    if (this.animations.size > 0) {');
s=s.replace('    this.element.remove();','    this.element.remove();\n    this.staticElement.remove();');
writeFileSync(file,s);
const mainFile=resolve(root,'src/main.ts');
let main=readFileSync(mainFile,'utf8');
const previewHandler=`    onPreview: (tokenId, x, y) => {
      locallyDraggingId = tokenId;
      realtime?.send('token.preview', { tokenId, x, y });
    },
    onPreviewEnd: (tokenId) => {
      locallyDraggingId = '';
      realtime?.send('token.preview.end', { tokenId });
    },`;
if(!main.includes(previewHandler)) throw new Error('preview network callbacks missing');
main=main.replace(previewHandler,`    onPreview: () => {},
    onPreviewEnd: () => {},`);
main=main.replace("        realtime?.send('token.preview.end', { tokenId: token.id });\n",'');
writeFileSync(mainFile,main);
console.log('Drag previews remain local; only committed token positions are broadcast.');
