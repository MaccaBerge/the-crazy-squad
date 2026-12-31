// The options beside the level: what the chosen tool can do. It only shows state and reports clicks (`act`); main.ts decides.

import { isPlant, type Level, type Look, type Thing } from '../world/levelFile';
import { isFloor } from '../world/twilight';
import type { IsoTile } from '../world/iso';
import { isAir } from '../world/painterly/air';
import { isLib } from '../library/card';
import { headOf, isFlora, MATERIALS, MISSING } from '../world/painterly/pack';
import { isGround, tileset, tilesets, type Shape, type Tileset } from '../world/painterly/tilesets';
import { airPanel } from './airPanel';
import type { LandOptions } from './landTool';
import { landPanel } from './landPanel';
import { trailPanel, type TrailOptions } from './trailTool';
import type { NatureOptions } from './nature';
import { drawGround, floraPanel, keepPanel, MATERIAL_NAMES, naturePanel } from './naturePanel';
import type { Art, Cut } from './art';
import { canErase, handPiece, isClimb, ONLY_ONE, type Climb, type Ground, type Placeable } from './edit';
import { brushOf, brushRow } from './brushPanel';
import { climbPanel, type ClimbLook } from './climb';
import { mountainPanel, type MountainLook } from './mountain';
import type { Brush } from './brushSize';
import type { SettingsTab } from './find';
import type { FreshId } from './fresh';
import type { Eraser } from './eraser';
import { eraserPanel, type What } from './eraserPanel';
import { isPlaced, lampPanel } from './lightPanel';
import { roomFloor } from './roomArt';
import { furnitureBack, isFurniture } from '../world/rooms';
import { asLevel, type Stamp } from './area';
import { areaPanel, savedAreas, type Copying } from './areaPanel';
import { miniature } from './miniature';
import { limitPalette, limitThing, type LimitsShown } from './limitPanel';
import { storyPalette, storyThing, type Aim } from './storyPanel';
import { headCount, isEnemy, type DogType } from '../world/enemies';
import { enemyPalette, enemyThing } from './enemyPanel';
import { isSecret } from '../world/secrets';
import { goalPalette, secretThing } from './secretPanel';
import { isStory } from '../world/story';
import { snowSample, snowy } from './snowArt';
import { isSound } from '../world/levelSound';
import { settingsPanel } from './settingsPanel';
import { soundThing, type Listening } from './soundPanel';
import { MIX_PICTURE, plantLook, plantPanel, wildPanel, type PlantOptions } from './plantPanel';
import type { MixName } from './grow';
import { readPlant, type PlantColour } from '../world/plants';
import { isTree } from '../world/valleyNature';
import { drawSnow, snowPanel, type SnowPaint } from './snowPanel';
import { allOf, CHIPS, latelyOf, LONG, shown, type Chip } from './palette';
import { CATALOGUE, inCategory, nameFor, type Category, type Mode } from './tools';
import type { Sizing } from './sizePanel';
import { acts, card, fold, folded, heading, moved, seg, tabs, toggle } from './widgets';
import { esc } from './html';
import type { Choice } from './listChoice';

export interface Options {
  mode: Mode;
  side?: 'level' | 'checks' | 'special'; // the panel shows this in place of the tool's options
  settings: SettingsTab;
  fresh?: { of: Level; ids: ReadonlySet<FreshId>; song?: Listening; day?: boolean }; // while "Bring it up to date" is open: what the level didn't have then, and what plays so it can be tried
  offers?: () => number; // how many new things the level hasn't been offered
  sized?: () => Sizing; // the size that is planned for the level
  ground: Ground;
  piece: number; // the piece picked by hand, 0–15
  auto: boolean; // automatic edges
  brush: Brush; // Ground, Height, Snow and the floor of a room
  eraser: Eraser; // how wide the eraser is, and what it takes
  rubbed?: () => What; // what there is for it to take
  limits?: () => LimitsShown; // the no-go areas
  pull: boolean | 'wall' | 'climb' | 'hill'; // Land: pull heights, level them out, choose what the cliffs look like, or draw a path that climbs, or a mountain
  hill: MountainLook; // what that one is like
  follows?: () => boolean; // the mountain that was made last still goes by those settings
  soft: boolean; // land that is pulled or levelled runs out as a hillside. Otherwise it ends in a cliff
  climb: ClimbLook; // what that one is like
  cliff?: string; // which tileset that is. Unset: the first cliff there was
  shape: Shape; // how much it bends, for a cliff with a broken edge
  dogs?: DogType; // what kind of dog goes down next
  stairs?: string; // and which one stairs are built with
  thing: Placeable;
  chip: Chip; // which kind of thing Build and Nature show
  query: string; // what is searched for there
  lately: string[]; // what was placed last
  steps?: { of: Thing; pick: Choice }; // the steps of a scene that are being chosen, by their number
  mini?: 'by hand' | 'while placing'; // the panel is folded to its title
  armed: boolean; // `thing` is in the hand: clicking the level puts it down
  aim?: Aim; // Story and Enemies: a click on the level answers this
  live?: boolean; // the game is running and the panel shows its settings
  hears?: Listening; // what is being listened to while building
  floor: boolean; // inside a building: lay floor, or take it up
  plants: PlantOptions;
  nature: NatureOptions; // planting an area in a Painterly Twilight level
  land: LandOptions; // a landscape that makes itself
  trail: TrailOptions; // a trail with thick forest on both sides
  soak: boolean; // painterly: water makes the ground beside it wet
  watching?: boolean; // painterly: a day passes in the view, as a preview
  snow: SnowPaint; // how deep the Snow tool paints
  copying: Copying;
  group: ReadonlySet<Thing>; // several things chosen with Select
  stamps: Stamp[]; // areas saved to use again
}

/** Every wall there is to choose, and every cliff with a broken edge. */
const cliffs = () => [...tilesets('wall'), ...tilesets('cliff')];
const GROUND_NAMES: [Ground, string][] = [['grass', 'Grass'], ['path', 'Path'], ['water', 'Water'], ['tall', 'Tall grass']];
const TWILIGHT_NAMES: [Ground, string][] = [['grass', 'Grass'], ['deep', 'Forest floor'], ['path', 'Trail'], ['earth', 'Packed earth'], ['rock', 'Rock'], ['wet', 'Wet ground'], ['water', 'Water'], ['tall', 'Tall grass']];
const DIRT = ['No dirt', 'Top corner', 'Right corner', 'Upper right edge', 'Bottom corner', 'Top and bottom', 'Lower right edge', 'All but the left', 'Left corner', 'Upper left edge', 'Left and right', 'All but the bottom', 'Lower left edge', 'All but the right', 'All but the top', 'All dirt'];
const SHORE = ['Open water', 'Upper right', 'Lower right', 'Right', 'Lower left', 'Upper right and lower left', 'Bottom', 'All but the upper left', 'Upper left', 'Top', 'Upper left and lower right', 'All but the lower left', 'Left', 'All but the lower right', 'All but the upper right', 'All round'];

export class Panel {
  private sliding = false; // a slider is in the hand. Drawn anew it would fall out of it, so the panel waits
  private late = false;
  constructor(private readonly root: HTMLElement, private readonly art: Art, /** `held`: a slider still in the hand, so the panel must stay as it is. */ private readonly act: (what: string, value: string, held?: boolean) => void) {
    root.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('button[data-act]');
      if (b) act(b.dataset.act!, b.dataset.v ?? '');
    });
    root.addEventListener('input', (e) => {
      const input = e.target as HTMLInputElement;
      if (input.type === 'range') moved(input), act(input.dataset.act!, input.value, true);
      else if (input.dataset.act) act(input.dataset.act, input.value);
    });
    root.addEventListener('toggle', (e) => folded(e.target as HTMLDetailsElement), true);
    root.addEventListener('change', (e) => { if ((e.target as HTMLInputElement).type === 'range') act('settled', ''); });
    root.addEventListener('pointerdown', (e) => { this.sliding = (e.target as HTMLInputElement).type === 'range'; });
    for (const up of ['pointerup', 'pointercancel']) addEventListener(up, () => { if (!this.sliding) return; this.sliding = false; if (this.late) setTimeout(() => this.late && act('settled', '')); }, true);
    root.addEventListener('pointerup', (e) => { if ((e.target as HTMLInputElement).type === 'range') (e.target as HTMLElement).blur(); }); // the shortcuts work again
  }

  /** `list`: what is wrong with the level, or what is special in it, when that is asked for. */
  show(o: Options, l: Level, picked?: Thing, list = '') {
    if ((this.late = this.sliding)) return;
    const on = document.activeElement as HTMLElement | null, { act, v } = on?.dataset ?? {}, focused = !on || !this.root.contains(on) ? '' : on.id ? `#${on.id}` : act ? `[data-act="${act}"]${v ? `[data-v="${CSS.escape(v)}"]` : ''}` : ''; // what has the keyboard keeps it
    this.root.innerHTML = o.live || o.side === 'level' ? settingsPanel(o, l) : o.side ? list : picked ? this.picked(o, l, picked) : this.tool(o, l);
    this.titled(o, l, picked);
    this.paint(this.root, o, l.look);
    if (focused) this.root.querySelector<HTMLElement>(focused)?.focus({ preventScroll: true });
  }
  /** A tool's own panel folds to its title, which says what is in the hand then. */
  private titled(o: Options, l: Level, picked?: Thing) {
    const h = !picked && !o.live && !o.side && this.root.querySelector('h2'), mini = !!h && !h.closest('.bar') && !!o.mini;
    this.root.classList.toggle('mini', mini);
    if (!h || h.closest('.bar')) return;
    const bar = document.createElement('div'), name = mini ? 'Show the options' : 'Fold away';
    bar.className = 'bar';
    if (mini && o.armed) h.textContent = nameFor(o.thing, l.look);
    this.root.prepend(bar), bar.append(h);
    bar.insertAdjacentHTML('beforeend', `<button class="tiny" data-act="mini" aria-expanded="${!mini}" aria-label="${name}" title="${name}"><svg viewBox="0 0 24 24"><path d="${mini ? 'm6 9 6 6 6-6' : 'm6 15 6-6 6 6'}"/></svg></button>`);
  }
  /** Only what is found, so the search field stays as it is. */
  found(o: Options, l: Level) { const box = this.root.querySelector<HTMLElement>('#found'); if (box) (box.innerHTML = this.results(o, l)), this.paint(box, o, l.look); }
  /** Draws the pictures on the buttons in `root`. */
  paint(root: HTMLElement, o: Options, look: Look) { root.querySelectorAll<HTMLCanvasElement>('canvas[data-art]').forEach((c) => this.draw(c, o, look)); }

  private tool(o: Options, l: Level): string {
    switch (o.mode) {
      case 'select': return this.select(o, l);
      case 'ground': case 'height': case 'trail': case 'random': case 'snow': return l.room ? this.floor(o, l) : `<h2>Land</h2>${tabs('tab', o.mode, [['ground', 'Ground'], ['height', 'Height'], ['snow', 'Snow'], ...((l.look === 'painterly' ? [['trail', 'Trail'], ['random', 'Random']] : []) as [string, string][])])}${o.mode === 'ground' ? this.ground(o, l) : o.mode === 'height' ? this.height(o, l) : o.mode === 'trail' ? trailPanel(o.trail, this.brush(o, l)) : o.mode === 'random' ? landPanel(o.land, this.brush(o, l)) : snowPanel(o, l, this.brush(o, l))}`;
      case 'plants': case 'single': return this.nature(o, l);
      case 'build': return this.build(o, l);
      case 'enemies': return enemyPalette(l, o.armed ? o.thing : undefined, o.dogs);
      case 'goals': return goalPalette(l, o.armed ? o.thing : undefined);
      case 'story': return `<h2>Story</h2>${l.room ? '' : this.stories(o)}${storyPalette(l, o.armed ? o.thing : undefined)}`;
      case 'limits': { const now = o.limits!(); return now.on >= 0 ? limitThing(now) : `<h2>Story</h2>${this.stories(o)}${limitPalette(now)}`; }
      case 'effects': return this.effects(o, l);
      case 'erase': return eraserPanel(o.eraser, l, o.rubbed!());
    }
  }

  private stories = (o: Options) => tabs('tab', o.mode, [['story', 'Pieces'], ['limits', 'No-go areas']]);

  private edges(o: Options) {
    const about = o.auto ? 'Shores and path edges finish themselves.' : o.mode === 'ground' ? 'You choose the exact piece. Nothing around it changes.' : 'Shores and paths keep the look they have now.';
    return `${toggle('auto', 'Automatic edges', o.auto)}<p>${about}</p>`;
  }

  /** The same in every tool that has a brush. */
  private brush = (o: Options, l: Level) => { const b = brushOf(o, l); return b ? brushRow(b) : ''; };

  private floor = (o: Options, l: Level) => `<section><h2>Floor</h2><div class="grid two">${card('floor', 'true', 'Floor', o.floor)}${card('floor', 'false', 'No floor', !o.floor)}</div><p>Walls stand by themselves along the far edges. The near side stays open, so you can see in.</p></section>${this.brush(o, l)}<button class="wide" data-act="settings">Room settings</button>`;

  /** The tilesets to choose from, after the one that was there first. */
  private styles = (act: string, sets: readonly Tileset[], first: string, now?: string) => `<div class="grid">${[card(act, '', first, !now), ...sets.map((s) => card(act, s.id, esc(s.name), s.id === now))].join('')}</div>`;

  private ground(o: Options, l: Level) {
    if (l.look === 'painterly') return `<section><div class="grid">${[...MATERIALS, 'water' as const].map((m) => card('ground', m, m === 'water' ? 'Water' : MATERIAL_NAMES[m], m === o.ground)).join('')}${tilesets('ground').map((s) => card('ground', s.id, esc(s.name), s.id === o.ground)).join('')}</div>
      <p>${o.ground === 'water' ? 'Water joins up by itself and falls over cliffs.' : 'Grounds blend where they meet. Start a stroke on water to turn it into land.'}</p></section>${this.brush(o, l)}${o.ground === 'water' ? toggle('soak', 'Wet banks', o.soak) : ''}`;
    const names = o.ground === 'water' ? SHORE : DIRT, byHand = l.grid.tiles.filter((t) => t.piece).length, joins = o.ground !== 'tall' && !isFloor(o.ground);
    return `<section><div class="grid">${(l.look === 'twilight' ? TWILIGHT_NAMES : GROUND_NAMES).map(([g, name]) => card('ground', g, name, g === o.ground)).join('')}</div>${o.ground === 'tall' ? '<p>Sways in the wind, and bends for the squad, the dogs and blades. Paint grass over it to cut it.</p>' : ''}</section>`
      + (o.auto || !joins || o.ground === 'grass' ? '' : `<section><h3>Piece</h3><div class="grid four">${names.map((n, i) => card('piece', i, '', i === o.piece, n)).join('')}</div></section>`)
      + this.brush(o, l) + fold('land', 'More settings', (joins ? this.edges(o) : '') + (byHand ? `<p>${byHand === 1 ? '1 tile has a look' : `${byHand} tiles have looks`} set by hand.</p><button class="wide" data-act="tidy">Make automatic again</button>` : ''));
  }

  private height(o: Options, l: Level) {
    return `<section>${seg('pull', o.pull, [...(l.look === 'painterly' ? [['hill', 'Mountain'] as [unknown, string]] : []), [true, 'Pull'], [false, 'Level out'], ...((l.look === 'painterly' ? [['climb', 'Climb'], ...(cliffs().length ? [['wall', 'Cliffs']] : [])] : []) as [unknown, string][])])}${o.pull === 'wall' ? this.styles('cliff', cliffs(), 'Rock', o.cliff) + (tileset(o.cliff, 'cliff') ? `<h3>How it bends</h3>${seg('shape', o.shape, [['structured', 'Structured'], ['natural', 'Natural'], ['wild', 'Wild']])}` : '') : ''}${typeof o.pull === 'boolean' && l.look === 'painterly' ? seg('soft', o.soft, [[true, 'Hillside'], [false, 'Cliff']], 'What its edges are like') : ''}<p>${o.pull === 'hill' ? 'Draw along the top of the mountain, or click for a single peak. It rises as you draw.' : o.pull === 'wall' ? `Paint the land that is to have these cliffs. They show where it is higher than what is in front of it.${tileset(o.cliff, 'cliff') ? ' Bends are only in the picture: the squad walks where it did.' : ''}` : o.pull === 'climb' ? 'Drag from low land to high land, with bends if you like. The land rises along the way, so the squad can walk up without stairs.' : o.pull ? 'Grab the land and drag it up or down, one step at a time.' : 'Everything you drag over gets the height you started on.'}</p></section>${o.pull === 'hill' ? mountainPanel(o.hill, !!o.follows?.()) : o.pull === 'climb' ? climbPanel(o.climb) : this.brush(o, l)}${l.look === 'painterly' ? '' : fold('land', 'More settings', this.edges(o))}`;
  }

  private nature(o: Options, l: Level) {
    const painterly = l.look === 'painterly', now = o.mode === 'single' ? 'single' : painterly ? (o.nature.show === 'keep' ? 'keep' : 'area') : o.plants.show === 'wild' ? 'wild' : 'area';
    const inside = now === 'single' ? this.palette(o, l)
      : now === 'keep' ? keepPanel(o.nature, this.brush(o, l)) : now === 'wild' ? wildPanel(l) : painterly ? naturePanel(o.nature, l, this.brush(o, l)) : plantPanel(o, this.brush(o, l));
    return `<h2>Nature</h2>${tabs('tab', now, [['area', 'Area'], ['single', 'Single'], painterly ? ['keep', 'Protect'] : ['wild', 'Wild']])}${inside}`;
  }

  private cards = (o: Options, l: Level, kinds: Placeable[]) => `<div class="grid">${kinds.map((k) => card('thing', k, nameFor(k, l.look), o.armed && (k === o.thing || (isLib(o.thing) && headOf(o.thing) === k)))).join('')}</div>`;

  /** Everything the tool can place. A long list gets search and kinds. */
  private palette(o: Options, l: Level): string {
    const all = allOf(o.mode, !!l.room, l.look);
    if (all.length <= LONG) return this.cards(o, l, all);
    return `<div class="seek"><input id="seek" type="search" data-act="seek" placeholder="Find, such as ${o.mode === 'build' ? 'lamp or tent' : 'tree or moss'}" aria-label="Find something to place" autocomplete="off" spellcheck="false" value="${esc(o.query)}">
      <div class="chips" role="group" aria-label="Kind">${CHIPS[o.mode as 'build' | 'single'].map((c) => `<button data-act="chip" data-v="${c}" aria-pressed="${c === o.chip}">${c}</button>`).join('')}</div></div><div id="found">${this.results(o, l)}</div>`;
  }
  private results(o: Options, l: Level): string {
    const all = allOf(o.mode, !!l.room, l.look), list = shown(all, o.mode, l.look, o.chip, o.query), lately = o.chip === 'All' && !o.query.trim() ? latelyOf(o.lately, all) : [];
    return `${lately.length ? `<section><h3>Used lately</h3>${this.cards(o, l, lately)}</section>` : ''}<section>${lately.length ? '<h3>Everything</h3>' : ''}${list.length ? this.cards(o, l, list) : '<p>Nothing with that name.</p>'}</section>`;
  }

  private build(o: Options, l: Level) {
    const { look } = l, lamps = l.room ? inCategory('Build', true, look) : [];
    return l.room ? `<h2>Build</h2><section><h3>Furniture</h3>${this.cards(o, l, inCategory('Furniture', true))}</section><section><h3>Lamps</h3>${this.cards(o, l, lamps)}</section>` : `<h2>Build</h2>${o.armed && o.thing === 'stairs' && look === 'painterly' && tilesets('stairs').length ? `<section><h3>Kind of stairs</h3>${this.styles('stairs', tilesets('stairs'), 'Stone', o.stairs)}</section>` : ''}${this.palette(o, l)}${look === 'painterly' ? `<p>${MISSING.cabin}</p>` : ''}`;
  }

  private effects(o: Options, l: Level) {
    const inside = !!l.room, { look, things } = l, air = inCategory('Air', inside, look), placed = things.flatMap((t, i) => (isAir(t.kind) ? [{ t, i }] : []));
    return `<h2>Effects</h2>${air.length ? `<section><h3>Light and air</h3>${this.cards(o, l, air)}${look === 'painterly' ? '' : `<p>${things.some((t) => t.kind === 'sunbeam') ? 'Sunbeams shine by day, most in the evening.' : 'A few sunbeams fall by themselves until you place your own.'}</p>`}</section>` : ''}
      <section><h3>Sounds</h3>${this.cards(o, l, inCategory('Sound', inside, look))}<p>${inside ? 'Rain, wind and birds are faint in here, and fireplaces are heard by themselves.' : 'For more than nature brings by itself. The ring shows how far it is heard.'}</p></section>
      ${placed.length ? fold('air', 'Light and air in this level', placed.map(({ t, i }) => `<button class="wide lv" data-act="air-goto" data-v="${i}">${esc(t.air?.name || CATALOGUE[t.kind].name)}<i>${t.air?.on === false ? 'Hidden' : ''}</i></button>`).join('')) : ''}
      ${inside ? '' : '<button class="wide" data-act="settings">For the whole level: Level settings</button>'}`;
  }

  /** Nothing is picked: what there is, and the areas that can be used again. */
  private select(o: Options, l: Level) {
    if (o.group.size) return `<section>${heading(`${o.group.size} things chosen`).replace('data-act="done"', 'data-act="group-none"')}${acts('copy', 'remove').replace('data-act="copy"', 'data-act="group-copy"').replace('data-act="remove"', 'data-act="group-less"')}<p>Drag one of them, or use the arrow keys, to move them all. Shift and drag makes copies.</p></section>`;
    if (!l.room && (o.copying.stamp || o.copying.area)) return areaPanel(o.copying, l, o.stamps);
    const count = (c: Category) => l.things.filter((t) => CATALOGUE[t.kind].category === c).reduce((n, t) => n + (t.group ? headCount(t.group) : 1), 0);
    return `<section><h2>Nothing picked</h2><p>Click something in the ${l.room ? 'room' : 'level'} to change it, or drag it to move it.${l.room ? '' : ' Drag over the ground to pick an area you can copy.'}</p></section>${l.room ? '' : `<section><h3>In this level</h3><dl><dt>${count('Enemies')}</dt><dd>enemies</dd><dt>${count('Plants') + l.things.filter((t) => isFlora(t.kind)).length}</dt><dd>${l.look === 'painterly' ? 'plants and props' : 'plants'}</dd><dt>${l.grid.w} × ${l.grid.h}</dt><dd>tiles</dd></dl></section>`}<button class="wide" data-act="special">Special things: where they are</button>${l.room ? '' : savedAreas(o.stamps)}`;
  }

  /** The settings of the thing that is picked, whichever tool picked it. */
  private picked(o: Options, l: Level, picked: Thing) {
    if (isStory(picked.kind)) return storyThing(l, picked, o.aim, o.steps?.of === picked ? o.steps.pick.chosen : undefined);
    if (isEnemy(picked.kind)) return enemyThing(l, picked, o.aim);
    if (isSecret(picked.kind)) return secretThing(l, picked);
    if (isAir(picked.kind)) return airPanel(picked);
    if (isFlora(picked.kind)) return floraPanel(picked);
    if (isPlaced(picked.kind)) return lampPanel(picked);
    if (isSound(picked.kind)) return soundThing(o, picked);
    const plant = CATALOGUE[picked.kind].category === 'Plants';
    const only = ONLY_ONE.includes(picked.kind);
    return `<section>${heading(CATALOGUE[picked.kind].name)}${acts(plant && 'flip', furnitureBack(picked.kind) && 'turn', !only && 'copy', canErase(picked) && 'remove')}
      ${picked.kind === 'cabin' ? `<button class="wide go" data-act="inside">${picked.inside ? 'Edit the inside' : 'Make the inside your own'}</button><p>${picked.inside ? 'The squad goes in through the door.' : 'Until you do, the squad finds the usual cabin room behind the door.'}</p>` : ''}${canErase(picked) ? '' : `<p>${picked.kind === 'mat' ? 'The squad comes in and goes out here.' : 'The squad starts here when the level begins.'}</p>`}</section>${plant ? plantLook(picked) : ''}`;
  }

  private draw(c: HTMLCanvasElement, o: Options, look: Look) {
    const [act, v, colour] = c.dataset.art!.replace(':lib:', ':lib|').split(':').map((s) => s.replace('lib|', 'lib:')), a = this.art, ctx = () => c.getContext('2d')!;
    const put = (cut: Cut, x = 0, y = 0) => ctx().drawImage(cut.img, cut.x, cut.y, cut.w, cut.h, x, y, cut.w, cut.h);
    const size = (w: number, h: number, shown: number) => { c.width = w; c.height = h; c.style.height = `${shown}px`; };
    if (act === 'land-idea') return; // main.ts draws them, one after the other
    if (act === 'stamp') {
      const s = v === 'hand' ? o.copying.stamp! : o.stamps[+v];
      miniature(c, asLevel(s), a, v === 'hand' ? 400 : 200, v === 'hand' ? 240 : 128);
      c.className = 'mini';
    } else if (act === 'ground' && look === 'painterly' && (isGround(v) || v === 'water')) drawGround(c, a, v);
    else if (act === 'cliff' || act === 'stairs' || (look === 'painterly' && isClimb(v))) miniature(c, sampleOf(act === 'cliff' ? 'wall' : act === 'stairs' ? 'stairs' : (v as Climb), act === 'thing' ? undefined : v), a, 72, 60), (c.style.height = '60px');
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
    } else if (act === 'snow' && look === 'painterly') drawSnow(c, a, v === 'undefined' ? undefined : (+v as SnowPaint));
    else if (act === 'snow') {
      size(64, 48, 48);
      put(a.valley(look, 0));
      const snow = snowSample(+v as 0);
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
/** A bit of land with a cliff or a way up on it, for its card. */
function sampleOf(kind: Climb | 'wall', set?: string): Level {
  // Pieces of a cliff only stand where the cliff is as high as they are, with land in front of it.
  const steps = kind === 'wall' ? tileset(set, 'cliff')?.rows[0].steps : undefined;
  if (steps) return sample(4, Array.from({ length: 16 }, (_, i): IsoTile => ({ h: i < 12 && i % 4 < 3 ? steps : 0, ground: 'grass', wall: set })));
  const deep = kind === 'gentle' ? 2 : 1, tiles: IsoTile[] = Array.from({ length: 2 * (2 + deep) }, (_, i): IsoTile => {
    const y = i >> 1, up = kind === 'wall' ? 2 : y ? 0 : 1;
    if (kind === 'wall' || !y || y > deep) return { h: up, ground: 'grass', ...(set ? { wall: set } : {}) };
    return { h: 0, ground: kind === 'stairs' ? 'stairs' : 'grass', ramp: 'N', ...(kind === 'stairs' ? (set ? { steps: set } : {}) : { slope: kind === 'slope' ? 'steep' : y === 1 ? 'high' : 'low' }) };
  });
  return sample(2, tiles);
}
const sample = (w: number, tiles: IsoTile[]) => ({ name: '', look: 'painterly', grid: { w, h: tiles.length / w, tiles, soil: new Uint8Array((w + 1) * (tiles.length / w + 1)).fill(2) }, things: [] }) as unknown as Level;
/** Small art is shown bigger, by a whole number. */
const shownHeight = (cut: Cut, furniture = false) => (furniture ? Math.min(64, cut.h) : cut.h <= 14 ? cut.h * 3 : cut.h <= 32 ? cut.h * 2 : Math.min(60, cut.h));
