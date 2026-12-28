import {afterEach,beforeEach,expect,test,vi} from 'vitest';
import {fillPuddles,fullPuddles,impactSites,rainfall,streaks,wetGround} from './rain';
import {swollen} from './levelWeather';
import {canopyHeights} from './canopy';
import {isoTestLevel} from './isoTestLevel';
import {TILE} from './constants';
import {seeded} from '../nature/grass';

// The same drops every time, or a rare shower would fail for nothing.
beforeEach(()=>{ vi.spyOn(Math,'random').mockImplementation(seeded(7)); });
afterEach(()=>{ vi.restoreAllMocks(); });

test('the shower builds gradually and the wet path outlasts the last drop',()=>{
  let wet=0;
  expect([0,20,34,53,90].map(t=>rainfall(t,null))).toEqual([0,.25,1,0,0]);
  for(let i=0;i<5400;i++) {
    const t=i/60,rain=rainfall(t,null);
    expect(Math.abs(rain-rainfall(t+1/60,null))).toBeLessThan(.004);
    wet=wetGround(wet,rain,1,1/60);
    if(i===54*60) expect(wet).toBeGreaterThan(.8);
  }
  expect(wet).toBe(0);
  expect(wetGround(1,0,1,1)).toBeLessThan(wetGround(1,0,0,1));
});

test('fixed previews keep their rain intensity throughout the cycle',()=>{
  for(const t of [0,16,30,60,95]) {
    expect(rainfall(t,'clear')).toBe(0);
    expect(rainfall(t,'drizzle')).toBe(.25);
    expect(rainfall(t,'heavy')).toBe(1);
  }
});

test('ground spray avoids roof, canopy, water and ramps but reaches the deck',()=>{
  const { grid, cabins: [cabin] } = isoTestLevel();
  const heights=canopyHeights(grid,[{x:8*TILE,y:17*TILE,z:0}],[cabin]);
  const sites=impactSites(grid,heights,{x:0,y:0});
  const centre=(x:number,y:number)=>({x:(x-y)*TILE,y:(x+y+1)*TILE/2});
  for(const [x,y] of [[23,13],[8,17],[18,19],[8,14]]) expect(sites).not.toContainEqual(centre(x,y));
  expect(sites).toContainEqual(centre(18,20));
});

test('puddles fill through the shower, outlast the wet ground and have shrunk before the next one',()=>{
  let pool=0,most=0,wet=0,after=0;
  for(let i=0;i<5400;i++) {
    const rain=rainfall(i/60,null);
    pool=fillPuddles(pool,rain,1,1/60);
    wet=wetGround(wet,rain,1,1/60);
    most=Math.max(most,pool);
    if(!wet && !after && i>3200) after=pool;
  }
  expect(most).toBeGreaterThan(.85);
  expect(after).toBeGreaterThan(pool);
  expect(pool).toBeLessThan(.6);
  expect(fullPuddles(.25)).toBeLessThan(fullPuddles(1));
  expect(fillPuddles(fullPuddles(.25),.25,1,60)).toBeCloseTo(fullPuddles(.25)); // lasting rain keeps them as they are
});

test('harder rain has more and longer drops, and the wind leans them its own way',()=>{
  const view={x:0,y:0,width:427,height:240};
  const look=(rain:number,wind:number)=>{
    const fall=streaks();
    let s=fall(view,rain,wind,1/60);
    for(let i=0;i<300;i++) s=fall(view,rain,wind,1/60);
    return s;
  };
  const px=(s:ReturnType<typeof look>)=>s.reduce((n,d)=>n+d.h,0);
  expect(look(0,.5)).toEqual([]);
  expect(px(look(1,0))).toBeGreaterThan(3*px(look(.25,0)));
  // The pieces of a drop follow each other in the list.
  const lean=(wind:number)=>look(1,wind).reduce((n,d,i,all)=>n+(i && d.y===all[i-1].y+all[i-1].h && Math.abs(d.x-all[i-1].x)<6 ? d.x-all[i-1].x : 0),0);
  expect(Math.abs(lean(0))).toBeLessThan(30); // two drops can meet by chance
  expect(lean(.8)).toBeGreaterThan(100);
  expect(lean(-.8)).toBeLessThan(-100);
});

test('drops keep to the level when the camera moves, and end where they land',()=>{
  const fall=streaks(),view={x:0,y:0,width:427,height:240},step=1/60;
  let before=fall(view,1,0,step);
  for(let i=0;i<120;i++) before=fall(view,1,0,step);
  view.x+=3,view.y+=2; // a running squad, in one frame
  const after=fall(view,1,0,0); // no time goes by, so whatever moved was moved by the camera
  const key=(s:typeof before)=>s.filter(d=>d.x>10 && d.x<417 && d.y>10 && d.y<230).map(d=>`${d.x},${d.y},${d.h}`).sort();
  expect(key(after)).toEqual(key(before));
  expect(key(before).length).toBeGreaterThan(300);
  expect(before.some(d=>d.w===3)).toBe(true); // some are splashing
});

test('the rain is as thick at every zoom',()=>{
  const once=(width:number,height:number)=>{
    const fall=streaks(),view={x:0,y:0,width:427,height:240};
    for(let i=0;i<60;i++) fall(view,1,0,1/60);
    (view.width=width),(view.height=height); // the zoom steps
    let n=0;
    for(let i=0;i<20;i++) n+=fall(view,1,0,1/60).reduce((sum,d)=>sum+(d.x>=0 && d.x<width && d.y>=0 && d.y<height ? d.w*d.h : 0),0);
    return n/20/width/height;
  };
  // A small picture has few drops, so chance counts for much in a single shower.
  const thick=(width:number,height:number)=>{ const n=width<1000?8:1; return Array.from({length:n},()=>once(width,height)).reduce((a,b)=>a+b)/n; };
  const usual=thick(427,240);
  for(const [w,h] of [[241,151],[721,451],[2881,1801]]) expect(Math.abs(thick(w,h)/usual-1),`${w} px`).toBeLessThan(.15);
});

test('a shower raises the rivers, and they sink again before the puddles are dry',()=>{
  let left=0,most=0,drained=0;
  for(let i=0;i<5400;i++) {
    left=fillPuddles(left,rainfall(i/60,null),1,1/60);
    most=Math.max(most,swollen(left));
    if(most===1 && !swollen(left) && !drained) drained=left;
  }
  expect(most).toBe(1);
  expect(drained).toBeGreaterThan(.3);
  expect(swollen(fullPuddles(.25))).toBeLessThan(.4); // a drizzle hardly does
});
