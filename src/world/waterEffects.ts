import type Phaser from 'phaser';
import type { Vec } from '../movement';
import { TILE } from './constants';
import { STEP, type IsoGrid } from './iso';
import { exposedWater, Rings, waterPools } from './waterSurface';

type Image=Phaser.GameObjects.Image;
type Actor=Image|Phaser.GameObjects.Sprite;
export type WaterTile={tx:number;ty:number;bed:Image;image:Image;rapid:boolean;phase:number};
const width=512, pixels=64*32;

// Cache source artwork once per animation frame. No game framebuffer reads.
function art(frame:Phaser.Textures.Frame) {
  const canvas=document.createElement('canvas');
  canvas.width=frame.realWidth;
  canvas.height=frame.realHeight;
  const ctx=canvas.getContext('2d')!;
  ctx.drawImage(frame.source.image as CanvasImageSource,frame.cutX,frame.cutY,frame.cutWidth,frame.cutHeight,
    frame.x,frame.y,frame.cutWidth,frame.cutHeight);
  return ctx.getImageData(0,0,canvas.width,canvas.height);
}

export function waterEffects(scene:Phaser.Scene,grid:IsoGrid,origin:Vec,tiles:WaterTile[],casters:Map<Actor,number>) {
  const params=new URLSearchParams(location.search);
  if(!tiles.length || params.get('surface')==='off') return;
  const still=params.has('stillWater');
  const staticTrees=params.get('surface')==='static';
  const ids=waterPools(grid), rings=new Rings();
  const height=Math.ceil(tiles.length/8)*32, key='water-fx-'+height;
  const webgl=scene.game.renderer.type===2;
  const texture=scene.textures.exists(key) ? scene.textures.get(key)
    : webgl ? scene.textures.addUint8Array(key,new Uint8Array(width*height*4),width,height)!
    : scene.textures.createCanvas(key,width,height)!;
  const ctx=webgl ? undefined : (texture as Phaser.Textures.CanvasTexture).getContext();
  const canvasPixels=ctx?.createImageData(width,height);
  const data=canvasPixels?.data ?? texture.source[0].source as unknown as Uint8Array;
  const trees=new WeakMap<Actor,ReturnType<typeof paintTree>>();
  const frames=new WeakMap<Phaser.Textures.Frame,ImageData>();
  function source(frame:Phaser.Textures.Frame) {
    let result=frames.get(frame);
    if(!result) { result=art(frame); frames.set(frame,result); }
    return result;
  }
  const cells=tiles.map(({bed,tx,ty,rapid,image},i)=>{
    const col=i%8*64,row=(i>>3)*32,name=String(i);
    if(!texture.has(name)) texture.add(name,0,col,row,64,32);
    const patch=scene.add.image(bed.x,bed.y,key,name).setOrigin(.5,0).setScale(.5).setDepth(bed.depth).setVisible(false);
    // Put glints just above the reflection, below the cliff lip.
    image.setDepth(bed.depth+1e-8);
    const mask=new Uint8Array(pixels), bank=source(bed.frame).data;
    for(let j=0;j<pixels;j++) {
      const k=j*4;
      if(bank[k+3] && bank[k+2]>=bank[k+1]*.74 && bank[k+2]>=bank[k]) mask[j]=1;
    }
    const index=ty*grid.w+tx;
    return {bed,image,patch,rapid,mask,base:row*width+col,pool:ids[index],z:grid.tiles[index].h*STEP,
      x:bed.x-16,y:bed.y,tx,ty};
  });
  type Cell=typeof cells[number];
  const visible:Cell[]=[];
  const drops=Array.from({length:12},()=>({
    sprite:scene.add.image(0,0,'__WHITE').setVisible(false).setDepth(20),
    x:0,y:0,pool:0,start:0,end:0,lift:0,kind:'leaf' as 'rain'|'leaf'|'ice',
  }));
  let time=0,last=-1,nextFish=1.2,nextLeaf=.35,nextRain=0;
  function fall(x:number,y:number,pool:number,kind:'rain'|'leaf'|'ice',lift:number) {
    const d=drops.find(d=>!d.pool);
    if(!d) return;
    const duration=kind==='leaf'?1.55:kind==='rain' ? .24 : Math.sqrt(lift/150);
    Object.assign(d,{x,y,pool,kind,lift,start:time,end:time+duration});
    d.sprite.setTint(kind==='leaf'?0xd5ae4e:0xbde7ef).setAlpha(kind==='rain' ? .45 : .88)
      .setDisplaySize(kind==='leaf'?3:1,kind==='rain'?5:1.5);
  }
  function ice(pos:Vec,z:number) {
    const h=exposedWater(grid,pos.x,pos.y);
    if(h===undefined || z<h || still) return;
    const pool=ids[Math.floor(pos.y/TILE)*grid.w+Math.floor(pos.x/TILE)];
    const x=origin.x+pos.x-pos.y,y=origin.y+(pos.x+pos.y)/2-h;
    if(z===h) rings.add(x,y,pool,'ice',time);
    else fall(x,y,pool,'ice',z-h);
  }
  function ambient(kind:'leaf'|'fish') {
    const c=visible[Math.floor(Math.random()*visible.length)];
    const x=c.x+12+Math.random()*8,y=c.y+6+Math.random()*4;
    if(!c.mask[Math.floor((y-c.y)*2)*64+Math.floor((x-c.x)*2)]) return;
    if(kind==='fish') {
      if(!c.rapid) rings.add(x,y,c.pool,kind,time);
    } else fall(x,y,c.pool,kind,27);
  }

  // Trees keep one compressed, colour-graded stamp. Only the sampled row
  // shifts on the water. No per-tick resampling of the original tree frame.
  function paintTree(a:Actor) {
    const {data:src,width:w,height:h}=source(a.frame);
    const stride=Math.ceil(w*a.scaleX*2), rows=Math.floor(a.originY*h*a.scaleY*1.68);
    const bytes=new Uint8Array(stride*rows*4);
    for(let y=0;y<rows;y++) for(let x=0;x<stride;x++) {
      const u=Math.floor(x/(a.scaleX*2)),v=Math.floor(a.originY*h-(y+.5)/(a.scaleY*1.68));
      const p=4*(v*w+(a.flipX?w-1-u:u)),k=4*(y*stride+x);
      bytes[k]=src[p]*.56;
      bytes[k+1]=src[p+1]*.73+8;
      bytes[k+2]=src[p+2]*.81+16;
      bytes[k+3]=src[p+3]*.74*(1-.64*y/rows);
    }
    return {stride,rows,bytes};
  }

  // Draw only the reflected part shared by the sprite and this water tile.
  function reflect(c:Cell,a:Actor,tree:boolean,tick:number) {
    const w=a.frame.realWidth,h=a.frame.realHeight;
    const sx=a.scaleX*2,sy=a.scaleY*1.68;
    const left=Math.round((a.x-c.x)*2-w*a.originX*sx);
    const top=Math.round((a.y-c.y)*2);
    if(left>68 || left+w*sx< -4 || top>=32 || top+h*a.originY*sy<=0) return;
    let stamp=trees.get(a);
    if(tree && !stamp) { stamp=paintTree(a); trees.set(a,stamp); }

    const src=stamp?.bytes ?? source(a.frame).data;
    for(let y=Math.max(0,top);y<32;y++) {
      const dy=y-top,sy0=Math.floor(h*a.originY-(dy+.5)/sy);
      if(sy0<0 || (stamp && dy>=stamp.rows)) break;
      const row=y+c.y*2, wave=(row*17+tick*7)%23;
      if(c.rapid ? wave<13 : wave<2) continue;
      const shift=Math.round(Math.sin(row*.53+tick*.55)*(c.rapid?4:1.5));
      const alpha=a.alpha*(wave<6 ? .58 : 1)*(stamp ? 1 : .88*(1-.55*dy/(h*sy)));
      for(let x=Math.max(0,left+shift);x<64 && x<left+shift+w*sx;x++) {
        if(!c.mask[y*64+x]) continue;
        const u=Math.floor((x-left-shift)/sx);
        const p=stamp ? 4*(dy*stamp.stride+x-left-shift) : 4*(sy0*w+(a.flipX?w-1-u:u));
        if(!src[p+3]) continue;
        const k=4*(c.base+y*width+x);
        data[k]=stamp ? src[p] : src[p]*.76;
        data[k+1]=stamp ? src[p+1] : src[p+1]*.82+9;
        data[k+2]=stamp ? src[p+2] : src[p+2]*.84+19;
        data[k+3]=src[p+3]*alpha;
      }
    }
  }
  function ripple(c:Cell,s:typeof rings.slots[number]) {
    const t=(time-s.start)/(s.end-s.start),radius=2+s.radius*2*t*(2-t);
    const cx=Math.round((s.x-c.x)*2),cy=Math.round((s.y-c.y)*2);
    if(cx+radius<0 || cx-radius>=64 || cy+radius/2<0 || cy-radius/2>=32) return;
    function dot(x:number,y:number,alpha:number) {
      if(x<0 || x>=64 || y<0 || y>=32 || !c.mask[y*64+x]) return;
      const k=4*(c.base+y*width+x);
      data[k]=157; data[k+1]=222; data[k+2]=215; data[k+3]=alpha;
    }
    // Broken, cool-coloured arcs keep these distinct from combat markers.
    for(let i=-Math.floor(radius);i<=radius;i++) {
      const dy=Math.round(.48*Math.sqrt(radius*radius-i*i));
      if((i+34)%9>1) dot(cx+i,cy+dy,154*(1-t));
      if((i+37)%13>3) dot(cx+i,cy-dy,110*(1-t));
    }
    if(s.kind==='fish' && t<.32) {
      const y=cy-Math.round(6*Math.sin(t*10));
      for(let i=-3;i<=3;i++) dot(cx+i,y+Math.floor(i*i/5),195);
    }
  }
  // Choose the pool independently of camera scroll. Only moving actors
  // need to repeat the search, and only near the visible water.
  function nearestPool(actor:Actor,z:number,reach:number) {
    let nearest=reach*reach,pool=0;
    for(const c of cells) {
      if(c.z!==z || c.y+16<actor.y) continue;
      const dx=c.x+16-actor.x,dy=c.y+8-actor.y,d=dx*dx+dy*dy;
      if(d<nearest) { nearest=d; pool=c.pool; }
    }
    return pool;
  }
  const treePools=new WeakMap<Actor,number>();
  data.fill(0);
  for(const [actor,z] of casters) {
    if(!actor.texture.key.startsWith('rooted:')) continue;
    const pool=nearestPool(actor,z,90);
    treePools.set(actor,pool);
    if(staticTrees && pool) for(const c of cells) if(c.pool===pool) reflect(c,actor,true,0);
  }
  // Only the comparison mode pays for the extra prepainted sheet.
  const background=staticTrees ? data.slice() : undefined;
  function update(dt:number,rain:number,wind:number,heights:Float32Array) {
    time+=dt;
    for(const d of drops) if(d.pool) {
      const t=(time-d.start)/(d.end-d.start);
      if(t>=1) {
        d.sprite.setVisible(false);
        rings.add(d.x,d.y,d.pool,d.kind,time);
        d.pool=0;
      } else {
        const sway=d.kind==='leaf'?Math.sin(t*12)*5*(1-t):d.kind==='rain'?-wind*16*(1-t):0;
        d.sprite.setPosition(d.x+sway,d.y-d.lift*(1-(d.kind==='ice'?t*t:t)))
          .setRotation(d.kind==='leaf'?t*8:-wind*.46).setVisible(true);
      }
    }
    if(time-last<1/16) return;
    last=time;
    const view=scene.cameras.main.worldView;
    visible.length=0;
    for(const c of cells) {
      const show=c.x+32>=view.left && c.x<=view.right && c.y+16>=view.top && c.y<=view.bottom;
      c.patch.setVisible(show);
      if(show) {
        visible.push(c);
        c.patch.setTint(c.image.tintTopLeft).setAlpha(c.bed.alpha);
      }
    }
    if(!visible.length) return;
    if(!still && time>=nextFish) { ambient('fish'); nextFish=time+5+Math.random()*5; }
    if(!still && time>=nextLeaf) { ambient('leaf'); nextLeaf=time+3+Math.random()*4; }
    if(rain && time>=nextRain && !still) {
      const c=visible[Math.floor(Math.random()*visible.length)];
      if(heights[c.ty*grid.w+c.tx]<=c.z)
        fall(c.x+12+Math.random()*8,c.y+6+Math.random()*4,c.pool,'rain',36);
      nextRain=time+.07/rain;
    }
    if(background) data.set(background);
    else data.fill(0);
    const tick=still ? 0 : Math.floor(time*9);
    for(const [actor,z] of casters) {
      if(!actor.visible || !actor.alpha || !actor.scaleX || !actor.scaleY) continue;
      const tree=actor.type==='Image';
      if(tree && (background || !actor.texture.key.startsWith('rooted:'))) continue;
      const reach=tree?90:55;
      if(actor.x<view.left-reach || actor.x>view.right+reach || actor.y<view.top-reach || actor.y>view.bottom) continue;
      const pool=tree ? treePools.get(actor) : nearestPool(actor,z,reach);
      if(pool) for(const c of visible) if(c.pool===pool) reflect(c,actor,tree,tick);
    }
    for(const s of rings.slots) if(s.end>time)
      for(const c of visible) if(c.pool===s.pool) ripple(c,s);
    if(ctx && canvasPixels) {
      ctx.putImageData(canvasPixels,0,0);
      (texture as Phaser.Textures.CanvasTexture).refresh();
    } else texture.source[0].update();
  }
  return {update,ice};
}
