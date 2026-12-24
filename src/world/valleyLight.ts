import { impactSites } from './rain';
import { canopyHeights, opening } from './canopy';
import type * as Phaser from 'phaser';
import { isHole, sortKey, STEP, tileAt, type IsoGrid } from './iso';
import { TILE } from './constants';


// Continuous noise in projected art pixels. All scales share the same world origin.
function noise(x:number,y:number) {
  const a=Math.floor(x), b=Math.floor(y), u=x-a, v=y-b;
  function value(i:number,j:number) {
    let n=Math.imul(i,374761393)+Math.imul(j,668265263);
    n=Math.imul(n^(n>>>13),1274126177);
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  return (1-v)*((1-u)*value(a,b)+u*value(a+1,b))+v*((1-u)*value(a,b+1)+u*value(a+1,b+1));
}

/** One sunbeam, 96 × 320, standing on its bottom edge. The level editor shows it too. */
export function paintRay(c:CanvasRenderingContext2D, moon=false) {
  const clear=moon?'#4fb4ff00':'#ffcc6800',light=moon?'96,190,255':'255,211,124';
  for(const [x,width,alpha] of [[0,56,.12],[22,16,.16],[41,7,.14],[49,36,.19],[85,6,.1]]) {
    const g=c.createLinearGradient(x,0,x+width,0);
    g.addColorStop(0,clear);
    g.addColorStop(.48,'rgba('+light+','+alpha+')');
    g.addColorStop(1,clear);
    c.fillStyle=g;
    c.fillRect(x,0,width,320);
  }
  c.globalCompositeOperation='destination-in';
  const fade=c.createLinearGradient(0,0,0,320);
  fade.addColorStop(0,'#0000');
  fade.addColorStop(.55,'#000');
  fade.addColorStop(.92,'#0009');
  fade.addColorStop(1,'#0000');
  c.fillStyle=fade;
  c.fillRect(0,0,96,320);
  c.globalCompositeOperation='source-over';
}
/** How far a sunbeam leans, given where the sun is. */
export const rayLean=(sunAngle:number)=>-Math.atan(1.52*Math.sin(sunAngle)/Math.sin(.9));

export function valleyLight(scene:Phaser.Scene, grid:IsoGrid, origin:{x:number;y:number},trunks:Parameters<typeof canopyHeights>[1],cabins?:readonly {x:number;y:number}[],
  snowAt?:(i:number,j:number,px:number,py:number)=>boolean, placed:readonly {tx:number;ty:number}[]=[], moon=false) {
  const layers: Phaser.GameObjects.Image[]=[];
  const {w,h}=grid;
  const key='valley-light';
  const tex=scene.textures.exists(key)
    ? scene.textures.get(key) as Phaser.Textures.CanvasTexture
    : scene.textures.createCanvas(key,w*64,h*32)!;
  // Ambient mottling and contact shade stay on the terrain as the sun moves.
  const pixels=tex.getContext().createImageData(w*64,h*32);
  const data=pixels.data;
  for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
    const tile=tileAt(grid,i,j)!;
    if(tile.ramp || tile.ground==='bridge') continue;
    const left=32*(h+i-j)-32, top=16*(i+j);
    const cliff=(tileAt(grid,i-1,j)?.h??0)>tile.h || (tileAt(grid,i,j-1)?.h??0)>tile.h;
    for(let py=0;py<32;py++) for(let px=0;px<64;px++) {
      if(Math.abs(px-31.5)+2*Math.abs(py-15.5)>32) continue;
      const x=left+px, y=top+py;
      const a=x-y*1.52, b=y+x*.25;
      const leaves=noise(x/13,y/7)*.54+noise(x/4,y/2)*.29+noise(x/31,y/23)*.17;
      const sun=.52*noise(a/145,b/100)+.28*noise(a/61,b/50)+.20*noise(a/22,b/36);
      const occlusion=cliff ? .45*Math.max(0,1-py/23) : 0;
      const light=(sun-.52)*2.85+(leaves-.5)*1.75-occlusion;
      const pos=4*((32*j+py)*64*w+64*i+px);
      const warm=light>0;
      data[pos]=warm?255:5;
      data[pos+1]=warm?198:31;
      data[pos+2]=warm?64:45;
      data[pos+3]=Math.round(15*Math.min(warm?7:12,Math.abs(light)*(warm?9:14)))*(tile.water ? .55 : 1);
      // The same light on white is far stronger: soften it, with blue shade and pale sun.
      // Under the twilight look's trees the bright patches are moonlight.
      if(moon && warm) (data[pos]=126),(data[pos+1]=150),(data[pos+2]=236),(data[pos+3]*=.7);
      if(snowAt?.(i,j,px,py)) {
        data[pos]=warm?255:70;
        data[pos+1]=warm?222:104;
        data[pos+2]=warm?170:168;
        data[pos+3]*=warm?.3:.38;
      }
    }
    const frame=String(j*w+i);
    if (!tex.has(frame)) tex.add(frame,0,64*i,32*j,64,32);
    const order=sortKey((i+.5)*TILE,(j+.5)*TILE,(tile.h-1)*STEP+.1);
    const layer=scene.add.image(origin.x+left/2-h*TILE,origin.y+top/2-tile.h*STEP,key,frame)
      .setOrigin(0).setScale(.5).setDepth(tile.h ? 10+order*1e-6 : .2);
    layers.push(layer);
  }
  tex.getContext().putImageData(pixels,0,0);
  tex.refresh();

  // Rotate about the pool, so the bottom stays anchored at every sun angle.
  const beamKey=moon?'valley-moon':'valley-sun',poolKey=moon?'moon-pool':'sun-pool';
  if(!scene.textures.exists(beamKey)) {
    const ray=scene.textures.createCanvas(beamKey,96,320)!;
    paintRay(ray.getContext(),moon);
    ray.refresh();
    const pool=scene.textures.createCanvas(poolKey,64,32)!;
    const ctx=pool.getContext();
    ctx.scale(1,.5);
    const halo=ctx.createRadialGradient(32,32,0,32,32,23);
    halo.addColorStop(0,moon?'#6cc0ff90':'#ffdc8180');
    halo.addColorStop(1,moon?'#4fb4ff00':'#ffcb5500');
    ctx.fillStyle=halo;
    ctx.fillRect(0,0,64,64);
    pool.refresh();
  }
  const heights=canopyHeights(grid,trunks,cabins);
  const gaps=[];
  // The builder's own sunbeams take the place of the usual few, and always find a gap in the leaves.
  const spots=placed.length || moon ? placed.map(b=>[b.tx,b.ty]) : [[8,13],[17,20],[22,14],[5,6],[24,26],[14,25],[13,18]];
  for(const [i,j] of spots) {
    const tile=tileAt(grid,Math.floor(i+.5),Math.floor(j+.5)); // placed ones can stand off the grid
    if(!tile || isHole(tile) || tile.water || tile.ramp || tile.ground==='bridge') continue;
    const x=origin.x+TILE*(i-j),y=origin.y+8*(i+j+1)-tile.h*STEP;
    const order=sortKey((i+.5)*TILE,(j+.5)*TILE,(tile.h-1)*STEP+.2);
    const pool=scene.add.image(x,y,poolKey).setScale(.5).setBlendMode('ADD')
      .setDepth(tile.h?10+order*1e-6:.21);
    const beam=scene.add.image(x,y,beamKey).setOrigin(.5,1).setScale(.5).setDepth(20).setBlendMode('ADD');
    layers.push(beam,pool);
    gaps.push({beam,pool,samples:placed.length ? new Float32Array(33).fill(1) : opening(grid,heights,i,j),light:0});
  }
  return {layers,gaps,sites:impactSites(grid,heights,origin),heights};
}
