// Tall grass on isometric levels: painted per tile in the level editor (`IsoTile.tall`). It sways in the wind, bends away
// from feet and is swept aside by blades.

import type Phaser from 'phaser';
import { inArc, type Swing } from '../combat/swing';
import type { Vec } from '../movement';
import { footForce } from '../nature/forces';
import type { WindParams } from '../nature/weather';
import { windFrame } from '../nature/wind';
import { AURA, poseFor, pushFor, seeded, springStep } from '../nature/grass';
import { TILE } from './constants';
import { project, STEP, surfaceZ, tileAt, type IsoGrid, type IsoTile } from './iso';
import { tileTop } from './tileLook';
import { isTwilight } from './look';
import { TALL_COLOURS } from './twilight';

const sheetKey=()=>isTwilight() ? 'tall-grass~twilight' : 'tall-grass';
/** The sheet: a row per variant, a column per pose from bent left to bent right. The level editor draws the middle one. */
export const TUFT={w:48,h:24,poses:7,variants:4,upright:3};
const GREEN=['#263e20','#486327','#708930','#8daa39','#c5c55a'];
export function paintTall(ctx:CanvasRenderingContext2D,[root,low,high,tip1,tip2]:readonly string[]=GREEN) {
  for(let variant=0;variant<4;variant++) for(let pose=-3;pose<=3;pose++) {
    const random=seeded(370+variant);
    const left=(pose+3)*48,base=variant*24+23;
    for(let blade=0;blade<20;blade++) {
      const at=left+13+Math.floor(random()*22),y=base-Math.floor(random()*4);
      const h=Math.floor((6+random()*(9+variant*2))*(1-.18*Math.abs(pose)));
      const lean=(random()-.5)*7+pose*2.4;
      const tip=random()<.25?tip2:tip1;
      for(let j=0;j<h;j++) {
        const f=j/h,x=at+Math.round(lean*f*f);
        ctx.fillStyle=f<.24?root:f<.55?low:f<.83?high:tip;
        ctx.fillRect(x,y-j,f<.74?2:1,1);
      }
    }
  }
}
function poses(scene:Phaser.Scene) {
  const key=sheetKey();
  if(scene.textures.exists(key)) return;
  const {w,h}=TUFT,tex=scene.textures.createCanvas(key,TUFT.poses*w,TUFT.variants*h)!;
  paintTall(tex.getContext(),isTwilight() ? TALL_COLOURS : undefined);
  for(let v=0;v<TUFT.variants;v++) for(let p=0;p<TUFT.poses;p++) tex.add(v+':'+(p-TUFT.upright),0,p*w,v*h,w,h);
  tex.refresh();
}

/** Where tall grass can grow. Deeper snow buries it. */
const grows=(t:IsoTile|undefined)=>!!t?.tall && t.ground==='grass' && !t.ramp && !t.gate && !t.built && (t.snow??0)<2;

export interface GrassRoot extends Vec {z:number;variant:number}
/** The tufts on one tile. Where a path cuts a corner off, that corner stays bare. */
export function rootsOn(grid:IsoGrid,tx:number,ty:number):GrassRoot[] {
  const t=tileAt(grid,tx,ty);
  if(!t || !grows(t)) return [];
  const random=seeded(3603+Math.imul(tx+1,73856093)+Math.imul(ty+1,19349663)),roots:GrassRoot[]=[];
  const top=tileTop(grid,tx,ty),dirt=top.sheet==='valley' ? top.frame&15 : 0;
  for(let i=0;i<5;i++) {
    const u=2+(i%2)*7+random()*5,v=2+i*2.5+random()*2,variant=Math.floor(random()*4);
    const east=u>TILE/2,south=v>TILE/2;
    if(dirt & (south ? (east?4:8) : (east?2:1))) continue;
    roots.push({x:tx*TILE+u,y:ty*TILE+v,z:t.h*STEP,variant});
  }
  return roots;
}
export const grassRoots=(grid:IsoGrid)=>grid.tiles.flatMap((t,i)=>t.tall ? rootsOn(grid,i%grid.w,Math.floor(i/grid.w)) : []);

/** The level file's `tall` key: rows with ^ where tall grass grows, or nothing when there is none. */
export function writeTall(g:IsoGrid):string[]|undefined {
  if(!g.tiles.some(t=>t.tall)) return;
  return Array.from({length:g.h},(_,y)=>g.tiles.slice(y*g.w,(y+1)*g.w).map(t=>t.tall?'^':'.').join(''));
}
/** Anything unreadable is left bare, so a level never fails to open over its grass. */
export function readTall(g:IsoGrid,rows:unknown) {
  if(!Array.isArray(rows)) return;
  g.tiles.forEach((t,i)=>{
    const row=rows[Math.floor(i/g.w)];
    if(typeof row==='string' && row[i%g.w]==='^' && t.ground==='grass' && !t.ramp) t.tall=true;
  });
}

type Root=Vec & {z:number};
export function pressure(root:Root,feet:Root,width:number,strength:number) {
  if(root.z!==feet.z) return 0;
  const dx=root.x-feet.x,dy=root.y-feet.y;
  const f=footForce(0,0,width);
  return pushFor(dx-dy,(dx+dy)/2-f.y,f)*strength;
}

const SWAY=.12; // s between two looks at the wind
const FLEX=.7;

export function tallGrass(scene:Phaser.Scene,grid:IsoGrid,origin:Vec,depth:(x:number,y:number,z:number)=>number) {
  const all=grassRoots(grid);
  if(!all.length || new URLSearchParams(location.search).get('verge')==='off') return;
  poses(scene);
  const key=sheetKey();
  const cells=new Map<number,{x:number;y:number;shown:boolean;wind:number;patches:ReturnType<typeof plant>[]}>();
  function plant(root:GrassRoot) {
    const {x,y,z,variant}=root,p=project(x,y,z);
    const img=scene.add.image(Math.round(origin.x+p.x),Math.round(origin.y+p.y),key,variant+':0')
      .setScale(.5).setOrigin(.5,1).setDepth(depth(x,y,z+.5)).setState(z);
    return {root,img,push:0,v:0,target:0,pose:0};
  }
  type Patch=ReturnType<typeof plant>;
  const awake=new Set<Patch>(),windOn=new Map<Patch,{wind:number}>();
  for(const root of all) {
    const k=Math.floor(root.y/TILE)*grid.w+Math.floor(root.x/TILE),patch=plant(root);
    let cell=cells.get(k);
    if(!cell) cells.set(k,cell={x:patch.img.x,y:patch.img.y,shown:true,wind:0,patches:[]});
    cell.patches.push(patch);
    windOn.set(patch,cell);
  }
  function disturb(pos:Vec,width:number,strength:number,swing?:Swing,facing?:Vec) {
    const feet={...pos,z:surfaceZ(grid,pos.x,pos.y)};
    const reach=Math.max(AURA*(width/2+4),swing?.radius??0),tile=(n:number)=>Math.floor(n/TILE);
    for(let row=tile(pos.y-reach);row<=tile(pos.y+reach);row++) for(let col=Math.max(0,tile(pos.x-reach));col<=Math.min(grid.w-1,tile(pos.x+reach));col++) {
      for(const patch of cells.get(row*grid.w+col)?.patches ?? []) {
        const {root}=patch;
        if(root.z!==feet.z) continue;
        let force=pressure(root,feet,width,strength);
        if(swing && facing && inArc(swing,feet,facing,root))
          force=root.x-feet.x<root.y-feet.y?-6:6;
        if(Math.abs(force)>Math.abs(patch.target)) {
          patch.target=force;
          awake.add(patch);
        }
      }
    }
  }
  function show(p:Patch,wind:number) {
    const pose=poseFor(0,FLEX,wind,p.push);
    if(pose===p.pose) return;
    p.pose=pose;
    p.img.setFrame(p.root.variant+':'+pose);
  }
  let time=0,nextSway=0;
  /** Only grass in view sways or is drawn. */
  function step(dt:number,wind?:WindParams) {
    time+=dt;
    if(wind) {
      const view=scene.cameras.main.worldView,sway=time>=nextSway,windAt=sway ? windFrame(time,wind) : undefined;
      if(sway) nextSway=time+SWAY;
      for(const cell of cells.values()) {
        const near=cell.x>view.left-40 && cell.x<view.right+40 && cell.y>view.top-30 && cell.y<view.bottom+40;
        if(near!==cell.shown) {
          cell.shown=near;
          // Off the display list, not just invisible: a meadow of ten thousand tufts would be sorted every frame.
          for(const p of cell.patches) near ? p.img.addToDisplayList() : p.img.removeFromDisplayList();
        }
        if(!near || !windAt) continue;
        cell.wind=windAt(cell.x,cell.y).x;
        for(const p of cell.patches) show(p,cell.wind);
      }
    }
    for(const p of awake) {
      [p.push,p.v]=springStep(p.push,p.v,p.target,Math.min(dt,.05));
      if(!p.target && Math.abs(p.push)<.035 && Math.abs(p.v)<.2) {
        p.push=p.v=0;
        awake.delete(p);
      }
      p.target=0;
      show(p,windOn.get(p)!.wind);
    }
  }
  return {disturb,step,get awakeCount(){return awake.size;}};
}
