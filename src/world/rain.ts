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

/** How full the puddles get in rain that lasts: a drizzle leaves the lowest spots, a downpour fills them all. */
export const fullPuddles=(rain:number)=>rain>0 ? Math.min(1,.4+.65*rain) : 0;

/** Puddles fill slower than the ground gets wet, and stay longer. The sun dries them faster than the night. */
export function fillPuddles(pool:number,rain:number,daylight:number,dt:number) {
  const full=fullPuddles(rain);
  if(pool<full) return Math.min(full,pool+rain*.05*dt);
  return Math.max(full,pool-(.009+.006*daylight)*(1-rain)*dt);
}

/** One piece of a falling drop: a rectangle of the level, in whole px. */
export interface Streak { x:number;y:number;w:number;h:number;a:number }

const DEPTHS=[ // far, middle, near: px long, px/s, how clear
  {long:3,speed:230,a:.32},
  {long:7,speed:330,a:.5},
  {long:12,speed:450,a:.72},
];
const DROPS=440,VIEW=427*240,MOST=1000;

/**
 * Rain at three depths. The harder it rains, the more, longer and faster the drops, so a drizzle hangs in the air and a
 * downpour lashes. The wind slants them, and strong wind drives them in sheets across the view.
 */
export function streaks() {
  const drops=Array.from({length:MOST},(_,i)=>({x:Math.random(),y:Math.random(),kind:i%6===0?2:i%6<3?1:0,vary:.75+.5*Math.random()})); // by chance: anything regular shows as a pattern
  let t=0,lean=0;
  return (view:{x:number;y:number;width:number;height:number},rain:number,wind:number,dt:number,dx:number,dy:number):Streak[]=>{
    t+=dt;
    lean+=(wind-lean)*Math.min(1,dt*1.2); // drops don't turn as fast as leaves do
    if(!rain) return [];
    const out:Streak[]=[],w=view.width+40,h=view.height+40,hard=.55+.45*rain,slant=lean*1.15,blown=Math.min(1,Math.abs(lean)*1.6);
    const count=Math.min(MOST,DROPS*Math.max(1,view.width*view.height/VIEW)*rain**.75*(1+.4*blown*rain));
    for(let i=0;i<count;i++) {
      const d=drops[i],{long,speed,a}=DEPTHS[d.kind],fast=speed*hard*d.vary;
      d.x=(d.x+(slant*fast*dt-dx)/w+3)%1;
      const y0=d.y+(fast*dt-dy)/h;
      d.y=(y0+3)%1;
      if(y0>=1 && dy>=0) d.x=Math.random();
      const x=view.x-20+d.x*w,y=view.y-20+d.y*h;
      const sheet=1+blown*.75*Math.sin((x+view.width*.1-y*slant)/61-t*3.1*Math.sign(lean||1))*Math.sin(x/143+y/97-t*.9);
      const length=Math.max(2,Math.round(long*hard*d.vary)),steps=Math.max(2,Math.abs(Math.round(slant*length))+1);
      // A drop is a column that steps aside as it leans. Its tail is fainter than its head.
      for(let k=0;k<steps;k++) {
        const from=Math.round(length*k/steps),to=Math.round(length*(k+1)/steps);
        if(to>from) out.push({x:Math.round(x)+Math.round(slant*(from+to)/2),y:Math.round(y)+from,w:1,h:to-from,a:Math.min(.9,a*sheet*(.45+.55*(k+1)/steps))});
      }
    }
    return out;
  };
}

const WET=0xc2e3f4;
// The streaks share the existing particle graphics batch.
// Only choose new impact sites when a splash slot expires.
export function shower(sites:Vec[]) {
  const fall=streaks();
  const splashes=Array.from({length:40},(_,i)=>({x:0,y:0,age:i/40,active:false}));
  return (g:Phaser.GameObjects.Graphics,view:Phaser.Geom.Rectangle,rain:number,wind:number,dt:number,dx:number,dy:number)=>{
    for(const s of fall(view,rain,wind,dt,dx,dy)) g.fillStyle(WET,s.a).fillRect(s.x,s.y,s.w,s.h);
    if(!rain || !sites.length) return;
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
      g.fillStyle(WET,.52*(1-s.age)).fillRect(s.x-offset,y,1,1).fillRect(s.x+offset,y,1,1);
    }
  };
}
