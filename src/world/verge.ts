import type Phaser from 'phaser';
import { inArc, type Swing } from '../combat/swing';
import type { Vec } from '../movement';
import { footForce } from '../nature/forces';
import { AURA, poseFor, pushFor, seeded, springStep } from '../nature/grass';
import { TILE } from './constants';
import { project, STEP, surfaceZ, tileAt, type IsoGrid } from './iso';
import type { IsoLevel } from './isoTestLevel';
import { understory } from './valleyNature';

const key='stair-verge';
function poses(scene:Phaser.Scene) {
  if(scene.textures.exists(key)) return;
  const tex=scene.textures.createCanvas(key,7*48,4*24)!;
  const ctx=tex.getContext();
  for(let variant=0;variant<4;variant++) for(let pose=-3;pose<=3;pose++) {
    const random=seeded(370+variant);
    const left=(pose+3)*48,base=variant*24+23;
    for(let blade=0;blade<20;blade++) {
      const root=left+13+Math.floor(random()*22),y=base-Math.floor(random()*4);
      const h=Math.floor((6+random()*(9+variant*2))*(1-.18*Math.abs(pose)));
      const lean=(random()-.5)*7+pose*2.4;
      const tip=random()<.25?'#c5c55a':'#8daa39';
      for(let j=0;j<h;j++) {
        const f=j/h,x=root+Math.round(lean*f*f);
        ctx.fillStyle=f<.24?'#263e20':f<.55?'#486327':f<.83?'#708930':tip;
        ctx.fillRect(x,y-j,f<.74?2:1,1);
      }
    }
    tex.add(variant+':'+pose,0,left,base-23,48,24);
  }
  tex.refresh();
}

export function vergeRoots(level:IsoLevel) {
  const random=seeded(3603),roots=[];
  const plants=understory(level.grid);
  for(let ty=11;ty<=19;ty++) for(const tx of [7,9]) {
    const t=tileAt(level.grid,tx,ty);
    if(!t || t.ground!=='grass' || t.ramp || t.gate || ty===14) continue;
    if(level.trees.some(p=>p.tx===tx && p.ty===ty) || plants.some(p=>p.tx===tx && p.ty===ty)) continue;
    for(let i=0;i<5;i++) {
      const x=tx*TILE+2+(i%2)*7+random()*5,y=ty*TILE+2+i*2.5+random()*2;
      roots.push({x,y,z:t.h*STEP,variant:Math.floor(random()*4)});
    }
  }
  return roots;
}

type Root=Vec & {z:number};
export function pressure(root:Root,feet:Root,width:number,strength:number) {
  if(root.z!==feet.z) return 0;
  const dx=root.x-feet.x,dy=root.y-feet.y;
  const f=footForce(0,0,width);
  return pushFor(dx-dy,(dx+dy)/2-f.y,f)*strength;
}

export function stairVerge(scene:Phaser.Scene,level:IsoLevel,origin:Vec,depth:(x:number,y:number,z:number)=>number) {
  if(!level.verge || new URLSearchParams(location.search).get('verge')==='off') return;
  poses(scene);
  const grid:IsoGrid=level.grid;
  const patches=vergeRoots(level).map(root=>{
    const {x,y,z,variant}=root,p=project(x,y,z);
    const img=scene.add.image(Math.round(origin.x+p.x),Math.round(origin.y+p.y),key,variant+':0')
      .setScale(.5).setOrigin(.5,1).setDepth(depth(x,y,z+.5));
    return {root,img,push:0,v:0,target:0,pose:0};
  });
  type Patch=typeof patches[number];
  const rows=new Map<number,Patch[]>(),awake=new Set<Patch>();
  for(const patch of patches) {
    const row=Math.floor(patch.root.y/TILE);
    if(!rows.has(row)) rows.set(row,[]);
    rows.get(row)!.push(patch);
  }
  function disturb(pos:Vec,width:number,strength:number,swing?:Swing,facing?:Vec) {
    const feet={...pos,z:surfaceZ(grid,pos.x,pos.y)};
    const reach=Math.max(AURA*(width/2+4),swing?.radius??0);
    if(pos.x<7*TILE-reach || pos.x>10*TILE+reach) return;
    for(let row=Math.floor((pos.y-reach)/TILE);row<=Math.floor((pos.y+reach)/TILE);row++) {
      const group=rows.get(row);
      if(!group) continue;
      for(const patch of group) {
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
  function step(dt:number) {
    for(const p of awake) {
      [p.push,p.v]=springStep(p.push,p.v,p.target,Math.min(dt,.05));
      if(!p.target && Math.abs(p.push)<.035 && Math.abs(p.v)<.2) {
        p.push=p.v=0;
        awake.delete(p);
      }
      p.target=0;
      const pose=poseFor(0,0,0,p.push);
      if(pose!==p.pose) {
        p.pose=pose;
        p.img.setFrame(p.root.variant+':'+pose);
      }
    }
  }
  return {disturb,step,get awakeCount(){return awake.size;}};
}
