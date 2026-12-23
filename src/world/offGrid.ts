// What can stand anywhere in a level from the editor, and where it stands. Every thing belongs to a tile. One that is free
// of the grid also says how far it is from the middle of it, in world px, so together the tiles hold every spot there is.
// Stairs, bridges, gates, walls, markers, enemies and furniture keep to whole tiles. No Phaser.

import type { Vec } from '../movement';
import { TILE } from './constants';
import type { Thing } from './levelFile';
import { isSound } from './levelSound';
import { isLight } from './lighting';
import { isAir } from './painterly/air';
import { isFlora } from './painterly/pack';
import { isPickupKind } from './pickups';
import { isPuzzle } from './story';
import { plantArt, standsAt, type ValleyArt } from './valleyNature';

const isPlant = (k: string): k is ValleyArt => (plantArt as readonly string[]).includes(k);

/** A whole px from the middle of a tile that is still on it. */
export const onTile = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(-TILE / 2, Math.min(TILE / 2 - 1, Math.round(n))) || 0 : 0);

/** Keeps its place in `dx` and `dy`. The older plants keep theirs with their look (plants.ts). */
export const hasOffset = (k: string) => isFlora(k) || isAir(k) || isLight(k) || isSound(k) || isPickupKind(k) || isPuzzle(k) || k === 'sunbeam' || k === 'cabin' || k === 'chest';
/** What can stand off the grid. */
export const isLoose = (k: string) => isPlant(k) || hasOffset(k);
/** Several of these fit on one tile. The rest is known by its tile in the game, or fills it. */
export const sharesTile = (k: string) => isPlant(k) || isFlora(k) || isAir(k) || isLight(k) || isSound(k) || k === 'sunbeam';

type Placed = Pick<Thing, 'kind' | 'x' | 'y' | 'dx' | 'dy' | 'plant'>;
/** How far it stands from its place on the grid, in world px. */
export const offOf = (t: Placed): Vec => (isPlant(t.kind) ? standsAt(t.kind, t.plant) : hasOffset(t.kind) ? { x: onTile(t.dx), y: onTile(t.dy) } : { x: 0, y: 0 });
/** Its tile with that in it, for what the game keeps in tiles: a lamp 4 px off stands on tile 7.25. */
export const cornerOf = (t: Placed): Vec => { const o = offOf(t); return { x: t.x + o.x / TILE, y: t.y + o.y / TILE }; };
/** Where it stands, in world px. A cabin is held by the tile at its north corner. */
export const spotOf = (t: Placed): Vec => { const o = offOf(t); return { x: (t.x + 0.5) * TILE + o.x, y: (t.y + 0.5) * TILE + o.y }; };
