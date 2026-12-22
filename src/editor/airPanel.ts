// Light and air in one place of a Painterly Twilight level: the pictures on their buttons, and the settings of one that is picked.

import { AIR, AIR_KINDS, AIR_RANGES, isAir, readAir, usualAir, writeAir, type AirKind, type AirLook } from '../world/painterly/air';
import type { Thing } from '../world/levelFile';
import type { LevelDoc } from './document';
import { card, slider, toggle } from './widgets';

/** A small round sign for each kind. */
export function paintAir(kind: AirKind): HTMLCanvasElement {
  const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
  c.width = c.height = 22;
  (ctx.fillStyle = '#150f23'), ctx.beginPath(), ctx.arc(11, 11, 11, 0, 7), ctx.fill();
  (ctx.fillStyle = '#255c5e'), ctx.beginPath(), ctx.arc(11, 11, 9.5, 0, 7), ctx.fill();
  const rects = (colour: string, list: number[][]) => { ctx.fillStyle = colour; for (const [x, y, w, h] of list) ctx.fillRect(x, y, w, h); };
  if (kind === 'air-beam') rects('#feee80', Array.from({ length: 13 }, (_, i) => [12 - (i >> 1), 4 + i, 4, 1])), rects('#fcc549', Array.from({ length: 11 }, (_, i) => [8 - (i >> 1), 6 + i, 1, 1]));
  if (kind === 'air-moon') { (ctx.fillStyle = '#d2f6ff'), ctx.beginPath(), ctx.arc(11, 11, 6, 0, 7), ctx.fill(); (ctx.fillStyle = '#255c5e'), ctx.beginPath(), ctx.arc(14, 9, 5, 0, 7), ctx.fill(); }
  if (kind === 'air-canopy') rects('#0b2530', [[5, 6, 5, 3], [11, 5, 6, 4], [4, 11, 4, 4], [10, 11, 7, 3], [9, 16, 4, 2]]);
  if (kind === 'air-mist') rects('#d2f6ff', [[6, 7, 9, 1], [4, 10, 11, 1], [7, 13, 11, 1], [6, 16, 7, 1]]);
  if (kind === 'air-depth') rects('#9dacd2', [[4, 14, 14, 3]]), rects('#6f86b8', [[5, 10, 12, 3]]), rects('#4f6496', [[7, 6, 8, 3]]);
  if (kind === 'air-flies') rects('#feee80', [[6, 8, 2, 2], [13, 6, 2, 2], [11, 12, 2, 2], [6, 15, 2, 2], [15, 14, 2, 2]]);
  return c;
}

export const airCards = (now: string) => `<section><h3>Place light and air</h3><div class="grid">${AIR_KINDS.map((k) => card('thing', k, AIR[k].name, k === now)).join('')}</div><p>Click the level to place one, or one that is there to change it.</p></section>`;

const ABOUT: Record<AirKind, string> = {
  'air-beam': 'Leans with the sun and the moon, and drifts a little.', 'air-moon': 'A pool of light on the ground.', 'air-canopy': 'The shade of leaves you never see. It sways.',
  'air-mist': 'Rolls close to the ground.', 'air-depth': 'The ground pales, as if it lay further away.', 'air-flies': 'Out at dusk and at night.',
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export function airPanel(t: Thing): string {
  const kind = t.kind as AirKind, a = readAir(kind, t.air);
  return `<section><div class="bar"><h2>${AIR[kind].name}</h2><button class="tiny" data-act="done" aria-label="Close" title="Close"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><p>${ABOUT[kind]}</p>
      <label class="field" for="air-name">Name</label><input id="air-name" maxlength="40" data-act="air-name" placeholder="${AIR[kind].name}" value="${esc(a.name)}">
      ${toggle('air-on', 'Shown', a.on)}</section>
    <section>${slider('air-power', 'Strength', a.power, AIR_RANGES.power, 'share')}${slider('air-radius', 'Reach', a.radius, AIR_RANGES.radius, 'px', 2)}${kind === 'air-flies' ? slider('air-count', 'How many', a.count, AIR_RANGES.count, 'tone', 1) : ''}
      <div class="row"><button class="wide" data-act="air-roll">Another shape</button>${t.air ? '<button class="wide" data-act="air-usual">Back to normal</button>' : ''}</div></section>
    <section><div class="row"><button class="wide" data-act="copy">Copy</button><button class="wide" data-act="remove">Remove</button></div></section>`;
}

/** A click or a drag in it. True when the panel should stay as it is, because someone is typing. */
export function airAct(doc: LevelDoc, t: Thing, what: string, v: string): boolean {
  if (!isAir(t.kind)) return false;
  const kind = t.kind, set = (change: Partial<AirLook>) => { const air = writeAir(kind, { ...readAir(kind, t.air), ...change }); if (air) t.air = air; else delete t.air; };
  const { on, seed } = readAir(kind, t.air);
  if (what === 'air-name') return doc.begin(), set({ name: v }), doc.touch(), true;
  if (what === 'air-power' || what === 'air-radius' || what === 'air-count') doc.begin(), set({ [what.slice(4)]: +v });
  if (what === 'air-on') doc.edit(() => set({ on: !on }));
  if (what === 'air-roll') doc.edit(() => set({ seed: (seed + 1) % 1000 }));
  if (what === 'air-usual') doc.edit(() => set({ ...usualAir(kind), name: readAir(kind, t.air).name }));
  return false;
}
