import { probe } from '../valleyPerf';
import type Phaser from 'phaser';
import type { shadowAt } from './valleyClock';
import { blockSurface, shadowPoint, size } from './shadowSurface';
import { STEP, type Rise } from './iso';
import { TILE } from './constants';

type Image=Phaser.GameObjects.Image;
type Caster=Image|Phaser.GameObjects.Sprite;
const shapes=new Map<string,Float32Array>();
export function shadowReceiver(img:Image,z:number,cap:boolean,south:boolean,east:boolean,ramp?:Rise) {
  const key=[cap,south,east,ramp].join();
  if(!shapes.has(key)) shapes.set(key,blockSurface(cap,south,east,ramp));
  return {img,z,samples:shapes.get(key)!, flat:!south && !east && !ramp};
}
export type ShadowReceiver=ReturnType<typeof shadowReceiver>;

// Cache only silhouette alpha. Animation frames are read once, never from
// the game framebuffer, and share the same geometry as the visible sprite.
function frameAlpha(frame:Phaser.Textures.Frame) {
  const canvas=document.createElement('canvas');
  canvas.width=frame.realWidth;
  canvas.height=frame.realHeight;
  const ctx=canvas.getContext('2d')!;
  ctx.drawImage(frame.source.image as CanvasImageSource,frame.cutX,frame.cutY,frame.cutWidth,frame.cutHeight,
    frame.x,frame.y,frame.cutWidth,frame.cutHeight);
  const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  const alpha=new Uint8Array(canvas.width*canvas.height);
  let left=canvas.width,right=0,top=canvas.height;
  for(let i=0;i<alpha.length;i++) {
    alpha[i]=data[i*4+3];
    if(!alpha[i]) continue;
    const x=i%canvas.width;
    left=Math.min(left,x);
    right=Math.max(right,x+1);
    top=Math.min(top,Math.floor(i/canvas.width));
  }
  return {alpha,left,right,top};
}

// Flat diamonds only need half the height of a cliff. Pack them separately
// so that the common path neither clears nor uploads invisible lower halves.

function makePage(scene:Phaser.Scene,index:number,height:number,slots:number) {
  const key='terrain-shadow-'+height+'-'+index;
  const width=size*8, rows=height*(slots/8);
  // WebGL can upload the same RGBA bytes without a Canvas2D round trip.
  const webgl=scene.game?.renderer.type===2;
  const texture=scene.textures.exists(key) ? scene.textures.get(key)
    : webgl ? scene.textures.addUint8Array(key,new Uint8Array(width*rows*4),width,rows)!
    : scene.textures.createCanvas(key,width,rows)!;
  const ctx=webgl ? undefined : (texture as Phaser.Textures.CanvasTexture).getContext();
  const pixels=ctx?.createImageData(width,rows);
  const data=pixels?.data ?? texture.source[0].source as unknown as Uint8Array;
  for(let i=0;i<data.length;i+=4) {
    data[i]=6; data[i+1]=28; data[i+2]=44;
  }
  const images=Array.from({length:slots},(_,i)=>{
    const name=String(i);
    if(!texture.has(name)) texture.add(name,0,i%8*size,(i>>3)*height,size,height);
    return scene.add.image(0,0,key,name).setOrigin(.5,0).setScale(.5).setVisible(false);
  });
  return {images,data,dirty:true,upload(){
    if(ctx && pixels) {
      ctx.putImageData(pixels,0,0);
      (texture as Phaser.Textures.CanvasTexture).refresh();
    } else texture.source[0].update();
  }};
}

function atlas(scene:Phaser.Scene,height:number) {
  // Cliff faces cover fewer tiles and use twice as many rows per tile.
  const slots=height===size ? 16 : 64;
  const pages:ReturnType<typeof makePage>[]=[];
  let used=0,previous=0;
  return {
    put(img:Image,mask:Uint8Array,strength:number) {
      const index=Math.floor(used/slots), slot=used++%slots;
      const page=pages[index]??(pages[index]=makePage(scene,index,height,slots));
      const start=(slot%8*size+(slot>>3)*height*size*8)*4+3;
      const data=page.data;
      let changed=page.dirty;
      for(let y=0,k=0;y<height;y++) {
        let dst=start+y*size*8*4;
        for(let x=0;x<size;x++,dst+=4,k++) {
          if(data[dst]!==mask[k]) {
            data[dst]=mask[k];
            changed=true;
          }
        }
      }
      page.dirty=changed;
      mask.fill(0,0,size*height);
      const patch=page.images[slot], depth=img.depth===0?2:img.depth+2e-7;
      if(patch.depth!==depth) patch.setDepth(depth);
      patch.setPosition(img.x,img.y).setAlpha(img.alpha*strength).setVisible(true);
    },
    finish() {
      for(let i=used;i<previous;i++) pages[Math.floor(i/slots)].images[i%slots].setVisible(false);
      for(let i=0;i*slots<used;i++) {
        const page=pages[i];
        if(!page.dirty || probe.mode==='noUpload') continue;
        page.upload();
        page.dirty=false;
        if(probe.enabled) probe.pages++;
      }
      previous=used;
      used=0;
    },
  };
}

const WOOD=30; // trees in reach of the view before tiles take turns
type Source=Parameters<typeof stampShadow>[2] & {x:number;y:number;z:number;lo:number;hi:number;maxHeight:number};
export function terrainShadows(scene:Phaser.Scene,receivers:ShadowReceiver[]) {
  const frames=new WeakMap<Phaser.Textures.Frame,ReturnType<typeof frameAlpha>>();
  const ground=atlas(scene,size/2), cliffs=atlas(scene,size);
  const mask=new Uint8Array(size*size);
  // In a wood, what the trees cast on each tile is kept for a few frames and the tiles take turns, so the cost stays level.
  // Whoever walks there is still drawn every frame.
  const kept=new WeakMap<ShadowReceiver,{mask:Uint8Array;hit:boolean}>();
  let turn=0;
  return (casters:Map<Caster,number>,sun:ReturnType<typeof shadowAt>,enabled:boolean)=>{
    const view=scene.cameras.main.worldView, length=sun.length;
    const trees:Source[]=[], actors:Source[]=[];
    if(enabled && sun.strength>.001) for(const [actor,z] of casters) {
      if(!actor.visible || !actor.alpha || !actor.scaleX || !actor.scaleY) continue;
      const tree=actor.type==='Image';
      const angle=sun.angle+(tree?actor.rotation:0);
      // A shadow falls no further than this, so a forest out of view costs nothing.
      const reach=actor.frame.realHeight*Math.abs(actor.scaleY)*(length+1)+actor.frame.realWidth*Math.abs(actor.scaleX)+4*TILE;
      if(actor.x<view.left-reach || actor.x>view.right+reach || actor.y<view.top-reach || actor.y>view.bottom+reach) continue;
      const frame=actor.frame;
      if(!frames.has(frame)) frames.set(frame,frameAlpha(frame));
      const sx=actor.scaleX*(tree ? .85 : 1)*(actor.flipX?-1:1);
      const {alpha,left,right,top}=frames.get(frame)!;
      const w=frame.realWidth,h=frame.realHeight;
      const ox=actor.originX*w, oy=actor.originY*h;
      const a=(left-ox)*sx,b=(right-ox)*sx;
      (tree?trees:actors).push({x:actor.x,y:actor.y+z,z,sx,sy:actor.scaleY,alpha,opacity:actor.alpha,
        ox,oy,w,h,lo:Math.min(a,b)-TILE,hi:Math.max(a,b)+TILE,
        maxHeight:(oy-top)*actor.scaleY,sin:Math.sin(angle),cos:Math.cos(angle)});
    }
    const margin=TILE/sun.length;
    const every=Math.min(10,Math.ceil(trees.length/WOOD));
    turn++;
    /** Stamps these casters' shadows on one tile. */
    const cast=({img,z,samples,flat}:ShadowReceiver,sources:Source[],mask:Uint8Array)=>{
      let hit=false;
      for(const source of sources) {
        const dx=img.x-source.x, dy=2*(img.y+z-source.y), dz=z-source.z;
        const {sin,cos}=source;
        const centre=shadowPoint(dx,dy+TILE,dz,sin,cos,sun.length);
        // Every surface sample is inside the tile's ground diamond. Trim
        // transparent sprite margins before entering the per-pixel loop.
        if(centre.distance< -TILE || centre.across<source.lo || centre.across>source.hi ||
          centre.height>source.maxHeight+(flat?0:STEP)+margin || centre.height< -margin) continue;
        if (stampShadow(mask,samples,source,dx,dy,dz,sun.length)) hit=true;
      }
      return hit;
    };
    if(trees.length+actors.length) for(let i=0;i<receivers.length;i++) {
      const receiver=receivers[i], {img,flat}=receiver;
      if(img.x+TILE<view.left || img.x-TILE>view.right || img.y+TILE+STEP<view.top || img.y>view.bottom) {
        kept.delete(receiver); // it may come back at another hour
        continue;
      }
      let hit=false;
      if(every<2) hit=cast(receiver,trees,mask);
      else {
        let k=kept.get(receiver);
        if(!k || (turn+i)%every===0) {
          if(k) k.mask.fill(0);
          else kept.set(receiver,k={mask:new Uint8Array(size*(flat?size/2:size)),hit:false});
          k.hit=cast(receiver,trees,k.mask);
        }
        if(k.hit) mask.set(k.mask);
        hit=k.hit;
      }
      if(cast(receiver,actors,mask)) hit=true;
      if(hit) (flat?ground:cliffs).put(img,mask,sun.strength);
    }
    const beforeUpload=probe.enabled ? performance.now() : 0;
    ground.finish();
    cliffs.finish();
    if(probe.enabled) probe.upload=performance.now()-beforeUpload;
  };
}

// Keep the hot loop numeric. Creating a projection object per sample is
// particularly costly in Safari. Preserve the projection and rounding order.
export function stampShadow(mask:Uint8Array, samples:Float32Array, source:{
  ox:number; oy:number; sx:number; sy:number; w:number; h:number;
  alpha:Uint8Array; opacity:number; sin:number; cos:number;
}, dx:number,dy:number,dz:number,length:number) {
  const {ox,oy,sx,sy,w,h,alpha,opacity,sin,cos}=source;
  let hit=false;
  for(let i=0;i<samples.length;i+=4) {
    const u=dx+samples[i+1], v=dy+samples[i+2];
    const distance=u*sin+v*cos;
    if(distance<0) continue;
    const height=distance/length+(dz-samples[i+3]);
    if(height<0) continue;
    const x=Math.floor(ox+(u*cos-v*sin)/sx);
    const y=Math.floor(oy-height/sy);
    if(x<0 || x>=w || y<0 || y>=h) continue;
    const a=alpha[y*w+x]*opacity;
    if(!a) continue;
    hit=true;
    const j=samples[i]|0;
    if(a>mask[j]) mask[j]=a;
  }
  return hit;
}
