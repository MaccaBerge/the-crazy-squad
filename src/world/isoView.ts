import { summerPalette } from './summerPalette';
import { warmMask, windowSpill, facadeSpill } from './cabinLight';
import { stairVerge } from './verge';
import { probe } from '../valleyPerf';
import * as Phaser from 'phaser';
import type { Vec } from '../movement';
import type { AnimsFile } from '../art/sprites';
import { TREE_TYPES, type TreeType } from '../nature/treeTypes';
import { TILE } from './constants';
import { project, sortKey, STEP, surfaceZ, tileAt, type IsoGrid } from './iso';
import { makeIsoArt } from './isoArt';
import { groundFrame } from './isoGround';
import { waterEffects, type WaterTile } from './waterEffects';
import { riverFrame, riverGlint } from './river';
import { understory, meadowTufts, type ValleyArt } from './valleyNature';
import { valleyLight } from './valleyLight';
import { shadowReceiver, type ShadowReceiver } from './terrainShadows';
import { valleyWeather } from './valleyWeather';
import type { IsoLevel } from './isoTestLevel';

const FADED = 0.4; // what a tall thing fades to while the active character is behind it
const STANDING = 10; // depth of the sorted band; sort keys are added to it, scaled down
const KEY_SCALE = 1e-6;
/** A tall thing that fades when the active character walks behind it: one tree, or one column of cliff blocks. */
interface Occluder { parts: Phaser.GameObjects.Image[]; key: number; bounds: Phaser.Geom.Rectangle; front?: Vec }

export class IsoView {
  readonly verge: ReturnType<typeof stairVerge>;
  readonly weather: ReturnType<typeof valleyWeather>;
  readonly grid: IsoGrid;
  private origin = { x: 0, y: 0 }; // screen px of world (0, 0, 0)
  readonly sprite: Phaser.GameObjects.Sprite;
  private pos: Vec = { x: 0, y: 0 };
  private readonly footprint: Phaser.GameObjects.Graphics;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  readonly trunks: { x: number; y: number; z: number }[] = [];
  private occluders: Occluder[] = [];
  private falls: Phaser.GameObjects.Image[] = [];
  private glints: WaterTile[] = [];
  readonly water: ReturnType<typeof waterEffects>;
  readonly casters = new Map<Phaser.GameObjects.Sprite | Phaser.GameObjects.Image, number>();
  private receivers: ShadowReceiver[] = [];
  private readonly comparison = new URLSearchParams(location.search).get('perf') === 'compare'
    ? new Map<Phaser.GameObjects.Image, Phaser.GameObjects.Ellipse>() : undefined;

  /** World (x, y, z) → this level's screen px. */
  private at(x: number, y: number, z = 0): Vec {
    const p = project(x, y, z);
    return { x: p.x + this.origin.x, y: p.y + this.origin.y };
  }

  private depthOf(x: number, y: number, z: number) {
    return STANDING + sortKey(x, y, z) * KEY_SCALE;
  }

  constructor(private readonly scene: Phaser.Scene, level: IsoLevel) {
    makeIsoArt(scene);
    const start = scene.children.list.length;
    this.grid = level.grid;
    const { w, h } = this.grid;
    const top = Math.max(...this.grid.tiles.map((t) => t.h)) * STEP + 160; // room above the highest tile, so the camera can centre on it
    this.origin = { x: h * TILE, y: top };
    this.scene.cameras.main.setBackgroundColor(0x24452f).setBounds(0, 0, (w + h) * TILE, (w + h) * TILE / 2 + top + 16);
    this.drawTiles(level.falls);
    this.prepareNature();
    meadowTufts(scene,this.grid,this.origin);
    this.verge=stairVerge(scene,level,this.origin,this.depthOf.bind(this));
    for (const plant of understory(this.grid)) {
      if (level.trees.some(t => t.tx === plant.tx && t.ty === plant.ty)) continue;
      this.addNature(plant.kind,plant.tx,plant.ty,plant.flip);
    }
    for (const t of level.trees) this.addTree(t.name, t.tx, t.ty);
    const comparison = this.comparison;
    if (comparison) {
      const toggle = (mode: string) => {
        for (const [sprite, shape] of comparison) {
          sprite.setVisible(mode !== 'original');
          shape.setVisible(mode === 'original');
        }
      };
      scene.game.events.on('valley-profile', toggle);
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.game.events.off('valley-profile', toggle));
      toggle(probe.mode);
    }
    const {windows,spill} = this.addCabin(level.cabin);
    const lighting = valleyLight(scene,this.grid,this.origin,this.trunks,level.cabin);
    for (const f of level.falls) {
      const p = this.at(f.x * TILE, f.y * TILE, STEP); // the block under the water's surface, level 0
      this.falls.push(scene.add.image(p.x, p.y, 'crossing', 4).setScale(.5).setOrigin(.5,0)
        .setDepth(this.depthOf((f.x+.5)*TILE,(f.y+.5)*TILE,.5)));
    }
    const excluded = new Set([...lighting.layers,...spill]);
    const scenery = scene.children.list.slice(start).filter((obj): obj is Phaser.GameObjects.Image =>
      obj instanceof Phaser.GameObjects.Image && !excluded.has(obj) && !obj.texture.key.startsWith('contact-'));
    this.water=waterEffects(scene,this.grid,this.origin,this.glints,this.casters);
    this.weather = valleyWeather(scene,scenery,this.falls,lighting,this.casters,this.receivers,windows,spill,this.water);
    const palette = new URLSearchParams(location.search).get('palette');
    if (palette === 'summer' || palette === 'study') summerPalette(scene, scenery, palette === 'study');
    let tick = 0;
    if(!new URLSearchParams(location.search).has("stillWater")) scene.time.addEvent({delay: 100, loop: true, callback: () => {
      tick = (tick+1)%32;
      this.falls.forEach((f,i) => f.setFrame(4+(i%2)*8+tick%8));
      for(const {image,rapid,phase} of this.glints)
        image.setFrame((rapid?28:20)+((rapid?tick:tick>>2)+phase)%8);
    }});

    this.footprint = scene.add.graphics().setDepth(100).setVisible(false);
    this.shadow = scene.add.ellipse(0, 0, 12, 6, 0x000000, 0.25);
    this.sprite = scene.add.sprite(0, 0, '__DEFAULT').setVertexRoundMode('full');

  }

  setCharacter(key: string) {
    const feet = (this.scene.cache.json.get(`${key}-anims`) as AnimsFile | undefined)?.feet ?? 0;
    this.sprite.stop().setTexture(key).setOrigin(0.5, 1 - feet / this.sprite.height);
  }

  /** Flat level-0 ground goes in one unsorted band at the bottom; every raised piece is sorted with the characters. */
  private drawTiles(falls: IsoLevel["falls"]) {
    const { w, h } = this.grid;
    const dirt = (x: number, y: number) => {
      const t = tileAt(this.grid, x, y);
      // The path brush uses vertices. Carry dirt across both ends of the full stair width.
      const bridge = (i: number, j: number) => tileAt(this.grid,i,j)?.ground === 'bridge';
      return bridge(x,y) || bridge(x-1,y) || bridge(x,y-1) || bridge(x-1,y-1) ||
        t?.ground === 'path' || !!t?.ramp ||
        !!tileAt(this.grid,x-1,y)?.ramp || !!tileAt(this.grid,x,y-1)?.ramp ||
        !!tileAt(this.grid,x-1,y-1)?.ramp;
    };
    for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
      const t = tileAt(this.grid, tx, ty)!;
      const cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE;
      const frame = groundFrame(tx, ty, dirt);
      const bank = riverFrame(this.grid,tx,ty);
      const top = (x: number, y: number, depth: number) => {
        if (bank && (t.water || t.ground === 'bridge' || t.ground === 'sand' ||
            (t.ground === 'grass' && !(frame%16)))) {
          const bed = this.scene.add.image(x,y,'banks',bank).setOrigin(.5,0).setScale(.5).setDepth(depth);
          if (t.water) {
            const {rapid,phase,flip}=riverGlint(falls,tx,ty);
            const image=this.scene.add.image(x,y,'crossing',(rapid?28:20)+phase)
              .setScale(.5).setOrigin(.5,0).setDepth(depth).setFlipX(flip);
            this.glints.push({image,rapid,phase,bed,tx,ty});
          }
          if (t.ground === 'bridge') {
            const first = tileAt(this.grid,tx-1,ty)?.ground !== 'bridge';
            const piece = (i: number, d: number) => this.scene.add.image(x,y-16,'crossing',i)
              .setScale(.5).setOrigin(.5,0).setDepth(d);
            piece(first ? 0 : 1, 1);
            piece(2, this.depthOf(cx,ty*TILE-.1,0));
            piece(3, this.depthOf(cx,(ty+1)*TILE,.1));
          }
          return bed;
        }
        if (t.ground !== 'grass' && t.ground !== 'path')
          return this.scene.add.image(x,y,'top:' + t.ground).setOrigin(.5,0).setDepth(depth);
        const solid = frame % 16 === 0 || frame % 16 === 15;
        return this.scene.add.image(x,y,'valley',frame % 16).setScale(.5).setOrigin(.5,0)
          .setFlip(solid && !!(frame & 16), solid && !!(frame & 32)).setDepth(depth);
      };
      if (t.h === 0 && !t.ramp) {
        const p = this.at(tx * TILE, ty * TILE);
        this.receivers.push(shadowReceiver(top(p.x,p.y,0),0,true,false,false));
        continue;
      }
      const parts: Phaser.GameObjects.Image[] = [];
      for (let k = 0; k < t.h; k++) {
        const p = this.at(tx * TILE, ty * TILE, (k + 1) * STEP);
        const depth = this.depthOf(cx,cy,k*STEP);
        const cap = k === t.h - 1 && !t.ramp;
        const surface = cap ? top(p.x,p.y,depth) : undefined;
        if (surface) parts.push(surface);
        const south = (tileAt(this.grid,tx,ty+1)?.h ?? 0) <= k;
        const east = (tileAt(this.grid,tx+1,ty)?.h ?? 0) <= k;
        if (south || east) {
          const face = this.scene.add.image(p.x,p.y,'ledge', (frame >> 4) % 4)
            .setScale(.5).setOrigin(.5,0).setDepth(depth);
          if (!south || !east) face.setCrop(south ? 0 : 32,0,32,64);
          parts.push(face);
          this.receivers.push(shadowReceiver(face,(k+1)*STEP,cap,south,east));
        } else if (surface) this.receivers.push(shadowReceiver(surface,(k+1)*STEP,true,false,false));
      }
      if (t.ramp) {
        const p = this.at(tx * TILE, ty * TILE, (t.h + 1) * STEP);
        parts.push(this.scene.add.image(p.x,p.y,'ledge',t.ramp === 'W' ? 5 : 4)
          .setScale(.5).setOrigin(.5,0).setDepth(this.depthOf(cx,cy,t.h*STEP)));
        this.receivers.push(shadowReceiver(parts[parts.length-1],(t.h+1)*STEP,true,true,true,t.ramp));
      }
      if (t.h >= 1) this.addOccluder(parts, sortKey(cx, cy, 0));
    }
  }

  // Key out the painted turf below the foliage so roots sit directly on the meadow.
  private prepareNature() {
    for (const kind of ['spruce','birch','heather']) {
      const key = 'rooted:'+kind;
      if (this.scene.textures.exists(key)) continue;
      const source = this.scene.textures.get('nature:'+kind).getSourceImage() as HTMLImageElement;
      const {width:w,height:h} = source;
      const tex = this.scene.textures.createCanvas(key,w,h)!;
      const ctx = tex.getContext();
      ctx.drawImage(source,0,0);
      const data = ctx.getImageData(0,0,w,h);
      const a = data.data;
      for (let y=Math.floor(h*.77);y<h;y++) for (let x=0;x<w;x++) {
        const i = (y*w+x)*4;
        if (kind==='heather') {
          a[i+3] *= Math.max(0,1-(y-24)/3);
        } else if (a[i+1]>a[i] && a[i+1]>a[i+2]) a[i+3]=0;
      }
      ctx.putImageData(data,0,0);
      tex.refresh();
    }
  }

  private addCabin(tile: Vec) {
    const key = 'valley-cabin', texture = this.scene.textures.get(key);
    const x = (tile.x+3)*TILE, y = (tile.y+3)*TILE;
    const z = surfaceZ(this.grid,x-1,y-1);
    const foot = this.at(x,y,z);
    // The front stone corner is at (114,184). Fit each 84px wall to three cells.
    const scale = 3*TILE/84;
    const left = foot.x-114*scale, top = foot.y-184*scale;
    const parts: Phaser.GameObjects.Image[] = [];
    const depth = (offset:number) => this.depthOf(x-.1+Math.min(offset,0),y-.1-Math.max(offset,0),z);
    for (let i=-3; i<3; i++) {
      const start = i===-3 ? 0 : 114+i*28;
      const end = i===2 ? 224 : 114+(i+1)*28;
      const name = 'wall'+i;
      if (!texture.has(name)) texture.add(name,0,start,0,end-start,192);
      parts.push(this.scene.add.image(left+start*scale,top,key,name)
        .setOrigin(0).setScale(scale).setDepth(depth((i+.5)*TILE)));
    }
    this.addOccluder(parts,sortKey(x-.1,y-.1,z),{x,y});
    // Use the whole roof silhouette once, independent of the render slices.
    const caster = new Phaser.GameObjects.Image(this.scene,foot.x,foot.y-1.5*TILE,key)
      .setOrigin(114/224,142/192).setScale(scale);
    this.casters.set(caster,z);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>caster.destroy());
    const lawn=warmMask(this.scene,'cabin-lawn',304,112,(u,v)=>windowSpill(u-40,v+140))
      .setPosition(left-40*scale,top+140*scale).setScale(scale).setDepth(.35);
    const timber=warmMask(this.scene,'cabin-timber',224,192,facadeSpill)
      .setPosition(left,top).setScale(scale).setDepth(depth(0)+1e-7);
    const windows=[[51,112],[93,132],[135,130],[177,112],[156,82]].map(([u,v])=>({
      x:left+u*scale,y:top+v*scale,depth:depth(0)+1e-7,wall:parts[0],loft:v===82,
    }));
    return {windows,spill:[lawn,timber]};
  }

  private addTree(name: keyof typeof TREE_TYPES, tx: number, ty: number) {
    const type: TreeType = TREE_TYPES[name];
    const kind = type.block ? (name === 'slender-tree' || name === 'young-oak' ? 'birch' : 'spruce')
      : name === 'flowering-bush' ? 'heather' : 'fern';
    this.addNature(kind,tx,ty,false);
  }

  private addNature(kind: ValleyArt, tx: number, ty: number, flip: boolean) {
    const x = (tx+.5)*TILE, y = (ty+.5)*TILE, z = surfaceZ(this.grid,x,y);
    const p = this.at(x,y,z), depth = this.depthOf(x,y,z);
    const tree = kind === 'spruce' || kind === 'birch';
    const size = tree ? 36 : kind === 'granite' ? 21 : 15;
    // A separate geometry draw for every ellipse interrupts sprite batching.
    // Bake each size at art density, keeping the original layer and opacity.
    const contact='contact-'+size;
    if(!this.scene.textures.exists(contact)) {
      const h=Math.ceil(size*.34);
      const tex=this.scene.textures.createCanvas(contact,size*2,h*2)!;
      const ctx=tex.getContext();
      ctx.fillStyle='#102315';
      ctx.beginPath();
      ctx.ellipse(size,h,size,size*.34,0,0,Math.PI*2);
      ctx.fill();
      tex.refresh();
    }
    const patch=this.scene.add.image(p.x,p.y,contact).setScale(.5).setAlpha(.35).setDepth(depth-KEY_SCALE*.08);
    if (this.comparison) {
      this.comparison.set(patch,this.scene.add.ellipse(p.x,p.y,size,size*.34,0x102315,.35).setDepth(patch.depth));
    }
    const key = (tree || kind==='heather' ? 'rooted:' : 'nature:') + kind;
    const img = this.scene.add.image(p.x,p.y,key).setDepth(depth)
      .setScale(!tree && (tx+ty)%3===0 ? .375 : .5).setFlipX(flip)
      .setOrigin(.5,tree ? (kind === 'spruce' ? .87 : .925) : .79);
    if (tree || kind==='granite' || kind==='heather') {
      const seed = tx*31+ty*17;
      const count = tree ? 5 : 2;
      for(let i=0;i<count;i++) {
        const dx = ((seed+11*i)%23-11)*(tree?1.35:.74);
        const dy = ((seed+5*i)%9-4)*.6;
        const flowers = (seed+i)%4===0;
        const footX=x+dy+dx/2, footY=y+dy-dx/2;
        const ground=tileAt(this.grid,Math.floor(footX/TILE),Math.floor(footY/TILE));
        if (!ground || ground.h*STEP!==z || !['grass','sand'].includes(ground.ground)) continue;
        this.scene.add.image(Math.round(p.x+dx),Math.round(p.y+dy),flowers?'rooted:heather':'nature:fern')
          .setOrigin(.5,.83).setScale((seed+i)%2 ? .25 : .375).setFlipX(dx<0)
          .setTint(flowers?0xffedcb:dy<0?0x8fb298:0xfaffad)
          .setDepth(this.depthOf(footX,footY,z+.02));
      }
    }
    if (!tree) return;
    this.casters.set(img,z);
    this.trunks.push({x,y,z});
    this.addOccluder([img], sortKey(x, y, z));
  }

  private addOccluder(parts: Phaser.GameObjects.Image[], key: number, front?: Vec) {
    const bounds = parts.reduce((r, p) => Phaser.Geom.Rectangle.Union(r, p.getBounds()), parts[0].getBounds());
    this.occluders.push({ parts, key, bounds, front });
  }

  get debug() { return this.footprint.visible; }

  projectFeet(pos: Vec, z = surfaceZ(this.grid, pos.x, pos.y)) {
    const p = this.at(pos.x, pos.y, z);
    return { x: Math.round(p.x), y: Math.round(p.y), depth: this.depthOf(pos.x, pos.y, z + 0.5) };
  }

  /** Added after place() clears the debug layer. Direct pursuits have no waypoints. */
  drawRoute(from: Vec, path: readonly Vec[]) {
    const g = this.footprint.lineStyle(1, 0xffcb66, 0.85);
    let prev = this.projectFeet(from);
    for (const waypoint of path) {
      const p = this.projectFeet(waypoint);
      g.lineBetween(prev.x, prev.y, p.x, p.y);
      g.fillStyle(0xffcb66).fillRect(p.x - 1, p.y - 1, 3, 3);
      prev = p;
    }
  }

  toggleFootprint() {
    this.footprint.setVisible(!this.footprint.visible);
  }

  place(pos: Vec, body: { w: number; h: number }, dt: number) {
    if (this.footprint.visible) {
      const corners = [[-1, 0], [1, 0], [1, -1], [-1, -1]].map(([dx, dy]) => {
        const x = pos.x + dx * (body.w / 2 - 0.001), y = pos.y + dy * body.h;
        return new Phaser.Math.Vector2(this.at(x, y, surfaceZ(this.grid, x, y)));
      });
      this.footprint.clear().lineStyle(1, 0x68ffff).strokePoints(corners, true);
    }
    this.pos = pos;
    const { x, y, depth } = this.projectFeet(pos);
    this.casters.set(this.sprite,surfaceZ(this.grid,pos.x,pos.y));
    this.sprite.setPosition(x, y).setDepth(depth);
    this.shadow.setPosition(x, y).setDepth(depth - KEY_SCALE * 0.1);
    this.fadeOccluders(dt);
  }

  /** Tall things in front of the active character fade so the squad never disappears behind a cliff or a tree. */
  private fadeOccluders(dt: number) {
    const s = this.sprite.getBounds(), me = sortKey(this.pos.x, this.pos.y, surfaceZ(this.grid, this.pos.x, this.pos.y));
    const k = 1 - Math.exp(-8 * dt);
    for (const o of this.occluders) {
      const behind = o.front ? this.pos.x < o.front.x && this.pos.y < o.front.y : o.key > me;
      const target = behind && Phaser.Geom.Intersects.RectangleToRectangle(o.bounds, s) && o.bounds.top < s.top + 4 ? FADED : 1;
      const a = o.parts[0].alpha + (target - o.parts[0].alpha) * k;
      for (const p of o.parts) p.setAlpha(a);
    }
  }
}
