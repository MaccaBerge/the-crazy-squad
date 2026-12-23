import { expect, it } from 'vitest';
import rules from '../../public/art-kit/ART-RULES.md?raw';
import palette from '../../public/art-kit/squad-64.hex?raw';
import checker from '../../public/art-kit/check-art.mjs?raw';
// @ts-expect-error a build script, without types
import { packed, paletteText } from '../../art/kit/build.mjs';
import { SQUAD_64 } from '../world/painterly/pack';
import { GROUPS, readCard } from './card';

it('sends out the checks the editor makes: run "npm run kit" when this fails', async () => {
  expect(checker).toBe(await packed());
  expect(palette).toBe(await paletteText());
});
it('has rules that say the same as the code', () => {
  for (const c of SQUAD_64) expect(rules).toContain(c.toUpperCase());
  for (const g of GROUPS) expect(rules).toContain(`\`${g}\``);
  const example = /```json\n([\s\S]*?)```/.exec(rules)![1];
  expect(readCard(JSON.parse(example)).wrong).toEqual([]);
});
