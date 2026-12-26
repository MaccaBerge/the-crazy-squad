// The mockup of round two of the eraser and the level size. The level, its art and its light are the editor's own code; the
// tools are written here to be tried, not to be shipped. Nothing is saved.

import '@fontsource-variable/figtree';
import '../src/editor/editor.css';
import './mock.css';
import type { Vec } from '../src/movement';
import { finish, goOn, type Slices } from '../src/slices';
import { TILE } from '../src/world/constants';
import { isHole, project, STEP, surfaceZ, tileAt, unproject } from '../src/world/iso';
import { footprint, makeTile, newPainterly, type Level, type Thing } from '../src/world/levelFile';
import { spotOf } from '../src/world/offGrid';
import { DEFAULT_GROVE } from '../src/world/painterly/groves';
import { TurningSky } from '../src/world/turning';
import { drawArea } from '../src/editor/areaLine';
import { loadArt, type Picture } from '../src/editor/art';
import { placeOf, SIZES, sizeText } from '../src/editor/brushSize';
import { Camera, ZOOMS } from '../src/editor/camera';
import { landAt, LevelDoc, type Part } from '../src/editor/document';
import type { Cell, Placeable } from '../src/editor/edit';
import { cut, enlarge, SIDES, type By, type Side } from '../src/editor/enlarge';
import { edgeOf, fewer, kindOf, kindsIn, reachOf, sidesOf, takeOut } from '../src/editor/eraser';
import { gripsOf, rimOf, rowsAtOnce } from '../src/editor/frame';
import { landscape, landscapeSteps, lookFor, settleIn, type LandKind } from '../src/editor/landscape';
import { plantSteps } from '../src/editor/nature';
import { Overview } from '../src/editor/overview';
import { PainterlyScreen, Scene, viewOf } from '../src/editor/painterlyPicture';
import { coloursOf, type Colours } from '../src/editor/small';
import { drawItems, picture, thingItems, type Item } from '../src/editor/picture';
import { nameFor, TOOLS } from '../src/editor/tools';

const $ = (id: string) => document.getElementById(id)!;
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  undo: '<path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/>', redo: '<path d="m16 5 4 4-4 4M20 9H10a5 5 0 0 0 0 10h3"/>', plus: '<path d="M6 12h12M12 6v12"/>', minus: '<path d="M6 12h12"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>', ok: '<path d="m5 12.5 4.5 4.500L19 7.5"/>', down: '<path d="m6 9 6 6 6-6"/>',
  size: '<path d="M9 5H5v4M15 19h4v-4M5 5l5.5 5.500M19 19l-5.5-5.5"/>', eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  brush: '<circle cx="12" cy="12" r="7.5" stroke-dasharray="3 3"/><circle cx="12" cy="12" r="1"/>', box: '<path d="m12 5 9 6-9 6-9-6z"/>', shape: '<path d="M5 17 7 6l7 3 5-4 1 13-8-3z"/>', patch: '<path d="m7 4 4 7H3zM17 4l4 7h-8zM12 12l4 8H8z"/>',
  dr: '<path d="M7 7l10 10M17 10v7h-7"/>', dl: '<path d="M17 7 7 17M7 10v7h7"/>', on: '<path d="M3 17c4 0 4-6 9-6s5-4 9-4M3 21c4 0 5-6 9-6s6-4 9-4"/>', forest: '<path d="m8 3 5 9H3zM8 12v8M17 8l4 7h-8zM17 15v5"/>', meadow: '<path d="M4 20c0-5 0-7-1-10M8 20c0-6 1-9 3-12M13 20c0-4 1-7 4-9M18 20c0-3 1-5 3-6"/>', water: '<path d="M3 8c3-3 6 3 9 0s6 3 9 0M3 13c3-3 6 3 9 0s6 3 9 0M3 18c3-3 6 3 9 0s6 3 9 0"/>', bare: '<path d="m12 6 9 6-9 6-9-6z"/>', dice: '<path d="M5 5h14v14H5zM9 9h.1M15 15h.1M12 12h.1M15 9h.1M9 15h.1" />',
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const many = (n: number, one: string, all = `${one}s`) => (n === 1 ? `1 ${one}` : `${n.toLocaleString('en').replace(',', ' ')} ${all}`);
const mac = /Mac|iP/.test(navigator.platform), ALT = mac ? '⌥' : 'Alt';

// ---------- what there is ----------
const start = (() => {
  const l = landscape(newPainterly('Twilight valley', 64), lookFor('River valley', 12, true, true));
  l.light = { ...l.light, time: 20.5 };
  return l;
})();
type How = 'brush' | 'box' | 'shape' | 'patch';
interface Zone { op: 'add' | 'take'; how: 'box' | 'shape' | 'patch'; at: Vec[]; things?: Set<Thing> }
const e = {
  how: 'shape' as How, size: 7, round: true, loose: 4, alike: true,
  zones: [] as Zone[], op: 'add' as 'add' | 'take', on: 0, draft: undefined as undefined | { at: Vec[]; op: 'add' | 'take' },
  keep: new Set<Placeable>(['exit', 'checkpoint'] as Placeable[]), ground: false, part: 100, outside: false, open: new Set<string>(),
};
let mode: 'erase' | 'select' | 'size' = 'erase', trying = innerWidth > 720, peek = false;
type Land = 'on' | 'forest' | 'meadow' | 'water' | 'bare';
const s = { by: {} as By, land: 'on' as Land, seed: 3, ax: 0.5, ay: 0.5 };
const LEAST = 8, MOST = 160; // the mockup stops before the real 512, so that every computer can show it

const doc = new LevelDoc(start, () => {});
const view = $('view') as HTMLCanvasElement, ctx = view.getContext('2d')!, cam = new Camera();
const art = await loadArt(), screen = new PainterlyScreen(art);
screen.canvas.id = 'screen', view.before(screen.canvas);
const sky = new TurningSky(start.weather);
let dirty = true, version = 0;
const redraw = () => { dirty = true; };

// ---------- things to try ----------
const TRY: [string, string, () => void][] = [
  ['shape', 'Draw round some trees by hand', () => how('shape')],
  ['take', `Mark a forest, then keep a part of it`, () => how('shape')],
  ['keep', 'Keep the rocks, erase the rest', () => how('box')],
  ['thin', 'Thin a forest out instead of clearing it', () => how('box')],
  ['patch', 'Point at one tree and get the whole patch', () => how('patch')],
  ['edge', 'Pull a corner of the level outwards', () => sizing()],
  ['land', 'Choose what the new land is', () => sizing()],
  ['move', 'Slide the frame over the land', () => sizing()],
];
const did = new Set<string>();
function tried(id: string) { if (!did.has(id)) did.add(id), tryCard(); }
function tryCard() {
  document.body.classList.toggle('trying', trying);
  $('trybtn').innerHTML = `Mockup<span style="color:var(--soft);font-weight:400">${did.size} of ${TRY.length} tried</span>`.replace('<span', '<span class="lab"');
  $('trybtn').setAttribute('aria-expanded', `${trying}`);
  $('try').hidden = !trying;
  $('try').innerHTML = `<div class="head"><h2>Try these</h2></div><p>This is a copy to play with. Nothing you do here changes the app or your levels. Two fingers move the view.</p><ol>${TRY.map(([id, text], i) => `<li><button data-try="${i}" class="${did.has(id) ? 'did' : ''}"><i>${svg(I.ok)}</i><span>${text}</span></button></li>`).join('')}</ol><button class="wide go" data-try="go">Start</button>`;
}
$('try').addEventListener('click', (ev) => { const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-try]'); if (!b) return; trying = false; const n = b.dataset.try!; if (n !== 'go') TRY[+n][2](); else how('shape'); tryCard(), panel(); });
$('trybtn').onclick = () => { trying = !trying; tryCard(), hint(); };

// ---------- the level as it is drawn ----------
let scened: { version: number; scene: Scene } | undefined;
const sceneOf = (l: Level, was?: Scene, part?: Part) => new Scene(l, art, (t) => thingItems(l, art, t), was, part);
function scene() {
  if (scened?.version !== doc.version || scened.scene.level !== doc.level) scened = { version: doc.version, scene: sceneOf(doc.level, scened?.scene, scened?.scene.level === doc.level ? doc.since(scened!.version) : undefined) };
  return scened.scene;
}
const copyOf = (l: Level): Level => structuredClone(l);
/** Another level to look at: what the size would give, or what is left after erasing. */
let other: { key: string; level: Level; scene: Scene; at: Vec } | undefined;
let work: { key: string; steps: Slices<Level> } | undefined, otherFrame = '';
const made = new Map<string, NonNullable<typeof other>>(); // so going back to a land shows it at once
function otherNow() {
  if (mode === 'size') {
    if (drag?.kind === 'frame' || !SIDES.some((x) => (s.by[x] ?? 0) > 0)) return;
    const key = `size${doc.version}${JSON.stringify([s.by, s.land, s.seed])}`;
    if (other?.key === key) return other;
    const had = made.get(key);
    if (had) return (other = had);
    // A few ms in each frame. Until it is there, the land that was shown for this frame stays.
    if (work?.key !== key) work = { key, steps: grown() };
    const l = goOn(work.steps, 10), frame = JSON.stringify(s.by);
    if (!l) return (dirty = true), other && otherFrame === frame ? other : undefined;
    (work = undefined), (otherFrame = frame), (other = { key, level: l.value, scene: sceneOf(l.value), at: { x: Math.max(0, s.by.W ?? 0), y: Math.max(0, s.by.N ?? 0) } });
    if (made.size > 4) made.delete(made.keys().next().value!);
    made.set(key, other);
    return other;
  }
  if (!peek || mode !== 'erase' || !e.zones.length) return;
  const key = `peek${doc.version}.${version}`;
  if (other?.key !== key) {
    const t = doomed(), l = doc.level, level: Level = { ...l, things: [...l.things], grid: { ...l.grid, tiles: l.grid.tiles.map((x) => ({ ...x })), soil: l.grid.soil && [...l.grid.soil] } };
    takeOut(level, { things: t.things, built: t.built, ground: t.ground });
    other = { key, level, scene: sceneOf(level), at: { x: 0, y: 0 } };
  }
  return other;
}

// ---------- the eraser ----------
const groupOf = () => { const all = new Map<Placeable, string>(); for (const g of kindsIn(doc.level)) for (const k of g.kinds) all.set(k.kind, g.name); return all; };
const dice = (t: Thing) => { let h = Math.imul(t.x + 1, 374761393) ^ Math.imul(t.y + 1, 668265263) ^ Math.imul(t.kind.length, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) % 100; };
const GOALS = new Set<Placeable>(['exit', 'checkpoint'] as Placeable[]); // they go only when they are ticked themselves
const erasable = (t: Thing) => t.kind !== 'start';
/** The areas there are, and the one that is being drawn as if it were closed here. */
function zonesNow(): Zone[] {
  if (!e.draft) return e.zones;
  const at = drag?.kind === 'draw' && !drag.free && hover && e.draft.at.length ? [...e.draft.at, hover] : e.draft.at.length && hover && !drag ? [...e.draft.at, hover] : e.draft.at;
  return at.length > 2 ? [...e.zones, { op: e.draft.op, how: 'shape', at }] : e.zones;
}
interface Doomed { key: string; things: Thing[]; built: Cell[]; ground: Cell[]; count: Map<Placeable, number>; going: Map<Placeable, number>; inside: number }
let doom: Doomed | undefined;
function doomed(): Doomed {
  const key = `${doc.version}.${version}.${e.draft && hover ? `${hover.x},${hover.y},${e.draft.at.length}` : ''}`;
  if (doom?.key === key) return doom;
  const l = doc.level, { grid: g } = l, zones = zonesNow(), reach = zones.map((z) => (z.things ? undefined : reachOf({ size: 1, shape: 'drawn', drawn: { at: z.at, closed: true, of: l } }, { x: 0, y: 0 })));
  const has = (p: Vec, t?: Thing) => { let on = false; zones.forEach((z, i) => { if (z.things ? t && z.things.has(t) : reach[i]!.has(p)) on = z.op === 'add'; }); return zones.length ? on !== e.outside : false; };
  const under = zones.map((z) => z.things && new Set([...z.things].flatMap((t) => footprint(t).map(([x, y]) => y * g.w + x)))), stays = (t: Thing) => !erasable(t) || (GOALS.has(kindOf(t)) && e.keep.has(kindOf(t)));
  /** A patch has the ground its things stand on. */
  const hasTile = (x: number, y: number) => { let on = false; const p = { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE }; zones.forEach((z, i) => { if (under[i] ? under[i]!.has(y * g.w + x) : reach[i]!.has(p)) on = z.op === 'add'; }); return zones.length ? on !== e.outside : false; };
  const out: Doomed = { key, things: [], built: [], ground: [], count: new Map(), going: new Map(), inside: 0 };
  for (const t of l.things) {
    if (!erasable(t) || !has(spotOf(t), t)) continue;
    const k = kindOf(t);
    out.count.set(k, (out.count.get(k) ?? 0) + 1), out.inside++;
    if (e.ground ? !stays(t) : !e.keep.has(k) && dice(t) < e.part) out.things.push(t);
  }
  const safe = new Set(l.things.filter(stays).map((t) => t.y * g.w + t.x));
  if (e.ground || zones.length) for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const t = tileAt(g, x, y)!, b = t.ramp ? 'stairs' : t.ground === 'bridge' ? 'bridge' : undefined;
    if ((!b && !e.ground) || !hasTile(x, y)) continue;
    if (b) { out.count.set(b, (out.count.get(b) ?? 0) + 1), out.inside++; if (!e.ground && !e.keep.has(b)) out.built.push({ x, y }); }
    if (e.ground && !isHole(t) && !safe.has(y * g.w + x)) out.ground.push({ x, y });
  }
  if (e.ground && out.ground.length) { const gone = new Set(out.ground.map((c) => c.y * g.w + c.x)), had = new Set(out.things); for (const t of l.things) if (!stays(t) && !had.has(t) && footprint(t).some(([x, y]) => gone.has(y * g.w + x))) out.things.push(t); }
  for (const t of out.things) out.going.set(kindOf(t), (out.going.get(kindOf(t)) ?? 0) + 1);
  for (const c of out.built) { const k = tileAt(g, c.x, c.y)!.ramp ? 'stairs' : 'bridge'; out.going.set(k, (out.going.get(k) ?? 0) + 1); }
  return (doom = out);
}
/** What was marked before each step, so undo goes back one of them. An erased area starts over. */
let marksPast: Zone[][] = [], marksNext: Zone[][] = [];
const snap = () => e.zones.map((z) => ({ ...z, at: z.at.slice() }));
const remember = () => { marksPast.push(snap()), (marksNext = []); };
const sizeOf = (at: readonly Vec[]) => Math.abs(at.reduce((n, a, i) => { const b = at[(i + 1) % at.length]; return n + a.x * b.y - b.x * a.y; }, 0)) / 2;
function undoable() { ($('undo') as HTMLButtonElement).disabled = !doc.canUndo && !e.draft && !marksPast.length, (($('redo') as HTMLButtonElement).disabled = !doc.canRedo && !marksNext.length); }
const changed = () => { version++, redraw(); };
function eraseIt() {
  const t = doomed();
  if (!t.things.length && !t.built.length && !t.ground.length) return;
  if ([...e.keep].some((k) => t.count.has(k))) tried('keep');
  if (e.part < 100) tried('thin');
  if (e.zones.some((z) => z.op === 'take')) tried('take');
  if (e.zones.some((z) => z.how === 'patch')) tried('patch');
  doc.edit((l) => takeOut(l, { things: t.things, built: t.built, ground: t.ground }));
  drop();
}
function drop() { (e.zones = []), (e.draft = undefined), (e.op = 'add'), (marksPast = []), (marksNext = []), (e.on = 0), (e.outside = false), (peek = false), changed(), panel(); }
function how(h: How) { if (mode === 'size') leaveSize(); mode = 'erase', (e.how = h), (e.draft = undefined); if (h === 'brush' && e.zones.length) drop(); changed(), panel(); }
/** Which patch each thing is in: all of the same sort that stand close to each other. Worked out once, so a thing is always in the same one. */
let patches: { key: string; of: Map<Thing, Set<Thing>>; group: Map<Placeable, string> } | undefined;
function patchesNow() {
  const key = `${doc.version}.${e.loose}.${e.alike}`;
  if (patches?.key === key) return patches;
  const group = groupOf(), sorts = new Map<string, Thing[]>(), of = new Map<Thing, Set<Thing>>(), reach = (e.loose + 0.5) * TILE, room = Math.ceil(reach);
  for (const t of doc.level.things) if (erasable(t)) { const k = e.alike ? group.get(kindOf(t)) ?? t.kind : kindOf(t), had = sorts.get(k); if (had) had.push(t); else sorts.set(k, [t]); }
  for (const all of sorts.values()) {
    if (e.loose > 8) { const set = new Set(all); for (const t of all) of.set(t, set); continue; }
    const near = group.get(kindOf(all[0])) === 'Small plants' ? Math.min(reach, (0.3 * e.loose + 0.5) * TILE) : reach, cells = new Map<number, [Thing, Vec][]>(), cell = (p: Vec) => [Math.floor(p.x / room), Math.floor(p.y / room)];
    for (const t of all) { const p = spotOf(t), [a, b] = cell(p), k = b * 4096 + a, had = cells.get(k); if (had) had.push([t, p]); else cells.set(k, [[t, p]]); }
    for (const t of all) {
      if (of.has(t)) continue;
      const set = new Set([t]), line = [t];
      of.set(t, set);
      for (const m of line) { const p = spotOf(m), [a, b] = cell(p); for (let y = b - 1; y <= b + 1; y++) for (let x = a - 1; x <= a + 1; x++) for (const [o, q] of cells.get(y * 4096 + x) ?? []) if (!of.has(o) && Math.hypot(q.x - p.x, q.y - p.y) <= near) of.set(o, set), set.add(o), line.push(o); }
    }
  }
  return (patches = { key, of, group });
}
const numbers = new WeakMap<object, number>();
let numbered = 0;
const numberOf = (o: object) => { let n = numbers.get(o); if (!n) numbers.set(o, (n = ++numbered)); return n; };
let pointed: { t: Thing; key: string; set: Set<Thing> } | undefined;
const RING = [0, 5, 10, 15].flatMap((r) => (r ? Array.from({ length: 8 }, (_, i) => ({ r, x: Math.cos((i * Math.PI) / 4) * r, y: Math.sin((i * Math.PI) / 4) * r })) : [{ r, x: 0, y: 0 }]));
/** What the hand means here. It need not hit a leaf exactly, what is lit is held on to, and small plants give way to what is bigger. */
function meant(at: Vec): Thing | undefined {
  const { of, group } = patchesNow(), p = cam.toLevel(at), px = cam.dpr / cam.scale;
  let best: Thing | undefined, least = 17;
  const items = scene().items(viewOf(view, doc.level.grid, cam.origin, cam.scale));
  for (let n = items.length - 1; n >= 0; n--) {
    const i = items[n], t = i.thing;
    if (!t || !erasable(t) || e.keep.has(kindOf(t)) || !of.has(t)) continue;
    const w = i.cut.w * i.scale, x0 = i.x - (i.flip ? w - i.ox * i.scale : i.ox * i.scale), y0 = i.y - i.oy * i.scale, far = 16 * px;
    if (p.x < x0 - far || p.y < y0 - far || p.x > x0 + w + far || p.y > y0 + i.cut.h * i.scale + far) continue;
    const c = i.cut.img instanceof HTMLCanvasElement ? i.cut.img.getContext('2d') : undefined, extra = (group.get(kindOf(t)) === 'Small plants' ? 11 : 0) + (pointed && !pointed.set.has(t) ? 5 : 0);
    for (const q of RING) {
      if (q.r + extra >= least) break;
      const x = (p.x + q.x * px - i.x) / i.scale * (i.flip ? -1 : 1) + i.ox, y = (p.y + q.y * px - i.y) / i.scale + i.oy;
      if (x < 0 || y < 0 || x >= i.cut.w || y >= i.cut.h || (c && c.getImageData(Math.floor(i.cut.x + x), Math.floor(i.cut.y + y), 1, 1).data[3] < 60)) continue;
      (best = t), (least = q.r + extra);
      break;
    }
  }
  // In a gap between two of them it is still the same patch.
  if (!best && pointed) { const gap = Math.max(44, (Math.min(e.loose, 9) * TILE) / px / 2); for (const t of pointed.set) { const q = toCss(onLand(spotOf(t))); if (Math.hypot(q.x - at.x, q.y - at.y) < gap) return pointed.t; } }
  return best;
}
let lookedAt = '', waits: { set?: Set<Thing>; since: number } | undefined;
/** `at`: at once, for a click. */
function pointedPatch(at = false) {
  if (e.how !== 'patch' || mode !== 'erase' || !mouse || overUi) return (pointed = undefined);
  if (drag) return pointed;
  const { key, of } = patchesNow(), now = [key, mouse.x, mouse.y, cam.x, cam.y, cam.scale, e.keep.size].join();
  if (pointed && pointed.key !== key) pointed = undefined;
  if (now === lookedAt) return pointed;
  const t = meant(mouse), set = t && of.get(t);
  // Another patch has to be meant for a moment before it takes over, so crossing one leaf of it changes nothing.
  if (pointed && set !== pointed.set) {
    if (waits?.set !== set) waits = { set, since: performance.now() };
    if (!at && performance.now() - waits!.since < 80) return setTimeout(redraw, 85), pointed;
  }
  (lookedAt = now), (waits = undefined);
  return (pointed = t && { t, key, set: set! });
}
/** The patch is marked already, so a click lets go of it. */
const markedAt = (set: Set<Thing>) => e.zones.findIndex((z) => z.things && [...set].every((t) => z.things!.has(t)));

// ---------- the size ----------
const sideOf = (w: Side) => s.by[w] ?? 0;
const wide = () => doc.level.grid.w + sideOf('W') + sideOf('E'), high = () => doc.level.grid.h + sideOf('N') + sideOf('S');
/** The level with the new land on it, before anything is cut. */
function* grown(): Slices<Level> {
  const l = copyOf(doc.level), old = l.grid, dx = Math.max(0, sideOf('W')), dy = Math.max(0, sideOf('N')), { w: ow, h: oh } = old;
  for (const x of SIDES) enlarge(l, x, Math.max(0, sideOf(x)));
  const { w, h } = l.grid, fresh = new Set<number>();
  for (let k = 0; k < w * h; k++) { const x = (k % w) - dx, y = Math.floor(k / w) - dy; if (x < 0 || y < 0 || x >= ow || y >= oh) fresh.add(k); }
  const dry = () => [...fresh].filter((k) => { const t = l.grid.tiles[k], a = k % w, b = Math.floor(k / w); return !t.water && !t.ramp && !t.path && t.ground !== 'bridge' && ![2, 3].includes(l.grid.soil?.[b * (w + 1) + a] ?? 0); });
  yield;
  if (s.land === 'on') yield* plantSteps(l, { ...DEFAULT_GROVE, preset: 'Forest edge', density: 170, solids: true, seed: s.seed }, dry());
  if (s.land === 'forest' || s.land === 'meadow') { const kind: LandKind = s.land === 'forest' ? 'Deep forest' : 'Open meadow', land = yield* landscapeSteps(l, lookFor(kind, s.seed, false, false), fresh); settleIn(l, land); }
  if (s.land === 'water') for (const k of fresh) { l.grid.tiles[k] = makeTile(0, '~')!; const x = k % w, y = Math.floor(k / w); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (l.grid.soil) l.grid.soil[(y + b) * (w + 1) + x + a] = 5; }
  return l;
}
const cutting = () => SIDES.some((x) => sideOf(x) < 0);
/** What stays, in tiles of the level as it is. */
const inFrame = (x: number, y: number) => x >= -sideOf('W') && y >= -sideOf('N') && x < doc.level.grid.w + sideOf('E') && y < doc.level.grid.h + sideOf('S');
interface Moves { t: Thing; to: Cell }
/** The start and the exit are never lost: they come along to the nearest place inside. */
let movesFor = '', movesHad: Moves[] = [], lostFor = '', lostHad: Thing[] = [];
const frameKey = () => `${doc.version}${JSON.stringify(s.by)}`;
function moves(): Moves[] { const k = frameKey(); if (k !== movesFor) (movesHad = findMoves()), (movesFor = k); return movesHad; }
function lost(): Thing[] { const k = frameKey(); if (k !== lostFor) (lostHad = findLost()), (lostFor = k); return lostHad; }
function findMoves(): Moves[] {
  const { grid: g, things } = doc.level, out: Moves[] = [];
  if (!cutting()) return out;
  const taken = new Set(things.flatMap((t) => footprint(t).map(([x, y]) => y * 1024 + x)));
  for (const t of things) {
    if ((t.kind !== 'start' && t.kind !== 'exit') || inFrame(t.x, t.y)) continue;
    let best: Cell | undefined, near = Infinity;
    for (let y = 1; y < g.h - 1; y++) for (let x = 1; x < g.w - 1; x++) { const a = tileAt(g, x, y)!; if (!inFrame(x - 1, y - 1) || !inFrame(x + 1, y + 1) || a.water || a.ramp || a.ground === 'bridge' || isHole(a) || taken.has(y * 1024 + x)) continue; const d = Math.hypot(x - t.x, y - t.y); if (d < near) (near = d), (best = { x, y }); }
    if (best) out.push({ t, to: best }), taken.add(best.y * 1024 + best.x);
  }
  return out;
}
/** What must not be lost, and has nowhere dry to stand in the frame. */
const stuck = () => { const go = moves(); return cutting() ? doc.level.things.find((t) => (t.kind === 'start' || t.kind === 'exit') && !inFrame(t.x, t.y) && !go.some((m) => m.t === t)) : undefined; };
const findLost = () => { const go = new Set(moves().map((m) => m.t)); return cutting() ? doc.level.things.filter((t) => !go.has(t) && !footprint(t).every(([x, y]) => inFrame(x, y))) : []; };
function makeSize() {
  if (!SIDES.some((x) => sideOf(x))) return leaveSize(), panel();
  if (stuck()) return;
  const go = moves().map(({ t, to }) => ({ kind: t.kind, to })), l = other?.key.startsWith('size') && other.key === `size${doc.version}${JSON.stringify([s.by, s.land, s.seed])}` ? copyOf(other.level) : finish(grown()), dx = Math.max(0, sideOf('W')), dy = Math.max(0, sideOf('N'));
  for (const { kind, to } of go) for (const t of l.things) if (t.kind === kind) (t.x = to.x + dx), (t.y = to.y + dy), delete t.dx, delete t.dy;
  for (const x of SIDES) cut(l, x, Math.max(0, -sideOf(x)));
  const px = project(-sideOf('W') * TILE, -sideOf('N') * TILE);
  doc.edit((to) => { (to.grid = l.grid), (to.things = l.things), (to.groves = l.groves); });
  (cam.x -= px.x), (cam.y -= px.y);
  leaveSize(), (croppedFrom = undefined), how(e.how);
}
function sizing() {
  if (mode === 'size') return;
  const before = { zones: snap(), how: e.how, mode, cam: { x: cam.x, y: cam.y, scale: cam.scale } };
  drop(), (croppedFrom = before), (mode = 'size'), (s.by = {}), (s.ax = s.ay = 0.5), panel(), show(), redraw();
}
function leaveSize() { (drag = undefined), $('act').classList.remove('moving'), (mode = 'erase'), (s.by = {}), (other = work = undefined), made.clear(), chip(), redraw(); }
/** All of it, and the frame, in the free part of the window. */
function show() {
  const { grid: g } = doc.level, f = clear(), at = { w: wide(), h: high() }, room = Math.min((innerWidth - f.l - f.r) / ((at.w + at.h) * TILE + 60), (innerHeight - f.t - f.b) / ((at.w + at.h) * TILE / 2 + 110)) * cam.dpr;
  cam.scale = ZOOMS.filter((z) => z <= room).at(-1) ?? room;
  if (mode === 'size' && cam.scale < room * 0.62) cam.scale = room; // big enough to take hold of
  const c = project((-sideOf('W') + (g.w + sideOf('E'))) / 2 * TILE, (-sideOf('N') + (g.h + sideOf('S'))) / 2 * TILE);
  (cam.x = c.x + ((f.r - f.l) / 2) * cam.dpr / cam.scale), (cam.y = c.y - 20 + ((f.b - f.t) / 2) * cam.dpr / cam.scale), redraw();
}
const clear = () => (innerWidth <= 720 ? { l: 8, r: 8, t: 70, b: innerHeight * 0.4 + 70 } : { l: $('rail').offsetWidth + 24, r: ($('side').offsetWidth || $('try').offsetWidth || 320) + 24, t: 76, b: 76 });
/** Only what differs changes, so an edge or a slide that was made by hand is kept. `fresh`: shared out anew from the light square. */
function setSize(w: number, h: number, fresh = false, typed = false) {
  const { grid: g } = doc.level;
  const by = (from: number, a: Side, b: Side, to: number, share: number) => {
    const now = from + sideOf(a) + sideOf(b), want = Math.max(LEAST, Math.min(MOST, Math.round(to) || now)), was = fresh ? [0, 0] : [sideOf(a), sideOf(b)], more = want - (fresh ? from : now), first = Math.trunc(more * share), most = from - LEAST;
    let [p, q] = [was[0] + first, was[1] + more - first];
    if (-p > most) (q += p + most), (p = -most); if (-q > most) (p += q + most), (q = -most);
    return [p, q];
  };
  const [W, E] = by(g.w, 'W', 'E', w, s.ax), [N, S] = by(g.h, 'N', 'S', h, s.ay);
  (s.by = { W, E, N, S }), typed ? live() : panel(), show();
}

// ---------- the pointer ----------
type Drag =
  | { kind: 'pan'; last: Vec }
  | { kind: 'patch'; from: Vec; last: Vec; far: boolean }
  | { kind: 'rub'; hit: boolean }
  | { kind: 'draw'; free: boolean; from: Vec; had: number }
  | { kind: 'box'; zone: Zone; a: Vec; moved: boolean }
  | { kind: 'corner'; zone: Zone; n: number; moved: boolean; fresh?: boolean }
  | { kind: 'shift'; zone: Zone; last: Vec; moved: boolean }
  | { kind: 'frame'; fit: boolean; sides: readonly Side[] | 'all'; from: Vec; was: By; px: Vec };
let drag: Drag | undefined, mouse: Vec | undefined, hover: Vec | undefined, overUi = false, space = false;
/** The place on the land under the pointer, in px of the world. Also a little outside the level. */
function placeAt(p: Vec): Vec {
  const h = cam.pick(doc.level.grid, p);
  if (h) return { x: (h.x + 0.5) * TILE + h.off.x, y: (h.y + 0.5) * TILE + h.off.y };
  const q = cam.toLevel(p);
  return unproject(q.x, q.y);
}
const onLand = (p: Vec) => project(p.x, p.y, surfaceZ(doc.level.grid, p.x, p.y));
const close = (p: Vec, at: Vec, px: number) => { const c = cam.toLevel(at), q = onLand(p), k = cam.scale / cam.dpr; return Math.hypot(q.x - c.x, q.y - c.y) * k <= px; };
const zoneOn = () => e.zones[e.on];
/** Where an area is held to move it, when it is big enough to have room for that. */
function holdOf(z: Zone): Vec | undefined {
  if (z.things || (e.how !== 'box' && e.how !== 'shape')) return;
  const q = z.at.map((p) => toCss(onLand(p))), xs = q.map((p) => p.x), ys = q.map((p) => p.y);
  if (Math.max(...xs) - Math.min(...xs) < 90 || Math.max(...ys) - Math.min(...ys) < 50) return;
  return { x: z.at.reduce((n, p) => n + p.x, 0) / z.at.length, y: z.at.reduce((n, p) => n + p.y, 0) / z.at.length };
}
const middles = (z: Zone) => (z.how === 'shape' ? z.at.map((a, i) => { const b = z.at[(i + 1) % z.at.length]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }) : []);
const inZone = (z: Zone, p: Vec) => !z.things && reachOf({ size: 1, shape: 'drawn', drawn: { at: z.at, closed: true, of: doc.level } }, p).has(p);
const opOf = (ev: PointerEvent): 'add' | 'take' => (ev.altKey ? 'take' : ev.shiftKey ? 'add' : e.op);

function rub(p: Vec) {
  const l = doc.level, r = reachOf({ size: e.size, shape: e.round ? 'round' : 'square' }, p), one = !e.size ? meant(mouse!) : undefined;
  const stays = (t: Thing) => !erasable(t) || (GOALS.has(kindOf(t)) && e.keep.has(kindOf(t))), ground: Cell[] = [], built: Cell[] = [], safe = new Set(l.things.filter(stays).map((t) => t.y * 1024 + t.x));
  let things = e.size ? l.things.filter((t) => (e.ground ? !stays(t) : !e.keep.has(kindOf(t)) && erasable(t) && dice(t) < e.part) && r.has(spotOf(t))) : one ? [one] : [];
  if (e.size || e.ground) for (let y = Math.floor(r.top / TILE); y <= r.bottom / TILE; y++) for (let x = Math.floor(r.left / TILE); x <= r.right / TILE; x++) {
    const t = tileAt(l.grid, x, y);
    if (!t || !r.has({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE })) continue;
    if (e.ground) { if (!isHole(t) && !safe.has(y * 1024 + x)) ground.push({ x, y }); } else if (t.ramp ? !e.keep.has('stairs') : t.ground === 'bridge' && !e.keep.has('bridge')) built.push({ x, y });
  }
  if (e.ground) { const gone = new Set(ground.map((c) => c.y * 1024 + c.x)), had = new Set(things); things = [...things, ...l.things.filter((t) => !stays(t) && !had.has(t) && footprint(t).some(([x, y]) => gone.has(y * 1024 + x)))]; }
  return { things, ground, built };
}
function rubNow() {
  if (!hover) return;
  const v = rub(hover);
  if (v.things.length + v.ground.length + v.built.length) takeOut(doc.level, v), doc.touch(landAt([...v.things, ...v.ground, ...v.built])), redraw();
}
const cross = (a: Vec, b: Vec): Vec[] => { const f = (n: number) => Math.round(n / TILE) * TILE; return [{ x: f(a.x), y: f(a.y) }, { x: f(b.x), y: f(a.y) }, { x: f(b.x), y: f(b.y) }, { x: f(a.x), y: f(b.y) }]; };

function press(ev: PointerEvent) {
  view.setPointerCapture(ev.pointerId), view.focus({ preventScroll: true });
  if (trying) (trying = false), tryCard();
  track(ev);
  const at = mouse!, p = hover!;
  if (space || ev.button || mode === 'select') return void (drag = { kind: 'pan', last: at });
  if (mode === 'size') {
    const g = gripHere(at);
    drag = g ? { kind: 'frame', sides: g, from: unproject(cam.toLevel(at).x, cam.toLevel(at).y), was: { ...s.by }, px: at, fit: fits() } : { kind: 'pan', last: at };
    return redraw();
  }
  if (e.how === 'brush') { doc.begin(), (drag = { kind: 'rub', hit: false }); return rubNow(); }
  if (e.how === 'patch') {
    pointedPatch(true);
    return void (drag = { kind: 'patch', from: at, last: at, far: false });
  }
  // A corner or the dot between two of them, of any area, comes first.
  if (!e.draft) for (const [n, z] of e.zones.entries()) {
    const c = z.at.findIndex((q) => close(q, at, 11));
    if (c >= 0) return remember(), void ((e.on = n), (drag = { kind: 'corner', zone: z, n: c, moved: false }));
    const m = middles(z).findIndex((q) => close(q, at, 9));
    if (m >= 0) { remember(), z.at.splice(m + 1, 0, { ...p }), (e.on = n), (drag = { kind: 'corner', zone: z, n: m + 1, moved: false, fresh: true }); return changed(); }
    const h = holdOf(z);
    if (h && close(h, at, 15)) return remember(), void ((e.on = n), (drag = { kind: 'shift', zone: z, last: p, moved: false }), redraw());
  }
  const op = opOf(ev);
  if (e.how === 'box') { const zone: Zone = { op, how: 'box', at: cross(p, p) }; remember(), e.zones.push(zone), (e.on = e.zones.length - 1), (drag = { kind: 'box', zone, a: p, moved: false }); return changed(); }
  const d = e.draft;
  if (d && d.at.length > 2 && (home || close(d.at.at(-1)!, at, 5))) return shut();
  const had = d?.at.length ?? 0;
  if (!d) e.draft = { at: [p], op }; else d.at.push(p);
  (drag = { kind: 'draw', free: false, from: at, had }), changed(), bar(), hint(), counts(), undoable();
}
/** Closes the shape that is being drawn. */
function shut() {
  const d = e.draft;
  if (!d || d.at.length < 3) return;
  (e.draft = undefined), (home = false);
  if (sizeOf(d.at) >= TILE * TILE / 2) remember(), e.zones.push({ op: d.op, how: 'shape', at: d.at }), (e.on = e.zones.length - 1), tried('shape');
  drag = undefined, changed(), panel();
}
/** The pointer is so near the start of the shape that the line jumps to it, and it closes from here. */
let home = false;
/** It pulls from 26 pixels, and holds a little longer so it doesn't flicker. A small shape pulls less, so there is room for its corners. */
function nearHome(at: Vec) {
  const d = mode === 'erase' ? e.draft : undefined;
  if (!d || d.at.length < 3) return false;
  const c = (q: Vec) => toCss(onLand(q)), a = c(d.at[0]), far = Math.max(...d.at.map((q) => { const b = c(q); return Math.hypot(b.x - a.x, b.y - a.y); }));
  return Math.hypot(at.x - a.x, at.y - a.y) <= Math.min(home ? 34 : 26, far * 0.4);
}
function track(ev: { clientX: number; clientY: number }) { (mouse = { x: ev.clientX, y: ev.clientY }), (home = nearHome(mouse)), (hover = home ? { ...e.draft!.at[0] } : placeAt(mouse)); }
function move(ev: PointerEvent) {
  const was = hover;
  track(ev), (overUi = false);
  const at = mouse!, p = hover!;
  if (drag?.kind === 'pan') cam.pan(at.x - drag.last.x, at.y - drag.last.y), (drag.last = at), place();
  if (drag?.kind === 'patch') { if (!drag.far && Math.hypot(at.x - drag.from.x, at.y - drag.from.y) > 6) drag.far = true; if (drag.far) cam.pan(at.x - drag.last.x, at.y - drag.last.y), place(); drag.last = at; }
  if (drag?.kind === 'rub') {
    const far = was ? Math.hypot(p.x - was.x, p.y - was.y) : 0, step = Math.max(TILE / 2, (e.size * TILE) / 4), n = Math.max(1, Math.ceil(far / step)), end = p;
    for (let i = 1; i <= n; i++) (hover = { x: was!.x + ((end.x - was!.x) * i) / n, y: was!.y + ((end.y - was!.y) * i) / n }), rubNow();
    hover = end;
  }
  if (drag?.kind === 'draw' && e.draft) {
    if (!drag.free && Math.hypot(at.x - drag.from.x, at.y - drag.from.y) > 10) drag.free = true;
    if (drag.free && !home && Math.hypot(p.x - e.draft!.at.at(-1)!.x, p.y - e.draft!.at.at(-1)!.y) > 3) e.draft!.at.push(p);
    version++;
  }
  if (drag?.kind === 'box') (drag.zone.at = cross(drag.a, p)), (drag.moved = true), version++;
  if (drag?.kind === 'corner') {
    const { zone: z, n } = drag;
    drag.moved = true;
    if (z.how === 'box') { const o = z.at[(n + 2) % 4], [, , q] = cross(o, p), a = { x: o.x, y: q.y }, b = { x: q.x, y: o.y }, at = z.at.slice(); (at[n] = q), (at[(n + 1) % 4] = n % 2 ? b : a), (at[(n + 3) % 4] = n % 2 ? a : b), (z.at = at); }
    else z.at[n] = p;
    version++;
  }
  if (drag?.kind === 'shift') { const k = drag.zone.how === 'box' ? TILE : 0, d = { x: p.x - drag.last.x, y: p.y - drag.last.y }, f = (n: number) => (k ? Math.round(n / k) * k : n), m = { x: f(d.x), y: f(d.y) }; if (m.x || m.y) (drag.moved = true), (drag.zone.at = drag.zone.at.map((q) => ({ x: q.x + m.x, y: q.y + m.y }))), (drag.last = { x: drag.last.x + m.x, y: drag.last.y + m.y }), version++; }
  if (drag?.kind === 'frame') pull(ev);
  $('act').classList.toggle('moving', !!drag && drag.kind !== 'pan' && drag.kind !== 'patch');
  if (drag && drag.kind !== 'pan' && drag.kind !== 'patch' && mode === 'erase') bar(), counts();
  else if (e.draft) counts();
  chip(), cursor(), redraw();
}
function lift() {
  const d = drag;
  drag = undefined;
  if (d?.kind === 'patch' && !d.far && pointed) { const n = markedAt(pointed.set); if (n >= 0) remember(), e.zones.splice(n, 1); else remember(), e.zones.push({ op: 'add', how: 'patch', at: [], things: pointed.set }); (e.on = e.zones.length - 1), version++, panel(); }
  if (d?.kind === 'rub') doc.commit(), panel();
  if (d?.kind === 'draw' && e.draft && d.free) {
    const z = e.draft, all = z.at.splice(d.had);
    z.at.push(...fewer(all, (6 * cam.dpr) / cam.scale));
    // What was drawn inside the pull of the start would leave a little hook there.
    while (z.at.length > Math.max(3, d.had) && close(z.at[0], toCss(onLand(z.at.at(-1)!)), 26)) z.at.pop();
    if (z.at.length > 2 && (!d.had || home)) shut();
  }
  if (d?.kind === 'box' || d?.kind === 'corner' || d?.kind === 'shift') {
    // A click that moved nothing, or an area with nothing left in it, is as if it never was.
    if (!d.moved || !sizeOf(d.zone.at)) (e.zones = marksPast.pop()!), (e.on = e.zones.length - 1);
    if (!e.zones.length) e.op = 'add';
    panel();
  }
  if (d?.kind === 'frame') { if (d.sides === 'all') tried('move'); else if (SIDES.some((x) => sideOf(x) > (d.was[x] ?? 0))) tried('edge'); panel(); if ((d.fit && !fits()) || !(d.sides === 'all' ? seen(middle()) : gripsOf(doc.level.grid, s.by, seen).some((g) => `${g.sides}` === `${d.sides}` && seen(g.at)))) show(); }
  $('act').classList.remove('moving'), changed(), hint(), chip(), cursor();
}

// ---------- the frame ----------
const seen = (p: Vec) => { const f = clear(), q = toCss(p); return q.x > f.l && q.x < innerWidth - f.r && q.y > f.t && q.y < innerHeight - f.b; };
const toCss = (p: Vec) => { const o = cam.origin; return { x: (o.x + p.x * cam.scale) / cam.dpr, y: (o.y + p.y * cam.scale) / cam.dpr }; };
/** All of the frame is in the free part of the window. */
const fits = () => gripsOf(doc.level.grid, s.by, seen).every((g) => g.sides.length < 2 || seen(g.at));
const middle = () => { const { grid: g } = doc.level; return project(((-sideOf('W') + g.w + sideOf('E')) / 2) * TILE, ((-sideOf('N') + g.h + sideOf('S')) / 2) * TILE); };
function gripHere(at: Vec): readonly Side[] | 'all' | undefined {
  const far = (p: Vec) => { const q = toCss(p); return Math.hypot(q.x - at.x, q.y - at.y); };
  if (far(middle()) < 26) return 'all';
  const g = gripsOf(doc.level.grid, s.by, seen).map((x) => ({ ...x, far: far(x.at) })).sort((a, b) => a.far - b.far)[0];
  if (g.far < 20) return g.sides;
  // Anywhere along an edge.
  const c = unproject(cam.toLevel(at).x, cam.toLevel(at).y), { grid: q } = doc.level, x0 = -sideOf('W') * TILE, y0 = -sideOf('N') * TILE, x1 = (q.w + sideOf('E')) * TILE, y1 = (q.h + sideOf('S')) * TILE, near = (9 * cam.dpr) / cam.scale;
  const inX = c.x > x0 && c.x < x1, inY = c.y > y0 && c.y < y1;
  if (inY && Math.abs(c.x - x0) < near) return ['W']; if (inY && Math.abs(c.x - x1) < near) return ['E']; if (inX && Math.abs(c.y - y0) < near) return ['N']; if (inX && Math.abs(c.y - y1) < near) return ['S'];
}
const OPPOSITE: Record<Side, Side> = { W: 'E', E: 'W', N: 'S', S: 'N' };
function pull(ev: PointerEvent) {
  if (drag?.kind !== 'frame') return;
  const now = unproject(cam.toLevel(mouse!).x, cam.toLevel(mouse!).y), step = rowsAtOnce(cam.scale / cam.dpr), { grid: g } = doc.level, snap = (n: number) => Math.round(n / TILE / step) * step, dx = snap(now.x - drag.from.x), dy = snap(now.y - drag.from.y), by: By = { ...drag.was };
  if (drag.sides === 'all') { (by.W = (by.W ?? 0) - dx), (by.E = (by.E ?? 0) + dx), (by.N = (by.N ?? 0) - dy), (by.S = (by.S ?? 0) + dy); }
  else {
    const out = drag.sides.map((x) => (x === 'W' ? -dx : x === 'E' ? dx : x === 'N' ? -dy : dy)), same = ev.shiftKey && out.length > 1 ? Math.round((out[0] + out[1]) / 2 / step) * step : undefined;
    drag.sides.forEach((x, i) => {
      let n = same ?? out[i];
      // Both sides stop together.
      if (ev.altKey) { const from = x === 'W' || x === 'E' ? g.w : g.h, a = by[x] ?? 0, b = by[OPPOSITE[x]] ?? 0, long = from + a + b; n = Math.max(Math.ceil((LEAST - long) / 2), LEAST - from - Math.min(a, b), Math.min(Math.floor((MOST - long) / 2), n)); }
      by[x] = (by[x] ?? 0) + n; if (ev.altKey) by[OPPOSITE[x]] = (by[OPPOSITE[x]] ?? 0) + n;
    });
    // A round size is easier to hit.
    if (step > 1) for (const x of drag.sides) { if (by[x] === (drag.was[x] ?? 0)) continue; const across = x === 'W' || x === 'E', long = (across ? g.w + (by.W ?? 0) + (by.E ?? 0) : g.h + (by.N ?? 0) + (by.S ?? 0)), to = Math.round(long / 16) * 16; if (Math.abs(to - long) <= 1 && !ev.altKey) by[x] = by[x]! + to - long; }
  }
  for (const [a, b, n] of [['W', 'E', g.w], ['N', 'S', g.h]] as const) {
    let long = n + (by[a] ?? 0) + (by[b] ?? 0);
    const mine = drag.sides === 'all' ? b : drag.sides.includes(a) ? a : b;
    if (long < LEAST) by[mine] = by[mine]! + LEAST - long; if (long > MOST) by[mine] = by[mine]! + MOST - long;
    // Some of the old land always stays.
    if (-(by[a] ?? 0) > n - LEAST) { const more = -(by[a] ?? 0) - (n - LEAST); (by[a] = by[a]! + more), drag.sides === 'all' && (by[b] = by[b]! - more); }
    if (-(by[b] ?? 0) > n - LEAST) { const more = -(by[b] ?? 0) - (n - LEAST); (by[b] = by[b]! + more), drag.sides === 'all' && (by[a] = by[a]! - more); }
  }
  for (const x of SIDES) by[x] ||= 0;
  s.by = by, live();
}
function chip() {
  const c = $('chip'), p = mode === 'erase' && !drag ? pointedPatch() : undefined;
  if (p) {
    const n = [...p.set].filter((t) => !e.keep.has(kindOf(t))).length, name = (e.alike ? patchesNow().group.get(kindOf(p.t)) ?? '' : nameFor(kindOf(p.t), 'painterly')).toLowerCase();
    (c.hidden = false), c.classList.toggle('no', false), (c.textContent = `${n} ${n === 1 ? ({ trees: 'tree', bushes: 'bush', 'small plants': 'small plant', 'rocks and wood': 'rock or log' } as Record<string, string>)[name] ?? name : name}${markedAt(p.set) >= 0 ? ' marked. Click to let go' : ''}`);
    (c.style.left = `${Math.min(innerWidth - 260, mouse!.x + 20)}px`), (c.style.top = `${mouse!.y - 36}px`);
    return;
  }
  if (home && mouse) {
    const a = toCss(onLand(e.draft!.at[0]));
    (c.hidden = false), c.classList.toggle('no', false), (c.textContent = drag ? 'Let go to close' : 'Click to close');
    return void ((c.style.left = `${Math.min(innerWidth - 160, a.x + 20)}px`), (c.style.top = `${a.y - 36}px`));
  }
  if (drag?.kind !== 'frame' || !mouse) return void (c.hidden = true);
  const gone = lost().length;
  (c.hidden = false), (c.textContent = `${wide()} × ${high()}${gone ? ` · ${many(gone, 'thing')} go` : ''}${wide() >= MOST || high() >= MOST ? `. ${MOST} is the most` : wide() <= LEAST || high() <= LEAST ? `. ${LEAST} is the least` : ''}`), c.classList.toggle('no', gone > 0);
  (c.style.left = `${Math.min(innerWidth - 220, mouse.x + 20)}px`), (c.style.top = `${mouse.y - 36}px`);
}
function cursor() {
  let c = 'default';
  if (space || mode === 'select') c = drag ? 'grabbing' : 'grab';
  else if (mode === 'size' && mouse) { const g = drag?.kind === 'frame' ? drag.sides : gripHere(mouse); c = g === 'all' ? 'move' : !g ? 'default' : g.length > 1 ? (g.includes('N') === g.includes('W') ? 'ns-resize' : 'ew-resize') : g[0] === 'W' || g[0] === 'E' ? 'nwse-resize' : 'nesw-resize'; }
  else if (mode === 'erase' && mouse && e.how !== 'brush') { c = e.how === 'patch' || home ? 'pointer' : 'crosshair'; if (!e.draft && e.how !== 'patch') { if (e.zones.some((z) => z.at.some((q) => close(q, mouse!, 11)) || middles(z).some((q) => close(q, mouse!, 9)))) c = 'pointer'; else if (e.zones.some((z) => { const h = holdOf(z); return h && close(h, mouse!, 15); })) c = 'move'; } }
  view.style.cursor = c;
}

// ---------- what lies over the level ----------
const tinted = new WeakMap<Picture, HTMLCanvasElement>();
/** The same picture, in red. */
function red(img: Picture) {
  let c = tinted.get(img);
  if (!c) { c = document.createElement('canvas'), (c.width = img.width), (c.height = img.height); const x = c.getContext('2d')!; x.drawImage(img, 0, 0), (x.globalCompositeOperation = 'source-atop'), (x.fillStyle = '#ff4b32b8'), x.fillRect(0, 0, c.width, c.height), tinted.set(img, c); }
  return c;
}
let parts = new WeakMap<Thing, Item[]>(), partsOf = -1;
function drawRed(c: CanvasRenderingContext2D, things: Iterable<Thing>, origin: Vec, alpha = 0.92) {
  if (partsOf !== doc.version) (parts = new WeakMap()), (partsOf = doc.version);
  const all: Item[] = [], k = cam.scale, { width: w, height: h } = c.canvas, x0 = -origin.x / k - 200, y0 = -origin.y / k - 200, x1 = (w - origin.x) / k + 200, y1 = (h - origin.y) / k + 200;
  for (const t of things) { let i = parts.get(t); if (!i) parts.set(t, (i = thingItems(doc.level, art, t).filter((x) => !x.mark).map((x) => ({ ...x, cut: { ...x.cut, img: red(x.cut.img) }, frame: undefined })))); for (const x of i) if (x.x > x0 && x.x < x1 && x.y > y0 && x.y < y1) (x.alpha = alpha), all.push(x); }
  drawItems(c, all.sort((a, b) => a.depth - b.depth), origin, k, 0, () => 1);
}
/** What is red is drawn once and laid over the level, until it is something else that is red. */
interface Sheet { cv: HTMLCanvasElement; c: CanvasRenderingContext2D; key: string; scale: number; at: Vec; cost: number; when: number }
const sheets: Record<string, Sheet> = {};
function kept(name: string, key: string, origin: Vec, paint: (c: CanvasRenderingContext2D, origin: Vec) => void) {
  const room = Math.round(128 * cam.dpr), w = cam.w + 2 * room, h = cam.h + 2 * room;
  let p = sheets[name];
  if (!p) { const cv = document.createElement('canvas'); p = sheets[name] = { cv, c: cv.getContext('2d')!, key: '', scale: 0, at: origin, cost: 0, when: 0 }; }
  const same = p.scale === cam.scale && p.cv.width === w && p.cv.height === h && Math.abs(origin.x - p.at.x) <= room && Math.abs(origin.y - p.at.y) <= room, now = performance.now();
  // While something is held it follows as often as it can without holding the hand up.
  if (same && p.key !== key && p.key && drag && now - p.when < Math.min(150, p.cost * 2)) dirty = true;
  else if (!same || p.key !== key) {
    if (p.cv.width !== w || p.cv.height !== h) (p.cv.width = w), (p.cv.height = h); else p.c.clearRect(0, 0, w, h);
    paint(p.c, { x: origin.x + room, y: origin.y + room }), Object.assign(p, { key, scale: cam.scale, at: origin, when: performance.now(), cost: performance.now() - now });
  }
  ctx.drawImage(p.cv, Math.round(origin.x - p.at.x) - room, Math.round(origin.y - p.at.y) - room);
}
const trace = (origin: Vec, at: readonly Vec[], shut = true) => { const p = new Path2D(); for (const q of at) { const c = onLand(q); p.lineTo(origin.x + c.x * cam.scale, origin.y + c.y * cam.scale); } if (shut) p.closePath(); return p; };
function line(p: Path2D, colour: string, width: number, dash: number[] = []) { (ctx.lineJoin = ctx.lineCap = 'round'); for (const [c, w] of [['#241520', width + 2], [colour, width]] as const) ctx.setLineDash(dash.map((d) => d * cam.dpr)), (ctx.strokeStyle = c), (ctx.lineWidth = w * cam.dpr), ctx.stroke(p); ctx.setLineDash([]), (ctx.lineJoin = 'miter'), (ctx.lineCap = 'butt'); }
function dot(origin: Vec, q: Vec, r: number, fill: string) { const c = onLand(q), p = new Path2D(); p.arc(origin.x + c.x * cam.scale, origin.y + c.y * cam.scale, r * cam.dpr, 0, 7), (ctx.fillStyle = '#241520'), ctx.fill((() => { const o = new Path2D(); o.arc(origin.x + c.x * cam.scale, origin.y + c.y * cam.scale, (r + 1.5) * cam.dpr, 0, 7); return o; })()), (ctx.fillStyle = fill), ctx.fill(p); }
function tiles(c: CanvasRenderingContext2D, origin: Vec, cells: readonly Cell[], edge = '#ff8d78', fill = '#d2452f70') { if (!cells.length) return; const { grid: g } = doc.level, all = new Set(cells.map((c) => c.y * g.w + c.x)); drawArea(c, g, cells, all, all, { left: -origin.x, top: -origin.y, scale: cam.scale, dpr: cam.dpr }, c.canvas.width, c.canvas.height, edge, fill, 1.5); }
function sign(origin: Vec, x: number, y: number, text: string, faint = false) {
  const p = project((x + 0.5) * TILE, (y + 0.5) * TILE, (tileAt(doc.level.grid, x, y)?.h ?? 0) * STEP + 26);
  (ctx.font = `600 ${13 * cam.dpr}px 'Figtree Variable',system-ui`), (ctx.textAlign = 'center'), (ctx.globalAlpha = faint ? 0.6 : 1), (ctx.lineWidth = 3 * cam.dpr), (ctx.strokeStyle = '#241520'), (ctx.fillStyle = '#ffd75e');
  ctx.strokeText(text, origin.x + p.x * cam.scale, origin.y + p.y * cam.scale), ctx.fillText(text, origin.x + p.x * cam.scale, origin.y + p.y * cam.scale), (ctx.globalAlpha = 1);
}

/** The handle that moves something as a whole. */
function cross4(x: number, y: number, r: number, lit: boolean) {
  const d = (cam.dpr * r) / 20;
  ctx.beginPath(), ctx.arc(x, y, 20 * d, 0, 7), (ctx.fillStyle = lit ? '#ffd75e' : '#272829e6'), ctx.fill(), (ctx.strokeStyle = lit ? '#241520' : '#fff'), (ctx.lineWidth = 2 * d), (ctx.lineCap = 'round'), ctx.beginPath();
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = (u: number, v: number) => [x + (a * u - b * v) * d, y + (b * u + a * v) * d] as const; ctx.moveTo(x, y), ctx.lineTo(...t(11, 0)), ctx.moveTo(...t(7.5, 3.5)), ctx.lineTo(...t(11, 0)), ctx.lineTo(...t(7.5, -3.5)); }
  ctx.stroke(), (ctx.lineCap = 'butt');
}
function overlayErase(origin: Vec) {
  if (peek) return;
  const { how: h } = e;
  if (h === 'brush') {
    if (!hover || overUi || !mouse) return;
    if (!drag) { const v = rub(hover); tiles(ctx, origin, [...v.ground, ...v.built]), drawRed(ctx, v.things, origin); }
    if (e.size) line(trace(origin, edgeOf({ size: e.size, shape: e.round ? 'round' : 'square', what: 'things', only: new Set() }, hover)), '#fff', 2);
  } else {
    const zones = zonesNow();
    if (zones.length) { const d = doomed(); kept('area', d.key, origin, (c, o) => { tiles(c, o, [...d.ground, ...d.built]), drawRed(c, d.things, o); }); }
    const p = pointedPatch();
    if (p && markedAt(p.set) < 0) kept('patch', `${p.key}.${[...e.keep]}.${numberOf(p.set)}`, origin, (c, o) => drawRed(c, [...p.set].filter((t) => !e.keep.has(kindOf(t))), o, 0.6));
  }
  for (const [n, z] of e.zones.entries()) {
    if (z.things) continue;
    line(trace(origin, sidesOf(z.at, true)), '#fff', n === e.on ? 2 : 1.5, z.op === 'take' ? [6, 6] : []);
    if (h !== 'box' && h !== 'shape') continue;
    const held = holdOf(z);
    if (held && !drag) { const c = onLand(held); cross4(origin.x + c.x * cam.scale, origin.y + c.y * cam.scale, 14, !!mouse && close(held, mouse, 15)); }
    if (Math.max(...z.at.map((q) => onLand(q).x)) * cam.scale - Math.min(...z.at.map((q) => onLand(q).x)) * cam.scale > 60 * cam.dpr) for (const q of middles(z)) dot(origin, q, 3, '#b9b7c4');
    for (const q of z.at) dot(origin, q, mouse && !drag && close(q, mouse, 11) ? 7 : 5, mouse && close(q, mouse, 11) ? '#ffd75e' : '#fff');
  }
  if (e.draft) {
    const { at } = e.draft, free = drag?.kind === 'draw' && drag.free, ends = hover && (!free || home) ? [...at, hover] : at;
    line(trace(origin, sidesOf(ends, false), false), '#fff', 2, e.draft.op === 'take' ? [6, 6] : []);
    if (ends.length > 2 && !home) { ctx.globalAlpha = 0.5; line(trace(origin, sidesOf([ends.at(-1)!, at[0]], false), false), '#fff', 1, [3, 6]); ctx.globalAlpha = 1; }
    if (!free) at.forEach((q, i) => i && dot(origin, q, 4, '#fff'));
    if (home) dot(origin, at[0], 14, '#ffd75e66');
    dot(origin, at[0], home ? 9 : at.length > 2 ? 7 : 5, '#ffd75e');
  }
}
function overlaySize(origin: Vec) {
  const { grid: g } = doc.level, k = cam.scale, path = (by: By) => { const p = new Path2D(); for (const c of rimOf(g, by)) p.lineTo(origin.x + c.x * k, origin.y + c.y * k); p.closePath(); return p; }, was = path({}), now = path(s.by), both = new Path2D(was);
  both.addPath(now);
  if (cutting()) kept('area', `cut${frameKey()}`, origin, (c, o) => drawRed(c, lost(), o, 0.75));
  const dragging = drag?.kind === 'frame' || !!work;
  for (const [inside, colour] of [[now, dragging ? '#86c95f66' : ''], [was, '#d2452f73']] as const) if (colour) ctx.save(), ctx.clip(inside), (ctx.fillStyle = colour), ctx.fill(both, 'evenodd'), ctx.restore();
  if (SIDES.some((x) => sideOf(x))) (ctx.globalAlpha = 0.7), line(was, '#b9b7c4', 1, [4, 6]), (ctx.globalAlpha = 1);
  line(now, '#fff', 2.5);
  const hot = drag?.kind === 'frame' ? drag.sides : mouse && !overUi ? gripHere(mouse) : undefined;
  for (const { sides, at } of gripsOf(g, s.by, seen)) {
    const lit = !!hot && hot !== 'all' && hot.join() === sides.join(), x = origin.x + at.x * k, y = origin.y + at.y * k, p = new Path2D(), r = 16 * cam.dpr, slope = sides[0] === 'W' || sides[0] === 'E' ? -0.5 : 0.5;
    if (sides.length > 1) p.moveTo(x, y), p.lineTo(x + 0.01, y); else p.moveTo(x - r, y - r * slope), p.lineTo(x + r, y + r * slope);
    line(p, lit ? '#ffd75e' : '#fff', (sides.length > 1 ? 15 : 8) + (lit ? 3 : 0));
  }
  // The handle in the middle slides the whole frame.
  const m = middle();
  cross4(origin.x + m.x * k, origin.y + m.y * k, 20, hot === 'all');
}

// ---------- drawing ----------
let behind: unknown[] = [];
const still = matchMedia('(prefers-reduced-motion: reduce)');
let slow = 100; // ms between two steps of the leaves and the water. More where there is no graphics card
function render(now: number) {
  const o = otherNow(), l = o?.level ?? doc.level, base = cam.origin, at = o ? project(o.at.x * TILE, o.at.y * TILE) : { x: 0, y: 0 }, origin = { x: base.x - Math.round(at.x * cam.scale), y: base.y - Math.round(at.y * cam.scale) };
  const part = viewOf(view, l.grid, origin, cam.scale), grow = cam.scale < 1 ? 0 : 60, around = { x: part.x - grow, y: part.y - grow, w: part.w + 2 * grow, h: part.h + 2 * grow };
  const key = o?.key ?? `${doc.version}`, same = [l, key, cam.scale, cam.w, cam.h, still.matches || drag ? 0 : Math.floor(now / slow)];
  ctx.clearRect(0, 0, cam.w, cam.h);
  if (same.every((v, i) => v === behind[i]) && screen.holds(part)) screen.place(cam.dpr, origin, cam.scale);
  else {
    const t = performance.now(), sc = o?.scene ?? scene();
    behind = same;
    screen.draw(view, cam.dpr, l, sc.items(around), key, origin, cam.scale, { lit: true, seconds: still.matches ? 0 : now / 1000, marks: false, squash: () => 1, still: () => false, sky: sky.now }, sc.places, around);
    if (performance.now() - t > 60) slow = 1500;
  }
  if (mode === 'size') overlaySize(base); else if (mode === 'erase') overlayErase(base);
  const go = mode === 'size' ? moves() : [];
  for (const t of doc.level.things) if (t.kind === 'start' || t.kind === 'exit') { const name = t.kind === 'start' ? 'Start' : 'Exit', m = go.find((x) => x.t === t); if (!m) { sign(base, t.x, t.y, name); continue; } sign(base, t.x, t.y, name, true), sign(base, m.to.x, m.to.y, `${name} comes here`); const a = project((t.x + 0.5) * TILE, (t.y + 0.5) * TILE), b = project((m.to.x + 0.5) * TILE, (m.to.y + 0.5) * TILE), p = new Path2D(); p.moveTo(base.x + a.x * cam.scale, base.y + a.y * cam.scale), p.lineTo(base.x + b.x * cam.scale, base.y + b.y * cam.scale), line(p, '#ffd75e', 2, [2, 7]); }
  if (drag?.kind !== 'rub' && map.show(doc.level, doc.version, () => picture(doc.level, art), () => (colours ??= coloursOf(art)), now)) dirty = true;
}
let colours: Colours | undefined;
const map = new Overview($('mini') as HTMLCanvasElement, art, cam, (to) => { (cam.x = to.x), (cam.y = to.y), place(), redraw(); });

// ---------- the panel ----------
const seg = (act: string, now: unknown, all: [string, string][]) => `<div class="seg" role="group">${all.map(([v, name]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${String(now) === v}">${name}</button>`).join('')}</div>`;
const range = (id: string, value: number, max: number, out: string, min = 0, label = '') => `<div class="slide"><input type="range" id="${id}" min="${min}" max="${max}" value="${value}" step="${id === 'part' ? 5 : 1}" aria-label="${label}"><output id="${id}-out" style="width:56px">${out}</output></div>`;
const partText = () => (e.part === 100 ? 'All' : `${e.part} %`), looseText = () => (e.loose > 8 ? 'All' : many(e.loose, 'tile'));
/** How many there are of each kind here, and how many of them go. */
function countOf() { return e.how !== 'brush' && (e.zones.length || (e.draft?.at.length ?? 0) > 1) ? doomed() : { count: new Map(kindsIn(doc.level).flatMap((g) => g.kinds.map((k) => [k.kind, k.count] as const))), going: undefined }; }
const counted = (n: ReturnType<typeof countOf>, kinds: readonly { kind: Placeable }[]) => { const all = kinds.reduce((a, k) => a + (n.count.get(k.kind) ?? 0), 0), go = n.going ? kinds.reduce((a, k) => a + (n.going!.get(k.kind) ?? 0), 0) : all; return go === all ? `${all}` : `${go} of ${all}`; };
function goes() {
  const n = countOf(), rows = kindsIn(doc.level), all = (ks: readonly { kind: Placeable }[]) => e.ground && ks.every((k) => !GOALS.has(k.kind)), off = (ks: readonly { kind: Placeable }[]) => (all(ks) ? ' disabled' : '');
  const state = (ks: readonly { kind: Placeable }[]) => { const k = ks.filter((x) => e.keep.has(x.kind)).length; return all(ks) || !k ? 'true' : k === ks.length ? 'false' : 'mixed'; };
  return rows.map((r) => `<div class="g"><button class="t" role="checkbox" aria-checked="${state(r.kinds)}" data-act="group" data-v="${esc(r.name)}"${off(r.kinds)}><i>${svg(state(r.kinds) === 'mixed' ? I.minus : I.ok)}</i><span>${esc(r.name)}</span><output data-n="${esc(r.name)}">${counted(n, r.kinds)}</output></button><button class="f" data-act="open" data-v="${esc(r.name)}" aria-expanded="${e.open.has(r.name)}" title="Show each kind" aria-label="Kinds of ${esc(r.name.toLowerCase())}">${svg(I.down)}</button></div>${e.open.has(r.name) ? r.kinds.map((k) => `<div class="g kid"><button class="t" role="checkbox" aria-checked="${state([k])}" data-act="kind" data-v="${k.kind}"${off([k])}><i>${svg(I.ok)}</i><span>${esc(nameFor(k.kind, 'painterly'))}</span><output data-n="${k.kind}">${counted(n, [k])}</output></button><span class="none"></span></div>`).join('') : ''}`).join('')
    + `<hr><div class="g"><button class="t" role="checkbox" aria-checked="${e.ground}" data-act="ground"><i>${svg(I.ok)}</i><span>The ground too</span></button><span class="none"></span></div>`;
}
/** Only the numbers, while something is dragged. */
function counts() {
  const n = countOf(), set = (id: string, v: string) => { const o = document.querySelector(`[data-n="${id}"]`); if (o && o.textContent !== v) o.textContent = v; };
  for (const g of kindsIn(doc.level)) { set(g.name, counted(n, g.kinds)); for (const k of g.kinds) set(k.kind, counted(n, [k])); }
}
const LANDS: [Land, string, string][] = [['on', 'Carry on', I.on], ['forest', 'Forest', I.forest], ['meadow', 'Meadow', I.meadow], ['water', 'Water', I.water], ['bare', 'Bare grass', I.bare]];
const slid = () => wide() === doc.level.grid.w && high() === doc.level.grid.h && SIDES.some((x) => sideOf(x));
const where = () => { const p = project(sideOf('E'), sideOf('S')); return [Math.abs(p.y) > 1 ? (p.y < 0 ? 'up' : 'down') : '', Math.abs(p.x) > 1 ? (p.x < 0 ? 'left' : 'right') : ''].filter(Boolean).join(' and ') || 'over'; };
const making = () => (stuck() ? 'No dry ground here' : slid() ? 'Move it there' : SIDES.some((x) => sideOf(x)) ? `Make it ${wide()} × ${high()}` : 'Done');
function summary() {
  const { grid: g } = doc.level, same = !SIDES.some((x) => sideOf(x)), gone = lost(), go = moves(), more = Math.max(0, wide() * high() - (g.w - Math.max(0, -sideOf('W')) - Math.max(0, -sideOf('E'))) * (g.h - Math.max(0, -sideOf('N')) - Math.max(0, -sideOf('S')))), walk = Math.round((Math.max(wide(), high()) * TILE) / 62);
  const names = groupOf(), by = new Map<string, number>(); for (const t of gone) { const k = names.get(kindOf(t)) ?? 'Other'; by.set(k, (by.get(k) ?? 0) + 1); }
  const all = [...by].sort((a, b) => b[1] - a[1]), rest = all.slice(3).reduce((n, [, k]) => n + k, 0), top = all.slice(0, 3).map(([k, n]) => `${n} ${k.toLowerCase()}`).join(', ') + (rest ? ` and ${rest} more` : ''), no = stuck();
  return `<div class="sum" id="sum"><b>${same ? `${g.w} × ${g.h} tiles` : slid() ? `Stays ${g.w} × ${g.h}, further ${where()}` : `${g.w} × ${g.h} becomes ${wide()} × ${high()}`}</b><span>About ${walk} seconds to walk along ${wide() === high() ? 'a side' : 'the longest side'}</span>${more ? `<span class="new">${many(more, 'new tile')}</span>` : ''}${gone.length ? `<span class="cut">${many(gone.length, 'thing')} go: ${top}</span>` : ''}${no ? `<span class="cut">The ${no.kind} has no dry ground to stand on in here. Move the frame or make it bigger</span>` : ''}${go.length ? `<span>${`The ${go.map((m) => m.t.kind).join(' and the ')}`} ${go.length > 1 ? 'come' : 'comes'} along to the nearest free place</span>` : ''}</div>`;
}
function live() { // while an edge is held
  const w = $('w') as HTMLInputElement | null, h = $('h') as HTMLInputElement | null, sum = $('sum'), go = document.getElementById('make');
  if (w) w.value = `${wide()}`; if (h) h.value = `${high()}`; if (sum) sum.outerHTML = summary(); if (go) (go.textContent = making()), ((go as HTMLButtonElement).disabled = !!stuck());
  for (const b of document.querySelectorAll<HTMLElement>('[data-act="ready"]')) b.setAttribute('aria-pressed', `${wide() === high() && +b.dataset.v! === wide()}`);
}
let shownMode = '';
function panel() {
  // What has the keyboard keeps it, though it is written anew.
  const held = document.activeElement as HTMLElement | null, name = held?.closest('#side,#act,#rail') ? (held.id ? `#${held.id}` : held.dataset.act ? `[data-act="${held.dataset.act}"]${held.dataset.v ? `[data-v="${held.dataset.v}"]` : ''}` : held.dataset.tool ? `[data-tool="${held.dataset.tool}"]` : '') : '';
  written();
  if (name && !held!.isConnected) document.querySelector<HTMLElement>(name)?.focus({ preventScroll: true });
}
function written() {
  const { grid: g } = doc.level, side = $('side'), top = side.scrollTop;
  $('rail').innerHTML = TOOLS.map((t) => `<button data-tool="${t.id}" aria-pressed="${mode === t.id || (mode === 'size' && t.id === 'select' && false)}"${t.id === 'erase' || t.id === 'select' ? '' : ' disabled title="Not part of this mockup"'}>${svg(t.icon)}${t.name}</button>${t.group ? '<hr>' : ''}`).join('').replace(/<hr>$/, '');
  $('sizebtn').innerHTML = `${svg(I.size)}<span class="lab">Level size</span>`, $('sizebtn').setAttribute('aria-pressed', `${mode === 'size'}`);
  $('mapsize').innerHTML = `<b>${g.w} × ${g.h}</b><span>Change size</span>`;
  undoable();
  side.hidden = mode === 'select';
  if (mode === 'size') side.innerHTML = `<div class="head"><h2>Level size</h2></div>
    <section><div class="wh"><label>${svg(I.dr)}<input id="w" inputmode="numeric" value="${wide()}" aria-label="Tiles down to the right"></label><span>×</span><label>${svg(I.dl)}<input id="h" inputmode="numeric" value="${high()}" aria-label="Tiles down to the left"></label></div>${seg('ready', wide() === high() ? wide() : '', [['32', 'Small'], ['64', 'Medium'], ['96', 'Large'], ['128', 'Huge']])}${summary()}</section>
    <section><h3>Where it grows</h3><div class="stay"><div class="dia">${[0, 0.5, 1].flatMap((y) => [0, 0.5, 1].map((x) => `<button data-act="stay" data-v="${x},${y}" aria-pressed="${s.ax === x && s.ay === y}" aria-label="Today's land ${x === 0.5 && y === 0.5 ? 'in the middle' : 'at this side'}"></button>`)).join('')}</div><p>The light square is where today's land stays when you choose a size here.</p></div></section>
    <section class="land"><h3>New land</h3><div class="grid"${SIDES.some((x) => sideOf(x) > 0) ? '' : ' title="Used when the level grows"'}>${LANDS.map(([v, name, d]) => `<button class="pic" data-act="land" data-v="${v}" aria-pressed="${s.land === v}">${svg(d)}${name}</button>`).join('')}<button class="pic" data-act="dice">${svg(I.dice)}Another one</button></div></section>
    <div class="row foot"><button class="wide" data-act="leave">Cancel</button><button class="wide go" id="make" data-act="make" style="flex:1.6"${stuck() ? ' disabled' : ''}>${making()}</button></div>`;
  if (mode === 'erase') {
    const about = { brush: 'Hold and rub. It goes at once.', box: 'Drag a box along the tiles.', shape: 'Hold and draw round it, or click corner by corner.', patch: 'Point at a tree to get all that stand close to it. Click to mark them.' }[e.how], marked = e.zones.length > 0;
    side.innerHTML = `<div class="head"><h2>Erase</h2></div>
    <section><div class="hows" role="group" aria-label="How">${([['brush', 'Brush'], ['box', 'Box'], ['shape', 'Shape'], ['patch', 'Patch']] as const).map(([v, name]) => `<button data-act="how" data-v="${v}" aria-pressed="${e.how === v}">${svg(I[v])}${name}</button>`).join('')}</div><p>${about}</p></section>
    ${e.how === 'brush' ? `<section><h3>Size</h3>${range('bsize', placeOf(e.size), placeOf(60), sizeText(placeOf(e.size)), 0, 'Size')}${seg('round', e.round, [['true', 'Round'], ['false', 'Square']])}</section>` : ''}
    ${e.how === 'patch' ? `<section><h3>How far apart they may stand</h3>${range('loose', e.loose, 9, looseText(), 1, 'How far apart')}${seg('alike', e.alike, [['true', 'All of that sort'], ['false', 'Only that kind']])}</section>` : ''}
    <section><div class="head"><h3>${marked ? 'What goes, in this area' : 'What goes'}</h3>${[...e.keep].some((k) => !GOALS.has(k)) ? '<button class="link" data-act="all">Choose all</button>' : '<button class="link" data-act="none">Choose none</button>'}</div><div class="goes">${goes()}</div>${e.ground ? '<p>Leaves a hole nobody can walk over. All that stands there goes with it, but not the start.</p>' : ''}</section>
    ${e.ground ? '' : `<section><h3>How much of it</h3>${range('part', e.part, 100, partText(), 10, 'How much of it')}<p>${e.part === 100 ? 'Turn it down to thin things out.' : 'Some are left standing here and there.'}</p></section>`}
    ${marked ? `<section><button class="switch" role="switch" aria-checked="${e.outside}" data-act="outside"><span>Erase outside it instead</span><b></b></button>${e.zones.some((z) => !z.things && z.op === 'add') ? '<button class="wide" data-act="crop">Cut the level down to this area</button>' : ''}</section>` : ''}`;
  }
  (side.scrollTop = shownMode === mode + e.how ? top : 0), (shownMode = mode + e.how), bar(), hint();
}
/** What can be done with the area, right beside it. */
function bar() {
  const b = $('act'), on = mode === 'erase' && e.zones.length > 0 && !e.draft;
  if (b.hidden === on) b.hidden = !on;
  if (!on) return;
  const d = doomed(), n = d.things.length + d.built.length, exit = (d.going.get('exit') ?? 0) > 0, text = n ? (exit ? (n === 1 ? 'Erase the exit' : `Erase ${n - 1} + the exit`) : `Erase ${many(n, 'thing')}`) : d.ground.length ? 'Erase the ground' : 'Nothing here';
  b.innerHTML = `${e.how === 'patch' ? '' : `<div class="seg" role="group" aria-label="What the next area does"><button data-act="op" data-v="add" aria-pressed="${e.op === 'add'}" aria-label="Mark more">Mark<span class="lab"> more</span></button><button data-act="op" data-v="take" aria-pressed="${e.op === 'take'}" aria-label="Keep this part">Keep<span class="lab"> this part</span></button></div>`}<button id="peek" title="Hold to see it without them">${svg(I.eye)}<span class="lab">Hold to look</span></button><button class="go" data-act="erase"${n || d.ground.length ? '' : ' disabled'}>${text.replace(/ things?$/, '<span class="lab">$&</span>')}</button><button data-act="drop" aria-label="Let go of the area" title="Let go of the area">${svg(I.x)}</button>`;
  place();
}
/** The bar has one place, at the bottom in the middle of the level, where the hint is otherwise. */
function place() {
  const b = $('act'), f = clear(), m = $('map').getBoundingClientRect(), w = b.offsetWidth;
  if (b.hidden) return;
  if (innerWidth <= 720) return void ((b.style.left = `${Math.max(8, (innerWidth - w) / 2)}px`), (b.style.top = `${innerHeight - f.b - 8 - b.offsetHeight + 12}px`));
  const from = m.width ? m.right + 12 : f.l, to = $('zoom').getBoundingClientRect().left - 12;
  (b.style.left = `${Math.round(Math.max(from, Math.min(to - w, (f.l + innerWidth - f.r) / 2 - w / 2)))}px`), (b.style.top = `${innerHeight - 12 - b.offsetHeight}px`);
}
function hint() {
  const k = (key: string, text: string) => `<span class="extra"><kbd>${key}</kbd>${text}</span>`, on = e.zones.length > 0;
  $('hint').hidden = mode === 'select' || trying || !$('act').hidden;
  $('hint').innerHTML = mode === 'size' ? `<span>Pull an edge or a corner. The middle slides the frame</span>${k(ALT, 'both sides')}${k('⇧', 'same both ways')}` : e.draft ? `<span>Come near the yellow start to close it</span>${k('⌫', 'last corner')}${k('Esc', 'lets go')}` : e.how === 'brush' ? `<span>Hold and rub</span>${k('⇧', 'and scroll: size')}` : on ? `<span>${e.how === 'patch' ? 'Click more patches, or a red one to let go of it' : 'Drag the corners, or draw more'}</span>${e.how === 'patch' ? '' : k(ALT, 'keeps a part')}${k('Return', 'erases')}` : `<span>${{ box: 'Drag a box', shape: 'Draw round what should go', patch: 'Point at a tree, a bush or a rock' }[e.how as 'box']}</span>`;
}

// ---------- buttons ----------
// After a click with the mouse Return belongs to the level again, not to the button.
document.addEventListener('click', (ev) => { if (ev.detail) (document.activeElement as HTMLElement | null)?.closest?.('button')?.blur(); });
document.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!b) return;
  const v = b.dataset.v ?? '', kinds = () => kindsIn(doc.level);
  switch (b.dataset.act) {
    case 'how': return how(v as How);
    case 'round': e.round = v === 'true'; break;
    case 'alike': e.alike = v === 'true'; break;
    case 'group': { const all = kinds().find((g) => g.name === v)!.kinds.map((k) => k.kind), off = all.every((k) => e.keep.has(k)); for (const k of all) if (off) e.keep.delete(k); else e.keep.add(k); break; }
    case 'kind': if (!e.keep.delete(v as Placeable)) e.keep.add(v as Placeable); break;
    case 'open': if (!e.open.delete(v)) e.open.add(v); break;
    case 'all': e.keep = new Set(GOALS); break;
    case 'none': for (const g of kinds()) for (const k of g.kinds) e.keep.add(k.kind); e.ground = false; break;
    case 'ground': e.ground = !e.ground; break;
    case 'outside': e.outside = !e.outside; break;
    case 'op': e.op = v as 'add'; if (e.how === 'patch' && v === 'take') e.how = 'shape'; break;
    case 'erase': return eraseIt();
    case 'drop': return drop();
    case 'crop': return crop();
    case 'ready': return setSize(+v, +v);
    case 'stay': { const [x, y] = v.split(',').map(Number), w = wide(), h = high(); (s.ax = x), (s.ay = y); return setSize(w, h, true); }
    case 'land': (s.land = v as Land), tried('land'); break;
    case 'dice': s.seed = (s.seed * 7 + 11) % 9973; break;
    case 'make': return makeSize();
    case 'leave': return cancelSize();
  }
  changed(), panel();
});
/** How it was before the size was opened. */
let croppedFrom: { zones: Zone[]; how: How; mode: 'select' | 'erase'; cam: { x: number; y: number; scale: number } } | undefined;
/** Leaves the size as it was. An area it was made from is marked again. */
function cancelSize() { const b = croppedFrom; leaveSize(), (croppedFrom = undefined); if (b) (e.zones = b.zones), (e.how = b.how), (e.on = 0), (mode = b.mode), Object.assign(cam, b.cam); changed(), panel(); }
/** The frame of the level, put round what is marked. */
function crop() {
  const { grid: g } = doc.level, all = e.zones.filter((z) => z.op === 'add').flatMap((z) => z.at), f = (n: number) => Math.round(n / TILE), x0 = Math.max(0, f(Math.min(...all.map((p) => p.x)))), y0 = Math.max(0, f(Math.min(...all.map((p) => p.y)))), x1 = Math.min(g.w, Math.max(x0 + LEAST, f(Math.max(...all.map((p) => p.x))))), y1 = Math.min(g.h, Math.max(y0 + LEAST, f(Math.max(...all.map((p) => p.y)))));
  sizing(), (s.by = { W: -Math.min(x0, g.w - LEAST), N: -Math.min(y0, g.h - LEAST), E: x1 - g.w, S: y1 - g.h }), panel(), show();
}
document.addEventListener('input', (ev) => {
  const t = ev.target as HTMLInputElement, say = (text: string) => { $(`${t.id}-out`).textContent = text; };
  if (t.id === 'bsize') (e.size = SIZES[+t.value]), say(sizeText(+t.value));
  if (t.id === 'loose') (e.loose = +t.value), say(looseText());
  if (t.id === 'part') (e.part = +t.value), say(partText());
  if (t.type === 'range') changed(), bar();
});
document.addEventListener('change', (ev) => { const t = ev.target as HTMLInputElement; if (t.id === 'w' || t.id === 'h') setSize(+($('w') as HTMLInputElement).value, +($('h') as HTMLInputElement).value, false, true); if (t.id === 'part' || t.id === 'loose') panel(); });
const see = (on: boolean) => { if (peek !== on) (peek = on), redraw(); };
$('act').addEventListener('pointerdown', (ev) => { if ((ev.target as HTMLElement).closest('#peek')) see(true); });
$('act').addEventListener('keydown', (ev) => { if ((ev.target as HTMLElement).id === 'peek' && (ev.key === ' ' || ev.key === 'Enter')) ev.preventDefault(), ev.stopPropagation(), see(true); });
addEventListener('keyup', () => see(false)), addEventListener('blur', () => see(false)), $('act').addEventListener('focusout', () => see(false));
addEventListener('pointerup', () => see(false)), addEventListener('pointercancel', () => see(false));
$('rail').addEventListener('click', (ev) => { const id = (ev.target as HTMLElement).closest<HTMLElement>('[data-tool]')?.dataset.tool; if (!id) return; if (mode === 'size') leaveSize(); if (id === 'select') drop(), (mode = 'select'); else mode = 'erase'; changed(), panel(); });
$('sizebtn').onclick = $('mapsize').onclick = () => { trying = false, tryCard(); if (mode === 'size') cancelSize(); else sizing(); };
for (const [id, t] of [['undo', 'Undo'], ['redo', 'Redo'], ['out', 'Zoom out'], ['in', 'Zoom in'], ['fit', 'Show all of it']]) $(id).title = t;
$('out').innerHTML = svg(I.minus), ($('in').innerHTML = svg(I.plus)), ($('undo').innerHTML = svg(I.undo)), ($('redo').innerHTML = svg(I.redo));
/** The view moved under the pointer. */
const viewed = () => { if (mouse && !drag) track({ clientX: mouse.x, clientY: mouse.y }); chip(), redraw(); };
const zoom = (n: number, at = { x: innerWidth / 2, y: innerHeight / 2 }) => { cam.zoom(n, at), viewed(); };
$('out').onclick = () => zoom(-1), ($('in').onclick = () => zoom(1)), ($('fit').onclick = () => { show(), viewed(); });
function undo() {
  if (e.draft) { e.draft.at.pop(); if (!e.draft.at.length) e.draft = undefined; }
  else if (mode === 'size') s.by = {};
  else if (marksPast.length) marksNext.push(snap()), (e.zones = marksPast.pop()!), (e.on = e.zones.length - 1);
  else steps(() => doc.undo());
  if (!e.zones.length) e.op = 'add';
  if (mouse) track({ clientX: mouse.x, clientY: mouse.y });
  changed(), panel(), chip();
}
/** Undo and redo. The whole level shows when its size is another. */
function steps(go: () => void) { const { w, h } = doc.level.grid; go(), (scened = undefined), (s.by = {}); if (doc.level.grid.w !== w || doc.level.grid.h !== h) show(); }
const redo = () => { if (marksNext.length) marksPast.push(snap()), (e.zones = marksNext.pop()!); else steps(() => doc.redo()); changed(), panel(); };
$('undo').onclick = undo, ($('redo').onclick = redo);

// ---------- pointer, wheel, keys ----------
const fingers = new Map<number, Vec>();
let pinch: { far: number; mid: Vec } | undefined;
view.addEventListener('pointerdown', (ev) => {
  fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (fingers.size === 2) { // two fingers move the view, and let go of what one began
    if (drag?.kind === 'draw') { e.draft!.at.length = drag.had; if (!drag.had) e.draft = undefined; }
    if (drag?.kind === 'box' || drag?.kind === 'corner' || drag?.kind === 'shift') e.zones = marksPast.pop()!; if (drag?.kind === 'rub') doc.commit(); if (drag?.kind === 'frame') s.by = drag.was;
    const [a, b] = [...fingers.values()]; (drag = undefined), (pinch = { far: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }); return changed();
  }
  press(ev);
});
view.addEventListener('pointermove', (ev) => {
  if (fingers.has(ev.pointerId)) fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()], far = Math.hypot(a.x - b.x, a.y - b.y), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; cam.pan(mid.x - pinch.mid.x, mid.y - pinch.mid.y), (pinch.mid = mid); if (far > pinch.far * 1.4 || far < pinch.far / 1.4) zoom(far > pinch.far ? 1 : -1, mid), (pinch.far = far); place(); return redraw(); }
  if (!pinch) move(ev);
});
const up = (ev: PointerEvent) => { fingers.delete(ev.pointerId); if (pinch) { if (!fingers.size) pinch = undefined; return; } lift(); };
view.addEventListener('pointerup', up), view.addEventListener('pointercancel', up);
view.addEventListener('pointerleave', () => { (overUi = true), chip(), redraw(); });
view.addEventListener('dblclick', () => { if (e.draft) shut(); });
view.addEventListener('contextmenu', (ev) => ev.preventDefault());
let turn = 0, rolled = 0;
view.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  const at = { x: ev.clientX, y: ev.clientY };
  if (ev.ctrlKey || ev.metaKey) { turn += ev.deltaY; if (Math.abs(turn) > 24) zoom(turn > 0 ? -1 : 1, at), (turn = 0); }
  else if (ev.shiftKey && mode === 'erase' && e.how === 'brush') { rolled += Math.max(-24, Math.min(24, ev.deltaY || ev.deltaX)); const n = Math.trunc(rolled / 12); rolled -= n * 12; if (n) (e.size = SIZES[Math.max(0, Math.min(placeOf(60), placeOf(e.size) - n))]), panel(); }
  else cam.pan(-ev.deltaX, -ev.deltaY), track(ev);
  viewed();
}, { passive: false });
addEventListener('keydown', (ev) => {
  if ((ev.target as HTMLElement).tagName === 'INPUT' && (ev.target as HTMLInputElement).type !== 'range') { if (ev.key === 'Enter') (ev.target as HTMLElement).blur(); if (ev.key === 'Escape') ((ev.target as HTMLInputElement).value = `${(ev.target as HTMLElement).id === 'w' ? wide() : high()}`), (ev.target as HTMLElement).blur(); return; }
  const cmd = ev.metaKey || ev.ctrlKey;
  if (cmd && ev.key.toLowerCase() === 'z') return ev.preventDefault(), ev.shiftKey ? redo() : undo();
  if (cmd) return;
  if (ev.key === ' ' && (ev.target as HTMLElement).tagName !== 'BUTTON') return ev.preventDefault(), (space = true), cursor();
  if (ev.key === 'Enter' && (ev.target as HTMLElement).tagName !== 'BUTTON') { if (mode === 'size') makeSize(); else if (e.draft) shut(); else eraseIt(); }
  if (ev.key === 'Escape') { if (mode === 'size') cancelSize(); else if (e.draft) (e.draft = undefined), (drag = undefined), (home = false), changed(), panel(), chip(); else drop(); }
  if (ev.key === 'Backspace' && e.draft) undo();
  if (ev.key === '+' || ev.key === '=') zoom(1); if (ev.key === '-') zoom(-1); if (ev.key === '0') show();
});
addEventListener('keyup', (ev) => { if (ev.key === ' ') (space = false), cursor(); });
function sized() { cam.dpr = Math.min(3, devicePixelRatio || 1), (cam.w = view.width = Math.round(innerWidth * cam.dpr)), (cam.h = view.height = Math.round(innerHeight * cam.dpr)), document.body.classList.toggle('corner', innerHeight >= 830), document.documentElement.classList.toggle('slim', innerWidth < 1100), document.body.classList.toggle('icons', innerHeight < 660 || innerWidth < 800), place(), redraw(); }
addEventListener('resize', sized);

sized(), tryCard(), panel(), show(), $('loading').remove();
/** For the tests of the mockup. */
Object.assign(window, { mock: { pointed: () => { const v = pointedPatch(); return v && { n: v.set.size, first: [...v.set][0], kind: v.t.kind }; }, e, s, doc, cam, toCss, onLand, doomed, moves, lost, mode: () => mode, gripsOf: () => gripsOf(doc.level.grid, s.by, seen).map((g) => ({ sides: g.sides, at: toCss(g.at) })), middle: () => toCss(middle()) } });
let last = 0;
(function frame(now: number) { requestAnimationFrame(frame); if (!dirty && now - last < slow) return; (dirty = false), (last = now), render(now); })(0);
