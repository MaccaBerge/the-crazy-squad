import { expect, it } from 'vitest';
import { isoTestLevel } from './isoTestLevel';
import { passable, tileAt } from './iso';
import { riverFrame, riverGlint } from './river';

it('keeps the rendered channel continuous under both bridge pieces', () => {
  const {grid} = isoTestLevel();
  for (let x=18;x<=19;x++) {
    expect(tileAt(grid,x,20)?.ground).toBe('bridge');
    expect(riverFrame(grid,x,20) & 0b010010010).toBe(0b010010010);
    expect(passable(grid,x,20,x+1,20)).toBe(true);
    expect(passable(grid,x,20,x,19)).toBe(false);
    expect(passable(grid,x,20,x,21)).toBe(false);
  }
});

it('connects the upper pond to both spillways and the lower pool', () => {
  const {grid,falls} = isoTestLevel();
  for (const {x,y} of falls) {
    expect(riverFrame(grid,x,y) & 0b010010010).toBe(0b010010010);
    expect(tileAt(grid,x,y)!.h - tileAt(grid,x,y+1)!.h).toBe(1);
    expect(passable(grid,x,y,x,y+1)).toBe(false);
  }
});

it('allows the whole crossing in both directions while both banks block entry to the shallows',()=>{
  const {grid}=isoTestLevel();
  for(let x=17;x<20;x++) {
    expect(passable(grid,x,20,x+1,20)).toBe(true);
    expect(passable(grid,x+1,20,x,20)).toBe(true);
  }
  for(const y of [19,21]) {
    expect(passable(grid,17,y,18,y)).toBe(false);
    expect(passable(grid,20,y,19,y)).toBe(false);
  }
});

it('uses broken glints only at the spillways and their landing cells',()=>{
  const {grid,falls}=isoTestLevel();
  const rapids=[];
  for(let y=0;y<grid.h;y++) for(let x=0;x<grid.w;x++) {
    const {rapid,phase}=riverGlint(falls,x,y);
    if(rapid) rapids.push([x,y]);
    expect(phase).toBeGreaterThanOrEqual(0);
    expect(phase).toBeLessThan(8);
  }
  expect(rapids).toEqual([[11,13],[12,13],[11,14],[12,14]]);
});
