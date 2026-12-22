import { SQUAD } from '../characters';
import { DOG_FEET } from '../ai/isoNavigation';
import type Phaser from 'phaser';
import { expect,test,vi } from 'vitest';
import { isoTestLevel } from './isoTestLevel';
import { STEP, tileAt } from './iso';
import { TILE } from './constants';
import { pressure,stairVerge,vergeRoots } from './verge';

test('seeded verge leaves the path, stairs and water clear on both levels',()=>{
  const level=isoTestLevel(),roots=vergeRoots(level);
  expect(roots).toEqual(vergeRoots(level));
  expect(new Set(roots.map(r=>r.z))).toEqual(new Set([0,STEP]));
  for(const r of roots) {
    const t=tileAt(level.grid,Math.floor(r.x/TILE),Math.floor(r.y/TILE))!;
    expect(t.ground).toBe('grass');
    expect(t.h*STEP).toBe(r.z);
  }
});

test('pursuit and sprint bend more than walking without reaching another level',()=>{
  const feet={x:0,y:0,z:0},root={x:4,y:0,z:0};
  const walk=pressure(root,feet,10,.84),chase=pressure(root,feet,10,1.25);
  expect(chase).toBeGreaterThan(walk);
  expect(pressure(root,feet,15,1.45)).toBeGreaterThan(chase);
  expect(pressure(root,{...feet,z:STEP},15,1.45)).toBe(0);
});

function testScene(setFrame:ReturnType<typeof vi.fn>) {
  const image={setScale(){return this},setOrigin(){return this},setDepth(){return this},setFrame};
  return {textures:{exists:()=>true},add:{image:()=>image}} as unknown as Phaser.Scene;
}

test('a sweep wakes distant tufts and released grass sleeps without further frame changes',()=>{
  vi.stubGlobal('location',{search:''});
  try {
    const setFrame=vi.fn();
    const scene=testScene(setFrame);
    const level=isoTestLevel();
    const grass=stairVerge(scene,level,{x:0,y:0},()=>0)!;
    const root=vergeRoots(level).find(r=>r.z===0)!;
    const feet={x:root.x+25,y:root.y};
    grass.disturb(feet,8,1);
    const before=grass.awakeCount;
    grass.disturb(feet,8,1,{radius:28,arc:360,damage:1,active:.1,recovery:.2,windup:.1,knockback:0},{x:-1,y:0});
    expect(grass.awakeCount).toBeGreaterThan(before);
    for(let i=0;i<150;i++) grass.step(1/60);
    expect(setFrame).toHaveBeenCalled();
    expect(grass.awakeCount).toBe(0);
    setFrame.mockClear();
    grass.step(1/60);
    expect(setFrame).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});

test.each([...SQUAD.map(c=>({name:c.name,width:c.body.w,strength:.84})),
  {name:'pursuing dog',width:DOG_FEET.w,strength:1.25}])('$name bends both verges and leaves them at rest',({width,strength})=>{
  vi.stubGlobal('location',{search:''});
  try {
    const level=isoTestLevel(),frames=vi.fn();
    const grass=stairVerge(testScene(frames),level,{x:0,y:0},()=>0)!;
    for(const z of [0,STEP]) {
      const root=vergeRoots(level).find(r=>r.z===z)!;
      frames.mockClear();
      for(let dy=10;dy>=-10;dy--) {
        grass.disturb({x:root.x,y:root.y+dy/2},width,strength);
        grass.step(1/60);
      }
      expect(frames.mock.calls.some(([frame])=>!frame.endsWith(':0'))).toBe(true);
      for(let i=0;i<150;i++) grass.step(1/60);
      expect(grass.awakeCount).toBe(0);
      expect(frames.mock.calls.at(-1)?.[0]).toMatch(/:0$/);
    }
  } finally { vi.unstubAllGlobals(); }
});
