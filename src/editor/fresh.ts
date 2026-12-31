// "Bring this level up to date": what is new but doesn't come to a level by itself, because it would change what somebody built. Each is a
// switch that goes by what is in the level, so nothing about it is saved. A new feature of this kind gets its place in FRESH. No screen.

import { asType, typeOf, type DogPlan } from '../world/enemies';
import { footprint, isDog, type Level, type Thing } from '../world/levelFile';
import { unrounded } from '../world/soft';
import type { Track } from '../world/levelSound';
import { TILE } from '../world/constants';
import { hasSnow } from '../world/snow';
import { boxOf } from './areas';
import { USUAL } from './limitTool';
import type { Options } from './panel';
import { MUSIC } from './soundPanel';
import { heading, toggle } from './widgets';

export type FreshId = 'dogs' | 'music' | 'showers' | 'day' | 'edge' | 'hills';
export interface Fresh {
  id: FreshId;
  name: string;
  about: (l: Level) => string;
  /** Only in the Twilight look: the older looks had it from the start, or can't show it. */
  twilight?: true;
  has: (l: Level) => boolean;
  add: (l: Level) => void;
  /** Takes back what `add` did. */
  drop: (l: Level) => void;
}

/** The music that suits a level by its snow and the hour it starts at. */
export const songFor = ({ grid, weather, light: { time } }: Level): Track => (hasSnow(grid) || (weather.snow && !weather.line) ? 'snow' : time >= 21.5 || time < 5 ? 'night' : time >= 7 && time < 18 ? 'valley' : 'woods');

/** The tiles that were made soft here, so that taking it back leaves the hills somebody drew. */
const rounded = new WeakMap<Level['grid'], number[]>();
/** Whether something big stands on a tile. It is only looked up once somebody asks. */
const under = (l: Level) => { let on: Set<number> | undefined; return (k: number) => (on ??= new Set(l.things.flatMap((t) => { const all = footprint(t); return all.length > 1 ? all.map(([x, y]) => y * l.grid.w + x) : []; }))).has(k); };
/** Every dog, also those in buildings. */
const dogsIn = (l: Level): Thing[] => l.things.flatMap((t) => (isDog(t.kind) ? [t] : t.inside ? dogsIn(t.inside) : []));
const kindFor = (d?: DogPlan) => (d?.walk ? 'patrol' : 'guard');

/** In the order they are shown, the newest first. */
export const FRESH: readonly Fresh[] = [
  {
    id: 'hills', name: 'Rounder hills', about: () => 'Edges that are one step high turn into hillsides, and the squad can walk up them. Higher cliffs, stairs, water and land under buildings stay.', twilight: true,
    has: (l) => !unrounded(l.grid, under(l), true).length,
    add: (l) => { const on = unrounded(l.grid, under(l)); for (const k of on) l.grid.tiles[k].soft = true; rounded.set(l.grid, on); },
    drop: (l) => { for (const k of rounded.get(l.grid) ?? l.grid.tiles.keys()) delete l.grid.tiles[k].soft; },
  },
  {
    id: 'dogs', name: 'Dogs to sneak past', about: () => 'Dogs look one way, and get suspicious before they attack. Those that walk become patrols, the others guards. Click one to turn it or to choose another kind.',
    has: (l) => dogsIn(l).every((t) => t.dog?.cone), // a dog that was made to see further or shorter by hand still does
    add: (l) => { for (const t of dogsIn(l)) if (!t.dog?.cone) t.dog = { ...asType(t.dog ?? {}, kindFor(t.dog)), ...(t.dog?.sees ? { sees: t.dog.sees } : {}) }; },
    drop: (l) => { for (const t of dogsIn(l)) { const { sees, walk, round, look } = t.dog ?? {}, kind = kindFor(t.dog), usual = asType({}, kind).sees; if (look === undefined && typeOf({ ...t.dog, sees: usual }) === kind) t.dog = { ...(sees !== usual ? { sees } : {}), walk, round }; } },
  },
  {
    id: 'edge', name: 'A line at the edge', about: () => `The squad stops before the end of the level, and someone says “${USUAL}” Write your own words in Story, No-go areas.`,
    has: (l) => !!l.limits?.some((a) => a.stay),
    add: (l) => { const { w, h } = l.grid; l.limits = [...(l.limits ?? []), { at: boxOf({ x: 0, y: 0 }, { x: w * TILE - 1, y: h * TILE - 1 }), says: USUAL, stay: true }]; },
    drop: (l) => { const left = l.limits?.filter((a) => !a.stay); if (left?.length) l.limits = left; else delete l.limits; },
  },
  {
    id: 'music', name: 'Music that follows the action', about: (l) => `“${MUSIC[l.sound.music === 'none' ? songFor(l) : l.sound.music][0]}” suits this level. Drums and strings come in when dogs are near. There is more music under Sound.`,
    has: (l) => l.sound.music !== 'none', add: (l) => { l.sound.music = songFor(l); }, drop: (l) => { l.sound.music = 'none'; },
  },
  {
    id: 'day', name: 'Day turns to night', about: (l) => `Time passes in the game. A whole day takes ${l.light.day} minutes, and starts at the hour the level has now.`, twilight: true,
    has: (l) => l.light.moves, add: (l) => { l.light.moves = true; }, drop: (l) => { l.light.moves = false; },
  },
  {
    id: 'showers', name: 'Showers that come and go', about: () => 'Rain now and then, with puddles and rings in the water. It dries up in between.', twilight: true,
    has: (l) => l.weather.rain !== 'clear', add: (l) => { l.weather.rain = 'natural'; }, drop: (l) => { l.weather.rain = 'clear'; },
  },
];

/** What this level could have and doesn't. */
export const missing = (l: Level): Fresh[] => FRESH.filter((f) => (!f.twilight || l.look === 'painterly') && !f.has(l));
/** What the page lists: what was missing when it was opened, also once it is switched on. */
const listed = (l: Level, ids?: ReadonlySet<FreshId>) => { const now = missing(l); return FRESH.filter((f) => ids?.has(f.id) || now.includes(f)); };

const KEY = 'crazy-squad/editor-fresh';
/** What each level was offered already, on this computer: it is not offered again, whether it was taken or not. By what the level is called in the folders. */
export class Offered {
  private readonly all: Record<string, readonly string[]> = {};
  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) { try { const d = JSON.parse(storage.getItem(KEY) ?? '{}'); if (d && typeof d === 'object') for (const [id, on] of Object.entries(d)) if (Array.isArray(on)) this.all[id] = on; } catch { /* all of it is offered once more */ } }
  /** What there is still to offer. */
  left(id: string, lacks: readonly Fresh[]) { const had = this.all[id]; return lacks.filter((f) => !had?.includes(f.id)); }
  /** The level was offered all there is now. */
  done(id: string) { this.put(id, FRESH.map((f) => f.id)); }
  /** A copy was offered what the level it is from was. */
  copied(from: string, to: string) { const had = this.all[from]; if (had) this.put(to, had); }
  private put(id: string, what: readonly string[]) { this.all[id] = what; try { this.storage.setItem(KEY, JSON.stringify(this.all)); } catch { /* it is offered again next time */ } }
}

/** The way to the page, in Level settings, as long as there is something to offer. */
export const freshDoor = (left: number) => (left ? `<section><button class="wide lv" data-act="settings" data-v="fresh">Bring this level up to date<i>${left} to try</i></button></section>` : '');

/** Whether the level has what is new, for Checks. `lacks`: what it doesn't have. `left`: how much of that nobody has answered yet. */
export function freshState(l: Level, lacks: readonly Fresh[], left: number): string {
  const look = l.look === 'painterly' ? '' : ' that its older look can have', names = lacks.map((f) => f.name).join(', ');
  return `<section><h3>What is new</h3><p>${left ? `This level doesn't have the newest yet: ${names}.` : names ? `Nothing new is waiting for this level. Switched off here: ${names}.` : `This level is up to date. It has everything new${look}.`}</p>${names && `<button class="wide" data-act="settings" data-v="fresh">${left ? 'Update this level' : 'Change'}</button>`}</section>`;
}

export function freshPanel(o: Options, l: Level): string {
  const list = listed(l, o.fresh?.ids), left = missing(l).length;
  return `${heading('Bring it up to date')}<section><p>${list.length ? 'These are new, but only come to a level when you want them. Switch one on to see or hear it here. Switch it off, or press Undo, and the level is as before. Press Done when it is as you like it.' : 'This level has everything that is new.'}</p>${left > 1 ? '<button class="wide" data-act="fresh-all">Switch on all of them</button>' : ''}</section>
    ${list.map((f) => `<section>${toggle(`fresh-${f.id}`, f.name, f.has(l))}<p>${f.about(l)}</p></section>`).join('')}
    ${l.look === 'painterly' ? '' : '<section><h3>This level has an older look</h3><p>Most of what is new is only in the Twilight look. Look, in Level settings, makes a copy of the level in it, and leaves this one as it is.</p></section>'}
    <section><button class="wide" data-act="fresh-done">Done</button></section>`;
}

/** A click on the page. `what` without `fresh-`. */
export function freshAct(l: Level, what: string) {
  if (what === 'all') return missing(l).forEach((f) => f.add(l));
  const f = FRESH.find((k) => k.id === what);
  if (f) f.has(l) ? f.drop(l) : f.add(l);
}
