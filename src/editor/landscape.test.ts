import { describe, expect, it } from 'vitest';
import { finish } from '../slices';
import { tileAt } from '../world/iso';
import { newPainterly, readLevel, writeLevel, type Level, type Thing } from '../world/levelFile';
import { closerLook, dogRoutes } from '../world/checks';
import { surveyWay } from '../world/way';
import { coversEdge } from '../world/painterly/ledges';
import { LevelDoc } from './document';
import { LAND_KINDS, landscape, LEAST, lookFor, roomIn } from './landscape';
import { bareSteps, enough, IDEAS, ideaSteps, landAct, landFor, lookOf, startLand, wishes } from './landTool';
import { places } from './links';

const plain = (l: Level) => JSON.stringify(writeLevel(l));
const wrong = (l: Level) => { const way = surveyWay(l); return [...way.findings, ...closerLook(l, way, dogRoutes(l))].map((f) => f.text); };
const box = (l: Level, x: number, y: number, w: number, h: number) => new Set(Array.from({ length: w * h }, (_, i) => (y + Math.floor(i / w)) * l.grid.w + x + (i % w)));

describe('a landscape that makes itself', () => {
  it('is the same for the same number, and another one for another', () => {
    const l = newPainterly('A', 32), was = plain(l), look = lookFor('River valley', 7, true, true);
    expect(plain(landscape(l, look))).toBe(plain(landscape(l, look)));
    expect(plain(landscape(l, { ...look, seed: 8 }))).not.toBe(plain(landscape(l, look)));
    expect(plain(l)).toBe(was); // the level itself is left alone
  });
  for (const kind of LAND_KINDS) it(`${kind}: nothing is wrong with it, and every place can be reached`, () => {
    for (const size of [16, 32, 64]) for (const seed of [1, 22, 333]) {
      const l = landscape(newPainterly('A', size), lookFor(kind, seed, true, true)), found = finish(places(l.grid));
      expect(wrong(l)).toEqual([]);
      expect(found.size.length).toBe(2); // the one in front stands for no place
      expect(l.things.filter((t) => t.kind === 'start' || t.kind === 'exit').length).toBe(2);
      expect(plain(readLevel(JSON.parse(plain(l))))).toBe(plain(l));
    }
  });
  it('goes by the sliders', () => {
    const l = newPainterly('A', 48), look = lookFor('River valley', 5, true, true), count = (more: object) => { const m = landscape(l, { ...look, ...more }); return { wet: m.grid.tiles.filter((t) => t.water).length, high: Math.max(...m.grid.tiles.map((t) => t.h)), plants: m.things.length }; };
    expect(count({ water: 0 }).wet).toBe(0);
    expect(count({ water: 90 }).wet).toBeGreaterThan(count({ water: 20 }).wet);
    expect(count({ hills: 0 }).high).toBe(0);
    expect(count({ hills: 100 }).high).toBeGreaterThan(2);
    expect(count({ trees: 0 }).plants).toBe(2);
  });
  it('keeps heights easy to see: hidden edges lie apart, and nothing grows over them', () => {
    let close = 0, all = 0;
    for (const seed of [1, 2, 3]) {
      const { grid: g, things } = landscape(newPainterly('A', 96), lookFor('Highlands', seed, true, true));
      for (let y = 6; y < g.h; y++) for (let x = 6; x < g.w; x++) all++, (close += tileAt(g, x, y)!.h - tileAt(g, x - 6, y - 6)!.h >= 2 ? 1 : 0);
      expect(things.filter((t) => t.made && coversEdge(g, t.x, t.y))).toEqual([]);
    }
    expect(close / all).toBeLessThan(0.012); // it was 0.05 when both sides of a hill were as steep
  });
  it('leaves what was placed, on dry and level ground, and protected ground as it was', () => {
    for (const seed of [1, 2, 3, 4]) {
      const l = newPainterly('A', 40), put = (t: Thing) => l.things.push(t);
      put({ kind: 'lantern', x: 30, y: 9 }), put({ kind: 'bruiser', x: 8, y: 30 }), put({ kind: 'twilight-spruce', x: 5, y: 5, locked: true }), put({ kind: 'twilight-spruce', x: 34, y: 34 }), put({ kind: 'exit', x: 36, y: 4 });
      for (const k of box(l, 18, 18, 5, 5)) Object.assign(l.grid.tiles[k], { h: 2, keep: true });
      const was = structuredClone(l), m = landscape(l, lookFor('Highlands', seed));
      for (const t of was.things) if (t.kind !== 'twilight-spruce' || t.locked) {
        expect(m.things).toContainEqual(t);
        const on = tileAt(m.grid, t.x, t.y)!;
        expect(on.water).toBeFalsy(), expect(on.ramp).toBeFalsy();
      }
      expect(m.things.some((t) => t.x === 34 && t.y === 34 && !t.made)).toBe(false);
      for (const k of box(l, 18, 18, 5, 5)) expect(m.grid.tiles[k]).toEqual(was.grid.tiles[k]);
      expect(wrong(m)).toEqual([]);
    }
  });
  it('changes only the area that was picked, and the squad still gets through', () => {
    const l = landscape(newPainterly('A', 48), lookFor('River valley', 3, true, true));
    for (const kind of LAND_KINDS) for (const seed of [1, 2]) {
      const cells = box(l, 12, 14, 20, 16), m = landscape(l, lookFor(kind, seed), cells), row = l.grid.w + 1;
      m.grid.tiles.forEach((t, k) => cells.has(k) || expect(t).toEqual(l.grid.tiles[k]));
      m.grid.soil!.forEach((s, c) => { const x = c % row, y = Math.floor(c / row); if (x <= 12 || y <= 14 || x >= 32 || y >= 30) expect(s).toBe(l.grid.soil![c]); });
      const out = (t: Thing) => !cells.has(t.y * l.grid.w + t.x);
      expect(m.things.filter(out)).toEqual(l.things.filter(out));
      expect(wrong(m)).toEqual([]);
    }
  });
  it('makes the largest kind of level too', () => {
    const l = newPainterly('A', 256), m = landscape(l, lookFor('River valley', 4, true, true));
    expect(finish(places(m.grid)).size.length).toBe(2);
    expect(m.things.length).toBeGreaterThan(5000);
  }, 30000);
});

describe('the Random tab', () => {
  it('changes nothing until an idea is used, and that is one step back', () => {
    const doc = new LevelDoc(newPainterly('A', 32)), o = startLand(9), was = plain(doc.whole);
    landFor(o, doc.level);
    expect(o.look.ends).toBe(true);
    for (const [what, v] of [['land-kind', 'Highlands'], ['land-water', '80'], ['land-more', ''], ['land-idea', '2']]) expect(landAct(doc, o, what, v)).toBe(true);
    expect([o.look.kind, o.look.water, o.page, o.chosen]).toEqual(['Highlands', 80, 1, 2]);
    expect(lookOf(o, 2).seed).toBe(9 + IDEAS + 2);
    expect(plain(doc.whole)).toBe(was);
    landAct(doc, o, 'land-use', '', finish(ideaSteps(doc.level, o, 2)));
    expect(plain(doc.whole)).not.toBe(was);
    expect(o.chosen).toBeUndefined();
    doc.undo();
    expect(plain(doc.whole)).toBe(was);
    expect(doc.canUndo).toBe(false);
  });
  it('shows the land a gigantic level would get before its plants', () => {
    const l = newPainterly('A', 32), o = startLand(3), bare = finish(bareSteps(l, o, 1)), all = finish(ideaSteps(l, o, 1));
    expect(bare.level.grid).toEqual(all.grid);
    expect(bare.groves[0].cells.length).toBeGreaterThan(0);
  });
  it('wants an area that is large enough, and forgets the ideas when that changes', () => {
    const l = newPainterly('A', 32), o = startLand(1), doc = new LevelDoc(l);
    landAct(doc, o, 'land-where', 'area');
    expect(enough(o, l)).toBe(false);
    const key = wishes(o, '1');
    o.cells = box(l, 4, 4, 8, 8);
    expect([enough(o, l), wishes(o, '1') === key]).toEqual([true, false]);
    for (const k of o.cells) l.grid.tiles[k].keep = true;
    expect([roomIn(l, o.cells) < LEAST, enough(o, l)]).toEqual([true, false]);
  });
});
