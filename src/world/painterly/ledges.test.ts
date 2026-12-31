import { describe, expect, it } from 'vitest';
import type { IsoGrid } from '../iso';
import { makeTile } from '../levelFile';
import { Land } from './land';
import { coversEdge, isRim, ledgeMark, MARK, shadeOn } from './ledges';
import { landOf } from './slabs';
import { newSoil } from './soil';

/** Heights as rows of digits, `~` water at 0 and `#` a hole. */
const land = (...rows: string[]): IsoGrid => ({ w: rows[0].length, h: rows.length, tiles: rows.flatMap((r) => [...r].map((c) => (/\d/.test(c) ? makeTile(+c, '.')! : makeTile(0, c)!))) });
const none = new Map<number, number>();
const flat = (n: number, at: (x: number, y: number) => number) => land(...Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => at(x, y)).join('')));

describe('edges that face away from the viewer', () => {
  it('have a rim on top and shade behind, and those that face the viewer have neither', () => {
    const hill = flat(9, (x, y) => (x >= 4 && y >= 4 ? 1 : 0)), slope = flat(9, (x, y) => (x <= 4 && y <= 4 ? 1 : 0));
    expect(isRim(hill, none, 4, 6)).toBe(true), expect(isRim(hill, none, 6, 4)).toBe(true), expect(isRim(hill, none, 6, 6)).toBe(false);
    expect(shadeOn(hill, none, 3, 3)).toBe(1), expect(shadeOn(hill, none, 2, 2)).toBe(1), expect(shadeOn(hill, none, 0, 0)).toBe(0), expect(shadeOn(hill, none, 6, 6)).toBe(0);
    for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) expect(ledgeMark(slope, none, x, y)).toBe(0);
  });
  it('shade further back behind a higher one, since it hides more', () => {
    const back = (h: number) => { const g = flat(14, (x, y) => (x >= 12 && y >= 12 ? h : 0)); let n = 0; for (let d = 0; d < 12; d++) if (shadeOn(g, none, d, d)) n++; return n; };
    expect(back(3)).toBe(back(1) + 2);
  });
  it('are not at the rim of the level or of a hole', () => {
    expect(isRim(flat(4, () => 2), none, 0, 0)).toBe(false);
    expect(isRim(land('###', '#11', '#11'), none, 1, 1)).toBe(false);
  });
  it('count a cracked wall while it stands', () => {
    const g = flat(5, () => 0);
    expect(shadeOn(g, new Map([[2 * 5 + 2, 1]]), 1, 1)).toBe(1), expect(shadeOn(g, none, 1, 1)).toBe(0);
  });
  it('are told to the shader by the ground and the water, so all other land costs nothing', () => {
    const g: IsoGrid = { ...land('00000', '0~000', '00000', '00011', '00011'), soil: newSoil(5, 5) }, marks = landOf(g, []).filter((s) => s.kind === 1 || s.kind === 2);
    const of = (x: number, y: number) => marks.find((s) => s.tile === y * 5 + x && s.lo === s.hi)!.ledge;
    expect(of(1, 1)).toBe(2 * MARK), expect(of(3, 3)).toBe(MARK), expect(of(4, 4)).toBe(0), expect(of(4, 0)).toBe(0);
    expect([...new Land(g).heights({ x0: 2, y0: 2, x1: 4, y1: 4 })]).toEqual([16, 0, 16, 0, 16, 0, 32, 0]);
  });
  it('are kept clear of what would cover them', () => {
    const hill = flat(9, (x, y) => (x >= 4 && y >= 4 ? 1 : 0));
    expect(coversEdge(hill, 4, 4)).toBe(true), expect(coversEdge(hill, 2, 2)).toBe(true), expect(coversEdge(hill, 6, 6)).toBe(false), expect(coversEdge(hill, 0, 0)).toBe(false);
  });
});
