import { describe, expect, it } from 'vitest';
import { CELLS, LampMap } from './lampMap';
import type { PoolOfLight } from './stage';

const VIEW = { x: 0, y: 0, w: 960, h: 540 };
const lamp = (x: number, y: number, more: Partial<PoolOfLight> = {}): PoolOfLight => ({ x, y, z: 0, reach: 92, power: 1, colour: 0xff8040, height: 21, ...more });
/** The lamps the shader is given for this spot, as it reads them: x, y, reach, power, r, g, b, height. */
function given(m: LampMap, x: number, y: number) {
  const { at, data } = m, cell = (Math.floor((y - at.y) / CELLS.h) * at.cols + Math.floor((x - at.x) / CELLS.w)) * 4;
  return Array.from({ length: data[cell + 1] }, (_, i) => [...data.subarray((data[cell] + 2 * i) * 4, (data[cell] + 2 * i + 2) * 4)]);
}
const many = (n: number) => Array.from({ length: n }, (_, i) => lamp((i * 379) % 1100 - 60.5, (i * 211) % 700 - 70.25, { reach: 40 + (i * 53) % 200, z: 16 * (i % 4) }));

describe('which lamps light which ground', () => {
  it('gives every spot all the lamps that reach it, in their own order', () => {
    const m = new LampMap(), lamps = many(150);
    m.fill(lamps, VIEW, 48);
    for (let y = 0; y < 588; y += 7) for (let x = 0; x < 960; x += 13) {
      const got = given(m, x, y).map((g) => `${g[0]},${g[1]},${g[2]}`), reach = lamps.filter((l) => Math.hypot(x - l.x, 2 * (y - l.y - l.z)) < l.reach).map((l) => `${l.x},${l.y + l.z},${l.reach}`);
      expect(got.length).toBeLessThan(CELLS.most);
      expect(got.filter((g) => reach.includes(g))).toEqual(reach);
    }
  });
  it('looks at few of them for each spot', () => {
    const m = new LampMap(), all = Array.from({ length: 200 }, (_, i) => lamp(24 + (i % 20) * 48, 27 + Math.floor(i / 20) * 54));
    m.fill(all, VIEW, 0);
    let sum = 0, n = 0;
    for (let y = 8; y < 540; y += CELLS.h) for (let x = 16; x < 960; x += CELLS.w) (sum += m.count(x, y)), n++;
    expect(sum / n).toBeLessThan(12);
  });
  it('says the same of a spot wherever the screen is, also where it is crowded', () => {
    const a = new LampMap(), b = new LampMap(), lamps = [...many(60), ...Array.from({ length: 70 }, (_, i) => lamp(500 + (i % 9), 300 + (i % 7), { power: 0.2 + (i % 11) / 10 }))];
    a.fill(lamps, VIEW, 0), b.fill(lamps, { ...VIEW, x: 133.5, y: 41 }, 0);
    for (let y = 60; y < 530; y += 9) for (let x = 140; x < 950; x += 17) expect(given(b, x, y)).toEqual(given(a, x, y));
    expect(a.count(504, 303)).toBe(CELLS.most);
  });
  it('keeps the strongest where too many meet', () => {
    const m = new LampMap(), weak = Array.from({ length: 60 }, () => lamp(480, 270, { power: 0.1 })), strong = lamp(481, 270, { power: 0.9 });
    m.fill([...weak, strong], VIEW, 0);
    expect(given(m, 480, 270).some((l) => l[0] === 481)).toBe(true);
  });
  it('hands on the colour and the height, and leaves out lamps that are off', () => {
    const m = new LampMap();
    m.fill([lamp(100, 100, { power: 0 }), lamp(100, 100, { z: 16, colour: 0xff0080 })], VIEW, 16);
    expect(given(m, 100, 116)).toEqual([[100, 116, 92, 1, 1, 0, expect.closeTo(128 / 255), 37]]);
    m.fill([], VIEW, 0);
    expect(m.any(0, 960, 116)).toBe(false);
  });
  it('knows whether light can reach something wide', () => {
    const m = new LampMap();
    m.fill([lamp(500, 200)], VIEW, 0);
    expect([m.any(300, 420, 200), m.any(350, 380, 200), m.any(300, 420, 400), m.any(-5000, -4000, 200)]).toEqual([true, false, false, false]);
  });
  it('gives water the smear of a lamp that lies past its reach', () => {
    const m = new LampMap();
    m.fill([lamp(400, 200, { reach: 40, height: 90 })], VIEW, 0);
    expect(m.count(400, 200 + 90)).toBe(1);
  });
});
