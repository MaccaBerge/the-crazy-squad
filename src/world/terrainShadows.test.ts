import type Phaser from 'phaser';
import { expect, test, vi } from 'vitest';
import { blockSurface, shadowPoint, size } from './shadowSurface';
import { shadowReceiver, stampShadow, terrainShadows } from './terrainShadows';

test.each([1,2])('renderer %i reuses unchanged flat and raised pages and clears stale silhouettes', (type) => {
  const pages: { height:number; refresh:ReturnType<typeof vi.fn>; patches:{ visible:boolean }[] }[]=[];
  const buffers:Uint8Array[]=[];
  const scene={
    game:{renderer:{type}},
    cameras:{ main:{ worldView:{left:-100,top:-100,right:100,bottom:100} } },
    textures:{
      exists:()=>false,
      addUint8Array:(_key:string,source:Uint8Array,_width:number,height:number)=>{
        const refresh=vi.fn();
        buffers.push(source);
        pages.push({height,refresh,patches:[]});
        return {has:()=>true,source:[{source,update:refresh}]};
      },
      createCanvas:(_key:string,width:number,height:number)=>{
        const refresh=vi.fn();
        pages.push({height,refresh,patches:[]});
        return {has:()=>true,refresh,getContext:()=>({
          createImageData:()=>({data:new Uint8ClampedArray(width*height*4)}),
          putImageData:vi.fn(),
        })};
      },
    },
    add:{image:()=>{
      const patch={
        visible:false, setVisible(v:boolean){this.visible=v;return this;},
        setPosition(){return this;},setOrigin(){return this;},setScale(){return this;},
        setDepth(){return this;},setAlpha(){return this;},
      };
      pages.at(-1)!.patches.push(patch);
      return patch;
    }},
  } as unknown as Phaser.Scene;
  const img={x:0,y:0,depth:1,alpha:1} as Phaser.GameObjects.Image;
  const caster={x:0,y:0,type:'Sprite',scaleX:1,scaleY:1,originX:.5,originY:1,
    alpha:1,visible:true,frame:{realWidth:64,realHeight:64,source:{}}} as Phaser.GameObjects.Sprite;
  const project=terrainShadows(scene,[shadowReceiver(img,0,true,false,false),shadowReceiver(img,0,true,true,true)]);
  const casters=new Map([[caster,0]]);
  const sun={angle:0,length:1,strength:.4,moon:false};
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>({
    drawImage:vi.fn(),getImageData:()=>({data:new Uint8Array(64*64*4).fill(255)}),
  })})});
  try {
    project(casters,sun,true);
    project(casters,{...sun,strength:.2},true);
    expect(pages.map(p=>p.height)).toEqual([256,128]);
    for(const p of pages) {
      expect(p.refresh).toHaveBeenCalledTimes(1);
      expect(p.patches[0].visible).toBe(true);
    }
    expect(buffers.length).toBe(type===2 ? 2 : 0);
    for(const buffer of buffers) {
      const offset=buffer.findIndex((value,i)=>i%4===3 && value===255);
      expect(offset).toBeGreaterThan(0);
      expect([...buffer.slice(offset-3,offset+1)]).toEqual([6,28,44,255]);
    }
    caster.alpha=.5;
    project(casters,sun,true);
    for(const p of pages) expect(p.refresh).toHaveBeenCalledTimes(2);
    project(casters,sun,false);
    for(const p of pages) expect(p.patches[0].visible).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('optimized shadows match the original pixel projection across terrain and sun angles',()=>{
  const w=64,h=88;
  const alpha=Uint8Array.from({length:w*h},(_,i)=>(i*73)%256);
  for(const samples of [blockSurface(true,false,false),blockSurface(true,true,true),
    blockSurface(true,true,true,'N'),blockSurface(true,true,true,'W')]) {
    const expected=new Uint8Array(size*size), actual=expected.slice();
    for(const angle of [0,.75,-1.2,2.7,Math.PI]) {
      const sin=Math.sin(angle),cos=Math.cos(angle);
      const sx=angle<0 ? -.85 : .85;
      const source={ox:32,oy:85,sx,sy:.75,w,h,alpha,opacity:.72,sin,cos};
      for(const dz of [-16,0,16]) {
        let hit=false;
        for(let i=0;i<samples.length;i+=4) {
          const p=shadowPoint(4+samples[i+1],8+samples[i+2],dz-samples[i+3],sin,cos,1.2);
          if(p.distance<0 || p.height<0) continue;
          const x=Math.floor(32+p.across/sx),y=Math.floor(85-p.height/.75);
          if(x<0 || x>=w || y<0 || y>=h) continue;
          const a=alpha[y*w+x]*.72;
          if(a) hit=true;
          const j=samples[i];
          expected[j]=Math.max(expected[j],a);
        }
        expect(stampShadow(actual,samples,source,4,8,dz,1.2)).toBe(hit);
        expect(actual).toEqual(expected);
      }
    }
  }
});
