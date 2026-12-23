import type * as Phaser from 'phaser';
import { tileAt, STEP, type IsoGrid } from './iso';
import { TILE } from './constants';
import { riverFrame } from './river';
import { bareCorners, isBare } from './twilight';
import { DEFAULT_WILD, FURTHEST, readPlant, WILD_KINDS, type PlantLook, type Wild } from './plants';
import { TREE_TYPES, type TreeName, type TreeType } from '../nature/treeTypes';

export const valleyArt = ['spruce', 'birch', 'granite', 'heather', 'fern'] as const;
/** Plants, rocks and wood that only the twilight look offers (twilight.ts). */
export const twilightArt = ['oak', 'pine', 'sapling', 'young-birch', 'shrub', 'blueberry', 'juniper', 'boulder', 'stones', 'stump', 'log', 'snag'] as const;
export type ValleyArt = typeof valleyArt[number] | typeof twilightArt[number];
export const plantArt: readonly ValleyArt[] = [...valleyArt, ...twilightArt];
export const isTwilightOnly = (kind: string) => (twilightArt as readonly string[]).includes(kind);
/** What a wild plant is drawn as. The twilight look has smaller ones for plants that grow by themselves. */
export const wildArt = (kind: ValleyArt, twilight: boolean): ValleyArt => !twilight ? kind : kind === 'heather' ? 'blueberry' : kind === 'granite' ? 'stones' : kind;
/** The game's texture for a plant. The start of the name says whether it has roots and sways, which others look at. */
export const plantKey = (kind: ValleyArt, twilight: boolean) => (['granite','fern','boulder','stones','stump','log','snag'].includes(kind) ? 'nature:' : 'rooted:')+kind+(twilight || isTwilightOnly(kind) ? '~twilight' : '');

/** The valley plant that stands in for a top-down tree type. */
export function treeArt(name: TreeName): ValleyArt {
  const type: TreeType = TREE_TYPES[name];
  return type.block ? (name === 'slender-tree' || name === 'young-oak' ? 'birch' : 'spruce')
    : name === 'flowering-bush' ? 'heather' : 'fern';
}

const TUFTS='meadow-tufts';

/** Paints the 8 tuft frames, 64x32 each, side by side. */
export function paintTufts(ctx: CanvasRenderingContext2D) {
  let seed=19473;
  const random=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
  for(let f=0;f<8;f++) for(let n=0;n<34;n++) {
    const x=f*64+Math.floor(8+24*(random()+random()));
    const y=Math.floor(12+7*(random()+random()));
    const height=2+Math.floor(random()*6);
    ctx.fillStyle='#294119';
    ctx.fillRect(x-2,y,5,1);
    ctx.fillRect(x,y-height,1,height);
    ctx.fillStyle=random()<.5?'#a7b840':'#6f932f';
    ctx.fillRect(x-1,y-height,1,height-1);
    ctx.fillRect(x+1,y-3,1,2);
    ctx.fillRect(x+2,y-4,1,1);
    if(f<4 && n%3===0) {
      ctx.fillStyle=f===0?'#d2a6f7':'#fff4cf';
      ctx.fillRect(x-2,y-height-1,4,2);
      ctx.fillRect(x-1,y-height-2,2,3);
      ctx.fillStyle='#e7ad33';
      ctx.fillRect(x-1,y-height-1,1,1);
    }
  }
}

/** The tuft frame on a tile, if one grows there. */
export function tuftAt(grid: IsoGrid, i: number, j: number, {meadow,seed}: Readonly<Wild> = DEFAULT_WILD, twilight = false) {
  const t=tileAt(grid,i,j)!;
  if(t.gate || t.ground!=='grass' || t.ramp || (t.snow??0)>1) return; // deeper snow buries it
  if(twilight && isBare(grid,i,j)) return;
  const border=[[0,-1],[0,1],[1,0],[-1,0]].map(([x,y])=>tileAt(grid,i+x,j+y));
  if(border.some(n=>n?.ramp || n?.ground==='bridge')) return;
  const verge=border.some(n=>n?.ground==='path'||n?.path||n?.water||n?.h!==t.h);
  const hash=Math.imul(i+1+seed*131,73856093)^Math.imul(j+1,19349663);
  if((hash>>>0)%100>=(verge?63:23)*meadow/100) return;
  return {frame:verge ? (hash>>>8)&7 : 4+((hash>>>8)&3), flip:!!(hash&64)};
}

// Fine details in native art pixels. A few grouped daisies break up the repeated turf.
export function meadowTufts(scene: Phaser.Scene, grid: IsoGrid, origin:{x:number;y:number}, wild?: Wild, twilight = false) {
  const key=twilight ? TUFTS+'~twilight' : TUFTS;
  if(!twilight && !scene.textures.exists(TUFTS)) {
    const tex=scene.textures.createCanvas(TUFTS,8*64,32)!;
    paintTufts(tex.getContext());
    for(let f=0;f<8;f++) tex.add(String(f),0,f*64,0,64,32);
    tex.refresh();
  }
  for(let j=0;j<grid.h;j++) for(let i=0;i<grid.w;i++) {
    const tuft=tuftAt(grid,i,j,wild,twilight);
    if(!tuft) continue;
    const t=tileAt(grid,i,j)!;
    const depth=t.h ? 10+((i+j)*1000+(t.h-1)*STEP+.5)*1e-6 : .1;
    scene.add.image(origin.x+(i-j)*TILE,origin.y+(i+j+1)*TILE/2-t.h*STEP,key,twilight ? tuft.frame : String(tuft.frame))
      .setScale(.5).setFlipX(tuft.flip).setDepth(depth).setState(t.h*STEP);
  }
}

/** Keys out the painted turf below the foliage, so roots sit directly on the meadow. */
export function rootOut(kind: ValleyArt, {data:a,width:w,height:h}: ImageData) {
  for (let y=Math.floor(h*.77);y<h;y++) for (let x=0;x<w;x++) {
    const i = (y*w+x)*4;
    if (kind==='heather') a[i+3] *= Math.max(0,1-(y-24)/3);
    else if (a[i+1]>a[i] && a[i+1]>a[i+2]) a[i+3]=0;
  }
}
export const ROOTED: readonly ValleyArt[] = ['spruce','birch','heather'];
const SOLID: readonly ValleyArt[] = ['spruce','birch','oak','pine','boulder','stump','snag'];
/** Nobody walks through it, and it casts a shadow. */
export const isTree = (kind: ValleyArt) => SOLID.includes(kind);

/**
 * How far a plant may stand from the middle of its tile, in world px. A trunk stops the squad, so it moves less: from one tile
 * to the next beside it there is always room to walk (way.test.ts).
 */
export const farthest = (kind: ValleyArt) => (isTree(kind) ? 4 : FURTHEST);
/** Where a plant stands, from the middle of its tile. */
export function standsAt(kind: ValleyArt, look?: Partial<PlantLook>): { x: number; y: number } {
  const { x, y } = readPlant(look), far = farthest(kind), keep = (n: number) => Math.max(-far, Math.min(far, n));
  return { x: keep(x), y: keep(y) };
}
/** A place off the middle for two numbers from 0 to 1. It leans away from water, cliffs, stairs, bridges, paths and bare ground. */
export function offTheMiddle(grid: IsoGrid, kind: ValleyArt, tx: number, ty: number, u: number, v: number, much = 1) {
  const here = tileAt(grid,tx,ty)!, far = farthest(kind)*much, [n,e,s,w] = bareCorners(grid,tx,ty);
  const level = (dx: number, dy: number) => { const t = tileAt(grid,tx+dx,ty+dy); return !!t && t.h === here.h && !t.water && !t.ramp && t.ground !== 'bridge'; };
  const lean = (n: number, to: (side: number) => boolean) => { const d = Math.round((n*2-1)*far) || 0; return !d || to(Math.sign(d)) ? d : to(-Math.sign(d)) ? -d : 0; };
  // Paths and bare ground are painted from corner to corner, so a tile can be half of it: lean to the greener side.
  const east = e+s-n-w, south = s+w-n-e;
  return { x: lean(u, side => level(side,0) && east*side <= 0), y: lean(v, side => level(0,side) && south*side <= 0) };
}

/** How a plant's picture sits on its tile: scale, and the origin within the picture. */
export const plantFit = (kind: ValleyArt, tx: number, ty: number, size = 100, twilight = false) => twilight || isTwilightOnly(kind) ? { scale: .5*size/100, originY: .96 } : ({
  scale: (!isTree(kind) && (tx+ty)%3===0 ? .375 : .5)*size/100,
  originY: kind === 'spruce' ? .87 : kind === 'birch' ? .925 : .79,
});

/** Small ferns and heather at a plant's foot. `size`: the plant's, 1 as usual. `dx`, `dy`: screen px from it; `x`, `y`: their own foot in world px. */
export function footPlants(grid: IsoGrid, kind: ValleyArt, tx: number, ty: number, size = 1, twilight = false, off = { x: 0, y: 0 }) {
  if (twilight || isTwilightOnly(kind)) return [];
  if (!isTree(kind) && kind!=='granite' && kind!=='heather') return [];
  const seed = tx*31+ty*17, wx=(tx+.5)*TILE+off.x, wy=(ty+.5)*TILE+off.y, level=tileAt(grid,tx,ty)!.h;
  return Array.from({length: isTree(kind) ? 5 : 2}, (_,i) => {
    const dx = ((seed+11*i)%23-11)*(isTree(kind)?1.35:.74)*size, dy = ((seed+5*i)%9-4)*.6*size;
    return {dx,dy,x:wx+dy+dx/2,y:wy+dy-dx/2,flowers:(seed+i)%4===0,scale:((seed+i)%2 ? .25 : .375)*Math.min(1,.4+.6*size)};
  }).filter(({x,y}) => {
    const ground=tileAt(grid,Math.floor(x/TILE),Math.floor(y/TILE));
    return ground && ground.h===level && !ground.ramp && ['grass','sand'].includes(ground.ground);
  });
}

// Low scenery follows the banks and path shoulders. In the twilight look it stands off the middle of its tiles.
export function understory(grid: IsoGrid, wild: Readonly<Wild> = DEFAULT_WILD, twilight = false) {
  const grows = WILD_KINDS.filter(k=>!wild.without.includes(k));
  const plants: { tx:number; ty:number; kind:ValleyArt; flip:boolean; look?:Partial<PlantLook> }[] = [];
  if (!grows.length) return plants;
  const near = new Set<string>(); // where each kind already stands, or stands beside
  for (let ty=0;ty<grid.h;ty++) for (let tx=0;tx<grid.w;tx++) {
    const tile = tileAt(grid,tx,ty)!;
    if (tile.gate || tile.path || (tile.ground !== 'grass' && tile.ground !== 'sand')) continue;
    const around = [[1,0],[-1,0],[0,1],[0,-1]].map(([x,y]) => tileAt(grid,tx+x,ty+y));
    if (around.some(t=>t?.ramp || t?.ground === 'bridge')) continue;
    const water = riverFrame(grid,tx,ty);
    const path = around.some(t=>t?.ground === 'path' || t?.path);
    const lip = around.some(t=>t && t.h !== tile.h);
    let h = Math.imul(tx+5+wild.seed*131,73856093)^Math.imul(ty+7,19349663);
    h = Math.imul(h^(h>>>13),1274126177)>>>0;
    if (h%100 >= (water ? 49*wild.water : lip ? 32*wild.cliffs : path ? 25*wild.paths : 9*wild.open)/100) continue;
    const wants = (water || lip) && (h&256) ? 'granite' : (h&512) ? 'fern' : 'heather';
    const kind = grows.includes(wants) ? wants : grows[(h>>>11)%grows.length];
    if (near.has(kind+tx+','+ty)) continue;
    const look = twilight ? offTheMiddle(grid,kind,tx,ty,(h>>>13&31)/31,(h>>>18&31)/31) : undefined;
    plants.push({tx,ty,kind,flip:!!(h&1024),...(look ? {look} : {})});
    for (const [x,y] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) near.add(kind+(tx+x)+','+(ty+y));
  }
  return plants;
}
