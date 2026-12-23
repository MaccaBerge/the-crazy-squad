import { expect, it } from 'vitest';
import { cardText, readCard, type Card } from './card';
import { carry, forEach, partsOf } from './carry';

const card = (more: object = {}): Card => { const { card, wrong } = readCard({ format: 1, id: 'thing', name: 'Thing', group: 'prop', frame: [40, 40], foot: [20, 30], blocks: [1, 1], ...more }); expect(wrong).toEqual([]); return card!; };
const fire = card({ blocks: [2, 1], solid: [[-1, -0.5, 0, 0.5], [0.5, -0.5, 1, 0.5]], cover: true, lights: [{ at: [20, 20], colour: 'red', always: true }] });

it('takes a light to the same place over the foot, and never off the picture', () => {
  expect(partsOf(fire)).toEqual(['kind', 'blocks', 'lights']);
  expect(partsOf(card({ blocks: [0, 0] }))).toEqual(['kind']);
  expect(carry(fire, ['lights'], card({ frame: [64, 64], foot: [30, 50] })).lights).toEqual([{ ...fire.lights![0], at: [30, 40] }]);
  expect(carry(fire, ['lights'], card({ frame: [16, 8], foot: [2, 5] })).lights).toEqual([expect.objectContaining({ at: [2, 0] })]);
});
it('always leaves a description that holds', () => {
  const rug = card({ lies: true, blocks: [0, 0] }), wheel = card({ frames: 4, group: 'prop' }), bush = card({ group: 'bush' });
  for (const [from, to] of [[fire, rug], [rug, fire], [bush, wheel], [wheel, bush]]) for (const parts of [['kind'], ['blocks'], ['kind', 'blocks', 'lights']] as const) {
    const got = readCard({ ...to, ...carry(from, parts, to) });
    expect(got.wrong).toEqual([]);
    expect(readCard(JSON.parse(cardText(got.card!))).card).toEqual(got.card);
  }
  expect(readCard({ ...rug, ...carry(fire, ['blocks'], rug) }).card).toMatchObject({ lies: false, cover: true, solid: fire.solid });
});
it('changes many at once, each as far as it can', () => {
  expect(forEach({ words: ['camp', 'night'] }, card({ words: ['fire', 'camp'] })).words).toEqual(['fire', 'camp', 'night']);
  expect(forEach({ cover: true }, card({ blocks: [0, 0] }))).toMatchObject({ blocks: [0.6, 0.6] });
  expect(forEach({ sways: true }, card({ frames: 3 }))).toEqual({});
  expect(readCard({ ...fire, ...forEach({ lies: true }, fire) }).card).toMatchObject({ lies: true, blocks: [0, 0] });
});
