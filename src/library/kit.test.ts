import { expect, it } from 'vitest';
import rules from '../../public/art-kit/ART-RULES.md?raw';
import palette from '../../public/art-kit/squad-64.hex?raw';
import checker from '../../public/art-kit/check-art.mjs?raw';
// @ts-expect-error a build script, without types
import { packed, paletteText } from '../../art/kit/build.mjs';
import { LAMP_COLOURS } from '../world/lighting';
import { SQUAD_64 } from '../world/painterly/pack';
import { DEEDS, EFFECTS, GIFTS } from './extras';
import { MATERIALS } from '../world/painterly/materials';
import { LOOPS } from '../world/levelSound';
import { GROUPS, readCard } from './card';

it('sends out the checks the editor makes: run "npm run kit" when this fails', async () => {
  expect(checker).toBe(await packed());
  expect(palette).toBe(await paletteText());
});
it('has rules that say the same as the code', () => {
  for (const c of SQUAD_64) expect(rules).toContain(c.toUpperCase());
  for (const g of GROUPS) expect(rules).toContain(`\`${g}\``);
  for (const c of Object.keys(LAMP_COLOURS)) expect(rules).toContain(`\`${c}\``);
  for (const c of [...EFFECTS, ...LOOPS, ...MATERIALS, ...DEEDS, ...GIFTS]) expect(rules).toContain(`\`${c}\``);
  const example = /```json\n([\s\S]*?)```/.exec(rules)![1];
  const card = JSON.parse(example);
  expect(readCard(card).wrong).toEqual([]);
  const more = [...rules.matchAll(/```json\n("[\s\S]*?)```/g)].map((m) => JSON.parse(`{${m[1]}}`));
  expect(more.length).toBe(10);
  for (const m of more) expect(readCard({ ...card, id: 'another', ...m, ...(m.solid ? { blocks: undefined } : {}) }).wrong).toEqual([]);
});
