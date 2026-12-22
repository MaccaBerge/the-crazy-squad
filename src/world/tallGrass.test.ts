import { SQUAD } from '../characters';
import { DOG_FEET } from '../ai/isoNavigation';
import type Phaser from 'phaser';
import { expect,test,vi } from 'vitest';
import { isoTestLevel } from './isoTestLevel';
import { STEP, tileAt } from './iso';
import { TILE } from './constants';
import { grassRoots,pressure,readTall,rootsOn,tallGrass,writeTall } from './tallGrass';

test('seeded verge leaves the path, stairs and water clear on both levels',()=>{
  const level=isoTestLevel(),roots=grassRoots(level.grid);
  expect(roots).toEqual(grassRoots(level.grid));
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
  const image={setScale(){return this},setOrigin(){return this},setDepth(){return this},setState(){return this},setFrame};
  return {textures:{exists:()=>true},add:{image:()=>image}} as unknown as Phaser.Scene;
}

test('a sweep wakes distant tufts and released grass sleeps without further frame changes',()=>{
  vi.stubGlobal('location',{search:''});
  try {
    const setFrame=vi.fn();
    const scene=testScene(setFrame);
    const level=isoTestLevel();
    const grass=tallGrass(scene,level.grid,{x:0,y:0},()=>0)!;
    const root=grassRoots(level.grid).find(r=>r.z===0)!;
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
    const grass=tallGrass(testScene(frames),level.grid,{x:0,y:0},()=>0)!;
    for(const z of [0,STEP]) {
      const root=grassRoots(level.grid).find(r=>r.z===z)!;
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

test('tall grass keeps off dirt, water, stairs and deep snow, and comes back from its file',()=>{
  const {grid}=isoTestLevel();
  for(const t of grid.tiles) t.tall=true;
  const plain=grid.tiles.findIndex(t=>t.ground==='grass' && t.h===0);
  const x=plain%grid.w,y=Math.floor(plain/grid.w);
  expect(rootsOn(grid,x,y)).toHaveLength(5);
  tileAt(grid,x,y)!.path=true; // dirt on its north corner
  const cut=rootsOn(grid,x,y);
  expect(cut.length).toBeLessThan(5);
  expect(cut.every(r=>r.x-x*TILE>TILE/2 || r.y-y*TILE>TILE/2)).toBe(true);
  tileAt(grid,x,y)!.snow=2;
  expect(rootsOn(grid,x,y)).toEqual([]);
  for(const r of grassRoots(grid)) expect(tileAt(grid,Math.floor(r.x/TILE),Math.floor(r.y/TILE))).toMatchObject({ground:'grass'});
  const rows=writeTall(grid),back=isoTestLevel().grid;
  back.tiles.forEach(t=>{delete t.tall;});
  expect(writeTall(back)).toBeUndefined();
  for(const odd of [7,['^'],[3]]) readTall({...back,tiles:back.tiles.map(t=>({...t}))},odd);
  readTall(back,rows);
  expect(back.tiles.every(t=>!!t.tall===(t.ground==='grass' && !t.ramp))).toBe(true);
});
