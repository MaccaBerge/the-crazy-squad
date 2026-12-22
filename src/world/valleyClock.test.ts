import { expect, it } from 'vitest';
import { daySeconds, shadowAt, skies, skyAt, ValleyClock } from './valleyClock';

it('sweeps shadows across the ground with the shortest projection at midday',()=>{
  const [dawn,noon,evening]=[0,1,2].map(shadowAt);
  expect(dawn.angle).toBeLessThan(0);
  expect(noon.angle).toBe(0);
  expect(evening.angle).toBeGreaterThan(0);
  expect(noon.length).toBeLessThan(dawn.length);
  expect(noon.length).toBeLessThan(evening.length);
  expect(shadowAt(4)).toEqual(dawn);
});

it('fades out at both handovers to keep the change of light direction invisible',()=>{
  for (const phase of [2.4,3.6]) {
    expect(shadowAt(phase).strength).toBeCloseTo(0);
    expect(shadowAt(phase-.001).moon).not.toBe(shadowAt(phase+.001).moon);
  }
  expect(shadowAt(3).strength).toBeGreaterThan(0);
  expect(shadowAt(3).strength).toBeLessThan(shadowAt(1).strength);
});

it('starts at golden hour and crosses midnight back into dawn',()=>{
  const clock=new ValleyClock();
  for (const i of [2,3,0,1,2]) {
    const {name,...light}=skies[i];
    expect(skyAt(clock.phase),name).toEqual(light);
    clock.advance(daySeconds/4);
  }
  expect(skyAt(3.99999).tint).toEqual(skyAt(0).tint);
});

it('holds a lighting study until playback resumes',()=>{
  const clock=new ValleyClock();
  clock.select(3);
  clock.advance(18);
  expect(clock.phase).toBe(3);
  clock.running=true;
  clock.advance(daySeconds/8);
  expect(skyAt(clock.phase).night).toBe(.5);
});

it('previews all four times in twenty seconds and exits fast mode on selection',()=>{
  const clock=new ValleyClock();
  clock.fast=true;
  clock.advance(5);
  expect(clock.phase).toBe(3);
  clock.advance(15);
  expect(clock.phase).toBe(2);
  clock.select(0);
  expect(clock.fast).toBe(false);
});
