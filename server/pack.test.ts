import { expect, test } from 'vitest';
import { landscape, lookFor } from '../src/editor/landscape';
import { enlarge } from '../src/editor/enlarge';
import { plantGrove } from '../src/editor/nature';
import { sampleLevel } from '../src/editor/store';
import { herePacker, workerPacker, type Job } from '../src/project/packer';
import { DEFAULT_GROVE } from '../src/world/painterly/groves';
import { newLevel, newPainterly, readLevel, writeLevel, type Level, type Thing } from '../src/world/levelFile';
import kept from './packed.json';
import { bytesOf, letters, pack, packedLength, unpack } from './pack.ts';

const textOf = (l: Level) => JSON.stringify(writeLevel(l)), APART = 1; // the fifth byte: it was taken apart, not packed as words
const dice = (seed: number) => () => ((seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32;
const land = (size: number, seed = 4821) => landscape(newPainterly('Level 8', size), lookFor('River valley', seed, true, true));
/** Packs it, and sees that the very same text comes back, taken apart as a level. Returns the bytes it took. */
function through(text: string, how = APART): number { const b = pack(text); expect(b[4]).toBe(how); expect(unpack(b) === text).toBe(true); return b.length; }

test('a random level comes back letter for letter, and takes a small part of the room', () => {
  const l = land(64), text = textOf(l);
  expect(text.length).toBeGreaterThan(100_000);
  expect(through(text)).toBeLessThan(2000);
  expect(readLevel(JSON.parse(unpack(pack(text))))).toEqual(readLevel(JSON.parse(text)));
});

test('a gigantic level too, though its text is short already', () => {
  const text = textOf(land(144));
  expect(JSON.parse(text).format).toBe(20);
  expect(through(text)).toBeLessThan(text.length / 12);
});

test('every kind of level does', () => {
  for (const l of [newLevel('Empty', 8), newPainterly('Ny bane: Fjellet «Øst» 🐾', 32), sampleLevel()]) expect(through(textOf(l))).toBeLessThan(1000);
});

test('a level that was made bigger is still small', () => {
  const l = land(48), before = through(textOf(l));
  enlarge(l, 'W', 8), enlarge(l, 'N', 8);
  expect(through(textOf(l))).toBeLessThan(before * 1.6);
});

test.each([0, 1, 2, 3])('what was changed by hand comes back as well, whatever it was (%i)', (part) => {
  const roll = dice(7 + part), any = (n: number) => Math.floor(roll() * n);
  for (let n = part; n < 32; n += 4) {
    const size = n === 12 ? 130 : 24 + any(16), l = n % 3 ? land(size, n) : newPainterly('wild', size), own = (): Thing => ({ kind: (['twilight-fern', 'twilight-spruce', 'twilight-pebbles'] as const)[any(3)], x: any(size), y: any(size), ...(any(2) ? { flip: true } : {}), ...(any(2) ? { dx: any(16) - 8 } : {}), ...(any(3) ? {} : { dy: any(16) - 8 }), ...(any(5) ? {} : { turn: any(90) }), ...(any(4) ? {} : { made: any(4) }), ...(any(9) ? {} : { locked: true }) });
    for (let k = any(300); k > 0; k--) l.things.splice(any(l.things.length + 1), 0, own());
    for (let k = any(200); k > 0; k--) { const t = l.grid.tiles[any(size * size)]; if (any(2)) t.h = any(8); else t.keep = true; }
    if (n % 4 === 1) for (let k = 0; k < 5; k++) plantGrove(l, { ...DEFAULT_GROVE, seed: any(9999), solids: !!any(2) }, Array.from({ length: any(300) }, (_, i) => size * 3 + i));
    if (n % 5 === 2) l.things = l.things.filter(() => any(3));
    if (n % 6 === 3) l.things.reverse();
    through(textOf(l));
  }
});

test('what is no level is packed as the words it is', () => {
  for (const t of ['', 'hei', '{"format":1', '[1, 2]', 'æøå 🐕 '.repeat(50), JSON.stringify({ format: 1, n: 1 }, null, 2)]) expect(unpack(pack(t)) === t).toBe(true);
  // Level files that somebody wrote or changed themselves.
  const l = JSON.parse(textOf(land(32)));
  for (const odd of [{ ...l, heights: l.heights.slice(1) }, { ...l, heights: [...l.heights.slice(1), 'short'] }, { ...l, things: [0, null, 'x', ...l.things, 0] }, { ...l, groves: [null, 3, { rows: 5 }] }, { ...l, plants: { kinds: ['a'], sets: [{ rows: ['zz!'] }] } }, { ...l, plants: 3 }, { ...l, soil: ['0(3x1)', ''] }, { ...l, groves: [...l.groves, ...l.groves] }]) { const t = JSON.stringify(odd); expect(unpack(pack(t)) === t).toBe(true); }
});

/** Packed on 2026-12-25, when the format was made. If this fails, levels that people have saved and shared can't be opened: don't
 *  change these, put pack.ts back. */
test('levels that were packed before still open', async () => {
  for (const { name, packed, sum } of kept) {
    const text = unpack(bytesOf(packed)), is = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((n) => n.toString(16).padStart(2, '0')).join('');
    expect(is, name).toBe(sum);
    expect(() => readLevel(JSON.parse(text))).not.toThrow();
  }
});

test('a damaged level is refused, and never opened as something else', () => {
  const b = pack(textOf(land(32))), roll = dice(3);
  for (let n = 0; n < 60; n++) { const bad = b.slice(); bad[Math.floor(roll() * b.length)] ^= 1 << Math.floor(roll() * 8); expect(() => unpack(bad)).toThrow(); }
  for (const n of [0, 5, 13, 40, b.length >> 1, b.length - 9]) expect(() => unpack(b.slice(0, n))).toThrow();
  const long = b.slice(); long.set([255, 255, 255, 255], 5);
  expect([packedLength(b), packedLength(long), packedLength(new TextEncoder().encode('{"format":1,"name":"x"}'))]).toEqual([textOf(land(32)).length, undefined, undefined]);
});

test('bytes and letters', () => { const b = Uint8Array.from({ length: 20_000 }, (_, i) => i * 7); expect(bytesOf(letters(b))).toEqual(b); });

test('without a worker the page does the work, and nobody waits for ever', async () => {
  const text = textOf(land(24)), jobs: Job[] = [];
  const worker = { postMessage: (j: Job) => void jobs.push(j), terminate() {} } as unknown as Worker;
  const p = workerPacker(() => worker), waits = p.pack(text);
  worker.onmessage!({ data: { id: jobs[0].id, value: new Uint8Array([1]) } } as MessageEvent);
  expect(await waits).toEqual(new Uint8Array([1]));
  const lost = p.pack(text), other = p.unpack(pack(text));
  worker.onerror!({} as ErrorEvent);
  expect([await lost, await other]).toEqual([await herePacker.pack(text), text]);
  expect(await workerPacker(() => { throw new Error('no workers'); }).unpack(pack(text))).toBe(text);
  await expect(p.unpack(new Uint8Array(30))).rejects.toThrow('not a packed level');
});
