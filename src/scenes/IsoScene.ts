import * as Phaser from 'phaser';
import { sheetDir, snapDir, type Dir } from '../art/facing';
import type { AnimsFile } from '../art/sprites';
import { SQUAD } from '../characters';
import { LocalController } from '../input/localController';
import { stepVelocity, type Vec } from '../movement';
import { TREE_TYPES, type TreeType } from '../nature/treeTypes';
import { text } from '../ui/font';
import { TILE } from '../world/constants';
import { moveOnGrid, project, screenToWorldDir, sortKey, STEP, surfaceZ, tileAt, worldToScreenDir, type IsoGrid } from '../world/iso';
import { makeIsoArt } from '../world/isoArt';
import { isoTestLevel } from '../world/isoTestLevel';
import { tuning } from './LevelScene';

// Phase 1 of the isometric switch (docs/isometric-blueprint.md): the test level ?map=iso. The world is simulated flat
// (x, y on the ground, z height) and only drawn through the projection. No dogs or combat yet.

const BODY = 4; // half-size of a character's square foot body, world px
const TRUNK = 5; // trees' trunk radius, world px
const FADED = 0.4; // what a tall thing fades to while the active character is behind it
const STANDING = 10; // depth of the sorted band; sort keys are added to it, scaled down
const KEY_SCALE = 1e-6;
const SWAPS = ['swap1', 'swap2', 'swap3', 'swap4'] as const;

/** A tall thing that fades when the active character walks behind it: one tree, or one column of cliff blocks. */
interface Occluder { parts: Phaser.GameObjects.Image[]; key: number; bounds: Phaser.Geom.Rectangle }

export class IsoScene extends Phaser.Scene {
  private grid!: IsoGrid;
  private origin = { x: 0, y: 0 }; // screen px of world (0, 0, 0)
  private controller = new LocalController();
  private pos: Vec = { x: 0, y: 0 };
  private vel: Vec = { x: 0, y: 0 };
  private dir: Dir = 'down';
  private who = 0;
  private sprite!: Phaser.GameObjects.Sprite;
  private shadow!: Phaser.GameObjects.Ellipse;
  private trunks: { x: number; y: number; z: number }[] = [];
  private occluders: Occluder[] = [];
  private falls: Phaser.GameObjects.Image[] = [];

  constructor() {
    super('iso');
  }

  /** World (x, y, z) → this level's screen px. */
  private at(x: number, y: number, z = 0): Vec {
    const p = project(x, y, z);
    return { x: p.x + this.origin.x, y: p.y + this.origin.y };
  }

  private depthOf(x: number, y: number, z: number) {
    return STANDING + sortKey(x, y, z) * KEY_SCALE;
  }

  create() {
    makeIsoArt(this);
    if (import.meta.env.DEV) Object.assign(window, { isoScene: this }); // for poking at it from the console
    const level = isoTestLevel();
    this.grid = level.grid;
    const { w, h } = this.grid;
    const top = Math.max(...this.grid.tiles.map((t) => t.h)) * STEP + 160; // room above the highest tile, so the camera can centre on it
    this.origin = { x: h * TILE, y: top };
    this.cameras.main.setBackgroundColor(0x24452f).setBounds(0, 0, (w + h) * TILE, (w + h) * TILE / 2 + top + 16);
    this.drawTiles();
    for (const t of level.trees) this.addTree(t.name, t.tx, t.ty);
    for (const f of level.falls) {
      const p = this.at(f.x * TILE, f.y * TILE, STEP); // the block under the water's surface, level 0
      this.falls.push(this.add.image(p.x, p.y, 'fall:0').setOrigin(0.5, 0).setDepth(this.depthOf((f.x + 0.5) * TILE, (f.y + 0.5) * TILE, 0.5)));
    }
    this.time.addEvent({ delay: 140, loop: true, callback: () => this.falls.forEach((f) => f.setTexture(f.texture.key === 'fall:0' ? 'fall:1' : 'fall:0')) });

    this.pos = { ...level.spawn };
    this.shadow = this.add.ellipse(0, 0, 12, 6, 0x000000, 0.25);
    this.sprite = this.add.sprite(0, 0, SQUAD[0].sprite ?? '').setOrigin(0.5, 1);
    this.swapTo(0);
    this.place();
    this.cameras.main.startFollow(this.sprite, true, tuning.cameraLerp, tuning.cameraLerp).setFollowOffset(0, 10).setRoundPixels(true);

    const detach = this.controller.attach();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, detach);
    const hint = text(this, 6, 6, 'ISOMETRIC TEST  ARROWS/WASD MOVE  SHIFT SPRINT  1-4 SWAP').setScrollFactor(0).setDepth(100).setOrigin(0);
    this.time.delayedCall(8000, () => hint.destroy());
  }

  /** Flat level-0 ground goes in one unsorted band at the bottom; every raised piece is sorted with the characters. */
  private drawTiles() {
    const { w, h } = this.grid;
    for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
      const t = tileAt(this.grid, tx, ty)!;
      const cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE;
      if (t.h === 0 && !t.ramp) {
        const p = this.at(tx * TILE, ty * TILE);
        this.add.image(p.x, p.y, `top:${t.ground}`).setOrigin(0.5, 0).setDepth(0);
        continue;
      }
      const parts: Phaser.GameObjects.Image[] = [];
      for (let k = 0; k < t.h; k++) {
        const p = this.at(tx * TILE, ty * TILE, (k + 1) * STEP);
        const look = k === t.h - 1 && !t.ramp ? t.ground : 'grass';
        parts.push(this.add.image(p.x, p.y, `block:${look}`).setOrigin(0.5, 0).setDepth(this.depthOf(cx, cy, k * STEP)));
      }
      if (t.ramp) {
        const p = this.at(tx * TILE, ty * TILE, (t.h + 1) * STEP);
        parts.push(this.add.image(p.x, p.y, `ramp:${t.ramp === 'W' ? 'W' : 'N'}`).setOrigin(0.5, 0).setDepth(this.depthOf(cx, cy, t.h * STEP)));
      }
      if (t.h >= 1) this.addOccluder(parts, sortKey(cx, cy, 0));
    }
  }

  private addTree(name: keyof typeof TREE_TYPES, tx: number, ty: number) {
    const type: TreeType = TREE_TYPES[name], x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE, z = surfaceZ(this.grid, x, y), p = this.at(x, y, z);
    const img = this.add.image(p.x, p.y, `tree:${name}`).setDepth(this.depthOf(x, y, z));
    img.setOrigin(type.base.x / img.width, type.base.y / img.height);
    if (type.block) this.trunks.push({ x, y, z });
    this.addOccluder([img], sortKey(x, y, z));
  }

  private addOccluder(parts: Phaser.GameObjects.Image[], key: number) {
    const bounds = parts.reduce((r, p) => Phaser.Geom.Rectangle.Union(r, p.getBounds()), parts[0].getBounds());
    this.occluders.push({ parts, key, bounds });
  }

  private swapTo(i: number) {
    this.who = i;
    const def = SQUAD[i], key = def.sprite ?? '';
    const feet = (this.cache.json.get(`${key}-anims`) as AnimsFile | undefined)?.feet ?? 0;
    this.sprite.setTexture(key).setOrigin(0.5, 1 - feet / this.sprite.height);
  }

  update(_: number, deltaMs: number) {
    const dt = Math.min(deltaMs / 1000, 1 / 20);
    const intent = this.controller.getIntent(performance.now());
    const swap = SWAPS.findIndex((a) => intent.pressed.has(a));
    if (swap >= 0 && swap < SQUAD.length) {
      this.controller.consume(SWAPS[swap]);
      this.swapTo(swap);
    }
    const def = SQUAD[this.who];
    const speed = (intent.sprint ? tuning.sprintSpeed : tuning.walkSpeed) * def.stats.speed;
    this.vel = stepVelocity(this.vel, screenToWorldDir(intent.move), dt, { maxSpeed: speed, accel: tuning.accel, decel: tuning.decel });
    const next = moveOnGrid(this.grid, this.pos, this.vel.x * dt, this.vel.y * dt, BODY);
    if (next.x === this.pos.x) this.vel.x = 0;
    if (next.y === this.pos.y) this.vel.y = 0;
    this.pos = this.pushOutOfTrunks(next);
    this.place();
    this.animate(intent.move, intent.sprint);
    this.fadeOccluders(dt);
  }

  /** Trunks block like round posts on their own level; the grid handles everything else. */
  private pushOutOfTrunks(p: Vec): Vec {
    const z = surfaceZ(this.grid, p.x, p.y);
    for (const t of this.trunks) {
      if (Math.abs(t.z - z) > 1) continue;
      const dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy), min = TRUNK + BODY;
      if (d > 0 && d < min) p = moveOnGrid(this.grid, p, (dx / d) * (min - d), (dy / d) * (min - d), BODY);
    }
    return p;
  }

  private place() {
    const z = surfaceZ(this.grid, this.pos.x, this.pos.y), p = this.at(this.pos.x, this.pos.y, z);
    const depth = this.depthOf(this.pos.x, this.pos.y, z + 0.5);
    this.sprite.setPosition(Math.round(p.x), Math.round(p.y)).setDepth(depth);
    this.shadow.setPosition(Math.round(p.x), Math.round(p.y)).setDepth(depth - KEY_SCALE * 0.1);
  }

  private animate(move: Vec, sprint: boolean) {
    const moving = Math.hypot(this.vel.x, this.vel.y) > 5;
    this.dir = snapDir(this.dir, moving ? worldToScreenDir(this.vel) : { x: 0, y: 0 });
    const { row, flip } = sheetDir(this.dir), key = SQUAD[this.who].sprite ?? '';
    const anim = !moving ? 'idle' : sprint && Math.hypot(move.x, move.y) > 0 ? 'run' : 'walk';
    const full = `${key}/${anim}-${row}`;
    this.sprite.setFlipX(flip);
    if (this.anims.exists(full)) this.sprite.play(full, true);
  }

  /** Tall things in front of the active character fade so the squad never disappears behind a cliff or a tree. */
  private fadeOccluders(dt: number) {
    const s = this.sprite.getBounds(), me = sortKey(this.pos.x, this.pos.y, surfaceZ(this.grid, this.pos.x, this.pos.y));
    const k = 1 - Math.exp(-8 * dt);
    for (const o of this.occluders) {
      const target = o.key > me && Phaser.Geom.Intersects.RectangleToRectangle(o.bounds, s) && o.bounds.top < s.top + 4 ? FADED : 1;
      const a = o.parts[0].alpha + (target - o.parts[0].alpha) * k;
      for (const p of o.parts) p.setAlpha(a);
    }
  }
}
