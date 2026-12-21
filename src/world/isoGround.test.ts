import { expect, test } from 'vitest';
import { groundFrame, vertex } from './isoGround';

test('all 16 transitions share both vertices with adjacent tiles', () => {
  for (let m=0;m<16;m++) {
    const dirt = (i:number,j:number) => !!(m & (j ? i ? 4 : 8 : i ? 2 : 1));
    const east = groundFrame(1,0,dirt)%16, west = groundFrame(0,1,dirt)%16;
    expect(groundFrame(0,0,dirt)%16).toBe(m);
    expect(east&9).toBe((m&2)/2+(m&4)*2);
    expect(west&3).toBe((m&8)/8+(m&4)/2);
  }
});
test('brush picks projected vertices',()=>{
  for(let i=-5;i<18;i++) for(let j=-5;j<18;j++)
    expect(vertex(384+(i-j)*32,(i+j)*16)).toEqual([i,j]);
});
