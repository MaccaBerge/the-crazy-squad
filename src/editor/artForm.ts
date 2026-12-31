// What can be set about an asset, in sections that open and close one by one. Only the words and the buttons: artDialog.ts
// does what they ask, and what is picked in the picture is in `Part` and `pick`.

import { GROUPS, LIMITS, toFlora, type Card, type Group } from '../library/card';
import { PARTS, type PartOf } from '../library/carry';
import { AMOUNT, BEND, shapesOf, DEEDS, EFFECTS, FAR, GLOW_RANGES, GROWTH, HITS, MOST, SHADOW, WORDS, type Solid, type Deed, type Effect, type EffectKind, type Glow } from '../library/extras';
import { shutIn, type Mask } from '../library/mask';
import { boundsIn, frameOf, isDrawn, isRound, outlineOf, turnOf, WIDE, type Drawn } from '../library/shapes';
import { canLose, FLAT, made, madeOn, nameOf, READY, type Ready } from './shapeTool';
import { LAMP_COLOURS, type LampColour } from '../world/lighting';
import { LOOPS, VOICE_RANGES, type Loop } from '../world/levelSound';
import { casts } from '../world/painterly/parts';
import { MATERIALS } from '../world/painterly/materials';
import { COLOUR_NAMES } from './lightPanel';
import { MATERIAL_NAMES } from './naturePanel';
import { fold, slider } from './widgets';
import { esc } from './html';

export const GROUP_NAMES: Record<Group, string> = { tree: 'Tree', bush: 'Bush', plant: 'Small plant', stone: 'Rock', wood: 'Dead wood', prop: 'Prop', building: 'Building' };
export const GROUP_LISTS: Record<Group, string> = { tree: 'Trees', bush: 'Bushes', plant: 'Small plants', stone: 'Rocks', wood: 'Dead wood', prop: 'Props', building: 'Buildings' };
export const SECTION_NAMES = { basics: 'Basics', stand: 'How it stands', ground: 'Blocking', mask: 'In front and behind', gives: 'Light, effects and sound', action: 'Actions' } as const;
export type Section = keyof typeof SECTION_NAMES;
export const DEED_NAMES: Record<Deed, string> = { break: 'Break it', open: 'Open it', push: 'Push it', read: 'Read it', take: 'Pick it up' };
export const EFFECT_NAMES: Record<EffectKind, string> = { smoke: 'Smoke', sparks: 'Sparks', flies: 'Fireflies', drips: 'Dripping water' };
const LOOP_NAMES: Record<Loop, string> = { fire: 'Crackling fire', hum: 'Humming', creak: 'Creaking wood', drip: 'Dripping', river: 'Running water', falls: 'Waterfall', wind: 'Wind', birds: 'Birds', crickets: 'Crickets', rain: 'Rain' };
/** What the picture is dragged for. */
export type Part = 'basics' | 'stand' | 'ground' | 'floor' | 'mask' | 'lights' | 'effects' | 'action';
export const sectionOf = (p: Part): Section => (p === 'lights' || p === 'effects' ? 'gives' : p === 'floor' ? 'mask' : p);
export const FLAGS = { lies: 'Lies flat, walked on', sways: 'Moves in the wind', mirror: 'May be flipped', fades: 'See-through when the squad is behind it', cover: 'Stops shots and sight' } as const;
export type Flag = keyof typeof FLAGS;

/** A description as far as it is known: of new art some of it can still be wrong or missing. */
export interface Shown {
  d: Partial<Card>;
  /** With everything filled in, when it is right. */
  card?: Card;
  id?: string; // in the library: it never changes
  open: ReadonlySet<Section>;
  /** What the picture shows, and is dragged for. */
  on?: Part;
  /** Which shape, light or effect is set now, in each section. */
  picks: Partial<Record<Part, number>>;
  /** The point that is picked in a drawn shape, and what is being drawn now. */
  point?: number;
  sketch?: Drawn;
  /** The section where a shape is being chosen to add. */
  adding?: Part;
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
const ICON = { again: '<path d="M8 8h12v12H8zM4 16V4h12"/>', bin: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>' };
const small = (what: string, name: string, icon: keyof typeof ICON, off = false) => `<button class="tiny" data-do="${what}" aria-label="${name}" title="${name}"${off ? ' disabled' : ''}><svg viewBox="0 0 24 24">${ICON[icon]}</svg></button>`;
/** One shape, light or effect. The one that is picked is open, and shows what can be set. */
const item = (p: Part, i: number, name: string, on: boolean, body: () => string, twin?: string, full = false) => `<div class="item${on ? ' on' : ''}" data-item="${p}"><div class="bar"><button class="itemname" data-do="nth" data-v="${p}:${i}" aria-expanded="${on}">${name}</button>${on ? `${twin ? small(twin, 'Duplicate', 'again', full) : ''}${small('less', 'Remove', 'bin')}` : ''}</div>${on ? `<div>${body()}</div>` : ''}</div>`;
const numbered = (names: string[]) => names.map((n, i) => (names.filter((m) => m === n).length > 1 ? `${n} ${names.slice(0, i + 1).filter((m) => m === n).length}` : n));
const add = (what: string, v: string, name: string) => `<button class="wide" data-do="${what}" data-v="${v}">+ ${name}</button>`;
const round = (n: number) => Math.round(n * 10) / 10;

export const shapesIn = (d: Partial<Card>): readonly Solid[] => (Array.isArray(d.solid) ? d.solid : Array.isArray(d.blocks) ? shapesOf({ blocks: d.blocks }) : []);
/** What comes back when something that lies flat stands again, in words. */
const kept = ({ lies, stood }: Partial<Card>) => { const n = lies && stood ? shapesIn(stood).length : 0; return n > 1 ? `Its ${n} shapes come` : n ? 'Its shape comes' : ''; };
export const masksIn = (d: Partial<Card>): readonly Mask[] => (Array.isArray(d.mask) ? d.mask : []);
export const floorsIn = (d: Partial<Card>): readonly Solid[] => (Array.isArray(d.floor) ? d.floor : []);
export const lightsIn = (d: Partial<Card>): readonly Glow[] => (Array.isArray(d.lights) ? d.lights : []);

export const effectsIn = (d: Partial<Card>): readonly Effect[] => (Array.isArray(d.effects) ? d.effects : []);

/** A ready-made shape as it lies on the ground, or on the picture. */
function icon(k: Ready, flat = false) {
  const all = flat ? outlineOf(madeOn(k as 'block', [0, 0], 32)) : outlineOf(made(k, [])).map(([x, y]) => [(x - y) * 16, (x + y) * 8] as const), [l, t, r, b] = boundsIn(all), size = Math.max(r - l, (b - t) * 1.6);
  return `<svg viewBox="${(l + r - size) / 2 - 2} ${(t + b - size * 0.62) / 2 - 2} ${size + 4} ${size * 0.62 + 4}" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="M${all.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}Z"/></svg>`;
}

/** The ready-made shapes, and those of one's own. */
const shapes = (p: 'ground' | 'floor' | 'mask') => `<div class="artshapes" role="group" aria-label="Add a shape">${(p === 'ground' ? (Object.keys(READY) as Ready[]) : FLAT).map((k) => `<button data-do="shape" data-v="${k}">${icon(k, p === 'mask')}<span>${READY[k][0]}</span></button>`).join('')}<button data-do="sketch" data-v="area">${PEN}<span>Draw an area</span></button>${p === 'ground' ? `<button data-do="sketch" data-v="wall">${PEN}<span>Draw a wall</span></button><button data-do="fit"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg><span>Fit to drawing</span></button>` : ''}</div>`;
const PEN = '<svg viewBox="0 0 24 24"><path d="M4 20l1-5L16 4l4 4L9 19z"/></svg>';
/** While something is drawn point by point. */
const sketching = (k: Drawn) => `<p>${k.wide ? 'Click where the wall goes, point by point. Click the last point again to end it.' : 'Click round the edge, point by point. Click the first point to close it.'} A double-click makes a rounded point.</p>
        <div class="row"><button class="wide" data-do="sketched"${k.points.length < (k.wide ? 2 : 3) ? ' disabled' : ''}>Done</button><button class="wide" data-do="unsketch">Give up</button></div>`;
/** What can be set about one shape, on the ground or on the picture. */
function shapeBody(o: Solid, flat: boolean, at?: number) {
  const b = isDrawn(o) ? undefined : frameOf(o), drawn = isDrawn(o) ? o : undefined, point = drawn && at !== undefined ? drawn.points[at] : undefined;
  const size = b && !flat ? `<div class="field two"><span>Tiles</span><div>${number('wide', round(b[2] - b[0]), 'Tiles towards the lower right', [0.1, 2 * FAR])}<i>×</i>${number('long', round(b[3] - b[1]), 'Tiles towards the lower left', [0.1, 2 * FAR])}</div></div>` : '';
  return `${b ? `<div class="seg" role="group" aria-label="Form">${[['block', 'Block'], ['round', 'Round']].map(([v, n]) => `<button data-do="form" data-v="${v}" aria-pressed="${(v === 'round') === isRound(o)}">${n}</button>`).join('')}<button data-do="form" data-v="points" aria-pressed="false">Points</button></div>${fold('art-exact', flat ? 'Turn it' : 'Exact size', `${size}${slider('spin', 'Turned', turnOf(o), [-180, 180], 'turn', 5)}`)}` : ''}
        ${drawn?.wide ? slider('thick', 'Thickness', drawn.wide, WIDE, 'tiles', 0.1) : ''}
        ${point ? `${sw('bent', '', 'Rounded point', !!point[2])}<button class="wide" data-do="unpoint"${canLose(drawn!) ? '' : ' disabled'}>Remove the point</button>` : drawn ? '<p>A click on the line adds a point.</p>' : ''}`;
}

const SECTIONS: Record<Section, { sum: (s: Shown) => string; body: (s: Shown) => string }> = {
  basics: {
    sum: ({ d }) => (d.group && GROUP_NAMES[d.group]) ?? '',
    body: (s) => `${field('name', 'Name', s.d.name, `maxlength="${LIMITS.name}"`)}
      ${groups(s.d.group, s.d.group && GROUPS.includes(s.d.group) ? '' : 'Choose one')}
      ${field('words', 'Words', Array.isArray(s.d.words) ? s.d.words.join(', ') : '', 'placeholder="To find it by"')}
      ${s.id ? `<div class="field"><span>Id</span><b>${esc(s.id)}</b></div>` : field('id', 'Id', s.d.id, `maxlength="${LIMITS.id}" spellcheck="false" title="Levels know it by this. It never changes once it is in the library."`)}${looks(s)}${nature(s)}`,
  },
  stand: {
    sum: ({ d, card }) => (d.on === 'water' ? 'Floats' : d.lies ? 'Lies flat' : card?.sways || d.sways ? 'Moves in the wind' : 'Still'),
    body: (s) => `${flag(s, 'lies')}${sw('water', '', 'Floats on water', s.d.on === 'water')}${flag(s, 'sways')}${s.card?.sways ? slider('bend', 'How much', s.card.bend ?? 100, BEND, 'share') : ''}${flag(s, 'mirror')}${s.card ? shadow(s.card) : ''}
      ${(s.d.frames ?? 1) > 1 ? `<div class="field"><span>Speed</span>${number('speed', s.d.speed ?? 8, 'Pictures a second', LIMITS.speed, '1')}</div>` : ''}`,
  },
  ground: {
    sum: ({ d }) => { const n = shapesIn(d).length; return kept(d) ? 'Off while it lies flat' : n ? (n > 1 ? `${n} shapes` : '1 shape') : 'Walked through'; },
    body: (s) => {
      if (s.sketch && s.on === 'ground') return sketching(s.sketch);
      if (kept(s.d)) return `<p>It lies flat, so nothing blocks. ${kept(s.d)} back when it stands again.</p><button class="wide" data-do="flag" data-v="lies">Let it stand again</button>`;
      const all = shapesIn(s.d), at = s.on === 'ground' ? s.picks.ground ?? 0 : -1, full = all.length >= MOST.solid;
      return `${numbered(all.map(nameOf)).map((n, i) => item('ground', i, n, i === at, () => shapeBody(all[i], false, s.point), 'again', full)).join('')}
        ${full ? '' : s.adding === 'ground' ? shapes('ground') : add('adding', 'ground', 'Add a shape')}
        ${flag(s, 'cover')}${all.length > 1 || all.some((o) => isDrawn(o) && o.wide) ? '<p>Leave a gap of a tile or more where the squad should get in.</p>' : ''}`;
    },
  },
  mask: {
    sum: ({ d }) => { if (d.floor) return 'Walked into'; const all = masksIn(d), over = all.filter((m) => m.as === 'over').length; return `${all.length ? [over && `${over} in front`, all.length > over && `${all.length - over} behind`].filter(Boolean).join(', ') : ''}` || (d.fades === false ? 'Never see-through' : 'See-through'); },
    body: (s) => {
      if (s.sketch && (s.on === 'mask' || s.on === 'floor')) return sketching(s.sketch);
      const floors = floorsIn(s.d), on = s.on === 'floor' ? s.picks.floor ?? 0 : -1, some = floors.length >= MOST.floor;
      const all = masksIn(s.d), at = s.on === 'mask' ? s.picks.mask ?? 0 : -1, full = all.length >= MOST.mask;
      return `${flag(s, 'fades')}${sw('enter', '', 'The squad can walk into it', !!floors.length)}
        ${floors.length ? `${numbered(floors.map(() => 'Floor')).map((n, i) => item('floor', i, n, i === on, () => shapeBody(floors[i], false, s.point), 'again', some)).join('')}${some ? '' : s.adding === 'floor' ? shapes('floor') : add('adding', 'floor', 'Add more floor')}<p>The floor is the ground inside, out to the edge of the doorway. Drag Marcus through the picture to try it.</p>${shutIn(floors, shapesIn(s.d)) ? '<p class="bad">Nobody gets in yet: what blocks fills all of it. Open a way in under “Blocking”, for example with an “Open room” or a few walls.</p>' : ''}` : ''}
        ${numbered(all.map((m) => (m.as === 'over' ? 'In front' : 'Behind'))).map((n, i) => item('mask', i, n, i === at, () => `<div class="seg" role="group" aria-label="Where it is">${[['over', 'In front'], ['under', 'Behind']].map(([v, n]) => `<button data-do="as" data-v="${v}" aria-pressed="${v === all[i].as}">${n}</button>`).join('')}</div><p>What is drawn inside it is ${floors.length ? '' : 'always '}${all[i].as === 'over' ? 'in front of' : 'behind'} ${floors.length ? 'whoever is on the floor' : 'the squad'}.</p>${shapeBody(all[i].shape, true, s.point)}`, 'again', full)).join('')}
        ${full ? '' : s.adding === 'mask' ? shapes('mask') : add('adding', 'mask', floors.length ? 'Mark what is behind them' : 'Add a shape')}
        <p>${floors.length ? 'Whoever is on the floor is behind the whole picture, except what you mark. Mark what is seen through the opening: the floor and the far wall. Leave the doorway open in Blocking too.' : all.length ? 'A shape counts wherever the squad stands. For a cave, a hut or a gate, turn on “The squad can walk into it”.' : 'For a cave, a hut, a porch or a gate, turn on “The squad can walk into it”.'}</p>`;
    },
  },
  gives: {
    sum: ({ d }) => { const n = lightsIn(d).length; return [...(n ? [n > 1 ? `${n} lights` : 'Light'] : []), ...new Set(effectsIn(d).map((e) => EFFECT_NAMES[e.kind])), ...(d.sound ? ['Sound'] : [])].join(', ') || 'None'; },
    body: (s) => {
      const lights = lightsIn(s.d), all = effectsIn(s.d), { sound } = s.d, on = (p: Part, i: number) => s.on === p && (s.picks[p] ?? 0) === i;
      const light = (l: Glow) => `<div class="dots" role="group" aria-label="Colour">${(Object.keys(LAMP_COLOURS) as LampColour[]).map((c) => `<button data-do="colour" data-v="${c}" aria-pressed="${c === l.colour}" aria-label="${COLOUR_NAMES[c]}" title="${COLOUR_NAMES[c]}" style="--dot:#${LAMP_COLOURS[c].air.toString(16).padStart(6, '0')}"></button>`).join('')}</div>
        ${slider('reach', 'Reach', l.reach, GLOW_RANGES.reach, 'px', 4)}${slider('bright', 'Strength', l.bright, GLOW_RANGES.bright, 'share')}
        ${sw('light', 'steady', 'Flickers', !l.steady)}${sw('light', 'always', 'Lit by day too', l.always)}`;
      return `${numbered(lights.map(() => 'Light')).map((n, i) => item('lights', i, n, on('lights', i), () => light(lights[i]), 'group-copy', lights.length >= MOST.lights)).join('')}
        ${numbered(all.map((e) => EFFECT_NAMES[e.kind])).map((n, i) => item('effects', i, n, on('effects', i), () => `${slider('amount', 'Amount', all[i].amount, AMOUNT, 'share', 10)}${all[i].kind === 'flies' ? '<p>They come out when it is dark.</p>' : ''}`, 'group-copy', all.length >= MOST.effects)).join('')}
        ${sound ? `<div class="item"><div class="bar"><b class="itemname">Sound</b>${small('mute', 'Remove', 'bin')}</div><div><select id="art-loop" data-f="loop" aria-label="Sound">${(Object.keys(LOOP_NAMES) as Loop[]).filter((l) => LOOPS.includes(l)).map((l) => `<option value="${l}"${l === sound.loop ? ' selected' : ''}>${LOOP_NAMES[l]}</option>`).join('')}</select>${slider('far', 'Heard from', sound.reach, VOICE_RANGES.reach, 'tiles', 1)}${slider('loud', 'Loudness', sound.loud, VOICE_RANGES.loud, 'share')}<button class="wide" data-do="listen" aria-pressed="${s.hears === sound.loop}">${s.hears === sound.loop ? 'Stop' : 'Listen'}</button></div></div>` : ''}
        ${lights.length < MOST.lights || all.length < MOST.effects || !sound ? '<button class="wide" data-do="menu" data-v="gives" aria-haspopup="menu">+ Add…</button>' : ''}`;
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
  if (d.back) return `<div class="field artnext"><span>Seen from behind</span></div><p>This shows “${esc(d.back)}” from behind. The tools offer the two as one, and R turns it to the next side.</p><button class="wide" data-do="alone">Make it an asset of its own</button>`;
  if (!all || all.length < 2) return '';
  const [head] = all;
  return `<div class="field artnext"><span>Looks</span><b>${all.length}</b></div><p>${d.of ? `This is another look of “${esc(head.name)}”. The tools offer them as one, and each one placed gets a look of its own.` : 'The tools offer them as one, and each one placed gets a look of its own.'}</p>${d.of ? '<button class="wide" data-do="alone">Make it an asset of its own</button>' : ''}`;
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
export const sections = (s: Shown) => (Object.keys(SECTION_NAMES) as Section[]).map((p) => {
  const on = s.open.has(p);
  return `<section class="artpart${on && s.on && p === sectionOf(s.on) ? ' on' : ''}" data-part="${p}"><button class="arthead" data-do="part" data-v="${p}" aria-expanded="${on}"><span>${SECTION_NAMES[p]}</span><i>${esc(SECTIONS[p].sum(s))}</i></button>${on ? `<div>${SECTIONS[p].body(s)}</div>` : ''}</section>`;
}).join('');
/** What to do in the picture now, for the line above it. The parts are hint.ts'. */
export function artHint(on: Part | undefined, n: number, picked: Solid | undefined, sketch: Drawn | undefined, plain: boolean): string {
  const fine = `${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌥' : 'Alt'} finer steps`;
  if (sketch) return `Click point by point|Enter ends it|Esc gives up`;
  if (on === 'basics' || on === 'stand') return plain ? 'Drag the cross to where it stands on the ground' : 'Drag the picture until its foot is on the cross';
  if (on === 'ground' || on === 'mask' || on === 'floor') return !n ? 'Add a shape on the right' : picked ? `Drag the ${isDrawn(picked) ? 'points' : 'corners'}, or all of it|⇧ drag copies|${fine}` : 'Click a shape to change it';
  if (on === 'lights' || on === 'effects') return n ? 'Drag the ring to where it comes from|⇧ drag copies' : 'Add something on the right';
  return '';
}

/** Settings that were copied, and which parts of them to take. */
export const pasting = (from: Card, has: readonly PartOf[], on: ReadonlySet<PartOf>) => `<div class="artpaste"><p>Settings of “${esc(from.name)}”</p>${has.map((p) => sw('take', p, PARTS[p].name, on.has(p))).join('')}<div class="row"><button class="wide" data-do="paste"${on.size ? '' : ' disabled'}>Use them here</button><button class="wide" data-do="uncopy">Forget them</button></div></div>`;

/** Many at once. `same`: what they have in common; undefined where they differ. */
export function many(n: number, same: (k: Flag | 'water') => boolean | undefined, group: Group | undefined, words: string): string {
  return `<h2>${n ? `${n} chosen` : 'Tick some on the left'}</h2>${n ? `${groups(group, group ? '' : 'Different kinds')}
    ${field('words', 'Add words', words, 'placeholder="To find them by"')}
    ${(Object.keys(FLAGS) as Flag[]).map((k) => sw('flag', k, FLAGS[k], same(k))).join('')}${sw('water', '', 'Floats on water', same('water'))}` : '<p>What you set here is then set on all of them.</p>'}`;
}
