import type { Vec } from '../movement';
import { hit } from '../world/blocks';
import { surfaceZ, trunksNear, type IsoGrid, type Trunk } from '../world/iso';
import { exposedWater } from '../world/waterSurface';
import { TILE } from '../world/constants';
import { ICE, SHOT, type Shot } from './shots';

type Terrain = { grid: IsoGrid; trunks: readonly Trunk[] };
export const chestZ = (terrain: Terrain, p: Vec) => surfaceZ(terrain.grid, p.x, p.y) + 9;

/** Launch at the shooter's centre so even a point-blank wall is tested.
 * A reflection keeps its actual impact altitude. Unassisted shots fly level. */
export function elevate(terrain: Terrain, shot: Shot, target?: Vec) {
  const z = shot.flight?.z ?? chestZ(terrain, shot.pos);
  const distance = target && Math.hypot(target.x - shot.pos.x, target.y - shot.pos.y);
  const vz = target && distance ? (chestZ(terrain, target) - z) * Math.hypot(shot.vel.x, shot.vel.y) / distance : 0;
  shot.flight = { z, vz };
  return shot;
}

function blocked({ grid, trunks }: Terrain, x: number, y: number, z: number) {
  if (x < 0 || y < 0 || x >= grid.w * TILE || y >= grid.h * TILE || surfaceZ(grid, x, y) >= z) return true;
  if (grid.tiles[Math.floor(y / TILE) * grid.w + Math.floor(x / TILE)]?.gate) return true;
  return trunksNear(trunks, { x, y }).some(t => z >= t.z && z < t.z + (t.height ?? 32) && hit(t, x, y));
}

/** Test the segment from the actual emitter, including elevated drones and ice bursts. */
export function clearRay(terrain: Terrain, a: Vec, z: number, b: Vec) {
  const dz = chestZ(terrain, b) - z;
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, dz)));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (blocked(terrain, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, z + dz * t)) return false;
  }
  return true;
}

/** Sweep in <=1 world pixel increments, resolving terrain before actors.
 * Leave a blocked round at the last clear point for a burst or ricochet. */
export function advanceShot(terrain: Terrain, shot: Shot, dt: number, targets: Vec[], onWater?: (pos:Vec,z:number)=>void) {
  const { pos, vel, flight } = shot;
  if (!flight) throw new Error('Missing shot altitude');
  const n = Math.max(1, Math.ceil(Math.hypot(vel.x, vel.y, flight.vz) * dt));
  for (let i = 0; i < n; i++) {
    const x = pos.x + vel.x * dt / n, y = pos.y + vel.y * dt / n, z = flight.z + flight.vz * dt / n;
    if (blocked(terrain, x, y, z)) {
      if (shot.ice && onWater && flight.vz<0) {
        const h=exposedWater(terrain.grid,x,y);
        if(h!==undefined && flight.z>h && z<=h) {
          const t=(flight.z-h)/(flight.z-z);
          const contact={x:pos.x+(x-pos.x)*t,y:pos.y+(y-pos.y)*t};
          if(exposedWater(terrain.grid,contact.x,contact.y)===h) onWater(contact,h);
        }
      }
      if (shot.ice !== 'ball' || (shot.bounces ?? 0) >= ICE.bounces) return 'wall';
      const bx = blocked(terrain, x, pos.y, z), by = blocked(terrain, pos.x, y, z);
      vel.x *= bx || !by ? -ICE.keep : ICE.keep;
      vel.y *= by || !bx ? -ICE.keep : ICE.keep;
      flight.vz = 0;
      shot.bounces = (shot.bounces ?? 0) + 1;
      return 'bounce';
    }
    pos.x = x;
    pos.y = y;
    flight.z = z;
    const hit = targets.findIndex(p => Math.hypot(p.x - x, p.y - y) <= SHOT.radius &&
      Math.abs(chestZ(terrain, p) - z) <= 8 && clearRay(terrain, pos, z, p));
    if (hit >= 0) return hit;
  }
  return 'flying';
}
