import {expect,test} from 'vitest';
import {facadeSpill,firelight,fireOnActor,hearthSpill,windowSpill} from './cabinLight';

test('window light follows both wall planes and stops at the corners',()=>{
  for(const sign of [-1,1]) {
    expect(windowSpill(114+sign*33,179.5)).toBeGreaterThan(.2);
    expect(windowSpill(114+sign*14,195)).toBe(0);
    expect(windowSpill(114+sign*101,145)).toBe(0);
    expect(windowSpill(114+sign*21,157)).toBe(0);
  }
  expect(facadeSpill(158,160)).toBeGreaterThan(0);
  expect(facadeSpill(114,164)).toBe(0);
});

test('the hearth reaches the rug but misses the bookcase, bed and far corners',()=>{
  expect(hearthSpill(192,205)).toBeGreaterThan(.25);
  for(const [x,y] of [[150,120],[325,204],[80,200],[192,285]])
    expect(hearthSpill(x,y)).toBe(0);
});

test('fire warms the facing side and fades at the threshold',()=>{
  const west=fireOnActor({x:210,y:184}),east=fireOnActor({x:280,y:201});
  expect(west.right).toBeGreaterThan(west.left);
  expect(east.left).toBeGreaterThan(east.right);
  expect(fireOnActor({x:250,y:246})).toEqual({left:0,right:0});
  for(let t=0;t<5000;t+=16) expect(Math.abs(firelight(t)-.77)).toBeLessThan(.24);
});
