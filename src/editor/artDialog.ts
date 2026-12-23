// The art library's window: new art that waits, each piece in a real scene with its description beside it, and what is in the
// library already. It shows and asks; library.ts does the work.

import { GROUPS, LIMITS, libId, readCard, type Card, type Group } from '../library/card';
import { decode } from '../library/intake';
import { isAhead } from '../library/mine';
import { report, type Pixels } from '../library/picture';
import { pictureOf } from '../library/pictures';
import type { Art } from './art';
import type { Desktop } from './desktop';
import { Hub } from './github';
import { ArtScene, type SceneGround } from './artScene';
import { ready, type Library, type New } from './library';

const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const GROUP_NAMES: Record<Group, string> = { tree: 'Tree', bush: 'Bush', plant: 'Small plant', stone: 'Rock', wood: 'Dead wood', prop: 'Prop', building: 'Building' };
const CROSS = '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>';
const FLAGS: [keyof Card, string][] = [['cover', 'Stops shots and sight'], ['lies', 'Lies flat, walked on'], ['sways', 'Moves in the wind'], ['mirror', 'May be flipped']];

export interface ArtHooks {
  /** The library changed: the level and the tools show it. */
  changed: () => Promise<void>;
  /** How many of these there are in the levels here. */
  uses: (id: string) => number;
  /** Takes it in the hand, to place it. Undefined when the level that is open can't have it. */
  place?: (id: string) => void;
  closed: () => void;
  /** Whether this person may add to the library, and change what is in it. */
  may: () => boolean;
}

export class ArtDialog {
  private tab: 'new' | 'library' = 'new';
  private at?: string; // a key in the inbox, or an id in the library
  private edit?: { card: Card; pixels?: Pixels; changed: boolean }; // one from the library
  private said = '';
  private query = '';
  private scene?: ArtScene;
  private shown?: string; // what the scene shows now
  private readonly pics = new Map<string, HTMLCanvasElement>();
  private working = false;
  private readonly hub?: Hub;

  constructor(private readonly root: HTMLDialogElement, private readonly art: Art, private readonly lib: Library, private readonly on: ArtHooks, app?: Desktop['github']) {
    if (app) this.hub = new Hub(app, (said) => { if (said) this.said = said; this.refresh(); });
    root.innerHTML = `<header><div class="bar"><h2 id="arttitle">Art library</h2><button class="tiny" data-do="close" aria-label="Close" title="Close">${CROSS}</button></div>
      <div class="bar"><div class="tabs" role="tablist"></div><p role="status"></p></div></header><div class="artlist"></div><div class="artmid"><div class="artscene" tabindex="0" aria-label="The asset in a level. Drag it, or use the arrow keys, to move it to where it stands."></div><div class="artview"></div></div><div class="artcard"></div><input type="file" multiple accept=".png,.json,.zip" hidden>`;
    root.addEventListener('click', (e) => {
      if (e.target === root) return root.close(); // beside it
      const b = (e.target as Element).closest<HTMLElement>('[data-do]');
      if (b) void this.click(b.dataset.do!, b.dataset.v ?? '');
    });
    root.addEventListener('input', (e) => { const i = e.target as HTMLInputElement; if (i.id === 'artquery') (this.query = i.value), this.list(); });
    root.addEventListener('change', (e) => {
      const i = e.target as HTMLInputElement;
      if (i.type === 'file') { void this.bring([...(i.files ?? [])]); i.value = ''; } else if (i.dataset.f) void this.field(i.dataset.f, i.value);
    });
    root.addEventListener('close', () => { this.scene?.stop(), (this.shown = undefined), (this.edit = undefined), this.on.closed(); });
  }
  private part = <T extends HTMLElement = HTMLElement>(s: string) => this.root.querySelector<T>(s)!;
  get open() { return this.root.open; }

  show(id?: string) {
    this.said = '';
    if (id) (this.tab = 'library'), (this.at = id);
    else this.tab = this.lib.inbox.length || !this.lib.shelf.length ? 'new' : 'library';
    if (!this.root.open) this.root.showModal();
    this.scene ??= new ArtScene(this.part('.artscene'), this.art, (dx, dy, done) => this.dragged(dx, dy, done));
    this.scene.start();
    void this.draw();
  }
  /** The inbox or the library changed behind it. */
  refresh() { if (this.root.open) void this.draw(); }
  async bring(files: File[]) {
    if (!files.length) return;
    if (!this.root.open) this.show();
    this.tab = 'new';
    try { const before = new Set(this.lib.inbox.map((n) => n.key)), n = await this.lib.bring(files), had = Math.min(n, this.lib.had), came = n - had; (this.said = n ? [came && `${came === 1 ? '1 asset' : `${came} assets`} came in.`, had && `${had === 1 ? '1 is' : `${had} are`} in the library already.`].filter(Boolean).join(' ') : 'There is no art in that. It takes pictures (PNG) with their descriptions, or a ZIP file with both.'), (this.at = this.lib.inbox.find((k) => !before.has(k.key))?.key ?? this.at); } catch (e) { this.said = (e as Error).message; }
    void this.draw();
  }

  private get picked(): New | undefined { return this.tab === 'new' ? this.lib.inbox.find((n) => n.key === this.at) ?? this.lib.inbox[0] : undefined; }

  // ---------- what it shows ----------

  private async draw() {
    const { lib } = this, list = lib.inbox, good = list.filter(ready).length;
    this.part('.tabs').innerHTML = ([['new', `New${list.length ? ` (${list.length})` : ''}`], ['library', `Library${lib.shelf.length ? ` (${lib.shelf.length})` : ''}`]] as const).map(([v, name]) => `<button role="tab" data-do="tab" data-v="${v}" aria-selected="${v === this.tab}">${name}</button>`).join('');
    this.part('header p').textContent = this.said || (this.tab === 'library' ? (lib.ahead.length ? `${lib.ahead.length} of these ${lib.ahead.length === 1 ? 'is' : 'are'} not in the game yet.` : '') : list.length ? (good === list.length ? 'All of them follow the rules.' : `${good} of ${list.length} can be added now.`) : '');
    if (this.tab === 'library') { const card = lib.cardOf(this.at ?? '') ?? lib.shelf[0]; if (card && (this.edit?.card.id !== card.id || !this.edit.changed)) this.edit = { card: { ...card }, pixels: this.edit?.card.id === card.id ? this.edit.pixels : undefined, changed: false }; if (!card) this.edit = undefined; this.at = card?.id; }
    else this.edit = undefined;
    this.list(), this.form(), this.views();
    await this.stage();
  }

  private list() {
    const box = this.part('.artlist'), { scrollTop } = box, { lib } = this, focus = document.activeElement?.id === 'artquery', words = this.query.trim().toLowerCase();
    if (this.tab === 'new') {
      box.innerHTML = `${lib.inbox.length > 1 && this.on.may() ? `<button class="wide go" data-do="all"${lib.inbox.some(ready) ? '' : ' disabled'}>Add all that are ready</button>` : ''}
        <div class="artrows">${lib.inbox.map((n) => { const stops = n.remarks.filter((r) => r.stops).length, notes = n.remarks.length - stops; return this.row(n.key, String(n.draft.name || n.stem), stops ? 'no' : notes ? 'look' : 'ok', stops ? (stops === 1 ? '1 thing to fix' : `${stops} things to fix`) : notes ? 'Have a look' : 'Ready', n === this.picked); }).join('')}</div>
        <div class="artmore">${lib.inbox.some((n) => n.remarks.length) ? '<button class="wide" data-do="tell">Copy what to fix</button>' : ''}<button class="wide" data-do="files">Open files</button>${this.sources()}</div>`;
    } else {
      const shelf = lib.shelf.filter((c) => !words || `${c.name} ${c.id} ${c.group} ${GROUP_NAMES[c.group]} ${c.words.join(' ')}`.toLowerCase().includes(words));
      box.innerHTML = `${lib.shelf.length > 8 ? `<input id="artquery" type="search" placeholder="Find in the library" aria-label="Find in the library" value="${esc(this.query)}">` : ''}<div class="artrows">${shelf.map((c) => this.row(c.id, c.name, c.retired ? 'off' : isAhead(c) ? 'look' : 'ok', c.retired ? 'Put away' : isAhead(c) ? (this.hub?.isSent(c) ? 'Sent to GitHub' : 'Not in the game yet') : GROUP_NAMES[c.group], c.id === this.edit?.card.id)).join('') || '<p>Nothing here yet.</p>'}</div>
        <div class="artmore stuck">${this.github()}${lib.ahead.length ? '<button class="wide" data-do="pack">Save the new ones as a ZIP</button>' : ''}</div>`;
      if (focus) { const q = this.part<HTMLInputElement>('#artquery'); q.focus(), q.setSelectionRange(q.value.length, q.value.length); }
    }
    box.scrollTop = scrollTop;
    for (const c of box.querySelectorAll<HTMLCanvasElement>('canvas[data-pic]')) void this.thumb(c, c.dataset.pic!);
  }
  private github() {
    const { hub, lib } = this;
    if (!hub?.ready) return '';
    if (hub.code) return `<p>Type this code on GitHub, and approve:</p><b class="artcode">${esc(hub.code)}</b><button class="wide" data-do="code">Copy the code</button><button class="wide" data-do="uncode">Cancel</button>`;
    if (!hub.who) return '<p>Connect once, and approved art can be sent into the game from here.</p><button class="wide" data-do="connect">Connect to GitHub</button>';
    const fresh = lib.ahead.filter((c) => !hub.isSent(c)).length;
    return `${fresh ? `<button class="wide go" data-do="send">Send ${fresh} to GitHub</button>` : lib.ahead.length ? '<button class="wide" data-do="send">Send again</button>' : ''}${hub.number ? '<button class="wide" data-do="pull">See it on GitHub</button>' : ''}<button class="wide" data-do="disconnect" title="Connected as ${esc(hub.who)}">Disconnect from GitHub</button>`;
  }
  private row = (key: string, name: string, state: string, what: string, on: boolean) => `<button data-do="pick" data-v="${esc(key)}" aria-pressed="${on}"><canvas data-pic="${esc(key)}"></canvas><span>${esc(name)}<small class="${state}">${what}</small></span></button>`;
  private sources() {
    const { lib } = this;
    return `<button class="wide" data-do="rules">Copy the rules for ChatGPT</button>${lib.canChoose ? `<p>${lib.folder ? `The inbox in “${esc(lib.folder)}” is watched.` : 'Choose your art folder, and what lands in its inbox shows up here by itself.'}</p><button class="wide" data-do="folder">${lib.folder ? 'Change the folder' : 'Choose the art folder'}</button>` : ''}`;
  }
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

  /** The description, and what to do with it. */
  private form() {
    const box = this.part('.artcard'), n = this.picked, e = this.edit, d = (n?.draft ?? e?.card) as Partial<Card> | undefined, { scrollTop } = box;
    if (!d) return void (box.innerHTML = this.tab === 'new' ? `<h3>How new art gets here</h3><ul class="arthow"><li><b>Codex on this computer</b> saves it in the inbox of the art folder${this.lib.canChoose ? '' : ', which the Mac app watches'}.</li><li><b>ChatGPT in a browser</b> gives you a ZIP file. Drag it onto the editor.</li><li><b>Your own drawing:</b> drag the picture onto the editor and fill in the rest here.</li></ul>` : '');
    const text = (f: string, name: string, v: unknown, more = '') => `<label class="field"><span>${name}</span><input id="art-${f}" data-f="${f}" value="${esc(v ?? '')}" ${more}></label>`;
    const number = (f: string, v: unknown, name: string, max: number, step = '0.1') => `<input id="art-${f}" data-f="${f}" type="number" min="0" max="${max}" step="${step}" value="${esc(v ?? 0)}" aria-label="${name}">`;
    const card = n?.card ?? e?.card, blocks = Array.isArray(d.blocks) ? d.blocks : [0, 0], uses = e ? this.on.uses(e.card.id) : 0, may = this.on.may(), there = n && this.lib.cardOf(String(d.id));
    box.innerHTML = `${n?.remarks.length ? `<ul class="artwrong">${n.remarks.map((r) => `<li class="${r.stops ? 'no' : 'look'}">${esc(r.text)}${r.fix === 'colours' ? '<button class="wide" data-do="colours">Match the colours</button>' : r.fix === 'same' ? `<button class="wide" data-do="same">It is a new drawing of “${esc(there?.name)}”</button>` : ''}</li>`).join('')}</ul>` : ''}
      ${n?.sure && there ? `<p>Takes the place of “${esc(there.name)}” in every level. The old one stands on the left.</p>` : ''}
      ${text('name', 'Name', d.name, `maxlength="${LIMITS.name}"`)}
      ${n ? text('id', 'Id', d.id, `maxlength="${LIMITS.id}" spellcheck="false" title="Levels know it by this. It never changes once it is in the library."`) : `<div class="field"><span>Id</span><b>${esc(e!.card.id)}</b></div>`}
      <label class="field"><span>Kind</span><select id="art-group" data-f="group">${d.group && GROUPS.includes(d.group) ? '' : '<option value="">Choose one</option>'}${GROUPS.map((g) => `<option value="${g}"${g === d.group ? ' selected' : ''}>${GROUP_NAMES[g]}</option>`).join('')}</select></label>
      <div class="field two"><span>Blocks the way</span><div>${number('wide', blocks[0], 'Tiles towards the lower right', LIMITS.blocks[1])}<i>×</i>${number('long', blocks[1], 'Tiles towards the lower left', LIMITS.blocks[1])}</div></div>
      <p>In tiles. 0 lets the squad walk through. The yellow frame shows it. Drag the picture until it stands right.</p>
      ${FLAGS.map(([k, name]) => { const on = card ? !!card[k] : d[k] === true || (k === 'mirror' && d[k] === undefined); return `<button class="switch" data-do="flag" data-v="${k}" role="switch" aria-checked="${on}">${name}<b></b></button>`; }).join('')}
      <button class="switch" data-do="water" role="switch" aria-checked="${d.on === 'water'}">Floats on water<b></b></button>
      ${text('words', 'Words', Array.isArray(d.words) ? d.words.join(', ') : '', 'placeholder="To find it by"')}
      ${(d.frames ?? 1) > 1 ? `<div class="field"><span>Speed</span>${number('speed', d.speed ?? 8, 'Pictures a second', LIMITS.speed[1], '1')}</div>` : ''}
      <div class="artdo">${n ? `${may ? `<button class="wide go" data-do="add"${ready(n) ? '' : ' disabled'}>Add to library</button>` : '<p>Someone who may approve new art has to add it to the library.</p>'}<button class="wide" data-do="drop">Leave it out</button>`
        : `${e!.changed ? `${may ? '<button class="wide go" data-do="save">Save changes</button>' : ''}<button class="wide" data-do="undo">Undo</button>` : this.on.place && !e!.card.retired ? '<button class="wide go" data-do="place">Place it</button>' : ''}${may ? `<button class="wide" data-do="retire">${e!.card.retired ? 'Offer it again' : 'Put it away'}</button>` : ''}${may ? '' : '<p>Only someone who may approve art can change it.</p>'}<p>${uses ? `There ${uses === 1 ? 'is 1' : `are ${uses}`} in your levels. ` : ''}${e!.card.retired ? 'It is not offered any more. Levels that have it keep it.' : !may ? '' : 'Putting it away only takes it out of the tools. Levels keep theirs.'}</p>`}</div>`;
    if (!n && !may) for (const i of box.querySelectorAll<HTMLInputElement>('input, select, .switch')) i.disabled = true;
    box.scrollTop = scrollTop;
  }
  private views() {
    const s = this.scene!, seg = (what: string, now: string, all: [string, string][]) => `<div class="seg" role="group">${all.map(([v, name]) => `<button data-do="${what}" data-v="${v}" aria-pressed="${v === now}">${name}</button>`).join('')}</div>`;
    this.part('.artview').innerHTML = `${seg('ground', s.ground, [['forest-grass', 'Grass'], ['trail', 'Trail'], ['rocky-ground', 'Rock']])}${seg('hour', s.day ? 'day' : 'evening', [['evening', 'Evening'], ['day', 'Day']])}${seg('side', s.flip ? 'yes' : 'no', [['no', 'As drawn'], ['yes', 'Flipped']])}`;
  }
  /** The scene shows what is picked, as far as its description can be read. */
  private async stage() {
    const n = this.picked, e = this.edit, scene = this.scene!;
    if (e && !e.pixels) { const { id } = e.card; e.pixels = await this.pixelsOf(id); if (this.edit !== e) return; }
    const pixels = n ? n.pixels : e?.pixels, card = n ? showable(n) : e?.card, fits = pixels && card && pixels.w >= card.frame[0] && pixels.h >= card.frame[1], beside = n?.sure ? String(n.draft.id) : undefined;
    this.part('.artmid').classList.toggle('empty', !fits);
    const key = fits ? JSON.stringify([n?.key ?? e!.card.id, card, beside, n?.png?.length, this.lib.shelf.length]) : '';
    if (this.shown === key) return;
    this.shown = key;
    await scene.show(fits ? card : undefined, fits ? pixels : undefined, beside);
  }

  // ---------- what is done with it ----------

  private async dragged(dx: number, dy: number, done: boolean) {
    const n = this.picked, card = n ? showable(n) : this.edit?.card;
    if (!card || (!n && !this.on.may())) return;
    const foot: [number, number] = [Math.max(0, Math.min(card.frame[0] - 1, card.foot[0] - dx)), Math.max(0, Math.min(card.frame[1] - 1, card.foot[1] - dy))];
    if (n) n.draft.foot = foot; else (this.edit!.card = { ...card, foot }), (this.edit!.changed = true);
    if (!done) return this.scene!.move({ ...card, foot });
    if (n) await this.lib.set(n, { foot });
    this.said = '';
    await this.draw();
  }
  private async field(f: string, v: string) {
    const n = this.picked, d = (n?.draft ?? this.edit?.card) as Partial<Card> | undefined, now = Array.isArray(d?.blocks) ? d.blocks : [0, 0], num = Math.max(0, Math.round((parseFloat(v.replace(',', '.')) || 0) * 10) / 10);
    let blocks: [number, number] = f === 'wide' ? [num, now[1]] : [now[0], num];
    if (!num) blocks = [0, 0]; else blocks = [blocks[0] || num, blocks[1] || num]; // both or neither
    await this.change(f === 'wide' || f === 'long' ? { blocks, ...(num ? {} : { cover: undefined }) } : f === 'words' ? { words: v.split(',').map((w) => w.trim()).filter(Boolean).slice(0, LIMITS.words) } : f === 'speed' ? { speed: Math.max(1, Math.round(num)) } : { [f]: f === 'group' ? v || undefined : v.trim() });
  }
  private async change(what: Record<string, unknown>) {
    const n = this.picked, e = this.edit;
    this.said = '';
    if (n) await this.lib.set(n, what);
    else if (e) { const { card, wrong } = readCard({ ...e.card, ...what }); if (card) (e.card = card), (e.changed = true); else this.said = wrong[0]; }
    await this.draw();
  }
  private async click(what: string, v: string) {
    if (what === 'close') return this.root.close();
    if (this.working) return;
    const { lib } = this, n = this.picked, e = this.edit, scene = this.scene!;
    this.working = true;
    try {
      this.said = '';
      if (what === 'tab') (this.tab = v as 'new' | 'library'), (this.at = undefined);
      if (what === 'pick') (this.at = v), (this.edit = undefined);
      if (what === 'files') return this.part<HTMLInputElement>('input[type=file]').click();
      if (what === 'folder') await lib.choose();
      if (what === 'ground') (scene.ground = v as SceneGround), scene.build();
      if (what === 'hour') (scene.day = v === 'day'), scene.build();
      if (what === 'side') (scene.flip = v === 'yes'), scene.build();
      if (what === 'rules') await copy(`These are the rules for new art in the game The Crazy Squad. Follow them exactly.\n\n${await (await fetch(`${import.meta.env.BASE_URL}art-kit/ART-RULES.md`)).text()}`), (this.said = 'Copied. Paste the rules in ChatGPT, and say what you want drawn.');
      if (what === 'tell') await copy(report(lib.inbox.map((k) => ({ stem: k.stem, remarks: k.remarks })))), (this.said = 'Copied. Paste it in ChatGPT.');
      const { hub } = this;
      if (hub && what === 'connect') await hub.connect();
      if (hub?.code && what === 'code') await copy(hub.code), (this.said = 'Copied.');
      if (hub && what === 'uncode') await hub.cancel();
      if (hub && what === 'disconnect') await hub.disconnect(), (this.said = 'Disconnected on this computer.');
      if (hub && what === 'pull') await hub.show();
      if (hub && what === 'send') { const fresh = lib.ahead.filter((c) => !hub.isSent(c)); (this.part('header p').textContent = 'Sending…'), (this.said = await hub.send(fresh.length ? fresh : lib.ahead, lib.files)); }
      if (what === 'pack') save(await lib.pack(), 'new-art.zip'), (this.said = 'Saved as new-art.zip.');
      if (n && what === 'colours') await lib.recolour(n);
      if (n && what === 'same') (n.sure = true), lib.check(n);
      if (n && what === 'drop') { const next = after(lib.inbox, n); await lib.drop([n]), (this.at = next), (this.said = `${n.draft.name || n.stem} is left out.${n.folder !== undefined ? ' Its files are in “done” in the art folder.' : ''}`); }
      if ((n && what === 'add') || what === 'all') {
        const next = what === 'add' ? after(lib.inbox, n!) : undefined, cards = await lib.add(what === 'add' ? [n!] : lib.inbox.filter(ready));
        (this.at = next), (this.said = cards.length === 1 ? `${cards[0].name} is in the library.` : `${cards.length} are in the library.`), (this.shown = undefined);
        await this.on.changed();
      }
      if (what === 'flag') await this.flag(v as keyof Card);
      if (what === 'water') await this.change({ on: (n?.draft ?? e?.card as Partial<Card>)?.on === 'water' ? 'land' : 'water' });
      if (e && what === 'undo') this.edit = undefined;
      if (e && (what === 'save' || what === 'retire')) {
        const no = await lib.change(e.card.id, what === 'save' ? e.card : { retired: !e.card.retired });
        (this.said = no ?? (what === 'save' ? 'Saved.' : '')), (e.changed = !!no && e.changed), (this.shown = undefined);
        if (!no) await this.on.changed();
      }
      if (e && what === 'place' && this.on.place) return this.root.close(), this.on.place(e.card.id);
    } catch (err) { console.error(err), (this.said = `That did not work. ${(err as Error).message}`); } finally { this.working = false; }
    await this.draw();
  }
  private async flag(k: keyof Card) {
    const card = this.picked?.card ?? this.edit?.card, d = this.picked?.draft ?? {}, on = !(card ? card[k] : k === 'mirror' ? d[k] !== false : d[k]);
    // Two of these can rule each other out. The one that was clicked wins.
    await this.change({ [k]: on, ...(k === 'lies' && on ? { blocks: [0, 0], cover: false } : {}), ...(k === 'cover' && on ? { lies: false, ...(card && !card.blocks[0] ? { blocks: [0.6, 0.6] } : {}) } : {}) });
  }
}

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
function save(bytes: Uint8Array<ArrayBuffer>, name: string) {
  const a = document.createElement('a');
  (a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }))), (a.download = name), a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
