import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const file=resolve('.mesa-source/src/canvas.ts');
let s=readFileSync(file,'utf8');
function once(a,b){if(!s.includes(a))throw Error('Selection patch missing: '+a);s=s.replace(a,b);}
function section(a,b,c){const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<0)throw Error('Selection section missing: '+a);s=s.slice(0,i)+c+s.slice(j);}
once('  private selectedId: string | null = null;', `  private selectedId: string | null = null;
  private selectedIds = new Set<string>();
  private marquee: { pointerId: number; start: Point; end: Point; moved: boolean } | null = null;
  private groupStarts = new Map<string, Point>();
  private readonly onEscape = (event: KeyboardEvent): void => {
    if(event.key==='Escape' && !this.drag && !this.marquee) this.select(null);
  };`);
once("    this.element.addEventListener('pointerdown', this.onPointerDown);","    window.addEventListener('keydown', this.onEscape);\n    this.element.addEventListener('pointerdown', this.onPointerDown);");
once('    this.resizeObserver.disconnect();',"    window.removeEventListener('keydown', this.onEscape);\n    this.resizeObserver.disconnect();");
once('    if (this.selectedId === tokenId) this.select(null);','    this.selectedIds.delete(tokenId);\n    if (this.selectedId === tokenId) this.select(null);');
once('    this.selectedId = token?.id ?? null;','    this.selectedId = token?.id ?? null;\n    this.selectedIds.clear();\n    if(token) this.selectedIds.add(token.id);');
once("this.selectedId === token.id ? '#f0f0f0'","this.selectedIds.has(token.id) ? '#f0f0f0'");
once('(this.selectedId === token.id ? 2.2 : 1.4)','(this.selectedIds.has(token.id) ? 2.2 : 1.4)');
once('    for(const token of this.tokens) this.drawToken(ctx,token); ctx.restore();',`    for(const token of this.tokens) this.drawToken(ctx,token); ctx.restore();
    if(this.marquee?.moved){
      const {start,end}=this.marquee;
      const x=Math.min(start.x,end.x),y=Math.min(start.y,end.y),w=Math.abs(end.x-start.x),h=Math.abs(end.y-start.y);
      ctx.save();ctx.fillStyle='rgba(110,165,255,0.16)';ctx.strokeStyle='rgba(145,190,255,0.95)';ctx.lineWidth=1;
      ctx.fillRect(x,y,w,h);ctx.strokeRect(x+0.5,y+0.5,w,h);ctx.restore();
    }`);
section('  private onPointerDown =','  private onPointerMove =',`  private updateMarquee(point: Point): void {
    if(!this.marquee)return;
    this.marquee.end=point;
    const {start}=this.marquee;
    if(Math.hypot(point.x-start.x,point.y-start.y)>3)this.marquee.moved=true;
    if(!this.marquee.moved)return;
    const a=screenToMap(start,this.camera),b=screenToMap(point,this.camera);
    const l=Math.min(a.x,b.x),r=Math.max(a.x,b.x),t=Math.min(a.y,b.y),d=Math.max(a.y,b.y);
    this.selectedIds.clear();
    for(const token of this.tokens){
      const pos=this.previews.get(token.id)??token,size=token.sizeCells*this.map.gridSize;
      if(pos.x<r && pos.x+size>l && pos.y<d && pos.y+size>t)this.selectedIds.add(token.id);
    }
    this.draw();
  }
  private finishGroup(cancel: boolean): void {
    const drag=this.drag;if(!drag)return;
    this.drag=null;this.element.classList.remove('dragging');
    const starts=this.groupStarts;this.groupStarts=new Map();
    for(const [id,start] of starts){
      const token=this.tokens.find(t=>t.id===id),pos=this.previews.get(id)??start;
      this.callbacks.onPreviewEnd(id);
      if(cancel||!drag.moved)this.previews.delete(id);
      else if(token)this.callbacks.onCommitMove(token,pos.x,pos.y);
    }
    this.draw();
  }
  private onPointerDown = (event: PointerEvent): void => {
    if(event.pointerType==='mouse' && event.button!==0 && event.button!==1)return;
    event.preventDefault();
    const point=this.localPoint(event);
    this.element.setPointerCapture(event.pointerId);this.pointers.set(event.pointerId,point);
    if(this.pointers.size>=2){
      const entries=Array.from(this.pointers.entries()).slice(0,2),a=entries[0],b=entries[1];
      if(!a||!b)return;
      this.finishGroup(true);this.marquee=null;this.pan=null;
      this.pinch={ids:[a[0],b[0]],distance:Math.max(1,Math.hypot(b[1].x-a[1].x,b[1].y-a[1].y)),
        center:{x:(a[1].x+b[1].x)/2,y:(a[1].y+b[1].y)/2},camera:{...this.camera}};
      this.element.classList.remove('dragging');this.draw();return;
    }
    if(event.pointerType==='mouse' && event.button===1){
      this.pan={pointerId:event.pointerId,start:point,camera:{...this.camera}};this.element.classList.add('dragging');return;
    }
    const token=this.hitToken(point);
    if(token){
      if(event.shiftKey && event.pointerType==='mouse'){
        if(this.selectedIds.has(token.id))this.selectedIds.delete(token.id);else this.selectedIds.add(token.id);
        this.selectedId=this.selectedIds.size===1?Array.from(this.selectedIds)[0]??null:null;
        this.callbacks.onSelectToken(this.getSelectedToken(),point);this.draw();return;
      }
      if(!this.selectedIds.has(token.id))this.select(token,point);
      const position=this.previews.get(token.id)??{x:token.x,y:token.y},world=screenToMap(point,this.camera);
      this.groupStarts.clear();
      for(const item of this.tokens)if(this.selectedIds.has(item.id))this.groupStarts.set(item.id,{...(this.previews.get(item.id)??{x:item.x,y:item.y})});
      this.drag={pointerId:event.pointerId,tokenId:token.id,start:point,startPosition:{...position},
        offset:{x:world.x-position.x,y:world.y-position.y},moved:false};
      this.pan=null;this.element.classList.add('dragging');
    }else if(event.pointerType==='mouse'){
      this.select(null);this.marquee={pointerId:event.pointerId,start:point,end:point,moved:false};
    }else{
      this.select(null);this.pan={pointerId:event.pointerId,start:point,camera:{...this.camera}};this.element.classList.add('dragging');
    }
  };

`);
once('    if (this.drag && this.drag.pointerId === event.pointerId) {\n      const distance','    if(this.marquee?.pointerId===event.pointerId){this.updateMarquee(point);return;}\n    if (this.drag && this.drag.pointerId === event.pointerId) {\n      const distance');
section('      const token = this.tokens.find((item) => item.id === this.drag?.tokenId);','      return;\n    }\n\n    if (this.pan',`      let dx=world.x-this.drag.offset.x-this.drag.startPosition.x,dy=world.y-this.drag.offset.y-this.drag.startPosition.y;
      let minX=-Infinity,maxX=Infinity,minY=-Infinity,maxY=Infinity;
      for(const [id,start] of this.groupStarts){
        const token=this.tokens.find(t=>t.id===id);if(!token)continue;
        const size=token.sizeCells*this.map.gridSize;
        minX=Math.max(minX,-start.x);minY=Math.max(minY,-start.y);
        maxX=Math.min(maxX,this.map.width-size-start.x);maxY=Math.min(maxY,this.map.height-size-start.y);
      }
      dx=clamp(dx,minX,maxX);dy=clamp(dy,minY,maxY);
      const gridSize=this.map.gridSize;
      const anchor=this.drag.startPosition;
      dx=Math.round((anchor.x+dx)/gridSize)*gridSize-anchor.x;
      dy=Math.round((anchor.y+dy)/gridSize)*gridSize-anchor.y;
      dx=clamp(dx,minX,maxX);dy=clamp(dy,minY,maxY);
      for(const [id,start] of this.groupStarts){
        const token=this.tokens.find(t=>t.id===id);if(!token)continue;
        const previous=this.previews.get(id)??start;
        const next={x:start.x+dx,y:start.y+dy};
        this.previews.set(id,next);
        if(previous.x!==next.x||previous.y!==next.y)this.drawTokenDirty(token,previous,next);
      }
`);
section('  private onPointerUp =','  private onWheel(',`  private onPointerUp = (event: PointerEvent): void => {
    const point=this.localPoint(event);this.pointers.delete(event.pointerId);
    if(this.pinch){
      this.pinch=null;
      if(this.pointers.size===1){const e=Array.from(this.pointers.entries())[0];if(e)this.pan={pointerId:e[0],start:e[1],camera:{...this.camera}};}
      return;
    }
    if(this.marquee?.pointerId===event.pointerId){
      this.updateMarquee(point);this.marquee=null;
      const only=this.selectedIds.size===1?this.tokens.find(t=>this.selectedIds.has(t.id))??null:null;
      this.selectedId=only?.id??null;this.callbacks.onSelectToken(only,point);this.draw();return;
    }
    if(this.drag?.pointerId===event.pointerId){
      const drag=this.drag,token=this.tokens.find(t=>t.id===drag.tokenId);
      this.finishGroup(false);
      if(!drag.moved&&token&&this.selectedIds.size===1)this.callbacks.onSelectToken(token,point);
      return;
    }
    if(this.pan?.pointerId===event.pointerId){this.pan=null;this.element.classList.remove('dragging');}
  };
  private onPointerCancel = (event: PointerEvent): void => {
    this.pointers.delete(event.pointerId);
    if(this.drag?.pointerId===event.pointerId)this.finishGroup(true);
    if(this.marquee?.pointerId===event.pointerId){this.marquee=null;this.select(null);}
    if(this.pan?.pointerId===event.pointerId)this.pan=null;
    this.pinch=null;this.element.classList.remove('dragging');this.draw();
  };

`);
writeFileSync(file,s);

execFileSync('node', ['source/lighting-patches.mjs'], { cwd: process.cwd(), stdio: 'inherit' });
