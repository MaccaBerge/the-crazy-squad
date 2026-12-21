import { expect,it } from 'vitest';
import { isoTestLevel } from './isoTestLevel';
import { exposedWater, Rings, waterPools } from './waterSurface';
import { STEP } from './iso';
import { TILE } from './constants';

it('connects under the deck, excludes its surface, and separates the two spillway levels',()=>{
  const {grid}=isoTestLevel(),ids=waterPools(grid);
  const id=(x:number,y:number)=>ids[y*grid.w+x];
  const height=(x:number,y:number)=>exposedWater(grid,(x+.5)*TILE,(y+.5)*TILE);
  expect(id(18,19)).toBeGreaterThan(0);
  expect(id(18,19)).toBe(id(18,21));
  expect(height(18,20)).toBeUndefined();
  expect(height(17,20)).toBeUndefined();
  expect(id(11,13)).not.toBe(id(11,14));
  expect(id(11,14)).not.toBe(id(18,19));
  expect(height(11,13)).toBe(STEP);
  expect(height(11,14)).toBe(0);
});

it('caps simultaneous rings, gives ice priority over rain, and reuses expired slots',()=>{
  const rings=new Rings();
  for(let i=0;i<200;i++) rings.add(i,0,1,'rain',0);
  expect(rings.slots).toHaveLength(24);
  rings.add(1,1,1,'ice',.1);
  expect(rings.slots.filter(s=>s.kind==='ice')).toHaveLength(1);
  const first=rings.slots[0];
  rings.add(1,2,2,'fish',2);
  expect(rings.slots[0]).toBe(first);
  expect(first).toMatchObject({kind:'fish',pool:2});
});
