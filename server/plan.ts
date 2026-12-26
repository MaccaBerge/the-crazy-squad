// The game plan: every episode with its levels and cutscenes, the clues and reveals, and the notes. The service keeps it as one text.
// Two people can plan at once or offline: `merged` puts what each of them did since they last had the same plan together, card by card and field by field.

export interface Note { id: string; by: string; at: number; text: string; todo?: boolean; done?: boolean }
export interface Thread { id: string; name: string }
export interface Learn { id: string; /** The thread of the story it belongs to. */ th: string; k: 'clue' | 'shown'; text: string }
export type WordKind = (typeof WORDS)[number];
export interface Word { who: string; text: string; /** Where it stands, in percent of the page. Without it, by the picture. */ x?: number; y?: number; kind?: WordKind; size?: number; /** Written letter by letter. */ typed?: boolean }
/** A picture on a page. `pic` and `back` (behind it) are a name of the game's own art, or `u:<id>/<name>` for one from a computer. */
export interface Shot { pic: string | null; back?: string | null; /** What should be drawn. */ shows: string; move: Move; zoom: number; x: number; y: number; sound?: string | null; words: Word[] }
/** A line between pictures: from one edge of the page to the other, or two corners. */
export type Line = [number, number] | [[number, number], [number, number]];
export interface Page { id: string; lay: Lay; lines?: Line[]; /** The pictures come one by one. */ each: boolean; fx: Effect; /** How it gives way to the next page. */ go: Way; /** Seconds until it goes on by itself. */ after?: number; /** 'none' stops it. Without it the music goes on. */ music?: string | null; sound?: string | null; notes?: Note[]; shots: Shot[] }
/** A level or a cutscene. `lv`: the level it is, by the id it has in the folders. */
export interface Card { id: string; t: 'level' | 'cut'; name: string; what: string; where: string; who: string[]; learn: Learn[]; st: Stage; lv: string | null; notes: Note[]; start?: Way; end?: Way; pages?: Page[] }
export interface Episode { id: string; name: string; /** Before the first level, so it has no number. */ intro?: boolean; place: string; goal: string; c: string; notes: Note[]; items: Card[] }
export interface OwnLay { id: string; lay: Lay; lines: Line[] }
/** `aside`: folders whose levels need no place in the plan. */
export interface Plan { format: 1; eps: Episode[]; threads: Thread[]; lays: OwnLay[]; people: string[]; aside: string[] }

export const PLAN_FORMAT = 1;
export const SQUAD = ['Jonas', 'Christian', 'Kristian', 'Marcus'];
export const WORDS = ['box', 'say', 'think', 'shout', 'whisper', 'boom'] as const;
export const CUT_STAGES = ['Idea', 'Written', 'Drawn', 'In the game'] as const;
export type Stage = (typeof CUT_STAGES)[number];
export const LAYS = ['one', 'two', 'slant', 'left', 'top', 'three', 'fan', 'four', 'inset'] as const;
export type Lay = (typeof LAYS)[number];
export const MOVE = ['still', 'in', 'out', 'left', 'right', 'shake'] as const;
export type Move = (typeof MOVE)[number];
export const EFFECT = ['none', 'rain', 'snow', 'embers', 'film', 'speed'] as const;
export type Effect = (typeof EFFECT)[number];
export const WAY = ['cut', 'fade', 'black', 'flash', 'slide', 'wipe', 'zoom'] as const;
export type Way = (typeof WAY)[number];
/** Clean and bright, with dark figures on them. Only episodes have these: folders keep their own six. */
export const EPISODE_COLOURS: readonly (readonly [string, string])[] = [['Amber', '#ffa62b'], ['Blue', '#4da3ff'], ['Jade', '#35d6a0'], ['Red', '#ff6459'], ['Pink', '#ff70b8'], ['Violet', '#a982ff']];

export const noPlan = (): Plan => ({ format: PLAN_FORMAT, eps: [], threads: [], lays: [], people: [...SQUAD], aside: [] });
export const cardsOf = (p: Plan): Card[] => p.eps.flatMap((e) => e.items);

// ---------- what comes from elsewhere ----------
/** The plan was made with a newer editor: this one leaves it alone. */
export class Newer extends Error {}
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === 'object' && v && !Array.isArray(v) ? (v as Obj) : {}), list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const isId = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);
const text = (v: unknown, most = 4000) => (typeof v === 'string' ? v.slice(0, most) : ''), num = (v: unknown, otherwise: number, low: number, high: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(low, Math.min(high, v)) : otherwise);
const one = <T>(v: unknown, of: readonly T[], otherwise: T): T => (of.includes(v as T) ? (v as T) : otherwise);
/** The name of a picture or a sound: the game's own, or one from a computer. */
const ref = (v: unknown) => (typeof v === 'string' && (/^[\w-]{1,40}$/.test(v) || /^u:[0-9a-f]{40}\/[^\u0000-\u001f]{0,60}$/.test(v)) ? v : null);
const names = (v: unknown) => [...new Set(list(v).flatMap((n) => (typeof n === 'string' && n.trim() ? [n.trim().slice(0, 40)] : [])))];
/** Those with an id, each once. */
const each = <T extends { id: string }>(v: unknown, read: (o: Obj, id: string) => T | undefined, seen = new Set<string>()): T[] => list(v).flatMap((k) => { const o = obj(k); if (!isId(o.id) || seen.has(o.id)) return []; const r = read(o, o.id); if (!r) return []; seen.add(o.id); return [r]; });

const readNotes = (v: unknown) => each(v, (n, id): Note => ({ id, by: text(n.by, 60), at: num(n.at, 0, 0, 1e15), text: text(n.text), ...(n.todo ? { todo: true, done: n.done === true } : {}) }));
const readLine = (v: unknown): Line | undefined => { const [a, b] = list(v), pair = (p: unknown): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Math.abs(n) <= 200); return pair(v) ? [v[0], v[1]] : pair(a) && pair(b) ? [[a[0], a[1]], [b[0], b[1]]] : undefined; };
const LINES: Record<Lay, string> = { one: '', two: 'l', slant: 'l', left: 'll', top: 'll', three: 'll', fan: 'll', four: 'lll', inset: 'c' }; // l: a line, c: two corners
const readLines = (v: unknown, lay: Lay) => { const l = list(v).map(readLine); return l.length && l.map((k) => (k ? (Array.isArray(k[0]) ? 'c' : 'l') : '?')).join('') === LINES[lay] ? (l as Line[]) : undefined; };
const readWord = (v: unknown): Word => { const w = obj(v); return { who: text(w.who, 40), text: text(w.text, 600), ...(typeof w.x === 'number' && typeof w.y === 'number' ? { x: num(w.x, 3, 0, 100), y: num(w.y, 5, 0, 100) } : {}), ...(w.kind ? { kind: one(w.kind, WORDS, 'box') } : {}), ...(w.size === undefined ? {} : { size: num(w.size, 1, .5, 2.5) }), ...(w.typed ? { typed: true } : {}) }; };
const readShot = (v: unknown): Shot => { const s = obj(v), back = ref(s.back), sound = ref(s.sound); return { pic: ref(s.pic), ...(back ? { back } : {}), shows: text(s.shows), move: one(s.move, MOVE, 'still'), zoom: num(s.zoom, 1, .4, 3), x: num(s.x, 50, -40, 140), y: num(s.y, 50, -40, 140), ...(sound ? { sound } : {}), words: list(s.words).slice(0, 30).map(readWord) }; };
const readPages = (v: unknown) => each(v, (p, id): Page => { const lay = one(p.lay, LAYS, 'one'), lines = readLines(p.lines, lay), after = num(p.after, 0, 0, 10), music = ref(p.music), sound = ref(p.sound), notes = readNotes(p.notes); return { id, lay, ...(lines ? { lines } : {}), each: p.each === true, fx: one(p.fx, EFFECT, 'none'), go: one(p.go, WAY, 'fade'), ...(after ? { after } : {}), ...(music ? { music } : {}), ...(sound ? { sound } : {}), ...(notes.length ? { notes } : {}), shots: list(p.shots).slice(0, 12).map(readShot) }; });

/** The plan as this editor knows it, whatever it was. Throws when it is no plan, or a newer one. */
export function readPlan(v: unknown): Plan {
  const p = obj(v), cards = new Set<string>(), levels = new Set<string>();
  if (typeof p.format !== 'number' || !Array.isArray(p.eps)) throw new Error('That is not a game plan.');
  if (p.format > PLAN_FORMAT) throw new Newer('The game plan was made with a newer editor. Update this one to open it.');
  const threads = each(p.threads, (t, id): Thread => ({ id, name: text(t.name, 80) }));
  const eps = each(p.eps, (e, id): Episode => ({
    id, name: text(e.name, 80) || 'No name', ...(e.intro ? { intro: true } : {}), place: text(e.place, 200), goal: text(e.goal, 400), c: EPISODE_COLOURS.find(([, c]) => c === e.c)?.[1] ?? EPISODE_COLOURS[0][1], notes: readNotes(e.notes),
    items: each(e.items, (k, id): Card => {
      const lv = k.t !== 'cut' && isId(k.lv) && !levels.has(k.lv) ? k.lv : null, pages = k.t === 'cut' ? readPages(k.pages) : [];
      if (lv) levels.add(lv);
      return {
        id, t: k.t === 'cut' ? 'cut' : 'level', name: text(k.name, 80) || 'No name', what: text(k.what), where: text(k.where, 200), who: names(k.who), st: one(k.st, CUT_STAGES, 'Idea'), lv, notes: readNotes(k.notes),
        learn: each(k.learn, (l, id): Learn | undefined => (threads.some((t) => t.id === l.th) ? { id, th: l.th as string, k: l.k === 'shown' ? 'shown' : 'clue', text: text(l.text, 400) } : undefined)),
        ...(pages.length ? { pages } : {}), ...(k.start ? { start: one(k.start, WAY, 'fade') } : {}), ...(k.end ? { end: one(k.end, WAY, 'fade') } : {}),
      };
    }, cards),
  }));
  return { format: PLAN_FORMAT, eps, threads, people: p.people === undefined ? [...SQUAD] : names(p.people), aside: list(p.aside).filter(isId), lays: each(p.lays, (l, id): OwnLay | undefined => { const lay = one(l.lay, LAYS, 'one'), lines = readLines(l.lines, lay); return lines && { id, lay, lines }; }) };
}

// ---------- two people at once ----------
export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const k = Object.keys(a).filter((n) => (a as Obj)[n] !== undefined), l = Object.keys(b).filter((n) => (b as Obj)[n] !== undefined);
  return k.length === l.length && k.every((n) => equal((a as Obj)[n], (b as Obj)[n]));
}
const nameIn = (v: unknown) => (typeof v === 'string' ? v : isId(obj(v).id) ? (obj(v).id as string) : undefined);
/** A list of things with an id, or of names, is merged one by one. Any other list is one thing. */
const known = (v: unknown): v is unknown[] => Array.isArray(v) && v.every((k) => nameIn(k) !== undefined);

/** `base`: what both began with. Where only one changed something, that counts. Where both did, mine does. */
function merge(base: unknown, mine: unknown, theirs: unknown): unknown {
  if (equal(mine, base)) return theirs;
  if (equal(theirs, base) || equal(mine, theirs)) return mine;
  if (known(mine) && known(theirs)) return mergeList(known(base) ? base : [], mine, theirs);
  if (Array.isArray(mine) || Array.isArray(theirs) || typeof mine !== 'object' || typeof theirs !== 'object' || !mine || !theirs) return mine;
  return Object.fromEntries([...new Set([...Object.keys(mine), ...Object.keys(theirs)])].flatMap((k) => { const v = merge(obj(base)[k], (mine as Obj)[k], (theirs as Obj)[k]); return v === undefined ? [] : [[k, v]]; }));
}
function mergeList(base: unknown[], mine: unknown[], theirs: unknown[]): unknown[] {
  const [b, m, t] = [base, mine, theirs].map((l) => new Map(l.map((v) => [nameIn(v)!, v])));
  const moved = (l: typeof b) => { const now = [...l.keys()].filter((k) => b.has(k)), was = [...b.keys()].filter((k) => l.has(k)); return now.some((k, i) => k !== was[i]); };
  const [first, other] = moved(m) || !moved(t) ? [m, t] : [t, m];
  /** One took it away. It stays if the other wrote something in it meanwhile, so nothing that is written is lost. */
  const stays = (k: string, v: unknown) => !b.has(k) || (typeof v === 'object' && !equal(v, b.get(k)));
  const order = [...first.keys()].filter((k) => other.has(k) || stays(k, first.get(k)));
  let before: string | undefined;
  for (const [k, v] of other) {
    if (!first.has(k)) { if (!stays(k, v)) continue; order.splice(before === undefined ? 0 : order.indexOf(before) + 1, 0, k); }
    if (order.includes(k)) before = k;
  }
  return order.map((k) => (m.has(k) && t.has(k) ? merge(b.get(k), m.get(k), t.get(k)) : m.get(k) ?? t.get(k)));
}

/** The cards lie beside the episodes while they are merged, so one that was moved by one and written on by the other is still one. */
const flat = (p: Plan) => ({ ...p, eps: p.eps.map((e) => ({ ...e, items: e.items.map((k) => k.id) })), cards: cardsOf(p) });
export function merged(base: Plan, mine: Plan, theirs: Plan): Plan {
  if (equal(mine, base)) return theirs;
  if (equal(theirs, base)) return mine;
  const { cards, ...p } = merge(flat(base), flat(mine), flat(theirs)) as ReturnType<typeof flat>, left = new Map(cards.map((k) => [k.id, k])), levels = new Set<string>();
  const take = (id: string) => { const k = left.get(id); left.delete(id); return k ? [k] : []; };
  const eps: Episode[] = p.eps.map((e) => ({ ...e, items: e.items.flatMap(take) }));
  for (const k of left.values()) { const was = [theirs, mine].flatMap((q) => q.eps).find((e) => e.items.some((c) => c.id === k.id)), to = eps.find((e) => e.id === was?.id) ?? eps.at(-1); to?.items.push(k); }
  for (const k of eps.flatMap((e) => e.items)) if (k.lv && levels.has(k.lv)) k.lv = null; else if (k.lv) levels.add(k.lv); // a level is in one place
  const threads = [...p.threads];
  for (const { th } of eps.flatMap((e) => e.items).flatMap((k) => k.learn)) if (!threads.some((t) => t.id === th)) threads.push([mine, theirs, base].flatMap((q) => q.threads).find((t) => t.id === th)!); // a clue needs its thread
  return { ...p, eps, threads };
}
