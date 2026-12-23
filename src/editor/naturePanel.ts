// The nature brush's options in a Painterly Twilight level, the settings of one plant, and the pictures of the ground.

import { readTurn } from '../world/painterly/turn';
import type { Level, Thing } from '../world/levelFile';
import { GROVE_RANGES, PRESET_NAMES, type GrovePreset } from '../world/painterly/groves';
import { flora, groundCut, looksOf, isFlora, isUnknown, MATERIALS, type FloraId, type Material } from '../world/painterly/pack';
import { WORDS } from '../library/extras';
import type { Art } from './art';
import type { LevelDoc } from './document';
import { stand } from './edit';
import { dropGrove, growAll, letGo, plantGrove, type NatureOptions } from './nature';
import { esc } from './storyPanel';
import { CATALOGUE, homeOf } from './tools';
import { fold, heading, seg, slider, toggle } from './widgets';

export const MATERIAL_NAMES: Record<Material, string> = { 'forest-grass': 'Forest grass', 'deep-floor': 'Deep forest', 'packed-earth': 'Packed earth', trail: 'Trail', 'rocky-ground': 'Rocky ground', 'wet-ground': 'Wet ground' };
const LAYERS = { solids: 'Trees and boulders', shrubs: 'Bushes', details: 'Small plants', keepClear: 'Keep trails clear' } as const;

/** How wide the brush is, or everything joined to the spot. Nature has a wider one than Land. */
const wide = (n: NatureOptions) => seg('nat-wide', n.how === 'fill' ? 'fill' : n.wide, [...(NATURE_SIZES as [unknown, string][]), ...(n.how === 'less' ? [] : [['fill', 'Fill']] as [string, string][])], 'Brush');
export const NATURE_SIZES: [number, string][] = [[1, 'Tiny'], [3, 'Small'], [5, 'Medium'], [9, 'Large']];
const how = (n: NatureOptions) => seg('nat-how', n.how === 'less' ? 'less' : 'brush', [['brush', n.show === 'keep' ? 'Protect' : 'Pick area'], ['less', 'Take away']], 'What the brush does');

/** Ground where nothing is planted. */
export const keepPanel = (n: NatureOptions) => `<section>${how(n)}<p>Nothing is planted on protected ground, and nothing tall where it would hide it. The start, exits, stairs, bridges and enemies are protected by themselves.</p></section><section><h3>Brush</h3>${wide(n)}</section>`;

export function naturePanel(n: NatureOptions, l: Level): string {
  const { look } = n, ready = n.cells.size, groves = l.groves ?? [];
  return `${ready ? `<section class="last"><p>${n.count} plants on ${ready} tiles</p><div class="row"><button class="wide go" data-act="nat-plant">${n.id ? 'Plant again' : 'Plant'}</button><button class="wide" data-act="nat-cancel">Cancel</button></div>${n.id ? '<button class="wide" data-act="nat-drop">Remove this area</button>' : ''}</section>` : ''}
    <section>${how(n)}${ready ? '' : '<p>Drag over the level. You see what will grow before you plant it.</p>'}</section>
    <section><h3>Brush</h3>${wide(n)}</section>
    <section><h3>Kind of place</h3><div class="seg pairs" role="group" aria-label="Kind of place">${PRESET_NAMES.map((p) => `<button data-act="nat-preset" data-v="${p}" aria-pressed="${p === look.preset}">${p}</button>`).join('')}</div>${slider('nat-density', 'Density', look.density, GROVE_RANGES.density, 'share')}</section>
    <div class="folds">${fold('nature', 'More settings', `${slider('nat-cluster', 'In clumps', look.cluster, GROVE_RANGES.cluster, 'share')}
      <div class="field"><label for="nat-seed">Arrangement</label><input id="nat-seed" type="number" min="0" max="9999" value="${look.seed}" data-act="nat-seed"><button class="wide" data-act="nat-roll">Another</button></div>
      ${(Object.keys(LAYERS) as (keyof typeof LAYERS)[]).map((k) => toggle(`nat-${k}`, LAYERS[k], look[k])).join('')}<p>What grows depends on the ground: reeds where it is wet, spruces in deep forest, slate on rock. Plants that stand there already stay.</p>`)}
    ${groves.length ? fold('groves', 'Planted areas', `${groves.map((g) => `<button class="wide lv" data-act="nat-open" data-v="${g.id}" aria-pressed="${g.id === n.id}">${g.preset}<i>${g.cells.length} tiles</i></button>`).join('')}<button class="wide" data-act="nat-all">Rearrange all of them</button><p>Plants you moved or locked stay where they are.</p>`) : ''}</div>`;
}

/** A click or a drag in it. */
export function natureAct(doc: LevelDoc, n: NatureOptions, what: string, v: string) {
  if (!what.startsWith('nat-')) return;
  const key = what.slice(4), { look } = n, l = doc.level;
  if (key === 'show') (n.show = v as NatureOptions['show']), (n.how = 'brush'), letGo(n);
  if (key === 'how') n.how = v as NatureOptions['how'];
  if (key === 'wide') (n.how = v === 'fill' ? 'fill' : n.how === 'fill' ? 'brush' : n.how), (n.wide = +v || n.wide);
  if (key === 'preset') look.preset = v as GrovePreset;
  if (key === 'density' || key === 'cluster') look[key] = +v;
  if (key === 'seed') look.seed = Math.max(0, Math.min(9999, Math.round(+v) || 0));
  if (key === 'roll') look.seed = (look.seed * 7 + 13) % 10000;
  if (key in LAYERS) look[key as keyof typeof LAYERS] = !look[key as keyof typeof LAYERS];
  if (key === 'cancel') letGo(n);
  if (key === 'plant' && n.cells.size) doc.edit((k) => plantGrove(k, { ...look }, n.cells, n.id)), letGo(n), (look.seed = (look.seed + 1) % 10000);
  if (key === 'drop' && n.id) { const { id } = n; doc.edit((k) => dropGrove(k, id)), letGo(n); }
  if (key === 'all') letGo(n), doc.edit(growAll);
  const grove = key === 'open' ? l.groves?.find((g) => g.id === +v) : undefined;
  if (grove) { const { id, version: _, cells, ...own } = grove; letGo(n), (n.id = id), (n.cells = new Set(cells)), (n.look = { ...own }); }
}

/** One plant, stone or log, picked in the level. */
export function floraPanel(t: Thing): string {
  const a = flora(t.kind as FloraId), off = !!(t.dx || t.dy), arrow = (v: string, name: string, d: string) => `<button class="wide" data-act="nudge" data-v="${v}" aria-label="${name}" title="${name}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg></button>`;
  const missing = isUnknown(t.kind), planted = homeOf(t.kind) === 'single';
  return `<section>${heading(CATALOGUE[t.kind].name)}<div class="pic"><canvas data-art="thing:${t.kind}"></canvas></div>
      ${looksOf(t.kind as FloraId).length > 1 ? '<button class="wide" data-act="flora-next">Another look</button>' : ''}<p>${missing ? 'This is from the art library, but its picture is not here yet. It comes with an update, or when it is added on this computer.' : a.collision.length ? 'Nobody walks through the ringed part.' : a.card?.lies ? 'The squad walks on it.' : 'The squad walks through it.'}</p>${a.card ? '<button class="wide" data-act="art-card">Change it in the art library</button>' : ''}</section>
    ${a.card?.action?.does === 'read' ? `<section><h3>What it says</h3><textarea id="florasays" data-act="flora-says" rows="4" maxlength="${WORDS}" placeholder="${esc(a.card.action.text || 'A new line starts a new page.')}" aria-label="What it says">${esc(t.says ?? '')}</textarea><p>The squad reads it with F.${a.card.action.text ? ' Leave it empty, and it says the same as all of them.' : ''}</p></section>` : ''}
    <section><h3>Move it a little</h3><div class="row">${arrow('-1,0', 'Left', 'm14 6-6 6 6 6')}${arrow('1,0', 'Right', 'm10 6 6 6-6 6')}${arrow('0,-1', 'Up', 'm6 14 6-6 6 6')}${arrow('0,1', 'Down', 'm6 10 6 6 6-6')}</div>
      <p>Or use the arrow keys. It can stand anywhere, off the grid too.</p>${off ? '<button class="wide" data-act="flora-middle">Middle of the tile</button>' : ''}</section>
    <section>${slider('flora-turn', 'Turned', readTurn(t.turn), [-180, 180], 'turn', 5)}<p>Or drag the round handle on its box. ${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌥' : 'Alt'} turns it in finer steps, Shift by 45°.</p>${t.turn ? '<button class="wide" data-act="flora-straight">Straight</button>' : ''}</section>
    <section>${planted ? `${toggle('flora-lock', 'Locked', !!t.locked)}<p>A locked plant stays when its area is grown again.</p>` : ''}<div class="row"><button class="wide" data-act="flip">Flip</button><button class="wide" data-act="copy">Copy</button></div><button class="wide" data-act="remove">Remove</button></section>`;
}
/** Turns it round its foot. It is changed by hand then, so growing its area again leaves it alone. */
export function turnThing(t: Thing, deg: number) { const to = readTurn(deg); delete t.made; if (to) t.turn = to; else delete t.turn; }
/** True while something is typed: it is one change, when the typing stops. */
export function floraAct(doc: LevelDoc, t: Thing, what: string, v = ''): boolean | void {
  if (!isFlora(t.kind)) return;
  if (what === 'flora-says') { doc.begin(); if (v.trim()) t.says = v; else delete t.says; doc.touch(); return true; }
  if (what === 'flora-turn') { doc.begin(), turnThing(t, +v), doc.touch(); return true; }
  if (what === 'flora-straight') doc.edit(() => turnThing(t, 0));
  if (what === 'flora-middle') doc.edit(() => stand(t, { x: 0, y: 0 }));
  if (what === 'flora-next') { const all = looksOf(t.kind), next = all[(all.indexOf(t.kind) + 1) % all.length]; doc.edit(() => { t.kind = next; if (flora(next).card?.mirror === false) delete t.flip; }); }
  if (what === 'flora-lock') doc.edit(() => { if (t.locked) delete t.locked; else t.locked = true; });
}

/** A few tiles of a kind of ground, for its card. */
export function drawGround(c: HTMLCanvasElement, art: Art, kind: Material | 'water') {
  const ctx = c.getContext('2d')!, m = MATERIALS.indexOf(kind as Material);
  (c.width = 64), (c.height = 48);
  for (let y = -1; y < 5; y++) for (let x = -1; x < 5; x++) {
    const px = 16 + 16 * (x - y), py = -8 + 8 * (x + y), g = groundCut(m, m, m, m, (x * 3 + y * 5 + 8) % 8);
    if (kind === 'water') ctx.drawImage(art.painterly.water, ((x + y + 2) % 8) * 32, 0, 32, 16, px, py, 32, 16);
    else ctx.drawImage(art.painterly[g.sheet], g.x, g.y, 32, 16, px, py, 32, 16);
  }
}
