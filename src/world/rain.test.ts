import {expect,test} from 'vitest';
import {impactSites,rainfall,wetGround} from './rain';
import {canopyHeights} from './canopy';
import {isoTestLevel} from './isoTestLevel';
import {TILE} from './constants';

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
