// Settings taken from one asset to others, and one change made to many. What belongs together goes together, and what can't be
// on the other asset is put right, so the result is always a description that holds. No screen.

import { LIMITS, type Card } from './card';
import { readStood, shapesOf } from './extras';
import { PICTURE, shifted } from '../editor/shapeTool';

/** What can be taken along, a part at a time. */
export const PARTS = {
  kind: { name: 'Kind and behaviour', has: () => true },
  blocks: { name: 'Blocking', has: (c: Card) => c.blocks[0] > 0 },
  mask: { name: 'In front and behind', has: (c: Card) => !!c.mask || !!c.floor },
  lights: { name: 'Light', has: (c: Card) => !!c.lights },
  effects: { name: 'Effects', has: (c: Card) => !!c.effects },
  sound: { name: 'Sound', has: (c: Card) => !!c.sound },
  action: { name: 'Actions', has: (c: Card) => !!c.action },
  grows: { name: 'Nature brush', has: (c: Card) => !!c.grows },
  air: { name: 'Shadow and wind', has: (c: Card) => !!c.shadow || !!c.bend },
} as const satisfies Record<string, { name: string; has: (c: Card) => boolean }>;
export type PartOf = keyof typeof PARTS;
export const partsOf = (c: Card) => (Object.keys(PARTS) as PartOf[]).filter((p) => PARTS[p].has(c));

type Change = Partial<Record<keyof Card, unknown>>;
type Flag = 'cover' | 'lies' | 'sways' | 'mirror' | 'fades';

/** What blocks, kept for when it stands again. Of new art it can be wrong still: then there is nothing to keep. */
function standing({ blocks, solid, floor, cover }: Partial<Card>) {
  let ok = true;
  const stood = readStood({ blocks, solid, floor, cover }, () => (ok = false));
  return ok ? stood : undefined;
}
/** What lay flat stands again, with all that blocked before. */
export const upright = (c: Partial<Card>): Partial<Card> => (c.lies && c.stood ? { solid: undefined, floor: undefined, cover: false, ...structuredClone(c.stood), lies: false, stood: undefined } : {});

/** Turns something on or off, with what has to follow. Two of these can rule each other out: the one that was asked for wins. */
export function turn(k: Flag, on: boolean, c: Partial<Card>): Change {
  if (k === 'lies') return on ? { lies: true, stood: c.lies ? c.stood : standing(c), blocks: [0, 0], solid: undefined, floor: undefined, cover: false } : { lies: false, ...upright(c) };
  if (k === 'cover' && on) { const up = upright(c), now = { ...c, ...up } as Card; return { ...up, cover: true, lies: false, ...(now.blocks && shapesOf(now).length ? {} : { blocks: [0.6, 0.6] }) }; }
  return { [k]: on };
}

/** The same spot on another picture: as far from its foot, or as near to that as the picture goes. */
const moved = (at: readonly [number, number], from: Card, to: Pick<Card, 'foot' | 'frame'>) => [0, 1].map((i) => Math.max(0, Math.min(to.frame[i] - 1, at[i] - from.foot[i] + to.foot[i]))) as [number, number];

/** The change that gives `to` these parts of `from`. */
export function carry(from: Card, parts: readonly PartOf[], to: Pick<Card, 'foot' | 'frame'> & Partial<Card>): Change {
  const out: Change = {}, does = (p: PartOf) => parts.includes(p);
  if (does('kind')) Object.assign(out, { group: from.group, lies: from.lies, sways: from.sways && (to.frames ?? 1) === 1, mirror: from.mirror, fades: from.fades, on: from.on });
  if (does('blocks')) Object.assign(out, { blocks: [...from.blocks], solid: structuredClone(from.solid), cover: from.cover });
  if (does('mask')) { out.floor = structuredClone(from.floor); const by = [0, 1].map((i) => to.foot[i] - from.foot[i]) as [number, number]; out.mask = from.mask?.map((m) => ({ ...m, shape: shifted(m.shape, by, undefined, PICTURE) })); }
  if (does('effects')) out.effects = from.effects?.map((g) => ({ ...g, at: moved(g.at, from, to) }));
  if (does('sound')) out.sound = from.sound && { ...from.sound };
  if (does('action')) out.action = from.action && { ...from.action, then: from.action.then === to.id ? undefined : from.action.then };
  if (does('grows')) out.grows = from.grows && { ...from.grows, on: [...from.grows.on] };
  if (does('air')) Object.assign(out, { shadow: from.shadow && { ...from.shadow }, bend: from.bend });
  if (does('lights')) out.lights = from.lights?.map((g) => ({ ...g, at: moved(g.at, from, to) }));
  const lies = 'lies' in out ? out.lies : to.lies, blocks = (out.blocks ?? to.blocks) as Card['blocks'] | undefined;
  if (lies && (blocks?.[0] || out.floor)) { if (does('blocks') || out.floor) out.lies = false; else Object.assign(out, turn('lies', true, { ...to, ...out, lies: to.lies } as Partial<Card>)); }
  return out.lies === false ? { ...upright(to), ...out } : out;
}

/** One change for many assets, as it is for each of them. `words`: added to those it has. */
export function forEach(change: Change, c: Partial<Card>): Change {
  const out: Change = {};
  for (const [k, v] of Object.entries(change)) {
    if (k === 'words') out.words = [...new Set([...(Array.isArray(c.words) ? c.words : []), ...(v as string[])])].slice(0, LIMITS.words);
    else if (k === 'cover' || k === 'lies' || k === 'sways' || k === 'mirror' || k === 'fades') { if (!(k === 'sways' && v && (c.frames ?? 1) > 1)) Object.assign(out, turn(k, v as boolean, { ...c, ...out } as Partial<Card>)); }
    else out[k as keyof Card] = v;
  }
  return out;
}
