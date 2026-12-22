import type Phaser from 'phaser';
import { STEP, type IsoGrid } from './iso';
import { TILE } from './constants';
import type { Vec } from '../movement';

const smooth=(t:number)=>{
  const p=Math.min(1,Math.max(0,t));
  return p*p*(3-2*p);
};

// Repeatable 90-second cycle. Clouds lead the first drops and trail the last.
export function rainfall(seconds:number,mode:string|null) {
  const t=seconds%90;
  if(mode==='clear' || mode==='cloudy') return 0;
  if(mode==='heavy') return 1;
  if(mode==='drizzle') return .25;
  return .25*smooth((t-12)/7)+.75*smooth((t-22)/8)-smooth((t-43)/10);
}

export function wetGround(wet:number,rain:number,daylight:number,dt:number) {
  const rate=rain*.42-(1-rain)*(.019+.026*daylight);
  return Math.max(0,Math.min(1,wet+rate*dt));
}

export function impactSites(grid:IsoGrid,heights:Float32Array,origin:Vec) {
  const sites:Vec[]=[];
  grid.tiles.forEach((tile,i)=>{
    const x=i%grid.w,y=Math.floor(i/grid.w),z=tile.h*STEP;
    if(tile.water || tile.gate || tile.ramp || heights[i]>z) return;
    sites.push({x:origin.x+(x-y)*TILE,y:origin.y+(x+y+1)*TILE/2-z});
  });
  return sites;
}

// Two depths of streaks share the existing particle graphics batch.
// Only choose new impact sites when a splash slot expires.
export function shower(sites:Vec[]) {
  const drops=Array.from({length:132},(_,i)=>({x:(i*.618034)%1,y:(i*.414214)%1}));
  const splashes=Array.from({length:18},(_,i)=>({x:0,y:0,age:i/18,active:false}));
  return (g:Phaser.GameObjects.Graphics,view:Phaser.Geom.Rectangle,rain:number,wind:number,dt:number,dx:number,dy:number)=>{
    if(!rain) return;
    const w=view.width+20,h=view.height+20;
    for(let i=0;i<drops.length*rain;i++) {
      const d=drops[i],near=i%4===0,speed=near?255:157;
      d.x=(d.x+(wind*speed*.46*dt-dx)/w+2)%1;
      d.y=(d.y+(speed*dt-dy)/h+2)%1;
      const x=Math.round(view.x-10+d.x*w),y=Math.round(view.y-10+d.y*h);
      g.fillStyle(0xc2e3f4,near ? .38 : .22);
      const length=near?4:2;
      g.fillRect(x,y,1,length).fillRect(x+Math.round(wind*length*.46),y+length,1,length);
    }
    if(!sites.length) return;
    for(let i=0;i<splashes.length*rain;i++) {
      const s=splashes[i];
      s.age+=dt*5;
      if(s.age>=1) {
        s.age%=1;
        s.active=false;
        for(let attempt=0;attempt<6;attempt++) {
          const site=sites[Math.floor(Math.random()*sites.length)];
          if(!view.contains(site.x,site.y)) continue;
          s.x=site.x+Math.floor(Math.random()*13)-6;
          s.y=site.y+Math.floor(Math.random()*5)-2;
          s.active=true;
          break;
        }
      }
      if(!s.active) continue;
      const offset=Math.round(1+2*s.age),y=s.y-Math.round(2*Math.sin(s.age*Math.PI));
      g.fillStyle(0xc2e3f4,.52*(1-s.age)).fillRect(s.x-offset,y,1,1).fillRect(s.x+offset,y,1,1);
    }
  };
}
