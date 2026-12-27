import { expect, test, vi } from 'vitest';
import { newLevel } from '../world/levelFile';
import { LevelDoc } from './document';

const raise = (d: LevelDoc, h: number) => { d.level.grid.tiles[0].h = h; d.touch(); };

test('one drag is one step back, and forward again', () => {
  const changed = vi.fn(), d = new LevelDoc(newLevel('x', 8), changed);
  d.begin(); raise(d, 1); raise(d, 2); d.commit();
  expect(changed).toHaveBeenCalledTimes(1);
  d.undo();
  expect([d.level.grid.tiles[0].h, d.canUndo, d.canRedo]).toEqual([0, false, true]);
  d.redo();
  expect(d.level.grid.tiles[0].h).toBe(2);
});

test('a drag that changes nothing leaves nothing to undo', () => {
  const d = new LevelDoc(newLevel('x', 8));
  d.begin(); raise(d, 3); raise(d, 0); d.commit();
  expect(d.canUndo).toBe(false);
});

test('a cancelled drag is as if it never happened', () => {
  const d = new LevelDoc(newLevel('x', 8));
  d.begin(); raise(d, 3); d.rewind(); raise(d, 1); d.cancel();
  expect([d.level.grid.tiles[0].h, d.canUndo, d.busy]).toEqual([0, false, false]);
});

test('a new change drops what was undone, and undo waits for the drag to end', () => {
  const d = new LevelDoc(newLevel('x', 8));
  d.edit(() => raise(d, 1));
  d.undo();
  d.edit(() => raise(d, 2));
  expect(d.canRedo).toBe(false);
  d.begin(); raise(d, 5); d.undo();
  expect(d.level.grid.tiles[0].h).toBe(5);
});

test('undo and redo say how far the land went when rows came before it', () => {
  const doc = new LevelDoc(newLevel('x', 12));
  doc.edit((l) => { l.things.push({ kind: 'treat', x: 2, y: 2 }); }), doc.edit((l) => { l.things.pop(); }, { x: 4, y: -2 });
  expect([doc.undo(), doc.redo(), doc.undo(), doc.undo()]).toEqual([{ x: -4, y: 2 }, { x: 4, y: -2 }, { x: -4, y: 2 }, undefined]);
});
