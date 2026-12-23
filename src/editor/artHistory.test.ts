import { describe, expect, it } from 'vitest';
import type { Card } from '../library/card';
import { ArtHistory, type Place, type Snap } from './artHistory';
import type { Back } from './library';

const at: Place = { tab: 'library', at: 'fir' };
const card = (id: string, rev = 1, more: Partial<Card> = {}) => ({ format: 1, id, name: id, group: 'tree', frame: [8, 8], foot: [4, 7], blocks: [1, 1], rev, words: [], ...more }) as unknown as Card;
const back = (text: string, more: Partial<Back> = {}): Back => ({ stem: 'fir', folder: undefined, sure: undefined, png: undefined, pixels: undefined, mark: undefined, text, ...more });
function room() {
  const now: Snap = { inbox: new Map(), edits: new Map(), shelf: new Map([['fir', card('fir')]]), bulk: '{}' };
  return { now, steps: new ArtHistory(() => ({ ...now, inbox: new Map(now.inbox), edits: new Map(now.edits), shelf: new Map(now.shelf) })) };
}

describe('undo in the art library', () => {
  it('keeps only what became different, and nothing when nothing did', () => {
    const { now, steps } = room();
    steps.mark(at, at);
    expect(steps.canUndo).toBe(false);
    now.edits.set('fir', card('fir', 1, { name: 'Tall fir' })), steps.mark(at, at);
    expect(steps.take('undo')).toMatchObject({ inbox: [], shelf: [], edits: [['fir', undefined, { name: 'Tall fir' }]] });
    expect([steps.canUndo, steps.canRedo]).toEqual([false, true]);
  });
  it('makes one step of saving: the asset changed, and nothing waits any more', () => {
    const { now, steps } = room();
    now.edits.set('fir', card('fir', 1, { name: 'Tall fir' })), steps.mark(at, at);
    now.edits.clear(), now.shelf.set('fir', card('fir', 2, { name: 'Tall fir' })), steps.mark(at, at);
    const step = steps.take('undo')!;
    expect([step.shelf[0][1]!.name, step.edits[0][1]!.name, step.edits[0][2]]).toEqual(['fir', 'Tall fir', undefined]);
  });
  it('does not count a new number as a change', () => {
    const { now, steps } = room();
    now.shelf.set('fir', card('fir', 9)), steps.mark(at, at);
    expect(steps.canUndo).toBe(false);
  });
  it('leaves out what came in by itself', () => {
    const { now, steps } = room();
    now.inbox.set('a', back('{}')), steps.sync(), steps.mark(at, at);
    expect(steps.canUndo).toBe(false);
  });
  it('drops what could be done again as soon as something else is done', () => {
    const { now, steps } = room();
    now.bulk = '{"lies":true}', steps.mark(at, at), steps.take('undo'), (now.bulk = '{}'), steps.sync();
    now.bulk = '{"cover":true}', steps.mark(at, at);
    expect(steps.canRedo).toBe(false);
  });
  it('follows one that came back to the inbox with another key', () => {
    const { now, steps } = room(), there: Place = { tab: 'new', at: 'folder:fir', chosen: new Set(['folder:fir']) };
    now.inbox.set('folder:fir', back('{}')), steps.sync();
    now.inbox.set('folder:fir', back('{"name":"Fir"}')), steps.mark(there, there);
    steps.rename(new Map([['folder:fir', 'in:1:fir']]));
    const step = steps.take('undo')!;
    expect([step.inbox[0][0], step.from.at, [...step.from.chosen!]]).toEqual(['in:1:fir', 'in:1:fir', ['in:1:fir']]);
  });
});
