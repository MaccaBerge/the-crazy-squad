// What can be set about an asset, in sections that open and close one by one. Only the words and the buttons: artDialog.ts
// does what they ask, and what is picked in the picture is in `Part` and `pick`.

import { GROUPS, LIMITS, toFlora, type Card, type Group } from '../library/card';
import { PARTS, type PartOf } from '../library/carry';
import { AMOUNT, BEND, shapesOf, DEEDS, EFFECTS, FAR, GLOW_RANGES, GROWTH, HITS, MOST, SHADOW, WORDS, type Solid, type Deed, type Effect, type EffectKind, type Glow } from '../library/extras';
import type { Mask } from '../library/mask';
import { boundsIn, frameOf, isDrawn, isRound, outlineOf, turnOf, WIDE, type Drawn } from '../library/shapes';
import { canLose, FLAT, made, madeOn, nameOf, READY, type Ready } from './shapeTool';
import { LAMP_COLOURS, type LampColour } from '../world/lighting';
import { LOOPS, VOICE_RANGES, type Loop } from '../world/levelSound';
import { casts } from '../world/painterly/parts';
import { MATERIALS } from '../world/painterly/materials';
import { COLOUR_NAMES } from './lightPanel';
import { MATERIAL_NAMES } from './naturePanel';
import { slider } from './widgets';

export const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const GROUP_NAMES: Record<Group, string> = { tree: 'Tree', bush: 'Bush', plant: 'Small plant', stone: 'Rock', wood: 'Dead wood', prop: 'Prop', building: 'Building' };
export const PART_NAMES = { basics: 'Basics', ground: 'Blocking', mask: 'In front and behind', lights: 'Light and shadow', effects: 'Effects and sound', action: 'Actions' } as const;
export const DEED_NAMES: Record<Deed, string> = { break: 'Break it', open: 'Open it', push: 'Push it', read: 'Read it', take: 'Pick it up' };
const EFFECT_NAMES: Record<EffectKind, string> = { smoke: 'Smoke', sparks: 'Sparks', flies: 'Fireflies', drips: 'Dripping water' };
const LOOP_NAMES: Record<Loop, string> = { fire: 'Crackling fire', hum: 'Humming', creak: 'Creaking wood', drip: 'Dripping', river: 'Running water', falls: 'Waterfall', wind: 'Wind', birds: 'Birds', crickets: 'Crickets', rain: 'Rain' };
export type Part = keyof typeof PART_NAMES;
export const FLAGS = { lies: 'Lies flat, walked on', sways: 'Moves in the wind', mirror: 'May be flipped', fades: 'See-through when the squad is behind it', cover: 'Stops shots and sight' } as const;
export type Flag = keyof typeof FLAGS;

/** A description as far as it is known: of new art some of it can still be wrong or missing. */
export interface Shown {
  d: Partial<Card>;
  /** With everything filled in, when it is right. */
  card?: Card;
  id?: string; // in the library: it never changes
  open: ReadonlySet<Part>;
  /** The open section that the picture shows, and is dragged for. */
  on?: Part;
  /** Which shape, light or effect is set now, in each section. */
  picks: Partial<Record<Part, number>>;
  /** The point that is picked in a drawn shape, and what is being drawn now. */
  point?: number;
  sketch?: Drawn;
  plain: boolean; // the picture alone, not in a level
  /** All the looks of it, the one the others belong to first, when there are several. */
  looks?: readonly { id: string; name: string }[];
  /** All that it could turn into. */
  others?: readonly { id: string; name: string }[];
  hears?: string; // the loop that is being listened to
}

const field = (f: string, name: string, v: unknown, more = '') => `<label class="field"><span>${name}</span><input id="art-${f}" data-f="${f}" value="${esc(v ?? '')}" ${more}></label>`;
const number = (f: string, v: unknown, name: string, [lo, hi]: readonly [number, number], step = '0.1') => `<input id="art-${f}" data-f="${f}" type="number" min="${lo}" max="${hi}" step="${step}" value="${esc(v ?? 0)}" aria-label="${name}">`;
export const sw = (what: string, v: string, name: string, on: boolean | undefined) => `<button class="switch" data-do="${what}" data-v="${v}" role="switch" aria-checked="${on ?? 'mixed'}">${name}<b></b></button>`;
export const groups = (now: unknown, first: string) => `<label class="field"><span>Kind</span><select id="art-group" data-f="group">${first ? `<option value="">${first}</option>` : ''}${GROUPS.map((g) => `<option value="${g}"${g === now ? ' selected' : ''}>${GROUP_NAMES[g]}</option>`).join('')}</select></label>`;
const flag = ({ d, card }: Shown, k: Flag) => sw('flag', k, FLAGS[k], card ? !!card[k] : d[k] === true || ((k === 'mirror' || k === 'fades') && d[k] === undefined));
/** Which one of several the settings below are for. */
const choose = (names: string[], pick: number, what: string) => `${names.length > 1 ? `<div class="seg wrap" role="group" aria-label="${what}">${names.map((n, i) => `<button data-do="nth" data-v="${i}" aria-pressed="${i === pick}">${n}</button>`).join('')}</div>` : ''}`;
const addOr = (n: number, most: number, what: string, picked: boolean) => `<div class="row">${n < most ? `<button class="wide" data-do="more">Add ${n ? 'another' : `a ${what}`}</button>` : ''}${picked ? '<button class="wide" data-do="less">Remove it</button>' : ''}</div>`;
const round = (n: number) => Math.round(n * 10) / 10;

export const shapesIn = (d: Partial<Card>): readonly Solid[] => (Array.isArray(d.solid) ? d.solid : Array.isArray(d.blocks) ? shapesOf({ blocks: d.blocks }) : []);
export const masksIn = (d: Partial<Card>): readonly Mask[] => (Array.isArray(d.mask) ? d.mask : []);
export const lightsIn = (d: Partial<Card>): readonly Glow[] => (Array.isArray(d.lights) ? d.lights : []);

export const effectsIn = (d: Partial<Card>): readonly Effect[] => (Array.isArray(d.effects) ? d.effects : []);

/** A ready-made shape as it lies on the ground, or on the picture. */
function icon(k: Ready, flat = false) {
  const all = flat ? outlineOf(madeOn(k as 'block', [0, 0], 32)) : outlineOf(made(k, [])).map(([x, y]) => [(x - y) * 16, (x + y) * 8] as const), [l, t, r, b] = boundsIn(all), size = Math.max(r - l, (b - t) * 1.6);
  return `<svg viewBox="${(l + r - size) / 2 - 2} ${(t + b - size * 0.62) / 2 - 2} ${size + 4} ${size * 0.62 + 4}" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="M${all.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}Z"/></svg>`;
}

/** While something is drawn point by point. */
const sketching = (k: Drawn) => `<p>${k.wide ? 'Click where the wall goes, point by point. Click the last point again, or press Return, to end it.' : 'Click round the edge, point by point. Click the first point, or press Return, to close it.'} Double-click makes a rounded point. Esc gives up.</p>
        <div class="row"><button class="wide go" data-do="sketched"${k.points.length < (k.wide ? 2 : 3) ? ' disabled' : ''}>Done</button><button class="wide" data-do="unsketch">Give up</button></div>`;

const SECTIONS: Record<Part, { sum: (s: Shown) => string; body: (s: Shown & { pick: number }) => string }> = {
  basics: {
    sum: ({ d }) => (d.group && GROUP_NAMES[d.group]) ?? '',
    body: (s) => `${field('name', 'Name', s.d.name, `maxlength="${LIMITS.name}"`)}
      ${s.id ? `<div class="field"><span>Id</span><b>${esc(s.id)}</b></div>` : field('id', 'Id', s.d.id, `maxlength="${LIMITS.id}" spellcheck="false" title="Levels know it by this. It never changes once it is in the library."`)}
      ${groups(s.d.group, s.d.group && GROUPS.includes(s.d.group) ? '' : 'Choose one')}
      ${field('words', 'Words', Array.isArray(s.d.words) ? s.d.words.join(', ') : '', 'placeholder="To find it by"')}
      ${(['lies', 'mirror', 'sways'] as const).map((k) => flag(s, k)).join('')}${s.card?.sways ? slider('bend', 'How much', s.card.bend ?? 100, BEND, 'share') : ''}${sw('water', '', 'Floats on water', s.d.on === 'water')}
      ${(s.d.frames ?? 1) > 1 ? `<div class="field"><span>Speed</span>${number('speed', s.d.speed ?? 8, 'Pictures a second', LIMITS.speed, '1')}</div>` : ''}
      <p>${s.plain ? 'Drag the cross to the middle of where it stands on the ground.' : 'Drag the picture until its foot is on the cross.'}</p>${looks(s)}${nature(s)}`,
  },
  ground: {
    sum: ({ d }) => { const n = shapesIn(d).length; return n > 1 ? `${n} shapes` : n ? `${(d.blocks ?? [0, 0]).map(round).join(' × ')}` : 'Walked through'; },
    body: (s) => {
      if (s.sketch) return sketching(s.sketch);
      const all = shapesIn(s.d), o = all[s.pick], b = o && !isDrawn(o) ? frameOf(o) : undefined, drawn = o && isDrawn(o) ? o : undefined, point = drawn && s.point !== undefined ? drawn.points[s.point] : undefined, names = all.map(nameOf);
      return `<p>${!o && all.length ? 'Click a shape in the picture to change it.' : !o ? 'The squad walks through it. Take a ready-made shape, or draw one.' : drawn ? 'Drag the points. A click on the line adds one, and a double-click on a point rounds it.' : 'Drag the corners and the sides, or all of it from the middle.'} The round handle turns it.</p>${o ? `<p>Shift and drag makes a copy. ${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌥' : 'Alt'} moves it in finer steps.</p>` : ''}
        ${choose(names.map((n, i) => { const same = names.filter((m) => m === n).length; return same > 1 ? `${n} ${names.slice(0, i + 1).filter((m) => m === n).length}` : n; }), s.pick, 'shape')}
        ${b ? `<div class="field two"><span>Tiles</span><div>${number('wide', round(b[2] - b[0]), 'Tiles towards the lower right', [0.1, 2 * FAR])}<i>×</i>${number('long', round(b[3] - b[1]), 'Tiles towards the lower left', [0.1, 2 * FAR])}</div></div>
        <div class="seg" role="group" aria-label="Form">${[['block', 'Block'], ['round', 'Round']].map(([v, n]) => `<button data-do="form" data-v="${v}" aria-pressed="${(v === 'round') === isRound(o)}">${n}</button>`).join('')}<button data-do="form" data-v="points" aria-pressed="false">Points</button></div>` : ''}
        ${b ? slider('spin', 'Turned', turnOf(o), [-180, 180], 'turn', 5) : ''}
        ${drawn?.wide ? slider('thick', 'Thickness', drawn.wide, WIDE, 'tiles', 0.1) : ''}
        ${point ? `${sw('bent', '', 'Rounded point', !!point[2])}<button class="wide" data-do="unpoint"${canLose(drawn!) ? '' : ' disabled'}>Remove the point</button>` : ''}
        ${o ? `<div class="row"><button class="wide" data-do="again"${all.length < MOST.solid ? '' : ' disabled'}>Duplicate</button><button class="wide" data-do="less">Remove it</button></div>` : ''}
        ${all.length < MOST.solid ? `<div class="artnext"></div><div class="artshapes" role="group" aria-label="Add a shape">${(Object.keys(READY) as Ready[]).map((k) => `<button data-do="shape" data-v="${k}" title="${READY[k][0]}">${icon(k)}<span>${READY[k][0]}</span></button>`).join('')}</div>
        <div class="row"><button class="wide" data-do="sketch" data-v="area">Draw an area</button><button class="wide" data-do="sketch" data-v="wall">Draw a wall</button></div><button class="wide" data-do="fit">Fit it to the drawing</button>` : ''}
        ${flag(s, 'cover')}${all.length > 1 || drawn?.wide ? '<p>Leave a gap of a tile or more where the squad should get in.</p>' : ''}`;
    },
  },
  mask: {
    sum: ({ d }) => { const all = masksIn(d), over = all.filter((m) => m.as === 'over').length; return `${all.length ? [over && `${over} in front`, all.length > over && `${all.length - over} behind`].filter(Boolean).join(', ') : ''}` || (d.fades === false ? 'Never see-through' : 'See-through'); },
    body: (s) => {
      if (s.sketch) return sketching(s.sketch);
      const all = masksIn(s.d), m = all[s.pick], o = m?.shape, b = o && !isDrawn(o) ? o : undefined, point = o && isDrawn(o) && s.point !== undefined ? o.points[s.point] : undefined, count = { over: 0, under: 0 };
      return `${flag(s, 'fades')}<p>${m ? (m.as === 'over' ? 'What of the drawing is inside this shape is always in front of the squad.' : 'What of the drawing is inside this shape is always behind the squad.') : all.length ? 'Click a shape in the picture to change it.' : 'For a gate, a porch or a bridge over the way: put a shape over the part that the squad walks under. The rest goes by where they stand.'}</p>
        ${choose(all.map(({ as }) => `${as === 'over' ? 'In front' : 'Behind'} ${++count[as]}`), s.pick, 'mask')}
        ${m ? `<div class="seg" role="group" aria-label="Where it is">${[['over', 'In front'], ['under', 'Behind']].map(([v, n]) => `<button data-do="as" data-v="${v}" aria-pressed="${v === m.as}">${n}</button>`).join('')}</div>` : ''}
        ${b ? `<div class="seg" role="group" aria-label="Form">${[['block', 'Block'], ['round', 'Round']].map(([v, n]) => `<button data-do="form" data-v="${v}" aria-pressed="${(v === 'round') === isRound(b)}">${n}</button>`).join('')}<button data-do="form" data-v="points" aria-pressed="false">Points</button></div>${slider('spin', 'Turned', turnOf(b), [-180, 180], 'turn', 5)}` : ''}
        ${point && o && isDrawn(o) ? `${sw('bent', '', 'Rounded point', !!point[2])}<button class="wide" data-do="unpoint"${canLose(o) ? '' : ' disabled'}>Remove the point</button>` : ''}
        ${m ? `<div class="row"><button class="wide" data-do="again"${all.length < MOST.mask ? '' : ' disabled'}>Duplicate</button><button class="wide" data-do="less">Remove it</button></div>` : ''}
        ${all.length < MOST.mask ? `<div class="artnext"></div><div class="artshapes" role="group" aria-label="Add a shape">${FLAT.map((k) => `<button data-do="shape" data-v="${k}" title="${READY[k][0]}">${icon(k, true)}<span>${READY[k][0]}</span></button>`).join('')}</div>
        <button class="wide" data-do="sketch" data-v="area">Draw an area</button>` : ''}
        ${m ? '<p>“Try it in the game” shows it with someone who walks. What blocks is set in Blocking, so leave the way through open there.</p>' : ''}`;
    },
  },
  lights: {
    sum: ({ d }) => { const n = lightsIn(d).length; return n ? (n > 1 ? `${n} lights` : 'On') : 'None'; },
    body: (s) => {
      const all = lightsIn(s.d), l = all[s.pick];
      return `${l ? '<p>Drag the ring to where it shines from.</p>' : all.length ? '<p>Click a ring in the picture to change that light.</p>' : '<p>A lamp, a fire or a glowing window can light the ground round it.</p>'}
        ${choose(all.map((_, i) => `Light ${i + 1}`), s.pick, 'light')}
        ${l ? `<div class="dots" role="group" aria-label="Colour">${(Object.keys(LAMP_COLOURS) as LampColour[]).map((c) => `<button data-do="colour" data-v="${c}" aria-pressed="${c === l.colour}" aria-label="${COLOUR_NAMES[c]}" title="${COLOUR_NAMES[c]}" style="--dot:#${LAMP_COLOURS[c].air.toString(16).padStart(6, '0')}"></button>`).join('')}</div>
        ${slider('reach', 'Reach', l.reach, GLOW_RANGES.reach, 'px', 4)}${slider('bright', 'Strength', l.bright, GLOW_RANGES.bright, 'share')}
        ${sw('light', 'steady', 'Flickers', !l.steady)}${sw('light', 'always', 'Lit by day too', l.always)}` : ''}
        ${addOr(all.length, MOST.lights, 'light', !!l)}${s.card ? shadow(s.card) : ''}`;
    },
  },
  effects: {
    sum: ({ d }) => [...new Set(effectsIn(d).map((e) => EFFECT_NAMES[e.kind])), ...(d.sound ? ['Sound'] : [])].join(', ') || 'None',
    body: (s) => {
      const all = effectsIn(s.d), e = all[s.pick], { sound } = s.d;
      return `${e ? '<p>Drag the ring to where it comes from.</p>' : all.length ? '<p>Click a ring in the picture to change that effect.</p>' : ''}
        ${all.length > 1 ? choose(all.map(({ kind }, i) => { const of = all.filter((o) => o.kind === kind); return `${EFFECT_NAMES[kind]}${of.length > 1 ? ` ${of.indexOf(all[i]) + 1}` : ''}`; }), s.pick, 'effect') : ''}
        ${e ? `<div class="field"><span>Effect</span><b>${EFFECT_NAMES[e.kind]}</b></div>${slider('amount', 'Amount', e.amount, AMOUNT, 'share', 10)}${e.kind === 'flies' ? '<p>They come out when it is dark.</p>' : ''}<button class="wide" data-do="less">Remove it</button>` : ''}
        ${all.length < MOST.effects ? `<div class="artadd" role="group" aria-label="Add an effect">${EFFECTS.map((k) => `<button class="wide" data-do="effect" data-v="${k}">+ ${EFFECT_NAMES[k]}</button>`).join('')}</div>` : ''}
        <label class="field artnext"><span>Sound</span><select id="art-loop" data-f="loop"><option value="">None</option>${(Object.keys(LOOP_NAMES) as Loop[]).filter((l) => LOOPS.includes(l)).map((l) => `<option value="${l}"${l === sound?.loop ? ' selected' : ''}>${LOOP_NAMES[l]}</option>`).join('')}</select></label>
        ${sound ? `${slider('far', 'Heard from', sound.reach, VOICE_RANGES.reach, 'tiles', 1)}${slider('loud', 'Loudness', sound.loud, VOICE_RANGES.loud, 'share')}<button class="wide" data-do="listen" aria-pressed="${s.hears === sound.loop}">${s.hears === sound.loop ? 'Stop' : 'Listen'}</button><p>It gets louder as the squad comes closer.</p>` : ''}`;
    },
  },
  action: {
    sum: ({ d }) => (d.action && DEED_NAMES[d.action.does]) ?? 'None',
    body: (s) => {
      const a = s.d.action, turns = a && a.does !== 'push' && a.does !== 'read', pick = (f: string, name: string, now: string, all: readonly (readonly [string, string])[]) => `<label class="field"><span>${name}</span><select id="art-${f}" data-f="${f}">${all.map(([v, n]) => `<option value="${v}"${v === now ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
      const others = s.others ?? [], lost = a?.then && !others.some((o) => o.id === a.then) ? [[a.then, `${a.then} (not here)`] as const] : [];
      const how: Record<Deed, string> = {
        break: 'Every attack counts, and hard ones count for more. Then it flies apart.', open: 'The squad opens it with F. Two assets that turn into each other make a door that opens and shuts.',
        push: shapesIn(s.d).length ? 'It slides one tile when the squad walks against it, as long as the ground behind it is free and flat.' : 'Give it a shape under “Blocking” first. The squad can only push what it bumps into.',
        read: 'The squad reads it with F. Click one in a level to write on just that one.', take: 'The squad picks it up by walking to it.',
      };
      return `${pick('does', 'Action', a?.does ?? '', [['', 'None'], ...DEEDS.map((k) => [k, DEED_NAMES[k]] as const)])}
        ${a ? `<p>${how[a.does]}</p>` : ''}${a?.does === 'break' ? slider('hits', 'It takes', a.hits ?? 3, HITS, 'blows', 1) : ''}
        ${turns ? `${pick('gives', 'It gives', a.gives ?? '', [['', 'Nothing'], ['treat', 'A dog treat'], ['health', 'Health for everyone'], ['power', 'Golden power']])}${pick('then', 'Turns into', a.then ?? '', [['', a.does === 'open' ? 'It stays as it is' : 'Nothing, it is gone'], ...lost, ...others.map((o) => [o.id, o.name] as const)])}` : ''}
        ${a?.does === 'read' ? `<label class="artsay"><span>What it says</span><textarea id="art-text" data-f="text" rows="4" maxlength="${WORDS}" placeholder="A new line starts a new page.">${esc(a.text ?? '')}</textarea></label>` : ''}`;
    },
  },
};
/** The other drawings of the same thing. */
function looks({ d, looks: all }: Shown): string {
  if (!all || all.length < 2) return '';
  const [head] = all;
  return `<div class="artnext"></div><div class="field"><span>Looks</span><b>${all.length}</b></div><p>${d.of ? `This is another look of “${esc(head.name)}”. The tools offer them as one, and each one placed gets a look of its own.` : 'The tools offer them as one, and each one placed gets a look of its own.'}</p>${d.of ? '<button class="wide" data-do="alone">Make it an asset of its own</button>' : ''}`;
}
/** Whether the Nature brush plants it, and how. */
function nature({ card: c }: Shown): string {
  if (!c || c.on === 'water') return '';
  if (c.of) return '';
  const g = c.grows;
  return `<div class="artnext">${sw('grows', '', 'Use in the Nature brush', !!g)}</div>${g ? `<div class="seg wrap" role="group" aria-label="Where it grows">${MATERIALS.map((m) => `<button data-do="ground-on" data-v="${m}" aria-pressed="${g.on.includes(m)}">${MATERIAL_NAMES[m]}</button>`).join('')}</div>${slider('often', 'How often', g.often, GROWTH.often, 'share', 10)}${slider('apart', 'Apart', g.apart, GROWTH.apart, 'tiles', 1)}<p>${c.blocks[0] ? 'Turn on “Trees and boulders” under “More settings” in the brush to get it.' : c.group === 'plant' ? 'It comes with “Small plants” in the brush.' : 'It comes with “Bushes” in the brush.'}</p>` : ''}`;
}
/** The shadow it throws on the ground. */
function shadow(c: Card): string {
  const on = casts(toFlora(c)), { size, turn } = c.shadow ?? { size: 100, turn: 0 };
  return `<div class="artnext">${sw('shade', '', 'Throws a shadow', on)}</div>${on ? `${slider('long', 'Length', size, [10, SHADOW.size[1]], 'share')}${slider('turn', 'Turned', turn, SHADOW.turn, 'turn')}` : ''}<p>${on ? 'It follows the sun and the moon. Turn it if it does not fit the drawing.' : 'Low and wide things go without one, unless you turn it on.'}</p>`;
}

/** The sections, with what each says in short. */
export const sections = (s: Shown) => (Object.keys(PART_NAMES) as Part[]).map((p) => {
  const on = s.open.has(p);
  return `<section class="artpart${on && p === s.on ? ' on' : ''}" data-part="${p}"><button class="arthead" data-do="part" data-v="${p}" aria-expanded="${on}"><span>${PART_NAMES[p]}</span><i>${esc(SECTIONS[p].sum(s))}</i></button>${on ? `<div>${SECTIONS[p].body({ ...s, pick: s.picks[p] ?? 0 })}</div>` : ''}</section>`;
}).join('');

/** Settings that were copied, and which parts of them to take. */
export const pasting = (from: Card, has: readonly PartOf[], on: ReadonlySet<PartOf>) => `<div class="artpaste"><p>Settings of “${esc(from.name)}”</p>${has.map((p) => sw('take', p, PARTS[p].name, on.has(p))).join('')}<div class="row"><button class="wide go" data-do="paste"${on.size ? '' : ' disabled'}>Use them here</button><button class="wide" data-do="uncopy">Forget them</button></div></div>`;

/** Many at once. `same`: what they have in common; undefined where they differ. */
export function many(n: number, same: (k: Flag | 'water') => boolean | undefined, group: Group | undefined, words: string): string {
  return `<h3>${n ? `${n} chosen` : 'Choose some on the left'}</h3>${n ? `${groups(group, group ? '' : 'Different kinds')}
    ${field('words', 'Add words', words, 'placeholder="To find them by"')}
    ${(Object.keys(FLAGS) as Flag[]).map((k) => sw('flag', k, FLAGS[k], same(k))).join('')}${sw('water', '', 'Floats on water', same('water'))}` : '<p>Then change all of them in one go.</p>'}`;
}
