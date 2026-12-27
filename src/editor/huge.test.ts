import { expect, test } from 'vitest';
import { newPainterly, placeId, readLevel, walls, writeLevel, type Level, type Thing } from '../world/levelFile';
import { packRows, unpackRows } from '../world/compact';
import { roomPlace } from '../world/rooms';
import { DEFAULT_GROVE } from '../world/painterly/groves';
import { landOf } from '../world/painterly/slabs';
import { basinsOf } from '../world/painterly/puddles';
import { Land, LiveLand, SQUARE, squaresIn, rectOf } from '../world/painterly/land';
import { Near, tilesIn, type Rect } from '../world/near';
import { project, STEP } from '../world/iso';
import { TILE } from '../world/constants';
import { plantGrove } from './nature';
import { LevelDoc, landAt } from './document';
import { aboutAll } from './nearby';
import { Places } from './places';
import { check, checkSteps } from './checkView';
import { finish, goOn } from '../slices';
import { groundReached, solidOn, Walked } from '../world/way';
import { paint, paintSoil, setHeights } from './edit';

/** Numbers that look thrown, the same every time. */
const dice = (seed: number) => () => ((seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32;
function wild(size: number, plants = 300): Level {
  const l = newPainterly('wild', size), roll = dice(size), any = (n: number) => Math.floor(roll() * n);
  for (let n = 0; n < size; n++) {
    const at = { x: any(size - 6) + 3, y: any(size - 6) + 3 }, cells = [0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => ({ x: at.x + x, y: at.y + y })));
    if (n % 3 === 0) paint(l, cells, 'water', 'auto'); else if (n % 3 === 1) setHeights(l, cells, () => any(5), 'auto'); else paintSoil(l, cells, 'trail');
  }
  for (let n = 0; n < plants; n++) l.things.push({ kind: n % 9 ? 'twilight-fern' : 'twilight-spruce', x: any(size), y: any(size), ...(n % 2 ? { flip: true } : {}), ...(n % 5 ? { dx: any(16) - 8, dy: 3 } : {}), ...(n % 7 ? {} : { turn: 40 }), ...(n % 4 ? {} : { made: 3 }) });
  l.things.push({ kind: 'lantern', x: 5, y: 5 }, { kind: 'air-mist', x: 9, y: 9 }, { kind: 'cabin', x: 20, y: 20 });
  return l;
}
const key = (t: unknown) => JSON.stringify(t);

test('the squares of the land are together all of it', () => {
  const l = wild(80), land = new Land(l.grid), all: string[] = [], low = basinsOf(l.grid);
  for (let sy = 0; sy * SQUARE < 80; sy++) for (let sx = 0; sx * SQUARE < 80; sx++) {
    all.push(...land.slabs(sx, sy).map(key));
    const b = land.low(sx, sy);
    for (let y = 0; y < b.h; y += 3) for (let x = 0; x < b.w; x += 3) if (b.low[y * b.w + x] !== low.low[(y + b.y) * low.w + x + b.x]) throw new Error(`${sx},${sy}: ${x},${y}`);
  }
  expect(all.sort()).toEqual(landOf(l.grid).map(key).sort());
});

test('a square is only made again when something in or beside it changed', () => {
  const l = wild(128, 0), marks = () => { const land = new LiveLand(l.grid); return [0, 1, 2, 3].map((n) => land.mark(n, 0)); }, was = marks();
  l.grid.tiles[20].h += 1;
  expect(marks().map((m, i) => m === was[i])).toEqual([false, false, true, true]);
  const now = marks();
  l.grid.tiles[5].h += 1; // too far from the second square to show in it
  expect(marks().map((m, i) => m === now[i])).toEqual([false, true, true, true]);
});

test('the squares in view are all that show there', () => {
  const g = { w: 200, h: 90 }, v = { x: -300, y: 500, w: 700, h: 400 }, on = new Set(squaresIn(g, v).map(key));
  for (let sy = 0; sy * SQUARE < g.h; sy++) for (let sx = 0; sx * SQUARE < g.w; sx++) { const r = rectOf(sx, sy); expect(on.has(key({ sx, sy }))).toBe(r.left < v.x + v.w && r.right > v.x && r.top < v.y + v.h && r.bottom > v.y); }
});

test('what is near is found as if everything was looked at', () => {
  const roll = dice(4), near = new Near<number>(), boxes: Rect[] = [];
  for (let i = 0; i < 400; i++) { const left = roll() * 4000 - 2000, top = roll() * 2000; boxes.push({ left, top, right: left + roll() * 500, bottom: top + roll() * 300 }), near.add(i, boxes[i]); }
  for (let i = 0; i < 400; i += 3) near.delete(i);
  for (let n = 0; n < 50; n++) {
    const left = roll() * 4000 - 2000, top = roll() * 2000, r = { left, top, right: left + roll() * 900, bottom: top + roll() * 900 };
    expect(near.in(r).sort((a, b) => a - b)).toEqual(boxes.flatMap((b, i) => (i % 3 && b.left <= r.right && b.right >= r.left && b.top <= r.bottom && b.bottom >= r.top ? [i] : [])));
  }
  const g = { w: 70, h: 50 }, r = { left: -200, top: 300, right: 150, bottom: 500 }, on = new Set<string>();
  tilesIn(g, r, (x, y) => { expect(on.has(`${x},${y}`)).toBe(false), on.add(`${x},${y}`); });
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) for (const h of [0, 7]) { const p = project(x * TILE, y * TILE, h * STEP); if (p.x + 16 > r.left && p.x - 16 < r.right && p.y + 16 > r.top && p.y < r.bottom) expect(on.has(`${x},${y}`)).toBe(true); }
});

test('the editor finds every thing that can be drawn in a view, and sees which parts changed', () => {
  const l = wild(100, 2000), all = new Places(l), r = { left: -200, top: 300, right: 300, bottom: 700 }, near = new Set(all.near(r));
  for (const t of l.things) { const p = project((t.x + 0.5) * TILE, (t.y + 0.5) * TILE, l.grid.tiles[t.y * 100 + t.x].h * STEP), far = t.turn ? 260 : 140; if (p.x + far > r.left && p.x - far < r.right && p.y + (t.turn ? 260 : 130) > r.top && p.y - 260 < r.bottom) expect(near.has(t)).toBe(true); }
  expect(near.size).toBeLessThan(l.things.length / 2);
  const parts = Array.from({ length: 12 }, (_, i) => ({ left: i * 256 - 1600, right: i * 256 - 1344, top: 400, bottom: 656 })), was = parts.map((p) => all.mark(p));
  l.things[7].flip = !l.things[7].flip;
  const now = new Places(l), other = parts.filter((p, i) => now.mark(p) !== was[i]), t = l.things[7], at = project((t.x + 0.5) * TILE, (t.y + 0.5) * TILE, l.grid.tiles[t.y * 100 + t.x].h * STEP);
  for (const [i, p] of parts.entries()) if (now.near(p).includes(t)) expect(now.mark(p)).not.toBe(was[i]);
  for (const p of other) expect(Math.max(p.left - at.x, at.x - p.right, p.top - at.y, at.y - p.bottom)).toBeLessThan(450);
  expect(other.length).toBeLessThan(5);
});

test('a gigantic level is written short, and read again as it was', () => {
  const l = wild(200, 5000), cells = Array.from({ length: 4000 }, (_, i) => 100 * 200 + i);
  plantGrove(l, { ...DEFAULT_GROVE, solids: true }, cells);
  l.grid.tiles[77].keep = true;
  const file = writeLevel(l), text = key(file), back = readLevel(JSON.parse(text));
  expect(file.format).toBe(20);
  expect(key(writeLevel(back))).toBe(text);
  expect([back.grid, back.groves]).toEqual([l.grid, l.groves]);
  const sorted = (all: Thing[]) => all.map((t) => key(Object.entries(t).filter(([, v]) => v).sort(([a], [b]) => (a < b ? -1 : 1)))).sort();
  expect(sorted(back.things)).toEqual(sorted(l.things));
  expect(text.length).toBeLessThan(110_000);
  expect(() => readLevel({ ...file, plants: { kinds: ['nonsense'], sets: [] } })).toThrow('nonsense');
  expect(() => readLevel({ ...file, plants: { ...file.plants!, kinds: [] } })).toThrow();
});

test('smaller levels are still written so they can be read as a map', () => {
  const file = writeLevel(wild(128));
  expect([file.format, file.plants, file.heights[0].length]).toEqual([19, undefined, 128]);
  const rows = ['.....~~~~~~~~~', '.....~~~~~~~~~', '', '(8x.)'.replace(/[()]/g, ''), '1111111222'];
  expect(unpackRows(packRows([rows[0], rows[1], rows[3], rows[4]]))).toEqual([rows[0], rows[1], rows[3], rows[4]]);
});

test('every place has a number of its own, however big the level', () => {
  const place = (x: number, y: number) => placeId({ kind: 'treat', x, y }), all = new Set<number>();
  let n = 0;
  for (let y = 0; y < 1100; y += 3) for (let x = 0; x < 1100; x += 3) all.add(place(x, y)), n++;
  expect(all.size).toBe(n);
  expect([place(64, 0), place(127, 127)]).toEqual([2 ** 26 + 64, 2 ** 26 + 127 * 128 + 127]); // as in levels made before
  for (const home of [place(300, 2), place(511, 511)]) expect(Number.isSafeInteger(roomPlace(home, { x: 11, y: 11 })) && roomPlace(home, { x: 0, y: 0 }) > place(4095, 4095)).toBe(true);
});

test('undo and redo bring back exactly what there was, whatever was changed', () => {
  const l = wild(48), d = new LevelDoc(l), roll = dice(9), any = (n: number) => Math.floor(roll() * n), texts = [key(writeLevel(l))], now = () => key(writeLevel(d.whole));
  const steps: ((l: Level) => void)[] = [
    (w) => paint(w, [{ x: any(40), y: any(40) }, { x: 3, y: 4 }], 'water', 'auto'), (w) => paintSoil(w, [{ x: any(48), y: any(48) }], 'rocky-ground'), (w) => { w.things[any(w.things.length)].flip = roll() < 0.5; w.things[5].x = any(48); },
    (w) => { w.things = w.things.filter((_, i) => i % 11); }, (w) => { w.things.push({ kind: 'lantern', x: any(40), y: 7, lamp: { power: 150 } } as Thing); }, (w) => void plantGrove(w, { ...DEFAULT_GROVE, seed: any(99) }, Array.from({ length: 200 }, (_, i) => 480 + i)),
    (w) => { w.light = { ...w.light, time: any(24) }; }, (w) => { w.things.reverse(); }, (w) => { w.grid.tiles[any(99)].keep = true; w.grid.tiles[any(99)].piece = 'p3'; },
  ];
  for (let n = 0; n < 60; n++) { d.edit(steps[any(steps.length)]); if (now() !== texts.at(-1)) texts.push(now()); }
  for (let i = texts.length - 2; i >= 0; i--) { d.undo(); expect(now() === texts[i], `undo ${i}`).toBe(true); }
  expect(d.canUndo).toBe(false);
  for (let i = 1; i < texts.length; i++) { d.redo(); expect(now() === texts[i], `redo ${i}`).toBe(true); }
  for (let i = 0; i < 9; i++) d.undo();
  d.begin(), steps[3](d.whole), d.whole.things[2].x = 1, d.cancel();
  expect(now()).toBe(texts[texts.length - 10]);
});

test('what was changed without a step goes with the step before it, and a thing nobody changed stays the same one', () => {
  const l = wild(32, 20), d = new LevelDoc(l), other = l.things[3];
  d.edit((w) => { w.things[9].x = 1; });
  l.name = 'renamed', l.grid.tiles[0].tall = true;
  d.undo();
  expect([d.whole.name, d.whole.grid.tiles[0].tall, d.whole.things[3] === other]).toEqual(['wild', undefined, true]);
  d.redo();
  expect([d.whole.name, d.whole.grid.tiles[0].tall, d.whole.things[9].x]).toEqual(['renamed', true, 1]);
});

test('places keep up with a level that changes, and find the same as if they were worked out anew', () => {
  const l = wild(90, 900), roll = dice(3), any = (n: number) => Math.floor(roll() * n);
  let was = new Places(l);
  for (let n = 0; n < 40; n++) {
    if (n % 4 === 0) l.things[any(l.things.length)].x = any(90); else if (n % 4 === 1) l.things.push({ kind: 'twilight-fern', x: any(90), y: any(90) }); else if (n % 4 === 2) l.things[any(l.things.length)].turn = 30; else l.things = l.things.filter((_, i) => i !== n * 3);
    const now = new Places(l, was), fresh = new Places(l), r = { left: any(900) - 700, top: any(500), right: 400, bottom: 800 }, seen = new Set(fresh.near(r));
    expect(now.near(r).filter((t) => !t.turn && t.kind !== 'cabin').every((t) => seen.has(t) || Math.abs(16 * (t.x - t.y)) < 1500)).toBe(true);
    for (const t of seen) { const x = 16 * (t.x - t.y), y = 8 * (t.x + t.y + 1); if (x + 140 > r.left && x - 140 < r.right && y + 130 > r.top && y - 260 < r.bottom) expect(now.near(r).includes(t)).toBe(true); }
    expect([now.lamps, now.signs, now.mark(r)]).toEqual([fresh.lamps, fresh.signs, fresh.mark(r)]);
    was = now;
  }
});

test('what new trees close is found by looking near them alone', () => {
  let shut = 0;
  for (let s = 1; s < 40; s++) {
    const l = newPainterly('g', 40), roll = dice(s), water: { x: number; y: number }[] = [], any = (n: number) => Math.floor(roll() * n), start = l.things.find((t) => t.kind === 'start')!;
    for (const y of [6, 14, 28, 34]) { const gap = any(38); for (let x = 0; x < 40; x++) if (x < gap || x > gap + 1 + (s % 2)) water.push({ x, y }); }
    paint(l, water, 'water', 'auto');
    const x = any(26), y = any(26), sprouts: Thing[] = Array.from({ length: 60 }, () => ({ kind: 'twilight-spruce', x: x + any(12), y: y + any(12) })), grid = walls(l), walked = finish(Walked.steps(l.things, grid, start));
    walked.about(x, y, x + 12, y + 12);
    const before = groundReached(l.things, [], grid, start), after = groundReached(l.things, sprouts, grid, start), on = solidOn(sprouts, 40, 40), found = walked.closed(sprouts);
    const cut = before.all.filter((k) => !after.has(k) && !on.has(k));
    expect(!!found).toBe(cut.length > 0);
    if (found) shut++, expect(before.all.filter((k) => !on.has(k) && found.cut(k)).sort((a, b) => a - b)).toEqual(cut.sort((a, b) => a - b));
  }
  expect(shut).toBeGreaterThan(5);
});

test('a big level is looked over in small pieces, with the same result', () => {
  const l = wild(60, 300), work = checkSteps(l);
  let goes = 0, done = goOn(work, 0);
  while (!done) goes++, (done = goOn(work, 0));
  expect(goes).toBeGreaterThan(2);
  expect(done.value.way.findings).toEqual(check(l).way.findings);
});

test('a stroke that says where it was is taken in as if everything was looked at again', () => {
  const l = wild(90, 1500), roll = dice(6), any = (n: number) => Math.floor(roll() * n), d = new LevelDoc(l), first = key(writeLevel(l));
  let was = new Places(l), of = d.version, plants = l.things.length;
  d.begin();
  for (let n = 0; n < 60; n++) {
    const x = any(80), y = any(80), cells = [0, 1, 2, 3].flatMap((j) => [0, 1, 2, 3].map((i) => ({ x: x + i, y: y + j }))), beside = was.about(x, y, x + 3, y + 3);
    expect(new Set(beside)).toEqual(new Set(aboutAll(l.things, cells)));
    if (n % 3 === 0) paint(l, cells, 'water', 'auto', beside); else if (n % 3 === 1) paintSoil(l, cells, 'trail'); else setHeights(l, cells, () => any(5), 'auto', beside);
    d.touch(landAt(cells));
    const now = new Places(l, was, d.since(of)), fresh = new Places(l);
    for (let i = 0; i < 4; i++) { const r = { left: any(2400) - 1400, top: any(1200), right: 0, bottom: 0 }; (r.right = r.left + 256), (r.bottom = r.top + 256), expect([now.mark(r), now.near(r)]).toEqual([fresh.mark(r), fresh.near(r)]); }
    for (let sy = 0; sy < 3; sy++) for (let sx = 0; sx < 3; sx++) expect(now.land.mark(sx, sy)).toBe(fresh.land.mark(sx, sy));
    expect([now.lamps, now.signs, now.others]).toEqual([fresh.lamps, fresh.signs, fresh.others]);
    (was = now), (of = d.version);
    if (n % 20 === 19) d.commit(), d.begin();
  }
  d.commit();
  expect(l.things.length).toBeLessThan(plants);
  const last = key(writeLevel(l));
  for (let i = 0; i < 3; i++) d.undo();
  expect([key(writeLevel(l)) === first, d.canUndo]).toEqual([true, false]);
  for (let i = 0; i < 3; i++) d.redo();
  expect(key(writeLevel(l)) === last).toBe(true);
});

test('a change that nobody spoke of is still a step', () => {
  const d = new LevelDoc(wild(20, 9));
  d.edit((l) => { l.things[2].x = 4; });
  d.begin(), (d.whole.things[2].x = 7), d.commit();
  d.undo();
  expect(d.whole.things[2].x).toBe(4);
});

test('two squares with the same number are drawn the same', () => {
  const l = wild(96, 0), roll = dice(8), any = (n: number) => Math.floor(roll() * n);
  let was = new LiveLand(l.grid), same = 0;
  const slabs = (land: LiveLand) => [0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => (land.mark(x, y), key(land.slabs(x, y))))); // the number is worked out when it is asked for, so before the land changes
  let old = slabs(was);
  for (let n = 0; n < 40; n++) {
    const cells = [{ x: any(94), y: any(94) }, { x: any(94), y: any(94) }];
    if (n % 3 === 0) paint(l, cells, 'water', 'auto'); else if (n % 3 === 1) setHeights(l, cells, () => any(8), 'auto'); else paintSoil(l, cells, 'trail');
    const land = new LiveLand(l.grid), now = slabs(land);
    for (let i = 0; i < 9; i++) if (land.mark(i % 3, Math.floor(i / 3)) === was.mark(i % 3, Math.floor(i / 3))) same++, expect(now[i] === old[i]).toBe(true);
    (was = land), (old = now);
  }
  expect(same).toBeGreaterThan(100);
});

test('things that are rubbed out are taken in as if everything was looked at again', () => {
  const l = wild(90, 3000), roll = dice(8), doc = new LevelDoc(l), views = [{ left: -900, right: 500, top: 100, bottom: 1300 }, { left: -300, right: 900, top: 300, bottom: 700 }];
  l.things.push({ kind: 'gate', id: 9, x: 30, y: 30 }, { kind: 'treat', x: 31, y: 40, opens: [9] });
  let places = new Places(l), version = doc.version;
  const was = [key(writeLevel(l))];
  for (let n = 0; n < 12; n++) {
    const x = Math.floor(roll() * 80), y = n === 5 ? 25 : Math.floor(roll() * 80), out = new Set(l.things.filter((t) => t.kind !== 'start' && (n === 5 ? t.kind === 'gate' : t.x >= x && t.x < x + 14 && t.y >= y && t.y < y + 14)));
    if (!out.size) continue;
    // In two goes, as a brush does.
    doc.begin();
    for (const half of [0, 1]) { const go = [...out].filter((_, i) => i % 2 === half); if (!go.length) continue; const all = new Set(go); (l.things = l.things.filter((t) => !all.has(t))), doc.touch({ ...landAt(go), less: true }); }
    doc.commit();
    places = new Places(l, places, doc.since(version)), version = doc.version;
    const anew = new Places(l);
    for (const v of views) expect(new Set(places.near(v))).toEqual(new Set(anew.near(v)));
    was.push(key(writeLevel(l)));
  }
  expect(was.length).toBeGreaterThan(9);
  const now = was.pop();
  for (const w of was.reverse()) doc.undo(), expect(key(writeLevel(l))).toBe(w);
  while (doc.canRedo) doc.redo();
  expect(key(writeLevel(l))).toBe(now);
});
