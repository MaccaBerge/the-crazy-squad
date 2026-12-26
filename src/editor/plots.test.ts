import { expect, test } from 'vitest';
import { newPainterly, type Thing } from '../world/levelFile';
import { place } from './edit';
import { startEraser, takenBy, takeOut, type Eraser } from './eraser';
import { landAt } from './document';
import { Plots } from './plots';

/** A full level with buildings, a dog and light in it, always the same. */
function forest() {
  const l = newPainterly('t', 64), kinds = ['twilight-spruce', 'twilight-fern', 'k9-cop', 'cabin', 'air-beam', 'twilight-spruce'] as const;
  for (let n = 0; n < 2500; n++) { const k = Math.imul(n + 1, 2654435761) >>> 0; place(l, kinds[n % 6], k % 64, (k >>> 8) % 64, { x: (k >>> 16) % 15 - 7, y: (k >>> 20) % 15 - 7 }); }
  expect(l.things.length).toBeGreaterThan(900);
  expect(l.things.some((t) => t.kind === 'cabin')).toBe(true);
  return l;
}

test('plots take the same as the eraser itself, wherever it is, also after a stroke', () => {
  const l = forest(), only = new Set(['twilight-fern', 'cabin'] as const), ids = (all: readonly Thing[]) => all.map((t) => l.things.indexOf(t)).sort((a, b) => a - b);
  for (const [what, shape, size] of [['things', 'round', 50], ['some', 'round', 30], ['ground', 'round', 40], ['things', 'square', 30], ['ground', 'square', 24], ['things', 'round', 3]] as const) {
    const e: Eraser = { ...startEraser(), what, shape, size, only: what === 'some' ? new Set(only) : new Set() }, plots = new Plots();
    let version = 1, part = landAt([]), whole = 0;
    for (let n = 0; n < 40; n++) {
      const at = { x: (n * 137) % 1024, y: (n * 211) % 1024 }, found = plots.find(l, e, at, () => l.things, version, () => part), want = takenBy(l, e, [at]);
      whole += found.whole.length;
      const got = [...found.whole.flatMap((p) => p.plain), ...found.rest.things];
      expect(ids(got)).toEqual(ids(want.things));
      expect([found.count, found.rest.ground.length, found.rest.built.length]).toEqual([want.things.length, want.ground.length, want.built.length]);
      if (n % 8 === 7) { const gone = takenBy(l, { ...e, size: 6 }, [at]); takeOut(l, gone), version++, (part = landAt([...gone.things, ...gone.ground])); }
    }
    if (size > 24) expect(whole).toBeGreaterThan(0);
  }
});
