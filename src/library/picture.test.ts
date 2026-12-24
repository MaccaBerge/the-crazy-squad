import { describe, expect, it } from 'vitest';
import { readCard } from './card';
import { boundsOf, cutFrame, guess, inspect, look, markOf, matchColours, nearest, report, type Pixels, gist, unseen } from './picture';

/** Draws rows of letters: '.' is empty. */
function draw(rows: string[], colours: Record<string, number[]> = { a: [13, 16, 52], b: [30, 34, 80], x: [255, 0, 255], h: [13, 16, 52, 90] }): Pixels {
  const w = rows[0].length, px = new Uint8Array(w * rows.length * 4);
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.') px.set([...colours[c], 255].slice(0, 4), (y * w + x) * 4); }));
  return { w, h: rows.length, px };
}
const rock = ['........', '..abba..', '.abbaba.', '.aababa.', '..aaba..', '........'];
const text = (more: object = {}) => JSON.stringify({ format: 1, id: 'rock', name: 'Rock', group: 'stone', frame: [8, 6], foot: [4, 4], blocks: [0.5, 0.5], ...more });
const stops = (rows: string[], more?: object) => inspect('rock', text(more), draw(rows)).remarks.filter((r) => r.stops).map((r) => r.text).join(' ');

describe('a picture', () => {
  it('passes when it is drawn by the rules', () => expect(stops(rock)).toBe(''));
  it('is stopped for what would look wrong in the game', () => {
    expect(stops(rock.map((r) => r.replace('ab', 'xb')))).toContain('not in the Squad 64');
    expect(stops(rock.map((r) => r.replace('ab', 'hb')))).toContain('half see-through');
    expect(stops(rock.map((r) => r.replace(/\./g, 'b')))).toContain('background');
    expect(stops(rock.map((r) => r.replace(/[ab]/g, '.')))).toContain('empty');
    expect(stops(rock, { frame: [8, 8] })).toContain('8 × 6');
    expect(stops([...rock, '........', '........', '........'], { frame: [8, 9], foot: [4, 8] })).toContain('float');
    expect(stops(rock.flatMap((r) => { const wide = r.replace(/./g, '$&$&'); return [wide, wide]; }), { frame: [16, 12] })).toContain('2 × 2');
  });
  it('says so when a loop stands still', () => {
    const loop = { frames: 2 };
    expect(stops(rock.map((r) => r + r), loop)).toContain('nothing moves');
    expect(stops(rock.map((r, y) => r + (y === 2 ? '..abab..' : r)), loop)).toBe('');
  });
  it('gets its colours put right', () => {
    const fixed = matchColours(draw(rock.map((r) => r.replace('ab', 'xh'))));
    expect(look(fixed, readCard(JSON.parse(text())).card).filter((r) => r.stops)).toEqual([]);
    expect(nearest(0x0d1035)).toBe(0x0d1034);
  });
  it('sees a piece of ground under a tree', () => {
    const tree = (plate: boolean) => draw(Array.from({ length: 60 }, (_, y) => Array.from({ length: 64 }, (_, x) => {
      const crown = Math.hypot(x - 32, y - 18) < 15, trunk = Math.abs(x - 32) < 3 && y > 20 && y < 50, ground = plate && Math.abs(x - 32) / 2 + Math.abs(y - 46) < 11;
      return crown || trunk || ground ? ((x * 7 + y * 3) % 5 ? 'a' : 'b') : '.';
    }).join('')));
    const card = readCard({ format: 1, id: 'tree', name: 'Tree', group: 'tree', frame: [64, 60], foot: [32, 47], blocks: [0.6, 0.6] }).card;
    expect(look(tree(true), card).map((r) => r.text).join()).toContain('piece of ground');
    expect(look(tree(false), card)).toEqual([]);
  });
});

describe('a package', () => {
  it('has a picture and a description that belong together', () => {
    expect(inspect('stone', text(), draw(rock)).remarks[0].text).toContain('They must be the same');
    expect(inspect('rock', undefined, draw(rock)).remarks[0].text).toContain('no description');
    expect(inspect('rock', '{ "format": 1,', draw(rock)).remarks[0].text).toContain('JSON');
    expect(inspect('rock', text(), undefined).remarks[0].text).toContain('no picture');
  });
  it('is held up against what is there already', () => {
    const p = draw(rock), other = [{ id: 'boulder', name: 'Boulder', mark: markOf(p), mirrored: markOf(p, true) }], turned = draw(rock.map((r) => [...r].reverse().join('')));
    expect(inspect('rock', text(), p, other).remarks.at(-1)).toMatchObject({ stops: true, text: 'It is the same picture as “Boulder”.' });
    expect(inspect('rock', text(), turned, other).remarks.at(-1)).toMatchObject({ stops: false });
  });
  it('gets a first description when it came as a picture alone', () => {
    const card = guess('My Rock 2', draw(rock));
    expect(readCard({ ...card, group: 'stone' }).card).toMatchObject({ id: 'my-rock-2', name: 'My rock 2', frame: [8, 6], foot: [4, 1] });
  });
  it('goes back with a list of what to put right', () => {
    expect(report([{ stem: 'rock', remarks: [{ text: 'Too big.', stops: true }, { text: 'Odd.', stops: false }] }, { stem: 'oak', remarks: [] }])).toMatch(/rock:\n- Too big\.\n- Look at: Odd\.$/);
  });
});

it('finds the edges of what shows, in a loop too', () => {
  const p = draw(rock.map((r) => r + r));
  expect(boundsOf(p, 8)).toEqual([1, 1, 7, 5]);
  expect(cutFrame(p, 1, 8).px).toEqual(draw(rock).px);
});

it('a remark that was dismissed stays away when its numbers change, and what stops never does', () => {
  const tall = { text: 'It stands 151 px tall.', stops: false }, plate = { text: 'A piece of ground.', stops: false }, wrong = { text: 'The picture is empty.', stops: true };
  expect(unseen([{ ...tall, text: 'It stands 152 px tall.' }, plate, wrong], [gist(tall), gist(wrong)])).toEqual([plate, wrong]);
});
