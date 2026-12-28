import { regrade, summerPalette } from './summerPalette';
import { warmMask, windowSpill, facadeSpill } from './cabinLight';
import { tallGrass } from './tallGrass';
import { probe } from '../valleyPerf';
import * as Phaser from 'phaser';
import type { Vec } from '../movement';
import type { AnimsFile } from '../art/sprites';
import type { TreeName } from '../nature/treeTypes';
import { TILE } from './constants';
import { isHole, project, sortKey, STEP, surfaceZ, tileAt, type IsoGrid, type Trunk } from './iso';
import { makeIsoArt } from './isoArt';
import { isTwilight, look as art, sheet } from './look';
import { cornersOf, paintGround, PIECE, sampleCorners, toTwilight } from './twilight';
import { bridgeRunsNorth, pathFrame, tileTop } from './tileLook';
import { isoSnow } from './isoSnow';
import { dressOf } from './snowDress';
import { waterEffects, type WaterTile } from './waterEffects';
import { riverGlint } from './river';
import { footPlants, isTree, meadowTufts, plantFit, plantKey, ROOTED, rootOut, standsAt, treeArt, understory, wildArt, type ValleyArt } from './valleyNature';
import { valleyLight } from './valleyLight';
import { shadowReceiver, type ShadowReceiver } from './terrainShadows';
import { FLAMES } from './lightArt';
import { addLight } from './lamps';
import { onlyInView } from './inView';
import { readPlant, recolour, type PlantColour, type PlantLook } from './plants';
import { DEFAULT_SKY } from './levelWeather';
import { DEFAULT_LIGHT, type Lamp } from './lighting';
import { valleyWeather } from './valleyWeather';
import { addBlock, addChest, type Block } from './secretsView';
import { middleOf, type SecretSpot } from './secrets';
import { cabinRing, cabinSlices } from './cabin';
import type { IsoLevel } from './isoTestLevel';
import { addRooms } from './roomsView';
import { roomAt, ROOM_BACKGROUND, type RoomSpot } from './rooms';

const FADED = 0.4; // what a tall thing fades to while the active character is behind it
const STANDING = 10; // depth of the sorted band; sort keys are added to it, scaled down
const KEY_SCALE = 1e-6;
/** A tall thing that fades when the active character walks behind it: one tree, or one column of cliff blocks. */
interface Occluder { parts: Phaser.GameObjects.Image[]; key: number; bounds: Phaser.Geom.Rectangle; front?: Vec; under?: Set<number> } // under: a hidden path's tiles; it fades while the character is on them

export class IsoView {
  readonly grass: ReturnType<typeof tallGrass>;
  readonly weather: ReturnType<typeof valleyWeather>;
  readonly grid: IsoGrid;
  private readonly yard: IsoGrid; // the part of the grid that is out of doors: everything but the rooms
  private readonly rooms: readonly RoomSpot[];
  private room = -1; // the room on screen, or -1 outside
  private outside!: Phaser.Geom.Rectangle; // how far the camera goes out of doors
  private origin = { x: 0, y: 0 }; // screen px of world (0, 0, 0)
  readonly sprite: Phaser.GameObjects.Sprite;
  private pos: Vec = { x: 0, y: 0 };
  private readonly footprint: Phaser.GameObjects.Graphics;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  readonly trunks: Trunk[] = [];
  private occluders: Occluder[] = [];
  private falls: Phaser.GameObjects.Image[] = [];
  private glints: WaterTile[] = [];
  readonly water: ReturnType<typeof waterEffects>;
  readonly snow: ReturnType<typeof isoSnow>;
  private lit = 0;
  private light: (t: number, all: boolean) => void = () => {};
  private readonly cull: () => void;
  private readonly blocks = new Map<number, Block>(); // cracked walls and false cliffs
  private readonly chests = new Map<number, Phaser.GameObjects.Image>();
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
    this.yard = level.yard ?? level.grid;
    this.rooms = level.rooms ?? [];
    const { w, h } = this.yard, indoors = (t: { tx: number; ty: number }) => roomAt(this.rooms, Math.floor(t.tx + 0.5), Math.floor(t.ty + 0.5)) >= 0;
    const top = this.yard.tiles.reduce((n, t) => Math.max(n, t.h), 0) * STEP + 160; // room above the highest tile, so the camera can centre on it
    this.origin = { x: h * TILE, y: top };
    this.outside = new Phaser.Geom.Rectangle(0, 0, (w + h) * TILE, (w + h) * TILE / 2 + top + 16);
    this.scene.cameras.main.setBackgroundColor(isTwilight() ? 0x0b2530 : 0x24452f).setBounds(0, 0, this.outside.width, this.outside.height);
    this.snow = isoSnow(scene, this.yard);
    if (isTwilight()) this.paintTwilight();
    this.drawTiles(level.falls);
    this.prepareNature();
    const still = scene.children.list.length;
    meadowTufts(scene,this.yard,this.origin,level.wild,isTwilight());
    const tufts = scene.children.list.slice(still);
    this.grass=tallGrass(scene,this.yard,this.origin,this.depthOf.bind(this));
    const planted = scene.children.list.length;
    const plants = level.plants ?? [], secrets = level.secrets ?? [];
    if (level.scatter) for (const plant of understory(this.yard,level.wild,isTwilight())) {
      if ([...level.trees, ...plants, ...secrets].some(t => t.tx === plant.tx && t.ty === plant.ty)) continue;
      this.addNature(wildArt(plant.kind,isTwilight()),plant.tx,plant.ty,plant.flip,plant.look);
    }
    for (const t of level.trees) this.addTree(t.name, t.tx, t.ty);
    for (const p of plants) this.addNature(p.kind, p.tx, p.ty, !!p.flip, p.look);
    const nature = [...tufts,...scene.children.list.slice(planted)].filter((o): o is Phaser.GameObjects.Image => o instanceof Phaser.GameObjects.Image);
    const veiled = this.addSecrets(secrets);
    const lamps = (level.lights ?? []).filter((l) => !indoors(l)).map((l): Lamp & ReturnType<typeof addLight> => {
      const x = (l.tx+.5)*TILE, y = (l.ty+.5)*TILE, z = surfaceZ(this.grid,x,y), at = this.at(x,y,z);
      const parts = addLight(scene,l.kind,at,this.depthOf(x,y,z),z,l.look?.colour);
      this.casters.set(parts.body,z);
      return { ...at, z, kind: l.kind, look: l.look, ...parts };
    });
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
    const homes = (level.cabins ?? []).map((c) => this.addCabin(c)), windows = homes.flatMap((c) => c.windows), spill = homes.flatMap((c) => c.spill);
    const lighting = valleyLight(scene,this.yard,this.origin,this.trunks,level.cabins,this.snow?.covers,level.beams,isTwilight());
    // A hidden path shades the ground like any tree, but nobody bumps into it.
    for (const t of veiled) this.trunks.splice(this.trunks.indexOf(t),1);
    for (const s of secrets) if (s.kind==='chest') { const {x,y} = middleOf(s); this.trunks.push({x,y,z:surfaceZ(this.grid,x,y)}); }
    // The walls of a cabin off the grid. On it, its tiles are closed.
    for (const c of level.cabins ?? []) for (const p of cabinRing(c)) this.trunks.push({...p,z:surfaceZ(this.grid,p.x,p.y),height:48});
    // Solid like a trunk, but too low to shade the sun: `valleyLight` above has read the trees already.
    for (const l of level.lights ?? []) this.trunks.push({x:(l.tx+.5)*TILE,y:(l.ty+.5)*TILE,z:surfaceZ(this.grid,(l.tx+.5)*TILE,(l.ty+.5)*TILE)});
    for (const f of level.falls) {
      const k = f.k ?? 0, p = this.at(f.x * TILE, f.y * TILE, (k + 1) * STEP);
      this.falls.push(scene.add.image(p.x, p.y, 'crossing', 4).setScale(.5).setOrigin(.5,0).setFlipX(!!f.east).setState((k+1)*STEP)
        .setDepth(this.depthOf((f.x+.5)*TILE,(f.y+.5)*TILE,k*STEP+.5)));
    }
    const excluded = new Set([...lighting.layers,...spill]);
    const scenery = scene.children.list.slice(start).filter((obj): obj is Phaser.GameObjects.Image =>
      obj instanceof Phaser.GameObjects.Image && !excluded.has(obj) && !obj.texture.key.startsWith('contact-'));
    const flames = lamps.map((l) => l.flame());
    this.water=waterEffects(scene,this.yard,this.origin,this.glints,this.casters);
    this.weather = valleyWeather(scene,scenery,this.falls,lighting,this.casters,this.receivers,windows,spill,this.water,{...(level.light ?? DEFAULT_LIGHT)},lamps,!!this.snow,level.weather ?? DEFAULT_SKY);
    const {palette} = art;
    if (palette === 'summer' || palette === 'study') summerPalette(scene, scenery, palette === 'study');
    if (palette === 'twilight') regrade(scene, scenery, 'twilight:', new Set(['crossing','ledge','banks']), (d, key) => toTwilight(d, key === 'crossing'));
    this.snow?.dressAll();
    this.cull = onlyInView(scene,nature);
    let tick = 0;
    if(!new URLSearchParams(location.search).has("stillWater")) scene.time.addEvent({delay: 100, loop: true, callback: () => {
      tick = (tick+1)%32;
      this.falls.forEach((f,i) => f.setFrame(4+(i%2)*8+tick%8));
      for(const {image,rapid,phase} of this.glints)
        image.setFrame((rapid?28:20)+((rapid?tick:tick>>2)+phase)%8);
    }});
    // The rooms come after `scenery`: the hour of the day and the weather don't reach them.
    const inside = addRooms({ scene, at: this.at.bind(this), depthOf: this.depthOf.bind(this) }, this.grid, this.rooms, (level.lights ?? []).filter(indoors));
    for (const { parts, x, y } of inside.tall) this.addOccluder(parts, sortKey(x, y, 0));
    this.light = inside.light;
    flames.push(...inside.flames);
    let burn = 0;
    if (flames.length) scene.time.addEvent({delay: 100, loop: true, callback: () => {
      burn++;
      flames.forEach((f,i) => f.setFrame(1+(burn+i*3)%FLAMES).setVisible(i>=lamps.length || this.weather.light.lamps!=='off'));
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
    const { w, h } = this.yard;
    for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
      const t = tileAt(this.yard, tx, ty)!;
      if (isHole(t)) continue;
      const cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE;
      const frame = pathFrame(this.yard, tx, ty);
      const look = tileTop(this.yard, tx, ty);
      const high = t.h * STEP; // kept on each picture as its `state`: lamplight asks how high the ground it shows is (lamps.ts)
      const top = (x: number, y: number, depth: number) => {
        if (look.sheet === 'banks') {
          const bed = this.scene.add.image(x,y,sheet('banks'),look.frame).setOrigin(.5,0).setScale(.5).setDepth(depth).setState(high);
          if (t.water) {
            const {rapid,phase,flip}=riverGlint(falls,tx,ty);
            const image=this.scene.add.image(x,y,'crossing',(rapid?28:20)+phase)
              .setScale(.5).setOrigin(.5,0).setDepth(depth).setFlipX(flip).setState(high);
            this.glints.push({image,rapid,phase,bed,tx,ty});
          }
          if (t.ground === 'bridge') {
            const north = bridgeRunsNorth(this.yard,tx,ty), z = t.h*STEP;
            const first = tileAt(this.yard,north ? tx : tx-1,north ? ty-1 : ty)?.ground !== 'bridge';
            const piece = (i: number, d: number) => {
              const img = this.scene.add.image(x,y-16,'crossing',i)
                .setScale(.5).setOrigin(.5,0).setDepth(d).setFlipX(north).setState(high);
              this.snow?.wear(img, 'crossing', tx, ty);
            };
            piece(first ? 0 : 1, t.h ? depth+1e-8 : 1);
            piece(2, north ? this.depthOf(tx*TILE-.1,cy,z) : this.depthOf(cx,ty*TILE-.1,z));
            piece(3, north ? this.depthOf((tx+1)*TILE,cy,z+.1) : this.depthOf(cx,(ty+1)*TILE,z+.1));
          }
          return bed;
        }
        if (look.sheet === 'plain')
          return this.scene.add.image(x,y,'top:' + t.ground).setOrigin(.5,0).setDepth(depth).setState(high);
        const own = isTwilight();
        return this.scene.add.image(x,y,sheet('iso-ground'),own ? `t${ty*w+tx}` : look.frame).setScale(.5).setOrigin(.5,0)
          .setFlip(!own && look.flipX, !own && look.flipY).setDepth(depth).setState(high);
      };
      /** The snow on top: over the ground and under the tufts that poke through, or on a bridge's deck. */
      const cover = (p: Vec, depth: number) => this.snow?.cover(tx, ty, p.x, p.y,
        depth + (t.ground === 'bridge' ? (t.h ? 2e-8 : 1.05) : t.h ? 3e-8 : .05),
        look.sheet === 'banks' && t.ground !== 'bridge' ? this.scene.textures.getFrame(sheet('banks'), look.frame) : undefined);
      if (t.h === 0 && !t.ramp) {
        const p = this.at(tx * TILE, ty * TILE);
        this.receivers.push(shadowReceiver(top(p.x,p.y,0),0,true,false,false));
        cover(p,0);
        continue;
      }
      const parts: Phaser.GameObjects.Image[] = [];
      for (let k = 0; k < t.h; k++) {
        const p = this.at(tx * TILE, ty * TILE, (k + 1) * STEP);
        const depth = this.depthOf(cx,cy,k*STEP);
        const cap = k === t.h - 1 && !t.ramp;
        const surface = cap ? top(p.x,p.y,depth) : undefined;
        if (surface) parts.push(surface);
        const snow = cap ? cover(p,depth) : undefined;
        if (snow) parts.push(snow);
        const south = (tileAt(this.yard,tx,ty+1)?.h ?? 0) <= k;
        const east = (tileAt(this.yard,tx+1,ty)?.h ?? 0) <= k;
        if (south || east) {
          const face = this.scene.add.image(p.x,p.y,'ledge', (frame >> 4) % 4)
            .setScale(.5).setOrigin(.5,0).setDepth(depth).setState((k+1)*STEP);
          if (!south || !east) face.setCrop(south ? 0 : 32,0,32,64);
          parts.push(face);
          if (cap) this.snow?.wear(face,'ledge',tx,ty);
          this.receivers.push(shadowReceiver(face,(k+1)*STEP,cap,south,east));
        } else if (surface) this.receivers.push(shadowReceiver(surface,(k+1)*STEP,true,false,false));
      }
      if (t.ramp) {
        const p = this.at(tx * TILE, ty * TILE, (t.h + 1) * STEP);
        parts.push(this.scene.add.image(p.x,p.y,'ledge',t.ramp === 'W' ? 5 : 4)
          .setScale(.5).setOrigin(.5,0).setDepth(this.depthOf(cx,cy,t.h*STEP)).setState((t.h+1)*STEP));
        this.snow?.wear(parts[parts.length-1],'ledge',tx,ty);
        this.receivers.push(shadowReceiver(parts[parts.length-1],(t.h+1)*STEP,true,true,true,t.ramp));
      }
      if (t.h >= 1) this.addOccluder(parts, sortKey(cx, cy, 0));
    }
  }

  /** The twilight ground is painted for this level: its texture runs on from tile to tile. Frame 0 is plain grass. */
  private paintTwilight() {
    const {textures} = this.scene, {grid} = {grid:this.yard}, key = sheet('iso-ground'), source = textures.get('twilight-field').getSourceImage() as HTMLImageElement;
    const field = document.createElement('canvas');
    field.width = source.width;
    field.height = source.height;
    const from = field.getContext('2d')!;
    from.drawImage(source,0,0);
    const ground = from.getImageData(0,0,field.width,field.height).data;
    if (textures.exists(key)) textures.remove(key);
    const {w,h} = PIECE, tex = textures.createCanvas(key,grid.w*w,(grid.h+1)*h)!, ctx = tex.getContext(), pixels = ctx.createImageData(tex.width,tex.height);
    const put = (name: string|number, corners: ReturnType<typeof cornersOf>, x: number, y: number) => {
      paintGround(ground,corners,x,y,pixels.data,4*(y*h*tex.width+x*w),tex.width);
      tex.add(name,0,x*w,y*h,w,h);
    };
    for (let y=0;y<grid.h;y++) for (let x=0;x<grid.w;x++) put(`t${y*grid.w+x}`,cornersOf(grid,x,y),x,y);
    put(0,sampleCorners(0),0,grid.h);
    ctx.putImageData(pixels,0,0);
    tex.refresh();
  }

  private prepareNature() {
    for (const kind of ROOTED) {
      const key = 'rooted:'+kind;
      if (this.scene.textures.exists(key)) continue;
      const source = this.scene.textures.get('nature:'+kind).getSourceImage() as HTMLImageElement;
      const {width:w,height:h} = source;
      const tex = this.scene.textures.createCanvas(key,w,h)!;
      const ctx = tex.getContext();
      ctx.drawImage(source,0,0);
      const data = ctx.getImageData(0,0,w,h);
      rootOut(kind,data);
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
    const front = this.depthOf(x-.1,y-.1,z)+1e-7;
    for (const {from:start,to:end,x:sx,y:sy} of cabinSlices(tile)) {
      const name = `wall${start}-${end}`;
      if (!texture.has(name)) texture.add(name,0,start,0,end-start,192);
      parts.push(this.scene.add.image(left+start*scale,top,key,name)
        .setOrigin(0).setScale(scale).setDepth(this.depthOf(sx,sy,z)).setState(z));
      this.snow?.wear(parts[parts.length-1],'cabin',Math.round(tile.x)+1,Math.round(tile.y)+1);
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
      .setPosition(left,top).setScale(scale).setDepth(front);
    const windows=[[51,112],[93,132],[135,130],[177,112],[156,82]].map(([u,v])=>({
      x:left+u*scale,y:top+v*scale,depth:front,wall:parts[0],loft:v===82,
    }));
    return {windows,spill:[lawn,timber]};
  }

  /** Hidden paths, cracked walls and chests. Returns the trunks of trees that only look solid. */
  private addSecrets(spots: readonly SecretSpot[]) {
    const stage = { scene: this.scene, grid: this.grid, at: this.at.bind(this), depthOf: this.depthOf.bind(this), floorDepth: this.floorDepth.bind(this), snow: this.snow, casters: this.casters };
    const veiled: { x: number; y: number; z: number }[] = [];
    for (const s of spots) {
      const under = s.kind === 'hidden' ? new Set(spots.filter((o) => o.kind === 'hidden' && o.row === s.row).map((o) => o.ty * this.grid.w + o.tx)) : undefined;
      if (s.kind === 'chest') this.chests.set(s.id, addChest(stage, s));
      else if (s.rise) {
        const block = addBlock(stage, s);
        this.blocks.set(s.id, block);
        this.receivers.push(...block.receivers);
        this.addOccluder(block.parts, sortKey((s.tx + 0.5) * TILE, (s.ty + 0.5) * TILE, 0));
      } else if (s.as === 'spruce' || s.as === 'birch') {
        this.addNature(s.as, s.tx, s.ty, !!s.flip);
        veiled.push(this.trunks[this.trunks.length - 1]);
      }
      if (under) this.occluders[this.occluders.length - 1].under = under;
    }
    return veiled;
  }

  crackWall(id: number, stage: number) { this.blocks.get(id)?.crack(stage); }
  /** The wall is gone: nothing fades it back in, and no shadow falls on it. */
  dropWall(id: number) {
    const block = this.blocks.get(id);
    if (!block) return;
    this.occluders = this.occluders.filter((o) => o.parts !== block.parts);
    for (const r of block.receivers) this.receivers.splice(this.receivers.indexOf(r), 1);
    block.fall();
  }
  openChest(id: number) { this.chests.get(id)?.setFrame(1); }

  private addTree(name: TreeName, tx: number, ty: number) {
    const kind = treeArt(name);
    this.addNature(kind,tx,ty,false);
  }

  private addNature(kind: ValleyArt, tx: number, ty: number, flip: boolean, look?: Partial<PlantLook>) {
    const {size:grown,colour} = readPlant(look), k = grown/100, off = standsAt(kind,look);
    const x = (tx+.5)*TILE+off.x, y = (ty+.5)*TILE+off.y, z = surfaceZ(this.grid,x,y);
    const p = this.at(x,y,z), depth = this.depthOf(x,y,z);
    const tree = isTree(kind), twilight = isTwilight(), fit = plantFit(kind,tx,ty,grown,twilight);
    const size = kind==='stump' || kind==='boulder' || kind==='snag' ? 21 : tree ? 36 : kind === 'granite' ? 21 : 15;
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
    const patch=this.scene.add.image(p.x,p.y,contact).setScale(.5*k).setAlpha(.35).setDepth(depth-KEY_SCALE*.08);
    if (this.comparison) {
      this.comparison.set(patch,this.scene.add.ellipse(p.x,p.y,size*k,size*.34*k,0x102315,.35).setDepth(patch.depth));
    }
    const key = this.leaves(kind,colour);
    const img = this.scene.add.image(p.x,p.y,key).setDepth(depth)
      .setScale(fit.scale).setFlipX(flip).setOrigin(.5,fit.originY).setState(z);
    this.snow?.wear(img,dressOf(kind),tx,ty);
    for (const {dx,dy,x:footX,y:footY,flowers,scale} of footPlants(this.yard,kind,tx,ty,k,twilight,off)) {
      const foot = this.scene.add.image(Math.round(p.x+dx),Math.round(p.y+dy),flowers?'rooted:heather':'nature:fern')
        .setOrigin(.5,.83).setScale(scale).setFlipX(dx<0)
        .setTint(flowers?0xffedcb:dy<0?0x8fb298:0xfaffad)
        .setDepth(this.depthOf(footX,footY,z+.02)).setState(z);
      this.snow?.wear(foot,flowers?'heather':'fern',tx,ty);
    }
    if (!tree) return;
    this.casters.set(img,z);
    this.trunks.push({x,y,z});
    this.addOccluder([img], sortKey(x, y, z));
  }

  /** The texture of a plant in a colour. It keeps the plain one's name in front, which others look at. */
  private leaves(kind: ValleyArt, colour: PlantColour) {
    const plain = plantKey(kind,isTwilight());
    if (colour === 'natural') return plain;
    const key = plain+'~'+colour, {textures} = this.scene;
    if (textures.exists(key)) return key;
    const source = textures.get(plain).getSourceImage() as HTMLImageElement;
    const tex = textures.createCanvas(key,source.width,source.height)!, ctx = tex.getContext();
    ctx.drawImage(source,0,0);
    const data = ctx.getImageData(0,0,source.width,source.height);
    recolour(kind,data.data,colour);
    ctx.putImageData(data,0,0);
    tex.refresh();
    return key;
  }

  private addOccluder(parts: Phaser.GameObjects.Image[], key: number, front?: Vec) {
    const bounds = parts.reduce((r, p) => Phaser.Geom.Rectangle.Union(r, p.getBounds()), parts[0].getBounds());
    this.occluders.push({ parts, key, bounds, front });
  }

  /** Which place a spot in the world is in: a room, or -1 outside. */
  /** How big the hall is that these feet are in, in tiles of floor; 0 in the open. */
  hall(p: Vec) { return this.placeOf(p) >= 0 ? 6 : 0; }
  placeOf(p: Vec) { return this.rooms.length ? roomAt(this.rooms, Math.floor(p.x / TILE), Math.floor(p.y / TILE)) : -1; }
  get shown() { return this.room; }

  /** Shows a room, or the level outside (-1). The camera keeps to it. A room smaller than the view sits in the middle. */
  show(place: number) {
    this.room = place;
    const cam = this.scene.cameras.main, r = this.rooms[place];
    this.weather.indoors(!!r);
    if (!r) return void cam.setBounds(0, 0, this.outside.width, this.outside.height);
    cam.setBackgroundColor(ROOM_BACKGROUND);
    this.light(0, true);
    const { x: left } = this.at(r.x * TILE, (r.y + r.h) * TILE), { x: right } = this.at((r.x + r.w) * TILE, r.y * TILE), top = this.at(r.x * TILE, r.y * TILE).y - 84, bottom = this.at((r.x + r.w) * TILE, (r.y + r.h) * TILE).y + 28;
    const w = Math.max(right - left + 40, cam.width / cam.zoom), h = Math.max(bottom - top, cam.height / cam.zoom);
    cam.setBounds((left + right - w) / 2, (top + bottom - h) / 2, w, h);
  }

  get debug() { return this.footprint.visible; }

  /** Depth of something lying on a tile's ground, under everyone and over the water. */
  floorDepth(tx: number, ty: number) {
    const h = tileAt(this.grid, tx, ty)!.h;
    return h ? this.depthOf((tx + 0.5) * TILE, (ty + 0.5) * TILE, (h - 1) * STEP) + 3e-8 : 1;
  }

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
    if (this.room >= 0) this.light((this.lit += dt), false);
    this.fadeOccluders(dt);
    this.cull();
  }

  /** Tall things in front of the active character fade so the squad never disappears behind a cliff or a tree. */
  private fadeOccluders(dt: number) {
    const s = this.sprite.getBounds(), me = sortKey(this.pos.x, this.pos.y, surfaceZ(this.grid, this.pos.x, this.pos.y));
    const k = 1 - Math.exp(-8 * dt), tile = Math.floor(this.pos.y / TILE) * this.grid.w + Math.floor(this.pos.x / TILE);
    for (const o of this.occluders) {
      const behind = o.front ? this.pos.x < o.front.x && this.pos.y < o.front.y : o.key > me;
      const target = o.under?.has(tile) || behind && Phaser.Geom.Intersects.RectangleToRectangle(o.bounds, s) && o.bounds.top < s.top + 4 ? FADED : 1;
      const now = o.parts[0].alpha;
      if (now === target) continue;
      const a = Math.abs(target - now) < 0.004 ? target : now + (target - now) * k;
      for (const p of o.parts) p.setAlpha(a);
    }
  }
}
