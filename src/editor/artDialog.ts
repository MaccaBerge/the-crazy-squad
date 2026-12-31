// The art library's window: new art that waits, each piece in a real scene with its description beside it, and what is in the
// library already. It shows and asks; library.ts does the work.

import { GROUPS, LIMITS, libId, readCard, toFlora, type Card, type Group } from '../library/card';
import { trialLevel } from './artTrial';
import type { Level } from '../world/levelFile';
import { carry, forEach, partsOf, upright, type PartOf } from '../library/carry';
import { floorFor, type Side } from '../library/mask';
import { EFFECTS, FAR, HEARD, MOST, solidFields, tidyAction, usualGlow, usualGrowth, type Action, type EffectKind, type Glow } from '../library/extras';
import { frameOf, isDrawn, isRound, POINTS, reframed, turnOf, type Box, type Solid } from '../library/shapes';
import { snapShape, snapSpot } from './snap';
import { caught, copyAll, inClip, itemsIn, layAll, liftAll, moveAll, removeAll, saying, type Clip, type Item, type Kind } from './choice';
import { asPoints, canLose, cursorOf, dragged, fitTo, gripAt, GROUND, made, madeOn, PICTURE, rounded, shifted, turnedBy, turnTo, without, type Ready } from './shapeTool';
import { casts } from '../world/painterly/parts';
import type { Material } from '../world/painterly/materials';
import type { Loop } from '../world/levelSound';
import { decode, encode } from '../library/intake';
import { isAhead } from '../library/mine';
import { report, type Pixels } from '../library/picture';
import { pictureOf } from '../library/pictures';
import type { Art } from './art';
import type { Hub } from './github';
import { download } from './store';
import { artHint, EFFECT_NAMES, shapesIn, effectsIn, GROUP_LISTS, GROUP_NAMES, floorsIn, lightsIn, many, masksIn, pasting, sectionOf, sections, type Flag, type Part, type Section, type Shown } from './artForm';
import { type MoreMenu, type Row } from './chrome';
import { hintHtml } from './hint';
import { banded, clicked, swept, towards, type Choice } from './listChoice';
import { ArtScene, type Backdrop, type Held, type SceneGround, type SceneHour } from './artScene';
import { alike, ArtHistory, waits, type Place } from './artHistory';
import { asksSame, ready, type Library, type New } from './library';
import type { Command } from './shortcuts';
import { folded, moved } from './widgets';
import { CTRL, esc } from './html';

const BACK = '<svg viewBox="0 0 24 24"><path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/></svg>', FORTH = '<svg viewBox="0 0 24 24"><path d="m16 5 4 4-4 4M20 9H10a5 5 0 0 0 0 10h3"/></svg>';
const VIEW = 'crazy-squad/art-view', FORMS = ['sketch', 'unsketch', 'sketched', 'shape', 'again', 'fit', 'form', 'bent', 'unpoint', 'as'];
const CROSS = '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>', DOTS = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>', PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z" fill="currentColor"/></svg>';
const LESS = '<svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg>', MORE = '<svg viewBox="0 0 24 24"><path d="M6 12h12M12 6v12"/></svg>';
/** Which of the library to show. */
const WHICH = { all: 'All', ahead: 'Not in the game', changed: 'Not saved', away: 'Put away' } as const;

export interface ArtHooks {
  /** The library changed: the level and the tools show it. */
  changed: () => Promise<void>;
  /** Plays a sound to listen to, or none. */
  listen: (loop?: Loop) => void;
  /** How many of these there are in the levels here. */
  uses: (id: string) => number;
  /** Takes it in the hand, to place it. Undefined when the level that is open can't have it. */
  place?: (id: string) => void;
  /** Plays a level with these in it as they are now, and comes back here after. */
  tryOut: (level: Level, art: { card: Card; png: Uint8Array }[]) => void;
  closed: () => void;
  /** Whether this person may add to the library, and change what is in it. */
  may: () => boolean;
  /** The name of a button with its shortcut. */
  tip: (name: string, c: Command) => string;
  /** The keys of a shortcut, for a menu. */
  keys: (c: Command) => string;
  /** The page of Settings with GitHub and the art folder. */
  settings: () => void;
}

interface Edit { card: Card; pixels?: Pixels; changed: boolean }

export class ArtDialog {
  private tab: 'new' | 'library' = 'new';
  private at?: string; // a key in the inbox, or an id in the library
  /** Those from the library that were opened. What is changed and not saved stays here while others are looked at. */
  private readonly edits = new Map<string, Edit>();
  /** The sections that are open. They stay open until they are closed. */
  private readonly opened = new Set<Section>(['basics']);
  /** The one of them that was used last: the picture shows it, and is dragged for it. */
  private open_?: Part = 'basics';
  private picks: Partial<Record<Part, number>> = {};
  /** The shape, the light or the effect that is set now. */
  private get pick() { return this.picks[this.open_ ?? 'basics'] ?? 0; }
  private set pick(i: number) { this.picks[this.open_ ?? 'basics'] = i; }
  private point?: number; // of a drawn shape
  /** Several things on the picture, chosen with a square round them. */
  private group: ReadonlySet<Item> = new Set();
  private readonly steps: ArtHistory;
  private held?: { move: (p: Held) => void; up?: () => void }; // what the pointer drags in the scene
  /** Several chosen at once, by key or id, and the change that waits for them. */
  private chosen?: Set<string>;
  private ticking = false; // chosen with a box on every picture
  private from?: string; // where a stretch of them begins
  private how = { shift: false, add: false }; // held at the last click on one
  private drawn?: Choice; // what a drag over them has chosen
  private dragged = false; // a square was drawn, so the click that ends it is none
  private bulk: Record<string, unknown> = {};
  /** Shapes, lights and effects that were copied, to put on any picture. */
  private clip?: Clip;
  private copied?: { card: Card; on: Set<PartOf> };
  private hears?: Loop;
  private said = '';
  private query = '';
  private which: keyof typeof WHICH = 'all';
  private adding?: Part; // the section where a shape is being chosen
  private looking = false; // the box behind "View…" is open
  private fresh = false; // something was opened or added on the right
  private far = true; // the list goes to the one that is shown
  private scene?: ArtScene;
  private shown?: string; // what the scene shows now
  private readonly pics = new Map<string, HTMLCanvasElement>();
  private working = false;

  constructor(private readonly root: HTMLDialogElement, private readonly art: Art, private readonly lib: Library, private readonly on: ArtHooks, private readonly menus: MoreMenu, private readonly hub?: Hub) {
    hub?.listen((said) => { if (said && this.root.open) this.said = said; this.refresh(); });
    this.steps = new ArtHistory(() => ({ inbox: new Map(lib.inbox.map((n) => [n.key, waits(n)])), edits: new Map([...this.edits].flatMap(([id, e]) => (e.changed ? [[id, e.card] as const] : []))), shelf: new Map(lib.shelf.map((c) => [c.id, c])), bulk: JSON.stringify(this.bulk) }));
    root.innerHTML = `<header><h2 id="arttitle">Art library</h2><div class="seg arttabs" role="tablist"></div><p role="status"></p><button class="tiny" data-do="back" aria-label="Undo">${BACK}</button><button class="tiny" data-do="forth" aria-label="Redo">${FORTH}</button><button class="tiny" data-do="close" aria-label="Close" title="Close">${CROSS}</button></header>
      <div class="artcol"><div class="arttop"></div><div class="artlist"></div><div class="artfoot"></div></div>
      <div class="artmid"><div class="artscene" tabindex="0" aria-label="The picture. Drag in it, or use the arrow keys, to set what is open on the right."></div><div class="arthint"></div><div class="artlook box pop" hidden></div><div class="artview artfoot"></div></div>
      <div class="artcol"><div class="artcard"></div><div class="artdo artfoot"></div></div><input type="file" multiple accept=".png,.json,.zip" hidden>`;
    for (const what of ['pointerdown', 'focusin', 'click', 'input', 'change']) root.addEventListener(what, (e) => this.turnTo(e.target as Element), true);
    root.addEventListener('click', (e) => {
      if (e.target === root) return root.close(); // beside it
      if (this.looking && !(e.target as Element).closest('.artlook, [data-do=look]')) (this.looking = false), this.views();
      if (this.dragged) return void (this.dragged = false);
      const b = (e.target as Element).closest<HTMLElement>('[data-do]');
      this.how = { shift: e.shiftKey, add: e.metaKey || e.ctrlKey };
      if (!e.detail && this.chosen && !this.ticking && b?.matches('.artlist .pic')) return; // Space, which moves the view, never lets go of them
      if (b?.dataset.do === 'menu') this.menus.show(b, this.rows(b.dataset.v!)); else if (b) void this.click(b.dataset.do!, b.dataset.v ?? '');
    });
    this.part('.artlist').addEventListener('pointerdown', (e) => this.square(e));
    root.addEventListener('input', (e) => { const i = e.target as HTMLInputElement; if (i.id === 'artquery') (this.query = i.value), this.tiles(); if (i.type === 'range') moved(i), this.slide(i.dataset.act!, +i.value, false); });
    root.addEventListener('change', (e) => {
      const i = e.target as HTMLInputElement;
      if (i.type === 'file') { void this.bring([...(i.files ?? [])]); i.value = ''; } else if (i.type === 'range') this.slide(i.dataset.act!, +i.value, true); else if (i.id === 'artwhich') (this.which = i.value as keyof typeof WHICH), this.list(); else if (i.dataset.f) void this.field(i.dataset.f, i.value);
    });
    root.addEventListener('toggle', (e) => { const d = e.target as HTMLDetailsElement; if (d.dataset?.fold) folded(d); }, true);
    root.addEventListener('cancel', (e) => { if (this.looking) e.preventDefault(), (this.looking = false), this.views(); else if (this.chosen) e.preventDefault(), void this.click('single', ''); else if (this.scene?.sketch || this.group.size) e.preventDefault(); });
    root.addEventListener('close', () => { this.scene?.stop(), (this.shown = undefined), this.letGo(), (this.looking = false), this.hush(), this.on.closed(); });
  }
  private part = <T extends HTMLElement = HTMLElement>(s: string) => this.root.querySelector<T>(s)!;
  get open() { return this.root.open; }

  show(id?: string) {
    (this.said = ''), (this.far = true);
    if (id) (this.query = ''), (this.which = 'all'), (this.tab = 'library'), (this.at = id), (this.picks = {});
    else this.tab = this.lib.inbox.length || !this.lib.shelf.length ? 'new' : 'library';
    this.back();
  }
  /** Opens it where it was. */
  back() {
    if (!this.root.open) this.root.showModal();
    this.scene ??= new ArtScene(this.part('.artscene'), this.art, { down: (p) => this.grab(p), twice: (p) => this.twice(p), move: (p) => this.held?.move(p), up: () => { const { held } = this; (this.held = undefined), (this.scene!.guides = undefined), held?.up?.(); if (held) void this.settle(); }, miss: () => this.release(), key: (...how) => this.nudge(...how), over: (p) => this.cursor(p) });
    if (localStorage.getItem(VIEW) === 'level') this.scene.turn(false);
    this.scene.start();
    void this.draw();
  }
  /** The inbox or the library changed behind it. */
  refresh() { if (!this.working && !this.held && !this.dirty) this.steps.sync(); if (this.root.open) void this.draw(); }
  async bring(files: File[]) {
    if (!files.length) return;
    if (!this.root.open) this.show();
    this.tab = 'new';
    try { const before = new Set(this.lib.inbox.map((n) => n.key)), n = await this.lib.bring(files), had = Math.min(n, this.lib.had), came = n - had; (this.said = n ? [came && `${came === 1 ? '1 asset' : `${came} assets`} came in.`, had && `${had === 1 ? '1 is' : `${had} are`} in the library already.`].filter(Boolean).join(' ') : 'There is no art in that. It takes pictures (PNG) with their descriptions, or a ZIP file with both.'), (this.at = this.lib.inbox.find((k) => !before.has(k.key))?.key ?? this.at); } catch (e) { this.said = (e as Error).message; }
    void this.draw();
  }

  private get edit(): Edit | undefined { return this.tab === 'library' ? this.edits.get(this.at ?? '') : undefined; }
  private get picked(): New | undefined { return this.tab === 'new' ? this.lib.inbox.find((n) => n.key === this.at) ?? this.lib.inbox[0] : undefined; }

  // ---------- what it shows ----------

  private async draw() {
    const { lib } = this, list = lib.inbox, good = list.filter(ready).length;
    this.part('.arttabs').innerHTML = ([['library', 'Library'], ['new', `New${list.length ? ` (${list.length})` : ''}`]] as const).map(([v, name]) => `<button role="tab" data-do="tab" data-v="${v}" aria-selected="${v === this.tab}" aria-pressed="${v === this.tab}">${name}</button>`).join('');
    this.tell(this.said || (this.tab === 'new' && list.length ? (good === list.length ? 'All of them follow the rules.' : `${good} of ${list.length} can be added now.`) : ''));
    if (this.tab === 'library') {
      const card = lib.cardOf(this.at ?? '') ?? lib.shelf[0], was = card && this.edits.get(card.id);
      if (card && !was?.changed) this.edits.set(card.id, { card: { ...card }, pixels: was?.card.rev === card.rev ? was.pixels : undefined, changed: false });
      for (const [id, e] of this.edits) if (id !== card?.id && !e.changed) this.edits.delete(id);
      this.at = card?.id;
    }
    if (this.hears && this.now?.sound?.loop !== this.hears) this.hush();
    for (const [p, all] of [['ground', shapesIn], ['floor', floorsIn], ['mask', masksIn], ['lights', lightsIn], ['effects', effectsIn]] as const) { const n = all(this.now ?? {}).length; this.picks[p] = n ? Math.min(this.picks[p] ?? 0, n - 1) : 0; } // -1: none
    const button = (what: string, name: string, c: Command, can: boolean) => { const b = this.part<HTMLButtonElement>(`[data-do=${what}]`); (b.disabled = !can), (b.title = this.on.tip(name, c)); };
    button('back', 'Undo', 'undo', this.steps.canUndo), button('forth', 'Redo', 'redo', this.steps.canRedo);
    this.list(), this.form(), this.views();
    await this.stage();
  }

  /** What it says at the top. */
  private tell(text: string) { const p = this.part('header p'); (p.textContent = text), (p.title = text); }
  private list() {
    const { lib, chosen } = this, isNew = this.tab === 'new', n = isNew ? lib.inbox.length : lib.shelf.length, top = this.part('.arttop'), several = n > 1 && this.on.may(), good = lib.inbox.filter(ready).length;
    // The search field stays as it is while its words are typed.
    if (top.dataset.for !== `${this.tab} ${n > 8}`) (top.dataset.for = `${this.tab} ${n > 8}`), (top.innerHTML = `${!isNew && n > 8 ? `<input id="artquery" type="search" placeholder="Find in the library" aria-label="Find in the library" autocomplete="off" spellcheck="false" value="${esc(this.query)}">` : ''}<div class="row"></div>`);
    top.querySelector('.row')!.innerHTML = `${isNew || n <= 8 ? '' : `<select id="artwhich" aria-label="Which to show">${Object.entries(WHICH).map(([v, name]) => `<option value="${v}"${v === this.which ? ' selected' : ''}>${name}</option>`).join('')}</select>`}${!several ? '' : chosen ? '<button class="wide" data-do="every">Choose all</button><button class="wide" data-do="single">Done</button>' : `<button class="wide" data-do="several" title="Or hold ${CTRL} or Shift and click them">Choose several</button>`}`;
    top.hidden = !top.querySelector('input, select, button');
    this.part('.artcol .artfoot').innerHTML = `${isNew ? '' : this.github()}<div class="row"><button class="wide" data-do="menu" data-v="add" aria-haspopup="menu">Add art…</button>${isNew && good > 1 && this.on.may() && !chosen ? `<button class="wide" data-do="all">Add all ${good}</button>` : ''}${isNew ? '' : `<button class="tiny" data-do="menu" data-v="out" aria-haspopup="menu" aria-label="More" title="More">${DOTS}</button>`}</div>`;
    this.tiles();
  }
  /** The pictures, under a heading for each kind. */
  private tiles() {
    const box = this.part('.artlist'), { scrollTop } = box, { lib } = this, focus = box.contains(document.activeElement), groups: [string, string[]][] = [];
    if (this.tab === 'new') {
      const all = lib.inbox.map((n) => { const stops = n.remarks.filter((r) => r.stops).length; return { n, state: stops ? 'no' : n.remarks.length ? 'look' : 'ok', what: stops ? (stops === 1 ? '1 thing to fix' : `${stops} things to fix`) : n.remarks.length ? 'Have a look' : 'Ready' }; });
      for (const [state, name] of [['ok', 'Ready'], ['look', 'Have a look'], ['no', 'To put right']]) groups.push([state === 'look' ? `${name}<button class="wide small" data-do="seen" title="They are fine as they are">Dismiss all</button>` : name, all.filter((a) => a.state === state).map(({ n, what }) => this.tile(n.key, String(n.draft.name || n.stem), state === 'ok' ? '' : state, what, n === this.picked))]);
    } else {
      const words = this.query.trim().toLowerCase(), changed = (c: Card) => !!this.edits.get(c.id)?.changed;
      const list = this.grouped(lib.shelf).filter((c) => (!words || `${c.name} ${c.id} ${c.group} ${GROUP_NAMES[c.group]} ${c.words.join(' ')}`.toLowerCase().includes(words)) && (this.which === 'all' || (this.which === 'away' ? !!c.retired : this.which === 'changed' ? changed(c) : isAhead(c))));
      for (const g of GROUPS) groups.push([GROUP_LISTS[g], list.filter((c) => c.group === g).map((c) => this.tile(c.id, c.name, changed(c) ? 'no' : c.retired ? 'off' : isAhead(c) ? (this.hub?.isSent(c) ? 'sent' : 'look') : '', changed(c) ? 'Changed, not saved' : c.retired ? 'Put away' : isAhead(c) ? (this.hub?.isSent(c) ? 'Sent to GitHub' : 'Not in the game yet') : c.of && lib.cardOf(c.of) ? `A look of ${lib.cardOf(c.of)!.name}` : '', c.id === this.at))]);
    }
    box.innerHTML = groups.map(([name, all]) => (all.length ? `<section><h3>${name}</h3><div class="grid">${all.join('')}</div></section>` : '')).join('') || `<p>${this.tab === 'new' ? 'Nothing here now. Drag a ZIP or a picture onto the editor, or press Add art.' : lib.shelf.length ? 'Nothing like that here.' : 'Nothing here yet.'}</p>`;
    box.scrollTop = scrollTop;
    if (focus) this.tileOf(this.at ?? this.picked?.key)?.focus({ preventScroll: true });
    if (this.far) (this.far = false), box.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'center' });
    for (const c of box.querySelectorAll<HTMLCanvasElement>('canvas[data-pic]')) void this.thumb(c, c.dataset.pic!);
  }
  /** What waits for the game, and the way there. */
  private github() {
    const { hub, lib } = this, fresh = lib.ahead.filter((c) => !hub?.isSent(c)).length, n = lib.ahead.length;
    if (hub?.ready && hub.code) return `<p>Type this code on GitHub, and approve:</p><b class="artcode">${esc(hub.code)}</b><div class="row"><button class="wide" data-do="code">Copy the code</button><button class="wide" data-do="uncode">Cancel</button></div>`;
    if (!n) return '';
    const does = !hub?.ready ? '<button class="wide small" data-do="pack" title="A ZIP file, for whoever puts art in the game">Save a ZIP</button>' : !hub.who ? '<button class="wide small" data-do="connect" title="Connect to GitHub once, and art can be sent into the game from here">Connect</button>' : fresh ? '<button class="wide small" data-do="send" title="Send them to GitHub, on the way into the game">Send them</button>' : '';
    return `<div class="artwaits"><i class="${fresh ? 'look' : 'sent'}"></i><span>${fresh || !hub?.who ? `${fresh || n} not in the game yet` : `${n} sent to the game`}</span>${does}</div>`;
  }
  private tile = (key: string, name: string, state: string, what: string, on: boolean) => `<button class="pic${state === 'off' ? ' off' : ''}" data-do="pick" data-v="${esc(key)}" aria-pressed="${this.chosen ? this.chosen.has(key) : on}"${what ? ` title="${esc(what)}"` : ''}>${this.ticking ? '<i class="tick"></i>' : ''}${state && state !== 'off' ? `<i class="dot ${state}"></i>` : ''}<canvas data-pic="${esc(key)}"></canvas><span>${esc(name)}</span></button>`;
  /** What is behind the "…" buttons. */
  private rows(of: string): Row[] {
    const { lib, hub } = this, may = this.on.may(), n = this.picked, e = this.edit, d = this.now ?? {}, go = (name: string, what: string, v = '', more: Partial<Row> = {}): Row => ({ name, run: () => void this.click(what, v), ...more }), use = (...rows: (Row | false | undefined)[]) => rows.filter((r): r is Row => !!r);
    if (of === 'add') return use(go('Open files', 'files'), go('Copy the rules for ChatGPT', 'rules'), lib.inbox.some((k) => k.remarks.length) && go('Copy what to fix', 'tell'), lib.canChoose && go(lib.folder ? 'Change the art folder' : 'Choose the art folder', 'folder'));
    if (of === 'out') return use(lib.ahead.length > 0 && go('Save the new ones as a ZIP', 'pack'), !!hub?.who && lib.ahead.length > 0 && !lib.ahead.some((c) => !hub.isSent(c)) && go('Send again', 'send'), !!hub?.number && go('See it on GitHub', 'pull'), !!hub?.ready && !hub.who && !hub.code && go('Connect to GitHub', 'connect'), { name: 'GitHub and the art folder', run: () => (this.root.close(), this.on.settings()) });
    if (of === 'gives') return use(lightsIn(d).length < MOST.lights && { name: 'Light', run: () => ((this.open_ = 'lights'), void this.click('more', '')) }, ...(effectsIn(d).length < MOST.effects ? EFFECTS.map((k) => ({ name: EFFECT_NAMES[k], run: () => ((this.open_ = 'effects'), void this.click('effect', k)) })) : []), !d.sound && { name: 'Sound', run: () => void this.field('loop', lightsIn(d).length ? 'fire' : 'creak') });
    const copies = this.card && !this.chosen ? go('Copy these settings', 'copy', '', { keys: this.on.keys('copy') }) : undefined;
    if (of === 'one') return use(copies, !!n && n.remarks.some((r) => !r.stops) && go('Dismiss “Have a look”', 'fine'), !!n?.hidden && go('Show what was dismissed', 'unfine'), !!n && go('Leave it out', 'drop', '', { danger: true, keys: this.on.keys('remove') }), !!e && may && go(e.card.retired ? 'Offer it again' : 'Put it away', 'retire', '', { danger: !e.card.retired, keys: this.on.keys('remove') }));
    const all = this.each();
    return use(all.length > 1 && (all.every(({ c }) => (c.of ?? c.id) === (all[0].c.of ?? all[0].c.id)) ? go('Split them into assets of their own', 'split') : go(`Make them looks of “${this.first(all).name}”`, 'join')), all.length > 0 && (this.tab === 'new' ? go('Leave them out', 'dropall', '', { danger: true }) : go(all.every(({ c }) => c.retired) ? 'Offer them again' : 'Put them away', 'awayall', '', { danger: true })));
  }
  /** By name, with the looks of a thing right after it. */
  private grouped(all: Card[]) { const head = (c: Card) => { const of = c.of ?? c.back; return (of && this.lib.cardOf(of)) || c; }; return [...all].sort((a, b) => head(a).name.localeCompare(head(b).name) || +!!(a.of ?? a.back) - +!!(b.of ?? b.back) || a.name.localeCompare(b.name)); }
  private tileOf(key?: string) { return [...this.part('.artlist').querySelectorAll<HTMLElement>('.pic')].find((b) => b.dataset.v === key); }
  private get choice(): Choice { return { chosen: this.chosen, at: this.at ?? this.picked?.key, from: this.from, ticking: this.ticking }; }
  private choose({ chosen, at, from }: Choice) {
    if (!chosen) this.bulk = {};
    (this.chosen = chosen && new Set(chosen)), (this.at = at), (this.from = from), (this.picks = {}), (this.adding = undefined);
  }
  /** Draws a square round pictures to choose them: from beside them, or from anywhere with ⌘. A click beside them lets go. While they
   * are ticked, a drag from one to another ticks all between, as on a phone. The list scrolls along near its edges. */
  private square(e: PointerEvent) {
    const box = this.part('.artlist'), add = e.metaKey || e.ctrlKey, edge = box.getBoundingClientRect(), on = (e.target as Element).closest<HTMLElement>('.pic'), first = this.ticking && !add ? on?.dataset.v : undefined;
    this.dragged = false;
    if (e.button || e.pointerType === 'touch' || (on ? !add && first === undefined : (e.target as Element).closest('button')) || e.clientX > edge.left + box.clientWidth) return;
    const here = (q: { clientX: number; clientY: number }) => [q.clientX - edge.left, q.clientY - edge.top + box.scrollTop], from = here(e), before = this.choice, keeps = add || e.shiftKey, all = [...box.querySelectorAll<HTMLElement>('.pic')];
    if (!on) e.preventDefault(); // no text is marked
    let last: PointerEvent | undefined, line: HTMLElement | undefined, going = false;
    const draw = () => {
      if (!last || !this.root.open) return;
      // The nearer the edge, and past it, the faster. One that begins at an edge scrolls only when it goes that way.
      const up = edge.top + 48 - last.clientY, down = last.clientY - (edge.bottom - 48);
      if (going) box.scrollTop += up > 0 && last.clientY < e.clientY ? -Math.min(18, 2 + up / 5) : down > 0 && last.clientY > e.clientY ? Math.min(18, 2 + down / 5) : 0;
      const [x, y] = here(last), [l, t, w, h] = [Math.min(x, from[0]), Math.min(y, from[1]), Math.abs(x - from[0]), Math.abs(y - from[1])];
      going ||= Math.hypot(w, h) > 5 && this.on.may();
      if (going && first === undefined && !line) (line = document.createElement('i')), (line.className = 'artband'), box.append(line);
      let now: Choice | undefined;
      if (going && first !== undefined) {
        // The one under the pointer, or the nearest in sight. Rows count for more than columns.
        const px = last.clientX, py = Math.max(edge.top + 1, Math.min(edge.bottom - 1, last.clientY)), far = (b: HTMLElement) => { const q = b.getBoundingClientRect(); return Math.max(q.left - px, px - q.right, 0) + 4 * Math.max(q.top - py, py - q.bottom, 0); };
        now = swept(all.map((b) => b.dataset.v!), before, first, all.map((b) => [b, far(b)] as const).reduce((m, k) => (k[1] < m[1] ? k : m))[0].dataset.v!);
      }
      if (line) {
        const hit = all.filter((b) => { const q = b.getBoundingClientRect(), [left, top] = here({ clientX: q.left, clientY: q.top }); return left < l + w && left + q.width > l && top < t + h && top + q.height > t; });
        line.style.cssText = `left:${Math.max(0, l)}px;top:${Math.max(0, t)}px;width:${Math.min(w, box.clientWidth - l)}px;height:${Math.min(h, box.scrollHeight - t)}px`;
        now = banded(before, hit.map((b) => b.dataset.v!), keeps);
      }
      if (now) { const { chosen, at } = (this.drawn = now); for (const b of all) b.setAttribute('aria-pressed', String(chosen ? chosen.has(b.dataset.v!) : b.dataset.v === at)); if (chosen && this.chosen) this.part('.artcard h2').textContent = `${chosen.size} chosen`; }
      tick = requestAnimationFrame(draw);
    };
    let tick = 0;
    const stop = new AbortController(), move = (q: PointerEvent) => { const begins = !last; (last = q), begins && draw(); };
    const done = (q: PointerEvent) => {
      stop.abort(), cancelAnimationFrame(tick);
      if (going) line?.remove(), (this.dragged = true), setTimeout(() => (this.dragged = false)), q.type === 'pointerup' ? void this.click('band', '') : this.tiles();
      else if (!on && this.chosen && !this.ticking && q.type === 'pointerup') void this.click('single', '');
    };
    addEventListener('pointermove', move, stop), addEventListener('pointerup', done, stop), addEventListener('pointercancel', done, stop);
  }
  /** The arrow keys in the list. */
  private walk(e: KeyboardEvent) {
    const all = [...this.part('.artlist').querySelectorAll<HTMLElement>('.pic')], to = all[towards(all.map((b) => b.getBoundingClientRect()), all.findIndex((b) => b === document.activeElement), e.key)];
    if (!to) return;
    if (this.ticking && !e.shiftKey) return to.focus(); // Space ticks it
    (this.how = { shift: e.shiftKey, add: false }), void this.click('pick', to.dataset.v!).then(() => this.tileOf(to.dataset.v)?.scrollIntoView({ block: 'nearest' }));
  }
  /** What the list shows now, in its order. */
  private get listed(): string[] { return [...this.part('.artlist').querySelectorAll<HTMLElement>('[data-v]')].map((b) => b.dataset.v!); }
  private async thumb(to: HTMLCanvasElement, key: string) {
    const n = this.lib.inbox.find((k) => k.key === key), mark = n ? key : `${key}:${this.lib.cardOf(key)?.rev}`;
    let pic = this.pics.get(mark);
    if (!pic || n) {
      const pixels = n ? n.pixels : await this.pixelsOf(key), wide = n ? showable(n)?.frame[0] ?? pixels?.w : this.lib.cardOf(key)?.frame[0];
      if (!pixels) return;
      pic = document.createElement('canvas');
      (pic.width = Math.min(wide!, pixels.w)), (pic.height = pixels.h);
      pic.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels.px), pixels.w, pixels.h), 0, 0);
      this.pics.set(mark, pic);
    }
    (to.width = pic.width), (to.height = pic.height), to.getContext('2d')!.drawImage(pic, 0, 0);
  }
  private pixelsOf = async (id: string) => { try { return await decode(new Uint8Array(await (await fetch(pictureOf(libId(id)))).arrayBuffer())); } catch { return undefined; } };

  /** What is known of the one that is shown. */
  private get now(): Partial<Card> | undefined { return (this.picked?.draft ?? this.edit?.card) as Partial<Card> | undefined; }
  private get card(): Card | undefined { return this.picked ? this.picked.card : this.edit?.card; }

  /** The description, and what to do with it. */
  private form() {
    const box = this.part('.artcard'), foot = this.part('.artdo'), n = this.picked, e = this.edit, d = this.now, { scrollTop } = box, focus = box.contains(document.activeElement) ? document.activeElement!.id : '';
    foot.hidden = !d;
    if (this.chosen) this.together(this.chosen, box, foot);
    else if (!d) return void (box.innerHTML = this.tab === 'new' ? `<h2>How new art gets here</h2><ul class="arthow"><li><b>Codex on this computer</b> saves it in the inbox of the art folder${this.lib.canChoose ? '' : ', which the Mac app watches'}.</li><li><b>ChatGPT in a browser</b> gives you a ZIP file. Drag it onto the editor.</li><li><b>Your own drawing:</b> drag the picture onto the editor and fill in the rest here.</li></ul>` : '');
    else {
      const uses = e ? this.on.uses(e.card.id) : 0, may = this.on.may(), there = n && this.lib.cardOf(String(d.id)), shown: Shown = { d, card: this.card, id: e?.card.id, open: this.opened, on: this.open_, picks: this.picks, point: this.point, sketch: this.scene?.sketch, adding: this.adding, looks: this.looks(d), others: this.others(d), hears: this.hears };
      const more = `<button class="tiny" data-do="menu" data-v="one" aria-haspopup="menu" aria-label="More for this one" title="More">${DOTS}</button>`, say = e?.card.retired ? 'It is put away. Levels that have it keep it.' : uses ? `${uses === 1 ? '1 is' : `${uses} are`} in your levels${e!.changed ? ', and change too' : ''}.` : '';
      const olds = n ? this.lib.inbox.filter(asksSame).length : 0;
      box.innerHTML = `<h2>${esc(d.name || n?.stem || '')}</h2>${n?.remarks.length ? `<ul class="artwrong">${n.remarks.map((r) => `<li class="${r.stops ? 'no' : 'look'}">${r.stops ? '' : `<button class="tiny" data-do="fine" data-v="${esc(r.text)}" aria-label="Dismiss" title="Dismiss: it is fine as it is">${CROSS}</button>`}${esc(r.text)}${r.fix === 'colours' ? '<button class="wide" data-do="colours">Match the colours</button>' : r.fix === 'same' ? `<button class="wide" data-do="same">It is a new drawing of “${esc(there?.name)}”</button>${olds > 1 ? `<button class="wide" data-do="same" data-v="all" title="Nothing is replaced until you add them">All ${olds} that ask this are new drawings</button>` : ''}` : ''}</li>`).join('')}</ul>` : ''}
      ${n?.sure && there ? `<p>Takes the place of “${esc(there.name)}” in every level. The old one stands on the left.</p>` : ''}
      ${this.group.size ? `<div class="artgroup"><div class="bar"><b>${saying(this.group)} chosen</b><button class="tiny" data-do="group-none" aria-label="Let go" title="Let go">${CROSS}</button></div><div class="row"><button class="wide" data-do="group-copy">Duplicate</button><button class="wide" data-do="group-less">Remove</button><button class="wide" data-do="lift" title="${this.on.tip('Copy, to paste on another one', 'copy')}">Copy</button></div></div>` : ''}
      ${this.clip && (n || may) ? `<button class="wide" data-do="lay" title="${this.on.tip('Paste', 'paste')}">Paste ${saying(inClip(this.clip))}</button>` : ''}
      ${(n || may) && this.copied && this.copied.card.id !== d.id ? pasting(this.copied.card, partsOf(this.copied.card), this.copied.on) : ''}
      <div class="artparts">${sections(shown)}</div>`;
      foot.innerHTML = `${n && !may ? '<p>Someone who may approve new art has to add it to the library.</p>' : e && !may ? '<p>Only someone who may approve art can change it.</p>' : say ? `<p>${say}</p>` : ''}<div class="row">${n ? `${may ? `<button class="wide go" data-do="add"${ready(n) ? '' : ' disabled'}>Add to library</button>` : ''}`
        : e!.changed ? `${may ? '<button class="wide go" data-do="save">Save changes</button>' : ''}<button class="wide" data-do="undo" title="Drop the changes">Drop</button>` : e!.card.retired ? (may ? '<button class="wide" data-do="retire">Offer it again</button>' : '') : this.on.place ? '<button class="wide go" data-do="place">Place it in the level</button>' : ''}${more}</div>`;
      if (!n && !may) for (const i of box.querySelectorAll<HTMLInputElement>('.artparts :is(input, select, textarea, .switch, .dots button, .wide, .artshapes button, .item .tiny, .item .seg button)')) i.disabled = true;
    }
    box.scrollTop = scrollTop;
    if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
    // What was just opened or added is in sight.
    if (this.fresh) (this.fresh = false), (box.querySelector('.artpart.on .item.on, .artpart.on .artshapes') ?? box.querySelector('.artpart.on'))?.scrollIntoView({ block: 'nearest' });
    this.hint();
  }
  /** What to do in the picture now. */
  private hint() {
    const scene = this.scene, on = this.open_, n = on === 'lights' || on === 'effects' ? this.spots.length : this.shapes.length, text = this.chosen || !this.now || !scene || !this.may ? '' : this.group.size ? 'Drag one of them to move them all|⇧ drag copies|Esc lets go' : artHint(on, n, this.shaping ? this.shape : undefined, scene.sketch, scene.plain);
    (this.part('.arthint').hidden = !text), (this.part('.arthint').innerHTML = hintHtml(text));
  }
  /** The looks of what this is one of: those in the library, and those that wait. */
  private looks(d: Partial<Card>) {
    const all: Partial<Card>[] = this.tab === 'new' ? this.lib.inbox.map((n) => n.draft as Partial<Card>) : this.lib.shelf, id = d.of ?? d.id, head = all.find((c) => c.id === id) ?? this.lib.cardOf(id ?? '');
    return head ? [head, ...all.filter((c) => c.of === id && !c.retired)].map((c) => ({ id: String(c.id), name: String(c.name) })) : undefined;
  }
  /** Everything it could turn into, in the inbox and in the library. */
  private others(d: Partial<Card>) {
    const all = new Map<string, string>([...this.lib.shelf.map((c) => [c.id, c.name] as const), ...(this.tab === 'new' ? this.lib.inbox.map((n) => [String(n.draft.id), String(n.draft.name)] as const) : [])]);
    all.delete(String(d.id));
    return [...all].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }
  /** Walks round it in the game, as it is set now. What it turns into comes along. */
  private async tryIt() {
    const { card } = this, scene = this.scene!, art: { card: Card; png: Uint8Array }[] = [], add = async (id: string, first?: Card) => {
      if (art.some((a) => a.card.id === id)) return;
      const n = first ? this.picked : this.tab === 'new' ? this.lib.inbox.find((k) => k.card?.id === id) : undefined, c = first ?? n?.card ?? this.edits.get(id)?.card ?? this.lib.cardOf(id), pixels = n ? n.pixels : c && (await this.pixelsOf(id));
      if (!c || !pixels) return;
      art.push({ card: c, png: await encode(pixels) });
      if (c.action?.then) await add(c.action.then);
    };
    if (!card) return void (this.said = 'Put right what is listed first. Then it can be tried.');
    await add(card.id, card);
    const { ground, hour } = scene;
    this.root.close(), this.on.tryOut(trialLevel(card, ground, hour), art);
  }
  /** Those that were chosen, with what is known of each. */
  private each(): { n?: New; c: Partial<Card> }[] {
    const has = this.chosen ?? new Set();
    return this.tab === 'new' ? this.lib.inbox.filter((n) => has.has(n.key)).map((n) => ({ n, c: n.card ?? (n.draft as Partial<Card>) })) : this.lib.shelf.filter((c) => has.has(c.id)).map((c) => ({ c: this.edits.get(c.id)?.card ?? c }));
  }
  private together(has: ReadonlySet<string>, box: HTMLElement, foot: HTMLElement) {
    const all = this.each(), lib = this.tab === 'library', { bulk, copied } = this, one = <T,>(of: (c: Partial<Card>) => T): T | undefined => { const first = all[0] && of(all[0].c); return all.every(({ c }) => of(c) === first) ? first : undefined; };
    const same = (k: Flag | 'water') => (k === 'water' ? ('on' in bulk ? bulk.on === 'water' : one((c) => c.on === 'water')) : k in bulk ? !!bulk[k] : one((c) => (k === 'mirror' || k === 'fades' ? c[k] !== false : !!c[k])));
    const waits = Object.keys(bulk).length > 0, look = all.filter(({ n }) => n?.remarks.some((r) => !r.stops)).length, good = all.filter(({ n }) => n && ready(n)).length;
    box.innerHTML = `${look ? `<ul class="artwrong"><li class="look">${look === 1 ? '1 has something to look at.' : `${look} have something to look at.`}<button class="wide" data-do="fine">Dismiss</button></li></ul>` : ''}${many(has.size, same, (bulk.group as Group | undefined) ?? one((c) => c.group), ((bulk.words as string[] | undefined) ?? []).join(', '))}${!all.length ? '' : copied ? pasting(copied.card, partsOf(copied.card), copied.on) : '<p>To give them the light or the blocking of another one: press Done, open that one, and copy its settings.</p>'}`;
    foot.hidden = !all.length;
    foot.innerHTML = `<div class="row">${waits ? `<button class="wide go" data-do="saveall">Change ${all.length}</button><button class="wide" data-do="undoall" title="Drop the changes">Drop</button>` : lib ? `<button class="wide go" disabled>Change ${all.length}</button>` : `<button class="wide go" data-do="addall"${good ? '' : ' disabled'}>Add ${good} to the library</button>`}<button class="tiny" data-do="menu" data-v="many" aria-haspopup="menu" aria-label="More for these" title="More">${DOTS}</button></div>`;
  }
  /** Of many: the one the others become looks of. */
  private first(all: { c: Partial<Card> }[]) { return (all.find(({ c }) => this.looks(c)?.[0]?.id === c.id && (this.looks(c)?.length ?? 0) > 1) ?? all.find(({ c }) => !c.of) ?? all[0]).c; }
  private views() {
    const s = this.scene!, seg = (what: string, now: string, all: [string, string][]) => `<div class="seg" role="group">${all.map(([v, name]) => `<button data-do="${what}" data-v="${v}" aria-pressed="${v === now}">${name}</button>`).join('')}</div>`;
    this.part('.artview').innerHTML = `<div class="row">${seg('view', s.plain ? 'plain' : 'level', [['plain', 'Picture'], ['level', 'In a level']])}<button class="wide" data-do="look" aria-expanded="${this.looking}">View…</button><span></span><button class="tiny" data-do="further" title="${this.on.tip('Zoom out', 'zoom-out')}" aria-label="Zoom out">${LESS}</button><button class="tiny" data-do="closer" title="${this.on.tip('Zoom in', 'zoom-in')}" aria-label="Zoom in">${MORE}</button>${this.card && !this.chosen ? `<button class="wide" data-do="try" title="${this.on.tip('Walk round it in the game', 'play')}">${PLAY}<span>Try it<span class="long"> in the game</span></span></button>` : ''}</div>`;
    const box = this.part('.artlook'), sw = (what: string, v: string, name: string, on: boolean) => `<button class="switch" data-do="${what}" data-v="${v}" role="switch" aria-checked="${on}">${name}<b></b></button>`;
    box.hidden = !this.looking;
    box.innerHTML = `${s.plain ? `<h3>Background</h3>${seg('backdrop', s.backdrop, [['dark', 'Dark'], ['grey', 'Grey'], ['light', 'Light']])}${sw('tiles', '', 'Tiles on the ground', s.tiles)}` : `<h3>Ground</h3>${seg('ground', s.ground, [['forest-grass', 'Grass'], ['trail', 'Trail'], ['rocky-ground', 'Rock']])}<h3>Time of day</h3>${seg('hour', s.hour, [['day', 'Day'], ['evening', 'Evening'], ['night', 'Night']])}`}${sw('side', s.flip ? 'no' : 'yes', 'Flipped', s.flip)}<div class="row"><button class="wide zooms" data-do="further">Zoom out</button><button class="wide zooms" data-do="closer">Zoom in</button></div><button class="wide" data-do="whole">See all of it</button>`;
  }
  /** The picture shows the section that is used now. */
  private aim() { (this.scene!.part = !this.open_ || this.onFoot || this.open_ === 'action' || this.chosen ? 'none' : this.open_ as 'ground'), (this.scene!.pick = this.pick);
    const s = this.shape, scene = this.scene!;
    if (!this.shaping || !s || !isDrawn(s) || (this.point ?? 0) >= s.points.length) this.point = undefined;
    if (scene.sketch && scene.part !== this.sketched) scene.sketch = undefined;
    (scene.point = this.point), (scene.over = undefined), (scene.group = this.group);
  }
  /** What a section has the picture dragged for. */
  private partIn(s: Section): Part { return s === 'mask' && floorsIn(this.now ?? {}).length && !masksIn(this.now ?? {}).length ? 'floor' : s !== 'gives' ? s : effectsIn(this.now ?? {}).length && !lightsIn(this.now ?? {}).length ? 'effects' : 'lights'; }
  /** Something in an open section is used: from now on the picture is dragged for that one. */
  private turnTo(el: Element) {
    const at = el.closest?.<HTMLElement>('.artpart > div')?.parentElement?.dataset.part as Section | undefined, own = el.closest?.<HTMLElement>('[data-item]')?.dataset.item as Part | undefined, p = own ?? (at && at === sectionOf(this.open_ ?? 'basics') ? this.open_ : at && this.partIn(at));
    if (!at || !p || p === this.open_ || this.held || el.closest('.itemname')) return;
    this.open_ = p;
    for (const s of this.root.querySelectorAll<HTMLElement>('.artpart')) s.classList.toggle('on', s.dataset.part === at);
    this.hint();
    if (this.scene) this.aim();
  }
  /** The scene shows what is picked, as far as its description can be read. */
  private async stage() {
    this.aim();
    const n = this.picked, e = this.edit, scene = this.scene!;
    if (e && !e.pixels) { const { id } = e.card; e.pixels = await this.pixelsOf(id); if (this.edit !== e) return; }
    const pixels = n ? n.pixels : e?.pixels, card = n ? showable(n) : e?.card, fits = pixels && card && pixels.w >= card.frame[0] && pixels.h >= card.frame[1], beside = n?.sure ? String(n.draft.id) : undefined;
    this.part('.artmid').classList.toggle('empty', !fits);
    const key = fits ? JSON.stringify([n?.key ?? e!.card.id, card, beside, n?.png?.length, this.lib.shelf.length]) : '';
    if (this.shown === key) return;
    this.shown = key;
    const who = n?.key ?? e?.card.id, another = this.seen !== who;
    if (another) (this.seen = who), (scene.sketch = undefined), (this.group = new Set());
    scene.group = this.group;
    await scene.show(fits ? card : undefined, fits ? pixels : undefined, beside, another);
  }

  // ---------- what is done with it ----------

  /** Changes what is shown while it is still being dragged. `settle` keeps it. */
  private live(what: Partial<Card>) {
    const n = this.picked, e = this.edit, card = n ? showable(n) : e?.card;
    if (!card) return;
    if (n) Object.assign(n.draft, what); else (e!.card = { ...card, ...what }), (e!.changed = true);
    this.dirty = { ...this.dirty, ...what };
    this.scene!.move({ ...card, ...what });
  }
  private dirty?: Partial<Card>;
  private seen?: string; // the one the scene showed last
  private async settle() { const what = this.dirty; if (what) (this.dirty = undefined), await this.change(what); }
  private get may() { return !!this.picked || this.on.may(); }

  private hush() { if (this.hears) (this.hears = undefined), this.on.listen(); }
  /** What is set by a point on the picture in the open section: the lights or the effects. */
  private get spots(): readonly { at: [number, number] }[] { const d = this.now ?? {}; return this.open_ === 'lights' ? lightsIn(d) : this.open_ === 'effects' ? effectsIn(d) : []; }
  /** The cross where it stands is dragged. */
  private get onFoot() { return this.open_ === 'basics' || this.open_ === 'stand'; }
  private get onSpots() { return this.open_ === 'lights' || this.open_ === 'effects'; }
  private put(i: number, to: readonly number[]) { return { [this.open_ as 'lights']: this.spots.map((l, k) => (k === i ? { ...l, at: onto(to, this.scene!.size!) } : l)) } as Partial<Card>; }

  // Shapes are drawn on the ground for what blocks, and flat on the picture for what is over and under the squad.
  private get shaping() { return this.open_ === 'ground' || this.open_ === 'mask' || this.open_ === 'floor'; }
  private get flat() { return this.open_ === 'mask'; }
  private get plane() { return this.flat ? PICTURE : GROUND; }
  /** Where the pointer is for them. */
  private spotOf(p: Held) { return this.flat ? p.on : p.tile; }
  private get shapes(): readonly Solid[] { const d = this.now ?? {}; return this.flat ? masksIn(d).map((m) => m.shape) : this.open_ === 'floor' ? floorsIn(d) : shapesIn(d); }
  /** The description with these shapes in the open section. A new one is over or under the squad as the one was that is picked. */
  private withShapes(all: readonly Solid[], was = this.pick): Partial<Card> {
    if (this.open_ === 'floor') return { floor: all.length ? [...all] : undefined };
    if (!this.flat) return { ...solidFields(all), lies: false };
    const now = masksIn(this.now ?? {});
    return { mask: all.length ? all.map((shape, i) => ({ as: now[i]?.as ?? now[was]?.as ?? (this.now?.floor ? 'under' : 'over'), shape })) : undefined };
  }
  private sketched?: Part; // the section that something is being drawn for
  /** The shape that is set now. */
  private get shape(): Solid | undefined { return this.shapes[this.pick]; }
  private reshape(s: Solid) { const { lies: _, ...d } = this.withShapes(this.shapes.map((o, k) => (k === this.pick ? s : o))); return d; }
  private spotAt(p: Held) { const foot = this.scene!.stands, all = this.spots.map((l) => Math.hypot(l.at[0] - foot[0] - p.x, l.at[1] - foot[1] - p.y)), i = all.indexOf(Math.min(...all)); return all[i] < p.near ? i : -1; }
  /** What the pointer is over, and the cursor that says what it does there. */
  private cursor(p: Held) {
    const scene = this.scene!, view = 'grab';
    scene.over = undefined;
    if (this.chosen || !this.may) return view;
    if (p.add && !scene.sketch) return 'crosshair';
    if (this.group.has(this.itemAt(p)!)) return p.even ? 'copy' : 'move';
    if (this.onSpots) return this.spotAt(p) >= 0 ? (p.even ? 'copy' : 'move') : view;
    if (this.shaping) {
      if (scene.sketch) { const ends = this.ending(p); if (ends) scene.over = { on: 'point', i: scene.sketch.wide ? scene.sketch.points.length - 1 : 0, n: 0 }; return ends ? 'pointer' : 'crosshair'; }
      const g = (scene.over = gripAt(this.shapes, this.pick, this.spotOf(p), p.near, this.plane));
      return g?.on === 'body' && p.even ? 'copy' : cursorOf(g, scene.flip, this.shape, this.plane) ?? view;
    }
    return this.onFoot && this.now && (!scene.plain || Math.hypot(p.x, p.y) < 1.5 * p.near) ? 'move' : view;
  }
  /** Whether a click there ends what is being drawn: on the first point of an area, or on the last one of a wall. */
  private ending(p: Held) {
    const s = this.scene!.sketch, end = s && (s.wide ? s.points.at(-1) : s.points[0]);
    return !!end && s.points.length >= (s.wide ? 2 : 3) && this.plane.far([end[0], end[1]], this.spotOf(p)) < p.near;
  }

  /** Takes hold of what is under the pointer: a shape or a part of one, a light, an effect, or the foot. Never of more than the
   * open section is about. False: there is nothing, so the view is moved. */
  private grab(p: Held): boolean {
    const d = this.now, scene = this.scene!, frame = scene.size, foot = scene.stands;
    if (!d || !frame || !this.may || this.chosen || this.working) return false;
    if (p.add && !scene.sketch) return this.band(p), true;
    if (this.group.size) {
      if (this.group.has(this.itemAt(p)!)) return this.carry(p, this.group), true;
      if (this.itemAt(p)) this.gather([]); // another one is taken instead
    }
    if (this.onSpots) {
      const i = this.spotAt(p);
      if (i < 0) return false;
      if (this.pick !== i) (scene.pick = this.pick = i), this.form();
      if (p.even) return this.carry(p, new Set([`${this.open_ as Kind}:${i}` as const])), true;
      const { pick } = this, [l, t, r, b] = scene.shows, rest = this.spots.filter((_, k) => k !== pick).map((s) => s.at), lines = { x: [Math.round((l + r) / 2), foot[0], ...rest.map((s) => s[0])], y: [Math.round((t + b) / 2), foot[1], ...rest.map((s) => s[1])] };
      const to = (q: Held) => { const s = snapSpot([foot[0] + q.x, foot[1] + q.y], lines, q.fine ? -1 : 0.6 * q.near); (scene.guides = { px: s.px }), this.live(this.put(pick, s.at)); };
      return (this.held = { move: to }), true;
    }
    if (this.shaping) {
      if (scene.sketch) return this.dot(p), true;
      const all = this.shapes, { plane, flat } = this, at = this.spotOf(p), g = gripAt(all, this.pick, at, p.near, plane), was = [this.pick, this.point];
      this.point = g?.on === 'point' ? g.n : g?.on === 'line' ? g.n + 1 : undefined;
      if (g) this.pick = g.i;
      (scene.pick = this.pick), (scene.point = this.point), (scene.over = g);
      if (was[0] !== this.pick || was[1] !== this.point) this.form();
      if (!g) return false;
      // With Shift a copy is dragged away, and what it was taken from stays.
      const twin = g.on === 'body' && p.even;
      if (twin && all.length >= this.most) return this.full(), true;
      const from = twin ? [...all, structuredClone(all[g.i])] : all, pick = twin ? all.length : this.pick, pace = (q: Held) => (q.fine ? 'fine' : q.even && !twin ? 'even' : undefined);
      const to = (q: Held) => { if (twin) scene.pick = this.pick = pick; const now = dragged(from[pick], g, at, this.spotOf(q), pace(q), plane), s = pace(q) || g.on === 'turn' ? undefined : snapShape(now, g, from.filter((_, k) => k !== pick), 0.6 * q.near, plane, flat ? [Math.round((scene.shows[0] + scene.shows[2]) / 2), foot[1]] : [0, 0]); (scene.guides = s && (flat ? { px: s.tile } : { tile: s.tile })), this.live(this.withShapes(from.map((o, k) => (k === pick ? s?.s ?? now : o)), g.i)); };
      if (g.on === 'line') to(p);
      if (g.on === 'turn') return (this.held = { move: (q) => { to(q), (scene.turning = { of: from[pick], by: turnTo(from[pick], at, this.spotOf(q), pace(q)) }); }, up: () => { scene.turning = undefined; } }), true;
      let far = false; // a click that shakes a little is still a click
      return (this.held = { move: (q) => { if ((far ||= Math.hypot(q.x - p.x, q.y - p.y) > p.near / 4)) to(q); } }), true;
    }
    if (!this.onFoot) return false;
    // Plain, the picture stays and the cross is dragged. In a level the ground stays, and the picture is dragged over it.
    if (scene.plain) { if (Math.hypot(p.x, p.y) > 1.5 * p.near) return false; const [l, , r] = scene.shows; return (this.held = { move: (q) => { const s = snapSpot([foot[0] + q.on[0] - p.on[0], foot[1] + q.on[1] - p.on[1]], { x: [Math.round((l + r) / 2)], y: [] }, q.fine ? -1 : 0.6 * q.near); (scene.guides = { px: s.px }), this.live(stand(d, foot, onto(s.at, frame))); } }), true; }
    return (this.held = { move: (q) => this.live({ foot: onto([foot[0] - q.x + p.x, foot[1] - q.y + p.y], frame) }) }), true;
  }
  /** What of all kinds is under the pointer: a light or an effect first, as they are small. */
  private itemAt(p: Held): Item | undefined {
    const d = this.now ?? {}, foot = this.scene!.stands, spots = (['lights', 'effects'] as const).flatMap((k) => (k === 'lights' ? lightsIn(d) : effectsIn(d)).map((g, i) => ({ item: `${k}:${i}` as Item, off: Math.hypot(g.at[0] - foot[0] - p.x, g.at[1] - foot[1] - p.y) }))).filter((s) => s.off < p.near).sort((a, b) => +this.group.has(b.item) - +this.group.has(a.item) || a.off - b.off);
    if (spots.length) return spots[0].item;
    // Of shapes the open section's own come first.
    const mask = () => { const g = gripAt(masksIn(d).map((m) => m.shape), -1, p.on, p.near, PICTURE); return g && (`mask:${g.i}` as Item); }, solid = () => { const g = gripAt(shapesIn(d), -1, p.tile, p.near); return g && (`solid:${g.i}` as Item); };
    return this.flat ? mask() ?? solid() : solid() ?? mask();
  }
  /** Moves these with the pointer, or with Shift copies of them. */
  private carry(p: Held, on: ReadonlySet<Item>) {
    const scene = this.scene!, frame = scene.size!, copy = p.even ? copyAll(this.now!, on, frame, [0, 0]) : undefined, from = { ...this.now, ...copy?.change }, them = copy?.on ?? on;
    if (copy?.left) return this.full();
    let far = false;
    this.held = { move: (q) => {
      if (!(far ||= Math.hypot(q.x - p.x, q.y - p.y) > p.near / 4)) return;
      const by = [q.x - p.x, q.y - p.y].map((n) => (q.fine ? n : Math.round(n))) as [number, number];
      this.live(moveAll(from, them, by, frame));
      if (copy) scene.group = this.group = them;
    }, up: () => { if (far && copy) this.gather([...them]); } };
  }
  /** A click beside everything lets go of what is picked or chosen. */
  private release() {
    if (this.chosen || this.scene!.sketch) return;
    if (this.group.size) return this.gather([]);
    if (!this.current.length) return;
    (this.pick = -1), (this.point = undefined), this.aim(), this.form();
  }
  private get most() { return this.flat ? MOST.mask : this.open_ === 'floor' ? MOST.floor : MOST.solid; }
  private full() { (this.said = 'There is no room for more of them.'), void this.draw(); }
  /** Draws a square round things to choose them. With Shift they come in addition. A click takes one more, or lets it go. */
  private band(p: Held) {
    const d = this.now!, scene = this.scene!, before = p.even ? [...this.group] : [];
    let far = false;
    this.held = { move: (q) => { if ((far ||= Math.hypot(q.x - p.x, q.y - p.y) > p.near / 2)) (scene.band = [p.on, q.on]), this.gather([...before, ...caught(d, scene.stands, p.on, q.on)], false); }, up: () => {
      scene.band = undefined;
      if (far) return this.gather([...this.group]);
      const item = this.itemAt(p), one: Item[] = this.group.size || !item ? [...this.group] : this.current;
      if (item) this.gather(one.includes(item) ? one.filter((o) => o !== item) : [...one, item]);
    } };
  }
  /** What is set in the open section now, as something that is chosen. */
  private get current(): Item[] { const k: Kind | undefined = this.open_ === 'ground' ? 'solid' : this.flat ? 'mask' : this.onSpots ? (this.open_ as Kind) : undefined, item = k && (`${k}:${this.pick}` as Item); return item && itemsIn(this.now ?? {}).includes(item) ? [item] : []; }
  /** Chooses these. Only one: then it is the one that its section sets, as if it was clicked. */
  private gather(all: readonly Item[], done = true) {
    const scene = this.scene!, was = this.group;
    this.group = new Set(all);
    if (done && this.group.size === 1) {
      const [k, i] = all[0].split(':'), part: Part = k === 'solid' ? 'ground' : k === 'mask' ? 'mask' : (k as Part);
      this.opened.add(sectionOf(part)), (this.open_ = part), (this.pick = +i), (this.point = undefined), (this.group = new Set());
    }
    scene.group = this.group;
    if (done && (was.size || all.length)) this.aim(), this.form();
  }
  /** One more point of what is being drawn, or the end of it. */
  private dot(p: Held) {
    const s = this.scene!.sketch!, { lo, hi, even, point } = this.plane, [x, y] = this.spotOf(p).map((n) => { const step = p.even ? even : point; return Math.round(Math.round(Math.max(lo, Math.min(hi, n)) / step) * step * 100) / 100 || 0; });
    if (this.ending(p)) return void this.click('sketched', '');
    if (s.points.length < POINTS && !s.points.some((q) => q[0] === x && q[1] === y)) this.scene!.sketch = { ...s, points: [...s.points, [x, y]] };
    this.form();
  }
  /** A double-click: a rounded point, or a sharp one again. */
  private twice(p: Held) {
    const scene = this.scene!, s = scene.sketch;
    if (!this.shaping || !this.may || this.chosen) return;
    if (s?.points.length) return void (scene.sketch = rounded(s, s.points.length - 1));
    const g = gripAt(this.shapes, this.pick, this.spotOf(p), p.near, this.plane);
    if (g?.on === 'turn' && this.shape && turnOf(this.shape)) return void this.change(this.reshape(turnedBy(this.shape, -turnOf(this.shape), this.plane)));
    if (g?.on === 'point') (this.point = g.n), void this.click('bent', '');
  }
  /** `fine`: as little as can be. `far`: five times as much. */
  private nudge(x: number, y: number, fine: boolean, far: boolean) {
    const [dx, dy] = far ? [x * 5, y * 5] : [x, y], k = fine ? 0.1 : 1;
    const d = this.now, frame = this.scene!.size, foot = this.scene!.stands;
    if (!d || !frame || !this.may || this.chosen) return;
    if (this.group.size) return void this.change(moveAll(d, this.group, fine && [...this.group].every((i) => i.startsWith('solid')) ? [dx * 0.32, dy * 0.16] : [dx, dy], frame));
    if (this.onSpots) { const s = this.spots[this.pick]; if (s) void this.change(this.put(this.pick, [s.at[0] + dx, s.at[1] + dy])); return; }
    const { shape: s, point: n } = this;
    if (this.flat) {
      const by = [dx, dy].map((v) => v * (fine ? 0.25 : 1)) as [number, number];
      if (s) void this.change(this.reshape(n !== undefined && isDrawn(s) ? dragged(s, { on: 'point', i: 0, n }, [0, 0], by, fine ? 'fine' : undefined, PICTURE) : shifted(s, by, fine ? PICTURE.fine : undefined, PICTURE)));
      return;
    }
    if (this.open_ === 'ground' || this.open_ === 'floor') { // along the tiles: left and right follow one side of them, up and down the other
      if (s) void this.change(this.reshape(n !== undefined && isDrawn(s) ? dragged(s, { on: 'point', i: 0, n }, [0, 0], [dx * 0.05 * (fine ? 0.2 : 1), dy * 0.05 * (fine ? 0.2 : 1)], fine ? 'fine' : undefined) : shifted(s, [dx * 0.1 * k, dy * 0.1 * k], 0.1 * k)));
      return;
    }
    if (this.onFoot) { const { plain } = this.scene!, by = plain ? 1 : -1, to = onto([foot[0] + dx * by, foot[1] + dy * by], frame); void this.change(plain ? stand(d, foot, to) : { foot: to }); }
  }
  private slide(what: string, v: number, done: boolean) {
    const d = this.now ?? {}, all = lightsIn(d), shadow = this.card?.shadow ?? { size: 100, turn: 0 };
    if (what === 'amount') this.live({ effects: effectsIn(d).map((e, i) => (i === this.pick ? { ...e, amount: v } : e)) });
    if (d.sound && (what === 'far' || what === 'loud')) this.live({ sound: { ...d.sound, [what === 'far' ? 'reach' : 'loud']: v } });
    if (what === 'long' || what === 'turn') this.live({ shadow: { ...shadow, [what === 'long' ? 'size' : 'turn']: v } });
    if (this.card?.grows && (what === 'often' || what === 'apart')) this.live({ grows: { ...this.card.grows, [what]: v } });
    if (what === 'hits' && d.action) this.live({ action: { ...d.action, hits: v } });
    if (what === 'bend') this.live({ bend: v });
    if (what === 'spin' && this.shape && !isDrawn(this.shape)) this.live(this.reshape(reframed(this.shape, frameOf(this.shape), v)));
    if (what === 'thick' && this.shape && isDrawn(this.shape)) this.live(this.reshape({ ...this.shape, wide: v }));
    if (what === 'reach' || what === 'bright') this.live({ lights: all.map((l, i) => (i === this.pick ? { ...l, [what]: v } : l)) });
    if (done) void this.settle();
  }
  private async field(f: string, v: string) {
    const list = () => v.split(',').map((w) => w.trim()).filter(Boolean).slice(0, LIMITS.words), num = parseFloat(v.replace(',', '.')) || 0;
    if (this.chosen) {
      const what = f === 'words' ? list() : v;
      if (what.length) this.bulk[f] = what; else delete this.bulk[f];
      if (!this.working) this.steps.mark(this.place, this.place);
      return void (await this.draw());
    }
    if (f === 'does' || f === 'gives' || f === 'then' || f === 'text') { const a = this.now?.action; return this.change({ action: f === 'does' && !v ? undefined : tidyAction({ hits: 3, does: 'break', ...a, [f]: v || undefined } as Action) }); }
    if (f === 'loop') { this.hush(); return this.change({ sound: v ? { reach: HEARD, loud: 100, ...this.now?.sound, loop: v } : undefined }); }
    if (f === 'wide' || f === 'long') { // to both sides, from the middle
      const all = this.shapes, k = f === 'wide' ? 0 : 1, half = Math.max(0.1, Math.min(2 * FAR, num)) / 2;
      return this.change(this.withShapes(all.map((b, i) => { if (i !== this.pick || isDrawn(b)) return b; const o = b; b = frameOf(o); const n = [...b] as Box, mid = Math.max(half - FAR, Math.min(FAR - half, (b[k] + b[k + 2]) / 2)); (n[k] = mid - half), (n[k + 2] = mid + half); return reframed(o, n); })));
    }
    await this.change(f === 'words' ? { words: list() } : f === 'speed' ? { speed: Math.max(1, Math.round(num)) } : { [f]: f === 'group' ? v || undefined : v.trim() });
  }
  private async change(what: Record<string, unknown>) {
    const n = this.picked, e = this.edit, count = () => { const d = this.now ?? {}; return [shapesIn(d), lightsIn(d), effectsIn(d)].map((l) => l.length).join(); }, before = count();
    this.said = '';
    if (n) await this.lib.set(n, what);
    else if (e) { const { card, wrong } = readCard({ ...e.card, ...what }); if (card) (e.card = card), (e.changed = true); else this.said = wrong[0]; }
    if (count() !== before) this.group = new Set(); // they are numbered, and the numbers changed
    if (!this.working) this.steps.mark(this.place, this.place); // one of a button is marked when the button is done
    await this.draw();
  }
  /** One of a list was added, taken away or picked. */
  private async nth(what: string, v: string) {
    const d = this.now, frame = this.scene!.size;
    if (!d) return;
    if (what === 'nth') { const [p, i] = v.split(':'), same = p === this.open_ && +i === this.pick; return (this.point = undefined), (this.open_ = p as Part), void (this.pick = same ? -1 : +i); }
    const ground = this.open_ === 'ground', shapes = shapesIn(d), lights = lightsIn(d), but = <T,>(all: readonly T[]) => all.filter((_, i) => i !== this.pick);
    if (what === 'more') {
      this.pick = lights.length;
      const foot = this.scene!.stands;
      if (frame) { const [, top] = this.scene!.shows; await this.change({ lights: [...lights, usualGlow(onto([foot[0], (top + foot[1]) / 2], frame))] }); }
    }
    if (what === 'effect' && frame) { // smoke from the top, water too, the others from the middle
      const [left, top, right] = this.scene!.shows, foot = this.scene!.stands, all = effectsIn(d), kind = v as EffectKind;
      this.pick = all.length;
      await this.change({ effects: [...all, { kind, at: onto([(left + right) / 2, kind === 'smoke' || kind === 'drips' ? top + 2 : (top + foot[1]) / 2], frame), amount: 100 }] });
      if (kind === 'smoke' || kind === 'sparks') this.scene!.clear(effectsIn(this.now ?? {})[this.pick].at);
      if (kind === 'flies' && this.scene!.hour === 'day') (this.scene!.hour = 'evening'), this.scene!.build();
    }
    if (what === 'less' && this.flat) return this.change({ mask: masksIn(d).length > 1 ? but(masksIn(d)) : undefined });
    if (what === 'less' && this.open_ === 'floor') return this.change(this.withShapes(but(this.shapes)));
    if (what === 'less' && this.open_ === 'effects') { const left = but(effectsIn(d)); return this.change({ effects: left.length ? left : undefined }); }
    if (what === 'less') await this.change(ground ? { ...solidFields(but(shapes)), ...(shapes.length === 1 ? { cover: false } : {}) } : { lights: lights.length > 1 ? but(lights) : undefined });
  }
  /** What the buttons do with the shapes that block. */
  private async form_(what: string, v: string) {
    const scene = this.scene!, all = this.shapes, s = this.shape, n = this.point, add = async (o: Solid) => { const was = this.pick; (this.pick = all.length), (this.point = undefined); await this.change(this.withShapes([...all, o], was)), scene.reveal(o); };
    if (what === 'as' && this.flat) await this.change({ mask: masksIn(this.now ?? {}).map((m, i) => (i === this.pick ? { ...m, as: v as Side } : m)) });
    if (what === 'sketch') (scene.sketch = { points: [], ...(v === 'wall' ? { wide: 0.3 } : {}) }), (this.point = undefined), (this.sketched = this.open_);
    if (what === 'unsketch') scene.sketch = undefined;
    if (what === 'sketched' && scene.sketch) { const { sketch: o } = scene; scene.sketch = undefined; if (o.points.length >= (o.wide ? 2 : 3)) await add(o); }
    if (what === 'shape' && this.flat) { const [l, t, r] = scene.shows, k = all.length * 4, size = Math.max(8, Math.round((r - l) / 2)); await add(madeOn(v as 'block', [Math.round((l + r) / 2) + k, Math.round(t + size / 2) + k], size)); }
    else if (what === 'shape') await add(made(v as Ready, all));
    if (what === 'again' && s) await add(shifted(s, this.flat ? [5, 5] : [0.3, 0.3], undefined, this.plane));
    if (what === 'fit') {
      const pixels = this.picked?.pixels ?? this.edit?.pixels, o = pixels && scene.size && fitTo(pixels, scene.size[0], scene.stands);
      if (o && s && !isDrawn(s)) await this.change({ ...this.reshape(isRound(s) ? o : shrunk(frameOf(o as { round: Box }))), lies: false }); else if (o) await add(o);
    }
    if (what === 'form' && s && !isDrawn(s)) await this.change(this.reshape(v === 'points' ? asPoints(s) : v === 'round' ? reframed({ round: frameOf(s) }, frameOf(s), turnOf(s)) : reframed(frameOf(s), [...frameOf(s)] as Box, turnOf(s))));
    if (s && isDrawn(s) && n !== undefined && what === 'bent') await this.change(this.reshape(rounded(s, n)));
    if (s && isDrawn(s) && n !== undefined && what === 'unpoint' && canLose(s)) (this.point = undefined), await this.change(this.reshape(without(s, n)));
  }
  private setLight = (what: Partial<Glow>) => this.change({ lights: lightsIn(this.now ?? {}).map((l, i) => (i === this.pick ? { ...l, ...what } : l)) });

  private async click(what: string, v: string) {
    if (what === 'close') return this.root.close();
    if (this.working) return;
    const { lib } = this, n = this.picked, e = this.edit, scene = this.scene!, from = this.place;
    this.working = true;
    lib.replaced = new Map();
    try {
      this.said = '';
      if (what === 'tab') (this.tab = v as 'new' | 'library'), (this.at = undefined), (this.picks = {}), (this.adding = undefined), (this.far = true), this.letGo();
      if (what === 'pick') this.choose(clicked(this.listed, this.choice, v, this.on.may() ? this.how : { shift: false, add: false }));
      if (what === 'band' && this.drawn) this.choose(this.drawn), (this.drawn = undefined);
      if (what === 'part') { const p = v as Section, on = !this.opened.delete(p), last = [...this.opened].pop(); this.adding = undefined; if (on) this.opened.add(p), (this.open_ = this.partIn(p)); else if (this.open_ && sectionOf(this.open_) === p) this.open_ = last && this.partIn(last); if (on && p === 'gives' && lightsIn(this.now ?? {}).length && scene.hour === 'day') (scene.hour = 'evening'), scene.build(); }
      if (what === 'back' || what === 'forth') await this.travel(what === 'back' ? 'undo' : 'redo');
      if (what === 'try') return void (await this.tryIt());
      if (what === 'nth' || what === 'more' || what === 'less' || what === 'effect') await this.nth(what, v);
      if (what === 'group-all') this.gather(itemsIn(this.now ?? {}));
      if (what === 'group-none') this.gather([]);
      if (what === 'group-less') await this.change(removeAll(this.now ?? {}, this.group));
      if (what === 'cut') { const d = this.now ?? {}, on = new Set(this.group.size ? this.group : this.current); if (on.size && this.may) { (this.clip = liftAll(d, on, scene.stands)), (this.copied = undefined), await this.change(removeAll(d, on)); if (this.open_) this.pick = -1; this.point = undefined; } }
      if (what === 'lift') { const on = new Set(this.group.size ? this.group : this.current); if (on.size) (this.clip = liftAll(this.now ?? {}, on, scene.stands)), (this.copied = undefined), (this.said = `Copied ${saying(on)}. Open another one and paste.`); }
      if (what === 'lay' && this.clip && scene.size) { const d = this.now ?? {}, up = this.clip.solid.length ? upright(d) : {}, { change, on, left } = layAll({ ...d, ...up }, this.clip, scene.stands, scene.size); if (on.size) await this.change({ ...up, ...change }), this.gather([...on]); if (left) this.said = `There was no room for ${left} of them.`; }
      if (what === 'group-copy' && scene.size) { const { change, on, left } = copyAll(this.now ?? {}, this.group.size ? this.group : new Set(this.current), scene.size); if (on.size) await this.change(change), this.gather([...on]); if (left) this.said = `There was no room for ${left} of them.`; }
      this.fresh = ['part', 'nth', 'adding', 'shape', 'sketch', 'sketched', 'fit', 'again', 'more', 'effect'].includes(what);
      if (what === 'adding') (this.open_ = v as Part), (this.adding = v as Part);
      if (what === 'look') this.looking = !this.looking;
      if (what === 'enter') {
        const now = this.now ?? {}, on = !floorsIn(now).length, up = on ? upright(now) : {}, d = { ...now, ...up };
        if (on) (this.open_ = 'floor'), (this.pick = 0); else if (this.open_ === 'floor') this.open_ = 'mask';
        (this.adding = undefined), (this.point = undefined), await this.change({ ...up, floor: on ? up.floor ?? [floorFor(shapesIn(d))] : undefined, ...(on ? { lies: false } : {}) });
      }
      if (what === 'mute') this.hush(), await this.change({ sound: undefined });
      if (FORMS.includes(what)) (this.adding = undefined), await this.form_(what, v);
      if (what === 'view') localStorage.setItem(VIEW, v), scene.turn(v === 'plain');
      if (what === 'backdrop') scene.backdrop = v as Backdrop;
      if (what === 'tiles') scene.tiles = !scene.tiles;
      if (what === 'closer' || what === 'further') scene.zoom(what === 'closer' ? 1 : -1);
      if (what === 'whole') scene.fit();
      if (what === 'colour') await this.setLight({ colour: v as Glow['colour'] });
      if (what === 'light') { const l = lightsIn(this.now ?? {})[this.pick], k = v as 'steady' | 'always'; if (l) await this.setLight({ [k]: !l[k] }); }
      if (what === 'shade' && this.card) await this.change({ shadow: casts(toFlora(this.card)) ? { size: 0, turn: 0 } : { size: 100, turn: 0 } });
      if (what === 'listen') { const loop = this.now?.sound?.loop; if (this.hears || !loop) this.hush(); else (this.hears = loop), this.on.listen(loop); }
      if (what === 'alone') await this.change({ of: undefined, back: undefined });
      if (what === 'join' || what === 'split') await this.join(what === 'join');
      if (what === 'grows' && this.card) await this.change({ grows: this.card.grows ? undefined : usualGrowth() });
      if (what === 'ground-on' && this.card?.grows) { const { grows } = this.card, on = grows.on.includes(v as Material) ? grows.on.filter((m) => m !== v) : [...grows.on, v as Material]; await this.change({ grows: on.length ? { ...grows, on } : undefined }); }
      if (what === 'copy' && this.card) { this.clip = undefined; const card = structuredClone(this.card); (this.copied = { card, on: new Set(partsOf(card).filter((p) => p !== 'kind')) }), (this.said = 'Copied. Open another one, or choose several, to use them there.'); }
      if (what === 'uncopy') this.copied = undefined;
      if (what === 'take' && this.copied && !this.copied.on.delete(v as PartOf)) this.copied.on.add(v as PartOf);
      if (what === 'paste' && this.copied) { this.said = ''; const { card, on } = this.copied, c = n ? showable(n) : e?.card; if (this.chosen) await this.all((o) => carry(card, [...on], o)); else if (c) await this.change(carry(card, [...on], c)); if (this.tab === 'new' || !this.chosen) this.said = this.said || 'They have those settings now.'; }
      if (what === 'several') (this.chosen = new Set()), (this.bulk = {}), (this.ticking = true);
      if (what === 'single') this.letGo();
      if (what === 'every' && this.on.may()) { const list = this.listed, whole = this.ticking && list.every((k) => this.chosen!.has(k)); if (this.ticking || list.length > 1) this.chosen = new Set(whole ? [] : list); }
      if (what === 'undoall') this.bulk = {};
      if (what === 'saveall') { const { bulk } = this; await this.all((c) => forEach(bulk, c)), (this.bulk = {}); }
      if (what === 'awayall') { const back = this.each().every(({ c }) => c.retired); await this.all(() => ({ retired: !back })); }
      if (what === 'dropall') { const list = this.each().flatMap(({ n }) => n ?? []); await lib.drop(list), (this.said = `${list.length} are left out.`), this.letGo(); }
      if (what === 'files') return this.part<HTMLInputElement>('input[type=file]').click();
      if (what === 'folder') await lib.choose();
      if (what === 'ground') (scene.ground = v as SceneGround), scene.build();
      if (what === 'hour') (scene.hour = v as SceneHour), scene.build();
      if (what === 'side') (scene.flip = v === 'yes'), scene.build();
      if (what === 'rules') await copy(`These are the rules for new art in the game The Crazy Squad. Follow them exactly.\n\n${await (await fetch(`${import.meta.env.BASE_URL}art-kit/ART-RULES.md`)).text()}`), (this.said = 'Copied. Paste the rules in ChatGPT, and say what you want drawn.');
      if (what === 'tell') await copy(report(lib.inbox.map((k) => ({ stem: k.stem, remarks: k.remarks })))), (this.said = 'Copied. Paste it in ChatGPT.');
      const { hub } = this;
      if (hub && what === 'connect') await hub.connect();
      if (hub?.code && what === 'code') await copy(hub.code), (this.said = 'Copied.');
      if (hub && what === 'uncode') await hub.cancel();
      if (hub && what === 'pull') await hub.show();
      if (hub && what === 'send') { const fresh = lib.ahead.filter((c) => !hub.isSent(c)); this.tell('Sending…'), (this.said = await hub.send(fresh.length ? fresh : lib.ahead, lib.files)); }
      if (what === 'pack') save(await lib.pack(), 'new-art.zip'), (this.said = 'Saved as new-art.zip.');
      if (what === 'seen' || what === 'fine') {
        const list = what === 'seen' ? lib.inbox.filter((k) => !k.remarks.some((r) => r.stops)) : this.chosen ? this.each().flatMap(({ n }) => n ?? []) : n ? [n] : [], on = list.filter((k) => k.remarks.some((r) => !r.stops));
        await lib.dismiss(on, { one: v || undefined }), (this.said = on.length > 1 ? `Dismissed on ${on.length}.` : 'Dismissed.');
      }
      if (n && what === 'unfine') await lib.dismiss([n], { back: true });
      if (n && what === 'colours') await lib.recolour(n);
      if (n && what === 'same') { const all = v === 'all' ? lib.inbox.filter(asksSame) : [n]; for (const k of all) (k.sure = true), lib.check(k); if (all.length > 1) this.said = `${all.length} take the place of the old ones once you add them.`; }
      if (n && what === 'drop') { const next = after(lib.inbox, n); await lib.drop([n]), (this.at = next), (this.said = `${n.draft.name || n.stem} is left out.${n.folder !== undefined ? ' Its files are in “done” in the art folder.' : ''}`); }
      if ((n && what === 'add') || what === 'all' || what === 'addall') {
        const next = what === 'add' ? after(lib.inbox, n!) : undefined, cards = await lib.add(what === 'add' ? [n!] : what === 'all' ? lib.inbox.filter(ready) : this.each().flatMap(({ n }) => (n && ready(n) ? [n] : [])));
        this.letGo(), (this.at = next), (this.said = cards.length === 1 ? `${cards[0].name} is in the library.` : `${cards.length} are in the library.`), (this.shown = undefined);
        await this.on.changed();
      }
      if (what === 'flag') await this.flag(v as Flag);
      if (what === 'water') { const water = (c?: Partial<Card>) => c?.on === 'water'; if (this.chosen) this.bulk.on = ('on' in this.bulk ? this.bulk.on === 'water' : this.each().every(({ c }) => water(c))) ? 'land' : 'water'; else await this.change({ on: water(this.now) ? 'land' : 'water' }); }
      if (e && what === 'undo') this.edits.delete(e.card.id);
      if (e && (what === 'save' || what === 'retire')) {
        const no = await lib.change(e.card.id, what === 'save' ? e.card : { retired: !e.card.retired });
        (this.said = no ?? (what === 'save' ? 'Saved.' : '')), (e.changed = !!no && e.changed), (this.shown = undefined);
        if (!no) await this.on.changed();
      }
      if (e && what === 'place' && this.on.place) return this.root.close(), this.on.place(e.card.id);
    } catch (err) { console.error(err), (this.said = `That did not work. ${(err as Error).message}`); } finally { this.working = false; if (what === 'back' || what === 'forth') this.steps.sync(); else this.steps.mark(from, this.place, lib.replaced); }
    await this.draw();
  }

  // ---------- undo, and the other shortcuts ----------

  private get place(): Place { return { tab: this.tab, at: this.at ?? this.picked?.key, chosen: this.chosen && new Set(this.chosen) }; }
  /** Makes everything what it was before the last thing that was done, or does that again. */
  private async travel(way: 'undo' | 'redo') {
    const { lib, steps } = this, back = way === 'undo', next = steps.peek(way);
    if (!next) return;
    this.group = new Set();
    if (next.shelf.length && !this.on.may()) return void (this.said = 'Only someone who may approve art can change the library.');
    // Another computer can have changed it since. That is not for undo to take away.
    const seen = (id: string, there?: Card) => { const c = lib.cardOf(id); return there ? alike(c, there) : !c || c.retired; };
    if (next.shelf.some(([id, was, is]) => !seen(id, back ? is : was))) return steps.forget(way), void (this.said = 'It was changed on another computer since, so it stays as it is.');
    const to = <T,>([key, was, is]: readonly [string, T | undefined, T | undefined]) => [key, back ? was : is] as const, step = steps.take(way)!, whole = <T,>(all: (readonly [string, T | undefined])[]) => all.filter((x): x is readonly [string, T] => !!x[1]);
    if (step.shelf.length) {
      const drawn = (id: string) => step.inbox.map(([, was]) => was).find((w) => w && (JSON.parse(w.text) as Partial<Card>).id === id)?.png;
      await lib.restore(step.shelf.map(to).map(([id, card]) => ({ id, card, png: step.pictures.has(id) ? (back ? step.pictures.get(id) : drawn(id)) : undefined })));
      for (const [id] of step.shelf) this.edits.delete(id);
    }
    const inbox = step.inbox.map(to), here = new Set(lib.inbox.map((n) => n.key)), away = lib.inbox.filter((n) => inbox.some(([key, w]) => key === n.key && !w)), fresh = new Set(step.shelf.map(to).flatMap(([id, card]) => (card ? [] : [id])));
    // What was only put away by this is its older self, so it may come in again without a question.
    const gone = whole(inbox).filter(([key]) => !here.has(key)).map(([key, w]) => [key, { ...w, sure: w.sure || fresh.has((JSON.parse(w.text) as Partial<Card>).id ?? '') }] as const);
    if (away.length) await lib.drop(away);
    await lib.setBack(whole(inbox).filter(([key]) => here.has(key)));
    if (gone.length) steps.rename(await lib.giveBack(gone));
    for (const [id, card] of step.edits.map(to)) if (card) this.edits.set(id, { card, changed: true }); else this.edits.delete(id);
    if (step.bulk) this.bulk = JSON.parse(step.bulk[back ? 0 : 1]);
    const { tab, at, chosen } = back ? step.from : step.to;
    if (tab !== this.tab || at !== this.at) this.picks = {};
    (this.tab = tab), (this.at = at), (this.chosen = chosen && new Set(chosen)), (this.ticking &&= !!chosen), (this.said = back ? 'Undone.' : 'Done again.');
    if (step.shelf.length) (this.shown = undefined), await this.on.changed();
  }
  /** The editor's shortcuts, for what is in this window. True: it took the keys. */
  key(e: KeyboardEvent, does?: Command): boolean {
    const el = document.activeElement as HTMLInputElement, typing = el?.matches?.('input:not([type=range]), textarea') && this.root.contains(el), press = (what: string) => { const b = this.root.querySelector<HTMLButtonElement>(`:is(.artdo, .artview, .artpaste) [data-do=${what}]:not(:disabled)`); if (b) void this.click(what, ''); return !!b; };
    const with_ = e.metaKey || e.ctrlKey;
    const scene = this.scene, inside = el?.classList?.contains('artscene');
    if (scene?.sketch && !typing) { // what is being drawn hears them first
      const { points: all } = scene.sketch;
      if (e.key === 'Escape') return void this.click('unsketch', ''), true;
      if (e.key === 'Enter') return void this.click('sketched', ''), true;
      if (does === 'undo' || does === 'remove') return (scene.sketch = { ...scene.sketch, points: all.slice(0, -1) }), this.form(), true;
    }
    if ((typing && !with_) || (el?.matches?.('select') && !with_)) return false;
    if (does === 'undo' || does === 'redo') {
      if (typing && el.id === 'artquery') return false; // the words to find it by
      if (typing && el.value !== el.defaultValue) return (el.value = el.defaultValue), true; // what was typed, and not kept yet
      if (!this.held && !this.dirty) void this.click(does === 'undo' ? 'back' : 'forth', '');
      return true;
    }
    if (does === 'save') {
      if (typing) el.blur(); // it is kept when it is left
      if (!press(this.chosen ? 'saveall' : 'save')) (this.said = this.edit?.changed ? 'Only someone who may approve art can change it.' : 'Everything is saved.'), void this.draw();
      return true;
    }
    if (does === 'find') { void this.seek(); return true; }
    if (typing) return false; // copying and pasting words
    if (e.key === 'Escape' && this.chosen) return void this.click('single', ''), true;
    if (el?.closest?.('.artlist') && !with_ && !e.altKey && /^(Arrow|Home$|End$)/.test(e.key)) return this.walk(e), true;
    if (with_ && !e.shiftKey && !inside && e.key.toLowerCase() === 'a') return void this.click('every', ''), true;
    if (does === 'copy') { if (getSelection()?.toString() || this.chosen) return false; return this.group.size || (inside && this.current.length) ? (void this.click('lift', ''), true) : !!this.card && (void this.click('copy', ''), true); }
    if (does === 'cut') return !getSelection()?.toString() && this.may && !this.chosen && (this.group.size > 0 || (!!inside && this.current.length > 0)) && (void this.click('cut', ''), true);
    if (does === 'paste') return this.clip && this.may && !this.chosen ? (void this.click('lay', ''), true) : press('paste');
    if (this.group.size && !typing) {
      if (e.key === 'Escape') return void this.click('group-none', ''), true;
      if (does === 'remove' || does === 'duplicate') return void this.click(does === 'remove' ? 'group-less' : 'group-copy', ''), true;
    }
    if (inside && this.may && !this.chosen && with_ && e.key.toLowerCase() === 'a') return void this.click('group-all', ''), true;
    if (!does) return false;
    if (inside && this.may && !this.chosen && (this.shaping || this.onSpots) && (does === 'remove' || does === 'duplicate')) { // it is about what is picked in the picture, never about the asset
      if (does === 'remove' && this.point !== undefined && this.shape && isDrawn(this.shape) && canLose(this.shape)) void this.click('unpoint', '');
      else if (does === 'remove' && (this.shape || this.onSpots)) { if (this.shaping ? this.shape : this.spots.length) void this.click('less', ''); }
      else if (does === 'duplicate' && this.shaping && this.shape && this.shapes.length < this.most) void this.click('again', '');
      else if (does === 'duplicate' && this.onSpots) void this.click('group-copy', '');
      return true;
    }
    if (does === 'zoom-in' || does === 'zoom-out') return scene?.zoom(does === 'zoom-in' ? 1 : -1), true;
    if (does === 'fit') return scene?.fit(), true;
    if (does === 'grid') return void this.click('tiles', ''), true;
    if (does === 'remove') { // what the menu beside the green button has
      const what = this.chosen ? (this.each().length ? (this.tab === 'new' ? 'dropall' : 'awayall') : '') : this.picked ? 'drop' : this.edit && !this.edit.card.retired && this.on.may() ? 'retire' : '';
      return !!what && (void this.click(what, ''), true);
    }
    if (does === 'turn') return void this.click('side', this.scene?.flip ? 'no' : 'yes'), true;
    if (does === 'play') return press('try');
    return false;
  }
  private async seek() {
    if (this.tab !== 'library') await this.click('tab', 'library');
    this.root.querySelector<HTMLInputElement>('#artquery')?.select();
  }

  private async flag(k: Flag) {
    const is = (c?: Partial<Card>) => (k === 'mirror' || k === 'fades' ? c?.[k] !== false : !!c?.[k]);
    if (this.chosen) return void (this.bulk[k] = !(k in this.bulk ? this.bulk[k] : this.each().every(({ c }) => is(c))));
    const now = this.card ?? this.now ?? {};
    await this.change(forEach({ [k]: !is(now) }, now));
  }
  /** Makes those that are chosen looks of one of them, with the looks they had. Or takes them apart. */
  private async join(on: boolean) {
    const all = this.each(), head = this.first(all).id!;
    if (!on) return this.all(() => ({ of: undefined }));
    const mine = this.tab === 'new' ? this.lib.inbox.filter((n) => all.some(({ c }) => c.id === n.draft.of)).map((n) => n.key) : this.lib.shelf.filter((c) => all.some((a) => a.c.id === c.of)).map((c) => c.id);
    for (const k of mine) this.chosen!.add(k);
    await this.all((c) => ({ of: c.id === head ? undefined : head, back: undefined }));
  }
  private letGo() { (this.chosen = undefined), (this.ticking = false), (this.from = undefined), (this.bulk = {}); }
  /** The same done to all that are chosen. */
  private async all(change: (c: Card) => Record<string, unknown>) {
    const { lib } = this, list = this.each();
    if (this.tab === 'new') return lib.setAll(list.map(({ n, c }) => [n!, change({ ...c, ...showable(n!) } as Card)]));
    const no = await lib.changeAll(list.map(({ c }) => [c.id!, { ...c, ...change(c as Card) } as Partial<Card>]));
    for (const { c } of list) if (!no.has(c.id!)) this.edits.delete(c.id!);
    (this.shown = undefined), (this.said = no.size ? `${list.length - no.size} changed. ${no.size} could not be: ${[...no.values()][0]}` : `${list.length} changed.`);
    await this.on.changed();
  }
}
/** The block that is as wide on the picture as this round. */
const shrunk = ([a, b, c, d]: Box): Box => { const by = (c - a) * (1 - Math.SQRT1_2) / 2; return [a + by, b + by, c - by, d - by].map((n) => Math.round(n * 10) / 10 || 0) as Box; };
/** A place on the picture, in whole px. */
const onto = (at: readonly number[], frame: readonly [number, number]) => at.map((n, i) => Math.max(0, Math.min(frame[i] - 1, Math.round(n)))) as [number, number];

/** Another foot, while what is drawn on the picture stays where it is on it. One block round the foot goes along. */
const stand = (d: Partial<Card>, from: readonly number[], to: [number, number]): Partial<Card> => {
  const x = to[0] - from[0], y = to[1] - from[1], along = (all: readonly Solid[]) => solidFields(all.map((s) => shifted(s, [-(y + x / 2) / 16, -(y - x / 2) / 16], 0.01)));
  return { foot: to, ...(Array.isArray(d.solid) ? along(d.solid) : {}), ...(d.lies && d.stood?.solid ? { stood: { ...d.stood, ...along(d.stood.solid) } } : {}) };
};

/** As much of a description as it takes to show the picture, when the rest is not right yet. */
function showable(n: New): Card | undefined {
  if (n.card) return n.card;
  if (!n.pixels) return;
  const plain = { format: 1, id: 'x', name: 'x', group: 'prop', blocks: [0, 0] }, whole = [Math.min(256, n.pixels.w), Math.min(256, n.pixels.h)];
  const sizes = [n.draft.frame, whole].filter((f): f is [number, number] => !!readCard({ ...plain, frame: f, foot: [0, 0] }).card), kept: Record<string, unknown> = { ...plain, frame: sizes[0], frames: undefined };
  if (!sizes.length) return;
  kept.foot = [sizes[0][0] >> 1, sizes[0][1] - 1];
  // What is right in it counts, one by one.
  for (const [k, v] of Object.entries(n.draft)) if (k !== 'frame' && k !== 'id' && readCard({ ...kept, [k]: v }).card) kept[k] = v;
  return readCard(kept).card;
}
const after = (list: readonly New[], n: New) => { const i = list.indexOf(n); return (list[i + 1] ?? list[i - 1])?.key; };
const copy = async (text: string) => {
  try { await navigator.clipboard.writeText(text); } catch { // an app or a browser that keeps it closed
    const t = document.createElement('textarea'), at = document.querySelector('dialog[open]') ?? document.body;
    (t.value = text), at.append(t), t.select();
    const done = document.execCommand('copy');
    t.remove();
    if (!done) throw new Error('It could not be copied.');
  }
};
const save = (bytes: Uint8Array<ArrayBuffer>, name: string) => download(new Blob([bytes], { type: 'application/zip' }), name);
