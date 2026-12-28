import {readFileSync,writeFileSync} from 'node:fs';import{resolve}from'node:path';
const root=process.cwd(),out=resolve(root,'.mesa-source');
const once=(s,a,b,n)=>{if(!s.includes(a))throw Error('Point-light target missing: '+n);return s.replace(a,b)};
const edit=(f,fn)=>{const p=resolve(out,f),a=readFileSync(p,'utf8'),b=fn(a);if(a===b)throw Error('Point-light patch unchanged: '+f);writeFileSync(p,b)};
edit('src/types.ts',s=>once(once(s,'export interface MapRecord {','export interface MapPointLight { id:string;x:number;y:number;radius:number;color:string;intensity:number;enabled:boolean; }\nexport interface MapRecord {','type'),'  lightingIntensity: number;\n','  lightingIntensity: number;\n  pointLights?: MapPointLight[];\n','field'));
edit('src/api.ts',s=>{s=once(s,'const lighting = await requestLighting<{ lightingColor: string; lightingIntensity: number }>',"const lighting = await requestLighting<{ lightingColor: string; lightingIntensity: number; pointLights?: import('./types.js').MapPointLight[] }>",'hydrate');return once(s,'export async function discardUploadedAsset(kind:',"export async function updateMapPointLights(id:string,pointLights:import('./types.js').MapPointLight[]):Promise<void>{await requestLighting<{ok:boolean}>('maps/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify({pointLights})});}\nexport async function discardUploadedAsset(kind:",'API')});
edit('src/api.ts',s=>{
 s=once(s,"export async function getSession(id: string): Promise<SessionState> {\n  return request<SessionState>(`sessions/\u0024{encodeURIComponent(id)}`);\n}","export async function getSession(id: string): Promise<SessionState> {\n  const state = await request<SessionState>(`sessions/\u0024{encodeURIComponent(id)}`);\n  const lighting = await requestLighting<{ lightingColor:string; lightingIntensity:number; pointLights?:import('./types.js').MapPointLight[] }>('maps/'+encodeURIComponent(state.snapshot.map.id));\n  return { ...state, snapshot:{ ...state.snapshot, map:{ ...state.snapshot.map, ...lighting } } };\n}",'hydrate group session');
 return once(s,"export async function getShareState(token: string): Promise<SessionState> {\n  return request<SessionState>(`share/\u0024{encodeURIComponent(token)}/state`);\n}","export async function getShareState(token: string): Promise<SessionState> {\n  const state = await request<SessionState>(`share/\u0024{encodeURIComponent(token)}/state`);\n  const lighting = await requestLighting<{ lightingColor:string; lightingIntensity:number; pointLights?:import('./types.js').MapPointLight[] }>('maps/'+encodeURIComponent(state.snapshot.map.id));\n  return { ...state, snapshot:{ ...state.snapshot, map:{ ...state.snapshot.map, ...lighting } } };\n}",'hydrate shared session');
});
edit('src/canvas.ts',s=>{
 s=once(s,'  setToken(token: TokenRecord): void {',`  private pointLightBuffers:{mask:HTMLCanvasElement;restored:HTMLCanvasElement;tokens:HTMLCanvasElement;signature:string}|null=null;
  private pointLightPreview:import('./types.js').MapPointLight|null=null;
  setPointLightPreview(light:import('./types.js').MapPointLight|null):void{this.pointLightPreview=light;this.drawStatic();this.draw();}
  getPointLightCell(clientX:number,clientY:number):{x:number;y:number}|null{
   const rect=this.element.getBoundingClientRect();if(!rect.width||!rect.height)return null;
   const point={x:clientX-rect.left,y:clientY-rect.top};
   const world=screenToMap(point,this.camera),cell=Math.max(1,this.map.gridSize);
   const x=Math.floor((world.x-this.map.gridOffsetX)/cell),y=Math.floor((world.y-this.map.gridOffsetY)/cell);
   if(x<0||y<0||x>=Math.ceil(this.map.width/cell)||y>=Math.ceil(this.map.height/cell))return null;
   return {x,y};
  }
  setPointLights(pointLights:import('./types.js').MapPointLight[]):void{this.map={...this.map,pointLights};this.pointLightPreview=null;this.pointLightBuffers=null;this.drawStatic();this.draw();}
  setToken(token: TokenRecord): void {`,'point light picker and cache');
 s=once(s,'    ctx.save(); ctx.translate(this.camera.x,this.camera.y); ctx.scale(this.camera.scale,this.camera.scale);\n    this.drawGrid(ctx);','    ctx.save(); ctx.translate(this.camera.x,this.camera.y); ctx.scale(this.camera.scale,this.camera.scale);\n    this.drawPointLights(ctx);\n    this.drawGrid(ctx);','map draw');
 const renderer=`  private drawPointLights(ctx:CanvasRenderingContext2D):void{
 const lights=(this.map.pointLights??[]).filter(light=>light.enabled&&light.intensity>0&&/^#[0-9a-f]{6}$/i.test(light.color));
 if(!lights.length)return;
 const width=this.map.width,height=this.map.height;if(!width||!height)return;
 const signature=JSON.stringify([width,height,this.map.imagePath,this.map.gridSize,this.map.gridOffsetX,this.map.gridOffsetY,lights]);
 if(!this.pointLightBuffers)this.pointLightBuffers={mask:document.createElement('canvas'),restored:document.createElement('canvas'),tokens:document.createElement('canvas'),signature:''};
 const buffers=this.pointLightBuffers;
 if(buffers.signature!==signature||buffers.mask.width!==width||buffers.mask.height!==height){
  buffers.mask.width=width;buffers.mask.height=height;buffers.restored.width=width;buffers.restored.height=height;buffers.tokens.width=width;buffers.tokens.height=height;
  const mask=buffers.mask.getContext('2d'),restored=buffers.restored.getContext('2d');if(!mask||!restored)return;
  mask.clearRect(0,0,width,height);mask.globalCompositeOperation='source-over';
  const cell=Math.max(1,this.map.gridSize);
  for(const light of lights){
   const x=this.map.gridOffsetX+(light.x+.5)*cell,y=this.map.gridOffsetY+(light.y+.5)*cell,r=Math.max(cell,Math.min(24,light.radius)*cell),alpha=Math.max(0,Math.min(100,light.intensity))/100*.52,g=mask.createRadialGradient(x,y,0,x,y,r);
   g.addColorStop(0,'rgba(255,255,255,'+alpha+')');g.addColorStop(.68,'rgba(255,255,255,'+(alpha*.68)+')');g.addColorStop(1,'rgba(255,255,255,0)');
   mask.fillStyle=g;mask.beginPath();mask.arc(x,y,r,0,Math.PI*2);mask.fill();
  }
  restored.clearRect(0,0,width,height);restored.globalCompositeOperation='source-over';restored.drawImage(this.mapImage,0,0,width,height);
  restored.globalCompositeOperation='destination-in';restored.drawImage(buffers.mask,0,0);buffers.signature=signature;
 }
 // Restore original map pixels only inside the combined soft mask, cancelling ambient darkness locally.
 ctx.save();ctx.globalCompositeOperation='source-over';ctx.drawImage(buffers.restored,0,0,this.map.width,this.map.height);ctx.restore();
 const cell=Math.max(1,this.map.gridSize);
 for(const light of lights){
  const x=this.map.gridOffsetX+(light.x+.5)*cell,y=this.map.gridOffsetY+(light.y+.5)*cell,r=Math.max(cell,Math.min(24,light.radius)*cell),v=parseInt(light.color.slice(1),16),rgb=[v>>16&255,v>>8&255,v&255],power=Math.max(0,Math.min(100,light.intensity))/100;
  ctx.save();ctx.globalCompositeOperation='screen';
  const glow=ctx.createRadialGradient(x,y,0,x,y,r*1.3);
  glow.addColorStop(0,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+','+(power*.07)+')');glow.addColorStop(.32,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+','+(power*.025)+')');glow.addColorStop(1,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',0)');
  ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,r*1.3,0,Math.PI*2);ctx.fill();
  const coreRadius=Math.max(2,r*.16),core=ctx.createRadialGradient(x,y,0,x,y,coreRadius);
  core.addColorStop(0,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+','+(power*.13)+')');core.addColorStop(.55,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+','+(power*.045)+')');core.addColorStop(1,'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',0)');
  ctx.fillStyle=core;ctx.beginPath();ctx.arc(x,y,coreRadius,0,Math.PI*2);ctx.fill();
  ctx.restore();
 }
 const tokenCtx=buffers.tokens.getContext('2d');\n if(tokenCtx){\n  tokenCtx.clearRect(0,0,width,height);tokenCtx.globalCompositeOperation='screen';\n  for(const light of lights){\n   const x=this.map.gridOffsetX+(light.x+.5)*cell,y=this.map.gridOffsetY+(light.y+.5)*cell,r=Math.max(cell,Math.min(24,light.radius)*cell),power=Math.max(0,Math.min(100,light.intensity))/100,v=parseInt(light.color.slice(1),16),red=(v>>16)&255,green=(v>>8)&255,blue=v&255;\n   tokenCtx.globalAlpha=power;const glow=tokenCtx.createRadialGradient(x,y,0,x,y,r);\n   glow.addColorStop(0,'rgba('+red+','+green+','+blue+',0.34)');glow.addColorStop(.42,'rgba('+red+','+green+','+blue+',0.12)');glow.addColorStop(1,'rgba('+red+','+green+','+blue+',0)');\n   tokenCtx.fillStyle=glow;tokenCtx.fillRect(x-r,y-r,r*2,r*2);\n  }\n  tokenCtx.globalAlpha=1;\n }\n const preview=this.pointLightPreview;
 if(preview?.enabled&&preview.intensity>0&&/^#[0-9a-f]{6}$/i.test(preview.color)){
  const cell=Math.max(1,this.map.gridSize),px=this.map.gridOffsetX+(preview.x+.5)*cell,py=this.map.gridOffsetY+(preview.y+.5)*cell,pr=Math.max(cell,Math.min(24,preview.radius)*cell),pv=parseInt(preview.color.slice(1),16),pa=Math.max(0,Math.min(100,preview.intensity))/100;
  ctx.save();ctx.globalCompositeOperation='screen';const pg=ctx.createRadialGradient(px,py,0,px,py,pr*1.3);
  pg.addColorStop(0,'rgba('+((pv>>16)&255)+','+((pv>>8)&255)+','+(pv&255)+','+(pa*.075)+')');pg.addColorStop(.35,'rgba('+((pv>>16)&255)+','+((pv>>8)&255)+','+(pv&255)+','+(pa*.025)+')');pg.addColorStop(1,'rgba('+((pv>>16)&255)+','+((pv>>8)&255)+','+(pv&255)+',0)');
  ctx.fillStyle=pg;ctx.beginPath();ctx.arc(px,py,pr*1.3,0,Math.PI*2);ctx.fill();
  const pcr=Math.max(2,pr*.16),pc=ctx.createRadialGradient(px,py,0,px,py,pcr);
  pc.addColorStop(0,'rgba('+((pv>>16)&255)+','+((pv>>8)&255)+','+(pv&255)+','+(pa*.13)+')');pc.addColorStop(.55,'rgba('+((pv>>16)&255)+','+((pv>>8)&255)+','+(pv&255)+','+(pa*.045)+')');pc.addColorStop(1,'rgba('+((pv>>16)&255)+','+((pv>>8)&255)+','+(pv&255)+',0)');
  ctx.fillStyle=pc;ctx.beginPath();ctx.arc(px,py,pcr,0,Math.PI*2);ctx.fill();ctx.restore();
 }
 }`;
 s=once(s,'  private drawToken(ctx: CanvasRenderingContext2D, token: TokenRecord): void {',renderer+'\n  private drawToken(ctx: CanvasRenderingContext2D, token: TokenRecord): void {','local ambient restoration and light glow');
 const tokenStart=s.indexOf('  private drawToken(ctx: CanvasRenderingContext2D, token: TokenRecord): void {');
 const clipAt=s.indexOf('ctx.clip()',tokenStart);
 const restoreAt=s.indexOf('ctx.restore();',clipAt);
 if(tokenStart<0||clipAt<0||restoreAt<0)throw new Error('Token lighting insertion point missing');
 const tokenGlow="    const tokenLights=this.pointLightBuffers?.tokens;\n    if(tokenLights){\n      const left=centerX-radius,top=centerY-radius,size=radius*2;\n      ctx.drawImage(tokenLights,left,top,size,size,left,top,size,size);\n    }";
 s=s.slice(0,restoreAt)+tokenGlow+'\n'+s.slice(restoreAt);
 return s;
});
edit('src/main.ts',s=>{
 s=once(s,'updateMapGrid, updateMapLighting, updateTokenSize,','updateMapGrid, updateMapLighting, updateMapPointLights, updateTokenSize,','API import');
 s=once(s,'import type { MapDelta, MapEvent, MapRecord,','import type { MapDelta, MapEvent, MapPointLight, MapRecord,','type import');
 const editor=`function pointLightCard(l:MapPointLight):string{\n const n=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,Number(v)||min));\n return '<article class=\"point-light-card\"><div class=\"point-light-card-head\"><strong>Luz</strong><button type=\"button\" class=\"button button-icon\" data-action=\"point-light-remove\" data-id=\"'+esc(l.id)+'\" aria-label=\"Remover luz\">×</button></div><div class=\"point-light-grid\">'+\n '<div class=\"point-light-position\"><span>X '+n(l.x,0,999)+' · Y '+n(l.y,0,999)+'</span><button type=\"button\" class=\"button button-ghost\" data-action=\"point-light-place\" data-id=\"'+esc(l.id)+'\">Posicionar no mapa</button></div>'+
 '<label>Alcance<input type=\"number\" min=\"1\" max=\"24\" data-point-light-field=\"radius\" data-point-light-id=\"'+esc(l.id)+'\" value=\"'+n(l.radius,1,24)+'\"></label>'+\n '<label>Força<input type=\"range\" min=\"0\" max=\"100\" data-point-light-field=\"intensity\" data-point-light-id=\"'+esc(l.id)+'\" value=\"'+n(l.intensity,0,100)+'\"></label>'+\n '<label class=\"point-light-color\">Cor<input type=\"color\" data-point-light-field=\"color\" data-point-light-id=\"'+esc(l.id)+'\" value=\"'+(/^#[0-9a-f]{6}$/i.test(l.color)?l.color:'#f4c46b')+'\"></label>'+\n '<label class=\"point-light-enabled\"><input type=\"checkbox\" data-point-light-field=\"enabled\" data-point-light-id=\"'+esc(l.id)+'\" '+(l.enabled?'checked':'')+'> Ativa</label></div></article>';\n}\nfunction pointLightsMarkup():string{const lights=activeMap?.pointLights??[];return '<section class=\"point-lights-editor\"><div class=\"point-lights-heading\"><strong>Luzes pontuais</strong><button type=\"button\" class=\"button button-ghost\" data-action=\"point-light-add\">+ Adicionar</button></div><div data-point-lights-list>'+(lights.map(pointLightCard).join('')||'<p class=\"point-lights-empty\">Nenhuma luz neste mapa.</p>')+'</div><p class=\"point-lights-hint\">Posição e alcance em células da grade.</p></section>'; }\nfunction refreshPointLightsEditor():void{const list=document.querySelector<HTMLElement>('[data-point-lights-list]');if(list)list.innerHTML=(activeMap?.pointLights??[]).map(pointLightCard).join('')||'<p class=\"point-lights-empty\">Nenhuma luz neste mapa.</p>'; }\nlet pointLightsSaveTimers=new Map<string,number>();\nfunction setPointLights(lights:MapPointLight[],persist=true):void{if(!activeMap)return;const id=activeMap.id;activeMap={...activeMap,pointLights:lights};mapCanvas?.setPointLights(lights);if(!persist)return;const previous=pointLightsSaveTimers.get(id);if(previous)window.clearTimeout(previous);const snapshot=lights.map(light=>({...light}));const timer=window.setTimeout(()=>{pointLightsSaveTimers.delete(id);void updateMapPointLights(id,snapshot).catch(e=>toast(apiErrorMessage(e)));},0);pointLightsSaveTimers.set(id,timer);}
let pointLightPlacementCleanup:(()=>void)|null=null;
function startPointLightPlacement(id:string):void{
 if(pointLightPlacementCleanup){pointLightPlacementCleanup();pointLightPlacementCleanup=null;}
 const canvas=document.querySelector<HTMLCanvasElement>('#tabletop canvas');
 if(!canvas||!mapCanvas||!activeMap){toast('Não foi possível selecionar o mapa.');return;}
 const original=(activeMap.pointLights??[]).find(light=>light.id===id);if(!original)return;
 let pointerId:number|null=null,pending:{x:number;y:number}|null=null,frame=0;
 canvas.classList.add('placing-point-light');toast('Arraste a luz até o ponto desejado. Esc cancela.');
 const cleanup=()=>{if(frame)cancelAnimationFrame(frame);canvas.removeEventListener('pointerdown',onDown,true);canvas.removeEventListener('pointermove',onMove,true);canvas.removeEventListener('pointerup',onUp,true);canvas.removeEventListener('pointercancel',onCancel,true);window.removeEventListener('keydown',onKey);canvas.classList.remove('placing-point-light');if(pointLightPlacementCleanup===cleanup)pointLightPlacementCleanup=null;};
 const paint=()=>{frame=0;if(!pending||!mapCanvas)return;mapCanvas.setPointLightPreview({...original,...pending});};
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(paint);};
 const pointAt=(event:PointerEvent)=>mapCanvas?.getPointLightCell(event.clientX,event.clientY)??null;
 const onDown=(event:PointerEvent)=>{const point=pointAt(event);if(!point)return;event.preventDefault();event.stopImmediatePropagation();pointerId=event.pointerId;pending=point;try{canvas.setPointerCapture(pointerId);}catch{}schedule();};
 const onMove=(event:PointerEvent)=>{if(pointerId!==event.pointerId)return;event.preventDefault();event.stopImmediatePropagation();const point=pointAt(event);if(point){pending=point;schedule();}};
 const onUp=(event:PointerEvent)=>{if(pointerId!==event.pointerId)return;event.preventDefault();event.stopImmediatePropagation();const point=pointAt(event);if(point)pending=point;if(frame){cancelAnimationFrame(frame);frame=0;}if(pending&&activeMap){const updated=(activeMap.pointLights??[]).map(light=>light.id===id?{...light,...pending}:light);cleanup();setPointLights(updated,true);refreshPointLightsEditor();toast('Luz posicionada.');}else{cleanup();mapCanvas?.setPointLightPreview(null);}};
 const onCancel=(event:PointerEvent)=>{if(pointerId!==event.pointerId)return;event.preventDefault();event.stopImmediatePropagation();pointerId=null;pending=null;cleanup();mapCanvas?.setPointLightPreview(null);toast('Posicionamento cancelado.');};
 const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'){cleanup();mapCanvas?.setPointLightPreview(null);toast('Posicionamento cancelado.');}};
 canvas.addEventListener('pointerdown',onDown,true);canvas.addEventListener('pointermove',onMove,true);canvas.addEventListener('pointerup',onUp,true);canvas.addEventListener('pointercancel',onCancel,true);window.addEventListener('keydown',onKey);pointLightPlacementCleanup=cleanup;
}
function addPointLight():void{if(!activeMap)return;const lights=activeMap.pointLights??[];if(lights.length>=32){toast('Limite de 32 luzes por mapa.');return;}const cell=Math.max(1,activeMap.gridSize),light={id:crypto.randomUUID(),x:Math.max(0,Math.floor((activeMap.width/2-activeMap.gridOffsetX)/cell)),y:Math.max(0,Math.floor((activeMap.height/2-activeMap.gridOffsetY)/cell)),radius:5,color:'#f4c46b',intensity:100,enabled:true};setPointLights([...lights,light]);refreshPointLightsEditor();startPointLightPlacement(light.id);}\n\nfunction closeLightingPanel(): void {`;
 s=once(s,'function closeLightingPanel(): void {',editor,'editor');
 s=once(s,"  document.querySelector('#tabletop')?.append(panel);","  panel.insertAdjacentHTML('beforeend', pointLightsMarkup());\n  document.querySelector('#tabletop')?.append(panel);",'mount');
 s=once(s,"  if (action === 'map-lighting') { toggleLightingPanel(); return; }",`  if (action === 'map-lighting') { toggleLightingPanel(); return; }
  if(action==='point-light-add'){addPointLight();return;}
  if(action==='point-light-place'){const id=target.dataset.id;if(id)startPointLightPlacement(id);return;}
  if(action==='point-light-remove'){const id=target.dataset.id;if(id&&activeMap){setPointLights((activeMap.pointLights??[]).filter(l=>l.id!==id));refreshPointLightsEditor();}return;}`,'actions');
 const input="root.addEventListener('input',(event)=>{\n const input=event.target as HTMLInputElement;if(!input.matches('[data-point-light-field]')||!activeMap)return;\n const id=input.dataset.pointLightId,field=input.dataset.pointLightField as keyof MapPointLight|undefined;if(!id||!field)return;\n const lights=(activeMap.pointLights??[]).map(light=>{if(light.id!==id)return light;if(field==='enabled')return {...light,enabled:input.checked};if(field==='color')return /^#[0-9a-f]{6}$/i.test(input.value)?{...light,color:input.value.toLowerCase()}:light;const value=Number(input.value);if(!Number.isFinite(value))return light;if(field==='x'||field==='y')return {...light,[field]:Math.max(0,Math.min(999,Math.round(value)))};if(field==='radius')return {...light,radius:Math.max(1,Math.min(24,Math.round(value)))};if(field==='intensity')return {...light,intensity:Math.max(0,Math.min(100,Math.round(value)))};return light;});setPointLights(lights);\n});\nroot.addEventListener('click', async (event) =>{";
 return once(s,"root.addEventListener('click', async (event) => {",input,'input');
});
edit('public/styles.css',s=>s+"\n.point-light-position{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--muted,#999);font-size:.72rem}.point-light-position button{font-size:.72rem;padding:5px 8px}.placing-point-light{cursor:crosshair!important}\n.point-lights-editor{border-top:1px solid var(--border,rgba(255,255,255,.12));margin-top:14px;padding-top:12px}\n.point-lights-heading,.point-light-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px}\n.point-lights-heading strong{font-size:.86rem}.point-light-card{border:1px solid var(--border,rgba(255,255,255,.12));border-radius:10px;padding:10px;margin-top:8px}\n.point-light-card-head{margin-bottom:8px;font-size:.82rem}.point-light-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 10px}\n.point-light-grid label{display:flex;flex-direction:column;gap:4px;color:var(--muted,#999);font-size:.72rem;min-width:0}\n.point-light-grid input[type=number],.point-light-grid input[type=range]{width:100%;min-width:0}\n.point-light-grid .point-light-color{flex-direction:row;align-items:center;justify-content:space-between}.point-light-grid .point-light-enabled{flex-direction:row;align-items:center;gap:7px}\n.point-light-color input{width:36px;height:28px;padding:0;border:0;background:transparent}.point-lights-empty,.point-lights-hint{color:var(--muted,#999);font-size:.72rem;margin:8px 0 0}\n@media(max-width:720px){.lighting-panel{max-height:min(72vh,640px);overflow-y:auto}}\n");
console.log('Point-light patches applied.');
