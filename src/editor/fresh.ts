// "Bring this level up to date": what is new but doesn't come to a level by itself, because it would change what somebody built. Each is a
// switch that goes by what is in the level, so nothing about it is saved. A new feature of this kind gets its place in FRESH. No screen.

import type { Level } from '../world/levelFile';
import type { Track } from '../world/levelSound';
import { TILE } from '../world/constants';
import { hasSnow } from '../world/snow';
import { boxOf } from './areas';
import { USUAL } from './limitTool';
import type { Options } from './panel';
import { MUSIC } from './soundPanel';
import { heading, toggle } from './widgets';

export type FreshId = 'music' | 'showers' | 'day' | 'edge';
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
export const songFor = ({ grid, light: { time } }: Level): Track => (hasSnow(grid) ? 'snow' : time >= 21.5 || time < 5 ? 'night' : time >= 7 && time < 18 ? 'valley' : 'woods');

/** In the order they are shown, the newest first. */
export const FRESH: readonly Fresh[] = [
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

/** The way to the page, in Level settings. */
export function freshDoor(l: Level): string { const n = missing(l).length; return `<section><button class="wide lv" data-act="settings" data-v="fresh">Bring this level up to date<i>${n ? `${n} to try` : 'Done'}</i></button></section>`; }

export function freshPanel(o: Options, l: Level): string {
  const list = listed(l, o.fresh?.ids), left = missing(l).length;
  return `${heading('Bring it up to date')}<section><button class="wide" data-act="settings" data-v="sky">Back to Level settings</button>
      <p>${list.length ? 'These are new, but only come to a level when you want them. Switch one on to see or hear it here. Switch it off, or press Undo, and the level is as before.' : 'This level has everything that is new.'}</p></section>
    ${list.map((f) => `<section>${toggle(`fresh-${f.id}`, f.name, f.has(l))}<p>${f.about(l)}</p></section>`).join('')}
    ${left > 1 ? '<section><button class="wide" data-act="fresh-all">Switch on all of them</button></section>' : ''}
    ${l.look === 'painterly' ? '' : '<section><h3>This level has an older look</h3><p>Most of what is new is only in the Twilight look. Look, in Level settings, makes a copy of the level in it, and leaves this one as it is.</p></section>'}`;
}

/** A click on the page. `what` without `fresh-`. */
export function freshAct(l: Level, what: string) {
  if (what === 'all') return missing(l).forEach((f) => f.add(l));
  const f = FRESH.find((k) => k.id === what);
  if (f) f.has(l) ? f.drop(l) : f.add(l);
}
