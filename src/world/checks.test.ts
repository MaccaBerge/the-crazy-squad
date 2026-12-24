import { expect, it } from 'vitest';
import { closerLook, dogRoutes } from './checks';
import { newPainterly } from './levelFile';
import { surveyWay } from './way';

/** What Checks says about lamps in a level with a lantern on each of these tiles. */
function said(spots: { x: number; y: number }[]) {
  const l = newPainterly('Village', 40);
  l.things = [{ kind: 'start', x: 1, y: 1 }, ...spots.map((s) => ({ kind: 'lantern' as const, ...s }))];
  return closerLook(l, surveyWay(l), dogRoutes(l)).map((f) => f.text).filter((t) => t.includes('lamps'));
}
const block = (w: number, h: number, apart = 1) => Array.from({ length: w * h }, (_, i) => ({ x: 6 + (i % w) * apart, y: 6 + Math.floor(i / w) * apart }));

it('says nothing about a village with more lamps than the old 16', () => expect(said(block(8, 8, 3))).toEqual([]));
it('tells when so many lamps meet in one spot that some do not show there', () => expect(said(block(9, 9))).toEqual([expect.stringMatching(/^\d+ lamps light the same spot\. Only the strongest 48 show there\.$/)]));
it('tells when a view may have more lamps than were measured', () => expect(said(block(24, 24)).join()).toMatch(/4\d\d|5\d\d lamps can be on screen together. All of them are lit/));
