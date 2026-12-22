// The options beside the level: what the chosen tool can do. It only shows state and reports clicks (`act`); main.ts decides.

import { isPlant, type Level, type Look, type Thing } from '../world/levelFile';
import { isFloor } from '../world/twilight';
import { isAir } from '../world/painterly/air';
import { isFlora, isMaterial, MATERIALS, MISSING } from '../world/painterly/pack';
import { airPanel } from './airPanel';
import type { NatureOptions } from './nature';
import { drawGround, floraPanel, MATERIAL_NAMES, naturePanel } from './naturePanel';
import type { SnowDepth } from '../world/snow';
import type { Art, Cut } from './art';
import { canErase, handPiece, ONLY_ONE, type Ground, type Placeable } from './edit';
import { brightness, isPlaced, lampPanel, lightPanel } from './lightPanel';
import { roomFloor } from './roomArt';
import { furnitureBack, isFurniture } from '../world/rooms';
import { asLevel, type Stamp } from './area';
import { areaPanel, type Copying } from './areaPanel';
import { miniature } from './miniature';
import { storyPalette, storyThing, type Aim } from './storyPanel';
import { headCount, isEnemy } from '../world/enemies';
import { enemyPalette, enemyThing } from './enemyPanel';
import { isSecret } from '../world/secrets';
import { secretPalette, secretThing } from './secretPanel';
import { isStory } from '../world/story';
import { snowSample, snowy } from './snowArt';
import { isSound } from '../world/levelSound';
import { soundPanel, soundThing, type Listening } from './soundPanel';
import { MIX_PICTURE, plantLook, plantPanel, type PlantOptions } from './plantPanel';
import type { MixName } from './grow';
import { readPlant, type PlantColour } from '../world/plants';
import { isTree } from '../world/valleyNature';
import { snowPanel } from './snowPanel';
import { weatherPanel } from './weatherPanel';
import { CATALOGUE, categoriesOf, INDOOR_CATEGORIES, search, type Category, type ToolId } from './tools';
import { card, moved, seg, toggle } from './widgets';

export interface Options {
  tool: ToolId;
  ground: Ground;
  piece: number; // the piece picked by hand, 0–15
  auto: boolean; // automatic edges
  size: number;
  fill: boolean;
  pull: boolean; // Land: pull heights, or level them out
  thing: Placeable;
  category: Category;
  query: string;
  armed: boolean; // Story, Enemies and Secrets: clicking the level puts down `thing`
  aim?: Aim; // Story and Enemies: a click on the level answers this
  live?: boolean; // the game is running and the panel shows its light, weather and sound
  hears?: Listening; // what is being listened to while building
  floor: boolean; // inside a building: lay floor, or take it up
  plants: PlantOptions;
  nature: NatureOptions; // the Plants tool in a Painterly Twilight level
  soak: boolean; // painterly: water makes the ground beside it wet
  watching?: boolean; // painterly: a day passes in the view, as a preview
  snow: SnowDepth | 0; // how deep the Snow tool paints; 0 clears
  copying: Copying;
  stamps: Stamp[]; // areas saved to use again
}

const GROUND_NAMES: [Ground, string][] = [['grass', 'Grass'], ['path', 'Path'], ['water', 'Water'], ['tall', 'Tall grass']];
const TWILIGHT_NAMES: [Ground, string][] = [['grass', 'Grass'], ['deep', 'Forest floor'], ['path', 'Trail'], ['earth', 'Packed earth'], ['rock', 'Rock'], ['wet', 'Wet ground'], ['water', 'Water'], ['tall', 'Tall grass']];
const DIRT = ['No dirt', 'Top corner', 'Right corner', 'Upper right edge', 'Bottom corner', 'Top and bottom', 'Lower right edge', 'All but the left', 'Left corner', 'Upper left edge', 'Left and right', 'All but the bottom', 'Lower left edge', 'All but the right', 'All but the top', 'All dirt'];
const SHORE = ['Open water', 'Upper right', 'Lower right', 'Right', 'Lower left', 'Upper right and lower left', 'Bottom', 'All but the upper left', 'Upper left', 'Top', 'Upper left and lower right', 'All but the lower left', 'Left', 'All but the lower right', 'All but the upper right', 'All round'];

export class Panel {
  constructor(private readonly root: HTMLElement, private readonly art: Art, /** `held`: a slider still in the hand, so the panel must stay as it is. */ private readonly act: (what: string, value: string, held?: boolean) => void) {
    root.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('button[data-act]');
      if (b) act(b.dataset.act!, b.dataset.v ?? '');
    });
    root.addEventListener('input', (e) => {
      const input = e.target as HTMLInputElement;
      if (input.type === 'range') moved(input), act(input.dataset.act!, input.value, true);
      else if (input.id === 'find') act('query', input.value);
      else if (input.dataset.act) act(input.dataset.act, input.value);
    });
    root.addEventListener('change', (e) => { if ((e.target as HTMLInputElement).type === 'range') act('settled', ''); });
    root.addEventListener('pointerup', (e) => { if ((e.target as HTMLInputElement).type === 'range') (e.target as HTMLElement).blur(); }); // the shortcuts work again
  }

  show(o: Options, l: Level, picked?: Thing) {
    const focused = this.root.contains(document.activeElement) ? document.activeElement!.id : '';
    this.root.innerHTML = o.live ? lightPanel(o, l) + weatherPanel(l) + soundPanel(o, l) : { move: () => this.move(o, l, picked), ground: () => this.ground(o, l), land: () => this.land(o, l.look), things: () => this.things(o, !!l.room, l.look), erase: () => this.erase(), light: () => (picked && isAir(picked.kind) ? airPanel(picked) : picked && isPlaced(picked.kind) ? lampPanel(picked) : lightPanel(o, l)), weather: () => weatherPanel(l), snow: () => snowPanel(o, l, this.sizes(o)), story: () => (picked && isStory(picked.kind) ? storyThing(l, picked, o.aim) : storyPalette(l, o.armed ? o.thing : undefined)), enemies: () => (picked && isEnemy(picked.kind) ? enemyThing(l, picked, o.aim) : enemyPalette(l, o.armed ? o.thing : undefined)), secrets: () => (picked && isSecret(picked.kind) ? secretThing(l, picked) : secretPalette(l, o.armed ? o.thing : undefined)), sound: () => (picked && isSound(picked.kind) ? soundThing(o, picked) : soundPanel(o, l)), copy: () => areaPanel(o.copying, l, o.stamps), plants: () => (l.look === 'painterly' ? naturePanel(o.nature, l) : plantPanel(o, l)) }[o.tool]();
    this.root.querySelectorAll<HTMLCanvasElement>('canvas[data-art]').forEach((c) => this.draw(c, o, l.look));
    if (!focused) return;
    const input = this.root.querySelector<HTMLInputElement>(`#${focused}`);
    input?.focus();
    if (focused === 'find') input?.setSelectionRange(o.query.length, o.query.length);
  }

  private edges(o: Options) {
    const about = o.auto ? 'Shores and path edges finish themselves.' : o.tool === 'ground' ? 'You choose the exact piece. Nothing around it changes.' : 'Shores and paths keep the look they have now.';
    return `<section>${toggle('auto', 'Automatic edges', o.auto)}<p>${about}</p></section>`;
  }

  private sizes = (o: Options) => `<section><h3>Brush size</h3>${seg('size', o.size, [[1, 'Small'], [3, 'Medium'], [5, 'Large']])}</section>`;

  private ground(o: Options, l: Level) {
    if (l.room) return `<section><h2>Floor</h2><div class="grid two">${card('floor', 'true', 'Floor', o.floor)}${card('floor', 'false', 'No floor', !o.floor)}</div><p>Walls stand by themselves along the far edges. The near side stays open, so you can see in.</p></section>${this.sizes(o)}
      <section><h3>Made of</h3><div class="grid two">${card('look', 'wood', 'Wood', l.room.look === 'wood')}${card('look', 'stone', 'Stone', l.room.look === 'stone')}</div></section><section><h3>Light</h3>${brightness(l.room)}<p>Lamps and fireplaces show best when it is dim or dark.</p></section>`;
    if (l.look === 'painterly') return `<section><h2>Ground</h2><div class="grid two">${[...MATERIALS, 'water' as const].map((m) => card('ground', m, m === 'water' ? 'Water' : MATERIAL_NAMES[m], m === o.ground)).join('')}</div>
      <p>${o.ground === 'water' ? 'Water joins up by itself and falls over cliffs.' : 'Grounds blend where they meet. Start a stroke on water to turn it into land.'}</p></section>${o.ground === 'water' ? `<section>${toggle('soak', 'Wet banks', o.soak)}</section>` : ''}
      <section><h3>Paint with</h3>${seg('fill', o.fill, [[false, 'Brush'], [true, 'Fill area']])}</section>${o.fill ? '' : this.sizes(o)}`;
    const names = o.ground === 'water' ? SHORE : DIRT, byHand = l.grid.tiles.filter((t) => t.piece).length;
    return `<section><h2>Ground</h2><div class="grid two">${(l.look === 'twilight' ? TWILIGHT_NAMES : GROUND_NAMES).map(([g, name]) => card('ground', g, name, g === o.ground)).join('')}</div>${o.ground === 'tall' ? '<p>Sways in the wind, and bends for the squad, the dogs and blades. Paint grass over it to cut it.</p>' : ''}</section>${o.ground === 'tall' || isFloor(o.ground) ? '' : this.edges(o)}`
      + (o.auto || o.ground === 'grass' || o.ground === 'tall' || isFloor(o.ground) ? '' : `<section><h3>Piece</h3><div class="grid four">${names.map((n, i) => card('piece', i, '', i === o.piece, n)).join('')}</div></section>`)
      + (byHand ? `<section><p>${byHand === 1 ? '1 tile has a look' : `${byHand} tiles have looks`} set by hand.</p><button class="wide" data-act="tidy">Make automatic again</button></section>` : '')
      + `<section><h3>Paint with</h3>${seg('fill', o.fill, [[false, 'Brush'], [true, 'Fill area']])}</section>${o.fill ? '' : this.sizes(o)}`;
  }

  private land(o: Options, look: Look) {
    return `<section><h2>Land</h2>${seg('pull', o.pull, [[true, 'Pull'], [false, 'Level out']])}<p>${o.pull ? 'Grab the land and drag it up or down, one step at a time.' : 'Everything you drag over gets the height you started on.'}</p></section>${this.sizes(o)}${look === 'painterly' ? '' : this.edges(o)}`;
  }

  private things(o: Options, indoors: boolean, look: Look) {
    const found = search(o.query, o.category, indoors, look), value = o.query.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    return `<section><h2>Things</h2><input id="find" type="search" placeholder="Search" aria-label="Search things" value="${value}"></section><section>`
      + (o.query.trim() ? '' : seg('category', o.category, (indoors ? INDOOR_CATEGORIES : categoriesOf(look)).map((c) => [c, c])))
      + (found.length ? `<div class="grid">${found.map((k) => card('thing', k, look === 'twilight' && k === 'heather' ? 'Berry bush' : CATALOGUE[k].name, k === o.thing)).join('')}</div>` : '<p>Nothing with that name.</p>') + (look === 'painterly' && o.category === 'Build' && !o.query ? `<p>${MISSING.cabin}</p>` : '') + '</section>';
  }

  private erase = () => "<section><h2>Erase</h2><p>Removes plants, enemies, stairs, bridges and markers. The squad's start point can be moved but not erased.</p></section>";

  private move(o: Options, l: Level, picked?: Thing) {
    if (picked && isStory(picked.kind)) return storyThing(l, picked);
    if (picked && isEnemy(picked.kind)) return enemyThing(l, picked);
    if (picked && isSecret(picked.kind)) return secretThing(l, picked);
    if (picked && isAir(picked.kind)) return airPanel(picked);
    if (picked && isFlora(picked.kind)) return floraPanel(picked);
    if (picked && isPlaced(picked.kind)) return lampPanel(picked);
    if (picked && isSound(picked.kind)) return soundThing(o, picked);
    if (!picked) {
      const count = (c: Category) => l.things.filter((t) => CATALOGUE[t.kind].category === c).reduce((n, t) => n + (t.group ? headCount(t.group) : 1), 0);
      return `<section><h2>Nothing picked</h2><p>Click something in the ${l.room ? 'room' : 'level'} to move, ${l.room ? 'turn' : 'flip'} or copy it.</p></section>${l.room ? '' : `<section><h3>In this level</h3><dl><dt>${count('Enemies')}</dt><dd>enemies</dd><dt>${count('Plants') + l.things.filter((t) => isFlora(t.kind)).length}</dt><dd>plants</dd><dt>${l.grid.w} × ${l.grid.h}</dt><dd>tiles</dd></dl></section>`}`;
    }
    const plant = CATALOGUE[picked.kind].category === 'Plants';
    const buttons = [plant ? '<button class="wide" data-act="flip">Flip</button>' : furnitureBack(picked.kind) ? '<button class="wide" data-act="turn">Turn</button>' : '', ONLY_ONE.includes(picked.kind) ? '' : '<button class="wide" data-act="copy">Copy</button>'].join('');
    return `<section><h2>${CATALOGUE[picked.kind].name}</h2><div class="pic"><canvas data-art="thing:${picked.kind}${plant ? `:${readPlant(picked.plant).colour}` : ''}"></canvas></div>${plant ? `</section>${plantLook(picked)}<section>` : ''}${picked.kind === 'cabin' ? `<button class="wide go" data-act="inside">${picked.inside ? 'Edit the inside' : 'Make the inside your own'}</button><p>${picked.inside ? 'The squad goes in through the door.' : 'Until you do, the squad finds the usual cabin room behind the door.'}</p>` : ''}${buttons ? `<div class="row">${buttons}</div>` : ''}${canErase(picked) ? '<button class="wide" data-act="remove">Remove</button>' : `<p>${picked.kind === 'mat' ? 'The squad comes in and goes out here.' : 'The squad starts here when the level begins.'}</p>`}</section>`;
  }

  private draw(c: HTMLCanvasElement, o: Options, look: Look) {
    const [act, v, colour] = c.dataset.art!.split(':'), a = this.art, ctx = () => c.getContext('2d')!;
    const put = (cut: Cut, x = 0, y = 0) => ctx().drawImage(cut.img, cut.x, cut.y, cut.w, cut.h, x, y, cut.w, cut.h);
    const size = (w: number, h: number, shown: number) => { c.width = w; c.height = h; c.style.height = `${shown}px`; };
    if (act === 'stamp') {
      const s = v === 'hand' ? o.copying.stamp! : o.stamps[+v];
      miniature(c, asLevel(s), a, v === 'hand' ? 400 : 200, v === 'hand' ? 240 : 128);
      c.className = 'mini';
    } else if (act === 'ground' && look === 'painterly' && (isMaterial(v) || v === 'water')) drawGround(c, a, v);
    else if (act === 'ground') {
      size(64, 48, 48);
      put(v === 'water' ? a.banks(look, 511) : isFloor(v as Ground) ? a.floor(v as never) : a.valley(look, v === 'path' ? 15 : 0));
      if (v === 'tall') for (const [i, x, y] of [[0, -6, -6], [1, 16, -4], [2, 2, 1], [3, 12, 4]]) put(a.tall(i, look), x, y);
      ctx().globalCompositeOperation = 'destination-over';
      put(a.ledge(0, look));
    } else if (act === 'floor' || act === 'look') {
      const cut = roomFloor(a, act === 'look' ? v : 'wood', v !== 'false');
      size(cut.width, cut.height, 48);
      ctx().drawImage(cut, 0, 0);
    } else if (act === 'snow') {
      size(64, 48, 48);
      put(a.valley(look, 0));
      const snow = snowSample(+v as Options['snow']);
      if (snow) put(snow);
      ctx().globalCompositeOperation = 'destination-over';
      put(snowy(a.ledge(0, look), 'ledge', +v));
    } else if (act === 'mix') {
      const mix = v as MixName, c2 = ctx(), close = !MIX_PICTURE[mix].some(([kind]) => isTree(kind));
      size(close ? 64 : 112, close ? 50 : 88, 66);
      c2.imageSmoothingEnabled = false;
      for (const [x, y] of close ? [[0, 18]] : [[24, 24], [-8, 40], [56, 40], [24, 56]]) put(a.valley(look, 0), x, y);
      if (mix === 'meadow') [[14, 26], [32, 22], [24, 31], [42, 33], [32, 40]].forEach(([x, y], i) => put(a.tall(i % 4, look), x - 24, y - 18));
      for (const [kind, x, y, k, colour] of [...MIX_PICTURE[mix]].sort((p, q) => p[2] - q[2])) {
        const cut = a.plant(kind, colour, look), w = cut.w * k, h = cut.h * k;
        c2.drawImage(cut.img, cut.x, cut.y, cut.w, cut.h, Math.round(x - w / 2), Math.round(y - h * 0.88), w, h);
      }
    } else if (act === 'piece') {
      const piece = handPiece(o.ground, +v), frame = +piece.slice(1);
      size(64, 32, 28);
      put(piece[0] === 's' ? a.banks(look, frame) : a.valley(look, frame));
    } else if (v === 'stairs') (size(64, 64, 56), put(a.ledge(4, look)));
    else if (v === 'bridge') (size(64, 64, 56), put(a.crossing(2, look)), put(a.crossing(0, look)), put(a.crossing(3, look)));
    else {
      const cut = isPlant(v) ? a.plant(v, (colour ?? 'natural') as PlantColour, look) : a.thing[v as Thing["kind"]];
      size(cut.w, cut.h, shownHeight(cut, isFurniture(v)));
      put(cut);
    }
  }
}
/** Small art is shown bigger, by a whole number. */
const shownHeight = (cut: Cut, furniture = false) => (furniture ? Math.min(64, cut.h) : cut.h <= 14 ? cut.h * 3 : cut.h <= 32 ? cut.h * 2 : Math.min(60, cut.h));
