import { expect, test } from 'vitest';
import type { Report } from '../../server/access';
import { asText } from './reportDialog';

const one: Report = { id: 'aaaaaaaa', kind: 'bug', text: 'The river stops', where: 'Building “Mill”', picture: true, by: 'Christian', at: Date.UTC(2026, 11, 31), mine: false, answer: 'new', note: '', turn: 1, news: true };
test('the text to hand on has what is open, and what was said about it', () => {
  expect(asText([one, { ...one, kind: 'idea', text: 'Boats', picture: false, where: '', answer: 'planned', note: 'Small ones' }, { ...one, answer: 'done' }, { ...one, answer: 'no' }])).toBe(
    'Something is wrong (Christian, 2026-12-31, new, has a picture)\nThe river stops\n[Building “Mill”]\n\nSomething is missing (Christian, 2026-12-31, planned)\nBoats\nAnswer: Small ones');
});
