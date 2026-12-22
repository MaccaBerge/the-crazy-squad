import {expect,it} from 'vitest';
import {canopyHeights,opening,transmission} from './canopy';
import {shadowAt} from './valleyClock';
import {isoTestLevel} from './isoTestLevel';
import {TILE} from './constants';

it('keeps the stair gap sunlit, dims under a crown and excludes roof tiles',()=>{
  const { grid, cabins: [cabin] } = isoTestLevel();
  const light=shadowAt(2);
  const heights=canopyHeights(grid,[],[cabin]);
  expect(transmission(opening(grid,heights,8,13),light)).toBeGreaterThan(.5);
  expect(transmission(opening(grid,heights,cabin.x,cabin.y),light)).toBe(0);
  const shaded=canopyHeights(grid,[{x:8.5*TILE,y:13.5*TILE,z:16}],[cabin]);
  expect(transmission(opening(grid,shaded,8,13),light)).toBe(0);
});

it('interpolates changing cover across a fast day and extinguishes shafts at night',()=>{
  const { grid, cabins: [cabin] } = isoTestLevel();
  const mask=opening(grid,canopyHeights(grid,[{x:7.5*TILE,y:12.5*TILE,z:16}],[cabin]),8,13);
  let prev=transmission(mask,shadowAt(0));
  for(let frame=1;frame<=1200;frame++) {
    const sun=shadowAt(frame/300),light=transmission(mask,sun);
    if(sun.moon) expect(light).toBe(0);
    expect(Math.abs(light-prev)).toBeLessThan(.06);
    prev=light;
  }
});
