import type { snowfall } from './snowfall';
import { isHole, STEP, type IsoGrid } from './iso';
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
  if(mode==='heavy' || mode==='blizzard') return 1;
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
    if(tile.water || isHole(tile) || tile.gate || tile.ramp || heights[i]>z) return;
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

/** What draws the rain. `drop`: 1 px wide, from its tail at (x, y) down `length` px and `aside` px to the side, and clearer from `tail` to `head`. */
export interface RainPen { drop(x:number,y:number,length:number,aside:number,tail:number,head:number):void; dot(x:number,y:number,w:number,h:number,a:number):void }
/** One piece of a falling drop: a rectangle of the level, in whole px. */
export interface Streak { x:number;y:number;w:number;h:number;a:number }

const DEPTHS=[ // far, middle, near: px long, px/s, how clear, px it falls while it is seen
  {long:3,speed:230,a:.32,falls:80},
  {long:7,speed:330,a:.5,falls:120},
  {long:12,speed:450,a:.72,falls:165},
];
const DROPS=440,VIEW=467*280,MOST=60000,VARY=1.25,DEEP=DEPTHS[2].falls*VARY,SPLASH=.2; // SPLASH: seconds
// DROPS: how many land in VIEW square px of the level. MOST: only a very large screen, zoomed all the way out, gets near it.
const into=(n:number,from:number,size:number)=>from+((n-from)%size+size)%size;

/**
 * Rain at three depths. The harder it rains, the more, longer and faster the drops, so a drizzle hangs in the air and a
 * downpour lashes. The wind slants them, and strong wind drives them in sheets across the view.
 * Every drop is on its way to a spot of the level. It ends there with a splash, so the rain stays with the ground when the
 * camera moves. `view` is in px of the level; a drop the camera leaves behind falls on the side that comes into view.
 * How many there are goes by how much of the level is in view, so the rain is as thick at every zoom.
 */
export function rainDrops() {
  type Drop={x:number;y:number;left:number;kind:number;vary:number}; // x, y: where it lands. left: px still to fall, below 0 while it splashes
  const drops:Drop[]=[]; // by chance: anything regular shows as a pattern
  let lean=0,time=0,wide=0,was:number|undefined; // was: how hard it rained the last time
  return (view:{x:number;y:number;width:number;height:number},rain:number,wind:number,dt:number,pen:RainPen):void=>{
    lean+=(wind-lean)*Math.min(1,dt*1.2); // drops don't turn as fast as leaves do
    time+=dt;
    const more=was!==undefined && rain>was;
    was=rain;
    if(!rain && !drops.length) return;
    const zoomed=Math.abs(Math.log(view.width/wide))>.2;
    if(zoomed) drops.length=0; // in one step: spread them evenly over the new view
    wide=view.width;
    const hard=.55+.45*rain,slant=lean*(1.15+.7*lean*lean),blown=Math.min(1,Math.abs(lean)*1.6),aside=Math.ceil(Math.abs(slant)*DEEP);
    // Drops seen now may land below the view, or beside it when the wind slants them.
    const left=view.x-20-(slant<0?aside:0),w=view.width+40+aside,top=view.y-4,h=view.height+8+DEEP;
    const count=Math.round(Math.min(MOST,DROPS*w*h/VIEW*rain**.75*(1+.4*blown*rain)));
    // When it rains less, the drops that are too many still fall to the ground. When it rains more, the new ones start at the top.
    for(let i=0;i<Math.max(count,drops.length);i++) {
      const fresh=!drops[i],d=drops[i]??={x:left+Math.random()*w,y:top+Math.random()*h,left:0,kind:i%6===0?2:i%6<3?1:0,vary:.75+.5*Math.random()};
      const {long,speed,a,falls}=DEPTHS[d.kind],fast=speed*hard*d.vary,far=falls*d.vary;
      if(fresh) d.left=more && !zoomed ? far : far-Math.random()*(far+SPLASH*fast); // anywhere on its way, or they would all land together
      d.left-=fast*dt;
      if(d.left<-SPLASH*fast && i>=count) {
        const last=drops.pop()!;
        if(last!==d) drops[i--]=last;
        continue;
      }
      if(d.left<-SPLASH*fast) (d.x=left+Math.random()*w),(d.y=top+Math.random()*h),(d.left=far);
      (d.x=into(d.x,left,w)),(d.y=into(d.y,top,h));
      if(d.left<=0) {
        // It hits, and two drops leap from the spot.
        const age=-d.left/(SPLASH*fast),x=Math.round(d.x),y=Math.round(d.y),off=1+Math.floor(age*3),up=age>.25 && age<.8 ? 1 : 0,clear=a*1.1*(1-age);
        if(x<view.x-4 || x>view.x+view.width+4 || y>view.y+view.height+4) continue;
        if(age<.25) pen.dot(x-1,y,3,1,clear);
        else pen.dot(x-off,y-up,1,1,clear),pen.dot(x+off,y-up,1,1,clear);
        continue;
      }
      const length=Math.max(2,Math.round(long*hard*d.vary)),x=d.x-slant*(d.left+length),y=d.y-d.left-length; // its tail
      if(y+length<view.y || y>view.y+view.height || Math.max(x,x+slant*length)<view.x-2 || Math.min(x,x+slant*length)>view.x+view.width+2) continue;
      const sheet=(1+blown*.75*Math.sin((x-y*slant)/61-time*3.1*Math.sign(lean||1))*Math.sin(x/143+y/97-time*.9))*Math.min(1,(far-d.left)/(far*.3)+.1);
      pen.drop(Math.round(x),Math.round(y),length,slant*length,Math.min(.9,a*sheet*.45),Math.min(.9,a*sheet));
    }
  };
}

/** The same rain as a list of upright pieces, for the game's own pens. A drop is a column that steps aside as it leans. */
export function streaks() {
  const fall=rainDrops();
  let out:Streak[]=[];
  const pen:RainPen={
    dot(x,y,w,h,a) { out.push({x,y,w,h,a}); },
    drop(x,y,length,aside,tail,head) {
      const steps=Math.max(2,Math.abs(Math.round(aside))+1);
      for(let k=0;k<steps;k++) {
        const from=Math.round(length*k/steps),to=Math.round(length*(k+1)/steps);
        if(to>from) out.push({x:x+Math.round(aside*(from+to)/2/length),y:y+from,w:1,h:to-from,a:tail+(head-tail)*(k+1)/steps});
      }
    },
  };
  return (view:{x:number;y:number;width:number;height:number},rain:number,wind:number,dt:number):Streak[]=>{ out=[]; fall(view,rain,wind,dt,pen); return out; };
}

const WET=0xc2e3f4;
// The streaks share the existing particle graphics batch.
// Only choose new impact sites when a splash slot expires.
export function shower(sites:Vec[]):ReturnType<typeof snowfall> {
  const fall=streaks();
  const splashes=Array.from({length:40},(_,i)=>({x:0,y:0,age:i/40,active:false}));
  return (g,view,rain,wind,dt)=>{
    for(const s of fall(view,rain,wind,dt)) g.fillStyle(WET,s.a).fillRect(s.x,s.y,s.w,s.h);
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
