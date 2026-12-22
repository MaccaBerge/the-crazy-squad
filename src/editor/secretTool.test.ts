import { beforeEach, expect, test } from 'vitest';
import { newLevel, type Level, type Thing } from '../world/levelFile';
import { tileAt } from '../world/iso';
import { disguise } from '../world/secrets';
import { place } from './edit';
import { needs } from './enemyTool';
import { secretAct } from './secretPanel';

let l: Level;
beforeEach(() => { l = newLevel('x', 16); });
const put = (kind: Parameters<typeof place>[1], x: number, y: number) => place(l, kind, x, y) as Thing;

test('a new hidden path takes the look of what stands beside it', () => {
  put('birch', 2, 2);
  tileAt(l.grid, 9, 9)!.h = 1;
  expect([put('hidden', 3, 2), put('hidden', 4, 2), put('hidden', 9, 10), put('hidden', 12, 3)].map(disguise)).toEqual(['birch', 'birch', 'rock', 'spruce']);
});

test('a hidden path changes along its whole length, and others stay', () => {
  const [a, b, c] = [put('hidden', 3, 2), put('hidden', 4, 2), put('hidden', 8, 11)];
  secretAct(l, a, 'as', 'rock');
  secretAct(l, b, 'glint', '');
  expect([a, b, c].map((t) => [disguise(t), !!t.secret?.plain])).toEqual([['rock', true], ['rock', true], ['spruce', false]]);
  secretAct(l, a, 'glint', '');
  expect(b.secret?.plain).toBe(false);
});

test('a chest says when there is nothing to find', () => {
  const chest = put('chest', 3, 3);
  expect(needs(l, chest)).toContain('no cat treats');
  put('treat', 5, 5);
  expect(needs(l, chest)).toBeUndefined();
  secretAct(l, chest, 'holds', 'power');
  expect(chest.secret).toEqual({ holds: 'power' });
});
