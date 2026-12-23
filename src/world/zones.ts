// Zones (world blueprint §9): invisible rectangles on the map's Zones layer that do something when you walk in.
// shortcut: rectangles only, checked against the active character's feet; the full zone system (polygons, enter/exit
// events, every player) comes with the zones that need it.
import type { Vec } from '../movement';
import type { Remembered } from './painterly/actions';
import { ZONE_TYPES, type ZoneType } from './constants';

/** `props`: the zone's Tiled custom properties (a Trigger's `cutscene`, `once`, and object references by name). */
export type Zone = { kind: ZoneType; id: number; x: number; y: number; w: number; h: number; props: Record<string, unknown> };
type TiledObject = { id: number; type?: string; x?: number; y?: number; width?: number; height?: number; properties?: { name: string; value: unknown }[] };

/** The known zones on a Zones layer; anything else is skipped (maps.test.ts reports it). */
export function readZones(objects: TiledObject[]): Zone[] {
  return objects.flatMap((o) =>
    ZONE_TYPES.includes(o.type as ZoneType) ? [{ kind: o.type as ZoneType, id: o.id, x: o.x ?? 0, y: o.y ?? 0, w: o.width ?? 0, h: o.height ?? 0, props: Object.fromEntries((o.properties ?? []).map((p) => [p.name, p.value])) }] : [],
  );
}

export const inside = (z: Zone, p: Vec) => p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h;

/** What a checkpoint remembers for this level run (game flow blueprint §4). */
export type Checkpoint = { id: number; x: number; y: number; active: number; hp: number[]; time: number; reached: number[]; taken: number[]; solved?: number[]; beaten?: number[]; secrets?: number[]; acts?: Remembered[] }; // taken: pickups, which stay gone; solved: puzzles, which stay solved; beaten: groups, which don't come again; secrets: what Secrets.done holds; acts: what was broken, opened, moved or picked up

/** Health to come back with at a checkpoint: as it was there, but anyone down then gets up at half. */
export const reviveHp = (hp: number[], max: number[]) => hp.map((h, i) => (h > 0 ? h : Math.ceil(max[i] / 2)));
