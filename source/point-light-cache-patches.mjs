import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const canvasPath = resolve(root, '.mesa-source/src/canvas.ts');
let source = readFileSync(canvasPath, 'utf8');

const buffersBefore = 'private pointLightBuffers:{mask:HTMLCanvasElement;restored:HTMLCanvasElement;tokens:HTMLCanvasElement;signature:string}|null=null;';
const buffersAfter = 'private pointLightBuffers:{glow:HTMLCanvasElement;restored:HTMLCanvasElement;tokens:HTMLCanvasElement;signature:string}|null=null;';
if (!source.includes(buffersBefore)) throw new Error('Point-light buffer declaration not found.');
source = source.replace(buffersBefore, buffersAfter);

const start = source.indexOf('  private drawPointLights(ctx:CanvasRenderingContext2D):void{');
const end = source.indexOf('  private drawToken(ctx: CanvasRenderingContext2D, token: TokenRecord): void {', start);
if (start < 0 || end < 0) throw new Error('Point-light renderer boundaries not found.');

const renderer = String.raw`  private drawPointLights(ctx:CanvasRenderingContext2D):void{
 const lights=(this.map.pointLights??[]).filter(light=>light.enabled&&light.intensity>0&&/^#[0-9a-f]{6}$/i.test(light.color));
 if(!lights.length){this.pointLightBuffers=null;return;}
 const width=this.map.width,height=this.map.height;if(!width||!height)return;
 const signature=JSON.stringify([width,height,this.map.imagePath,this.map.gridSize,this.map.gridOffsetX,this.map.gridOffsetY,lights]);
 if(!this.pointLightBuffers)this.pointLightBuffers={glow:document.createElement('canvas'),restored:document.createElement('canvas'),tokens:document.createElement('canvas'),signature:''};
 const buffers=this.pointLightBuffers;
 if(buffers.signature!==signature||buffers.glow.width!==width||buffers.glow.height!==height){
  buffers.glow.width=width;buffers.glow.height=height;
  buffers.restored.width=width;buffers.restored.height=height;
  buffers.tokens.width=width;buffers.tokens.height=height;
  const glowCtx=buffers.glow.getContext('2d'),restored=buffers.restored.getContext('2d'),tokenCtx=buffers.tokens.getContext('2d');
  if(!glowCtx||!restored||!tokenCtx)return;
  const cell=Math.max(1,this.map.gridSize);
  // First use the glow bitmap as a soft alpha mask to restore the original map beneath each light.
  glowCtx.clearRect(0,0,width,height);glowCtx.globalCompositeOperation='source-over';
  for(const light of lights){
   const x=this.map.gridOffsetX+(light.x+.5)*cell,y=this.map.gridOffsetY+(light.y+.5)*cell,r=Math.max(cell,Math.min(24,light.radius)*cell),alpha=Math.max(0,Math.min(100,light.intensity))/100*.52,g=glowCtx.createRadialGradient(x,y,0,x,y,r);
   g.addColorStop(0,'rgba(255,255,255,'+alpha+')');g.addColorStop(.68,'rgba(255,255,255,'+(alpha*.68)+')');g.addColorStop(1,'rgba(255,255,255,0)');
   glowCtx.fillStyle=g;glowCtx.beginPath();glowCtx.arc(x,y,r,0,Math.PI*2);glowCtx.fill();
  }
  restored.clearRect(0,0,width,height);restored.globalCompositeOperation='source-over';restored.drawImage(this.mapImage,0,0,width,height);
  restored.globalCompositeOperation='destination-in';restored.drawImage(buffers.glow,0,0);
  // Reuse the same bitmap for the colored halo after the restoration mask has been consumed.
  glowCtx.clearRect(0,0,width,height);glowCtx.globalCompositeOperation='screen';
  for(const light of lights){
   const x=this.map.gridOffsetX+(light.x+.5)*cell,y=this.map.gridOffsetY+(light.y+.5)*cell,r=Math.max(cell,Math.min(24,light.radius)*cell),v=parseInt(light.color.slice(1),16),red=(v>>16)&255,green=(v>>8)&255,blue=v&255,power=Math.max(0,Math.min(100,light.intensity))/100;
   const glow=glowCtx.createRadialGradient(x,y,0,x,y,r*1.3);
   glow.addColorStop(0,'rgba('+red+','+green+','+blue+','+(power*.07)+')');glow.addColorStop(.32,'rgba('+red+','+green+','+blue+','+(power*.025)+')');glow.addColorStop(1,'rgba('+red+','+green+','+blue+',0)');
   glowCtx.fillStyle=glow;glowCtx.beginPath();glowCtx.arc(x,y,r*1.3,0,Math.PI*2);glowCtx.fill();
   const coreRadius=Math.max(2,r*.16),core=glowCtx.createRadialGradient(x,y,0,x,y,coreRadius);
   core.addColorStop(0,'rgba('+red+','+green+','+blue+','+(power*.13)+')');core.addColorStop(.55,'rgba('+red+','+green+','+blue+','+(power*.045)+')');core.addColorStop(1,'rgba('+red+','+green+','+blue+',0)');
   glowCtx.fillStyle=core;glowCtx.beginPath();glowCtx.arc(x,y,coreRadius,0,Math.PI*2);glowCtx.fill();
  }
  glowCtx.globalCompositeOperation='source-over';
  tokenCtx.clearRect(0,0,width,height);tokenCtx.globalCompositeOperation='screen';
  for(const light of lights){
   const x=this.map.gridOffsetX+(light.x+.5)*cell,y=this.map.gridOffsetY+(light.y+.5)*cell,r=Math.max(cell,Math.min(24,light.radius)*cell),power=Math.max(0,Math.min(100,light.intensity))/100,v=parseInt(light.color.slice(1),16),red=(v>>16)&255,green=(v>>8)&255,blue=v&255;
   tokenCtx.globalAlpha=power;const tokenGlow=tokenCtx.createRadialGradient(x,y,0,x,y,r);
   tokenGlow.addColorStop(0,'rgba('+red+','+green+','+blue+',0.34)');tokenGlow.addColorStop(.42,'rgba('+red+','+green+','+blue+',0.12)');tokenGlow.addColorStop(1,'rgba('+red+','+green+','+blue+',0)');
   tokenCtx.fillStyle=tokenGlow;tokenCtx.fillRect(x-r,y-r,r*2,r*2);
  }
  tokenCtx.globalAlpha=1;tokenCtx.globalCompositeOperation='source-over';
  buffers.signature=signature;
 }
 // Normal frames only composite cached bitmaps; no per-frame light loops or gradients.
 ctx.save();ctx.globalCompositeOperation='source-over';ctx.drawImage(buffers.restored,0,0,width,height);ctx.restore();
 ctx.save();ctx.globalCompositeOperation='screen';ctx.drawImage(buffers.glow,0,0,width,height);ctx.restore();
 const preview=this.pointLightPreview;
 if(preview?.enabled&&preview.intensity>0&&/^#[0-9a-f]{6}$/i.test(preview.color)){
  const cell=Math.max(1,this.map.gridSize),px=this.map.gridOffsetX+(preview.x+.5)*cell,py=this.map.gridOffsetY+(preview.y+.5)*cell,pr=Math.max(cell,Math.min(24,preview.radius)*cell),pv=parseInt(preview.color.slice(1),16),pa=Math.max(0,Math.min(100,preview.intensity))/100;
  ctx.save();ctx.globalCompositeOperation='screen';const pg=ctx.createRadialGradient(px,py,0,px,py,pr*1.3);
  pg.addColorStop(0,'rgba('+((pv>>16)&255)+','+((pv>>8)&255)+','+(pv&255)+','+(pa*.075)+')');pg.addColorStop(.35,'rgba('+((pv>>16)&255)+','+((pv>>8)&255)+','+(pv&255)+','+(pa*.025)+')');pg.addColorStop(1,'rgba('+((pv>>16)&255)+','+((pv>>8)&255)+','+(pv&255)+',0)');
  ctx.fillStyle=pg;ctx.beginPath();ctx.arc(px,py,pr*1.3,0,Math.PI*2);ctx.fill();
  const pcr=Math.max(2,pr*.16),pc=ctx.createRadialGradient(px,py,0,px,py,pcr);
  pc.addColorStop(0,'rgba('+((pv>>16)&255)+','+((pv>>8)&255)+','+(pv&255)+','+(pa*.13)+')');pc.addColorStop(.55,'rgba('+((pv>>16)&255)+','+((pv>>8)&255)+','+(pv&255)+','+(pa*.045)+')');pc.addColorStop(1,'rgba('+((pv>>16)&255)+','+((pv>>8)&255)+','+(pv&255)+',0)');
  ctx.fillStyle=pc;ctx.beginPath();ctx.arc(px,py,pcr,0,Math.PI*2);ctx.fill();ctx.restore();
 }
 }
`;

source = source.slice(0, start) + renderer + source.slice(end);
writeFileSync(canvasPath, source);
console.log('Point-light map glow and token lighting are rasterized once per map-light signature.');
