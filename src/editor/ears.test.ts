import { expect, test } from 'vitest';
import { levelFile } from '../levels';
import { newLevel, toIsoLevel, type Level } from '../world/levelFile';
import { Soundscape, type Air } from '../world/levelSound';
import { heardAt, noisy } from './ears';

const air: Air = { night: 0.2, rain: 0.1, wind: 'breeze', snowy: false };
/** The way audio/ambience.ts has it in the game. */
const inGame = (l: Level) => { const g = toIsoLevel(l); return new Soundscape(g.yard ?? g.grid, g.falls, (g.lights ?? []).filter((t) => t.kind === 'campfire').map((t) => ({ x: t.tx, y: t.ty })), g.sounds ?? []); };

test('building, one hears what the squad hears in the game', () => {
  const made = newLevel('t', 40);
  made.things.push({ kind: 'campfire', x: 10, y: 10 }, { kind: 'sound-birds', x: 20, y: 12, dx: 5 }, { kind: 'sound-falls', x: 30, y: 30, voice: { reach: 12 } });
  for (let y = 0; y < 40; y++) for (const x of [24, 25]) Object.assign(made.grid.tiles[y * 40 + x], { water: true, h: y < 15 ? 2 : 0 });
  for (const l of [made, levelFile('twilight-crossing')]) {
    const game = inGame(l), from = noisy(l.things);
    for (let y = -2; y < l.grid.h + 2; y += 3) for (let x = -2; x < l.grid.w + 2; x += 3) expect(heardAt(l.grid, from, { x: x + 0.3, y }, air, true)).toEqual(game.heard({ x: x + 0.3, y }, air, true));
  }
});
