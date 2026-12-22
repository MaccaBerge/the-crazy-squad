import { expect, test } from 'vitest';
import { atCabinDoor, cabinDoor, cabinStart, moveInCabin, nearExit } from './cabin';
import { isoTestLevel } from './isoTestLevel';
import { fitsFeet } from './iso';

test('the cabin opens only on the front steps, from a walkable spot', () => {
  const level = isoTestLevel(), door = cabinDoor(level.cabins[0]);
  const steps = { x: door.x + 8, y: door.y + 3 };
  expect(fitsFeet(level.grid, steps, {w: 12, h: 6})).toBe(true);
  expect(atCabinDoor(door, steps)).toBe(true);
  expect(atCabinDoor(door, {x: door.x - 1, y: door.y})).toBe(false);
  expect(atCabinDoor(door, {x: steps.x, y: door.y + 24})).toBe(false);
  expect(atCabinDoor(door, {x: door.x + 32, y: door.y})).toBe(false);
});

test('the room keeps feet inside the floor and the exit reachable from each corner', () => {
  expect(nearExit(cabinStart)).toBe(true);
  for (const move of [{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:-1}]) {
    let p = moveInCabin(cabinStart, move, 4);
    expect(nearExit(p)).toBe(false);
    expect(moveInCabin(p, move, 4)).toEqual(p);
    for(let i=0;i<60;i++)
      p = moveInCabin(p, {x:cabinStart.x-p.x, y:2*(cabinStart.y-p.y)}, 1/30);
    expect(nearExit(p)).toBe(true);
  }
});
