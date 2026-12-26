// Dragging in the game plan: the thing itself lifts and follows the pointer, and the others slide aside to show where it lands.

const EASE = 'cubic-bezier(.2,.8,.2,1)', TIME = 220, FAR = 5, EDGE = 36; // ms; px: a drag and not a click; how near the edge the list scrolls
const calm = matchMedia('(prefers-reduced-motion:reduce)');

/** What is under the pointer. `lock` keeps it in its column. `grip` is the part that lifts, if not all of it. `look`: classes for the copy that follows the pointer. */
export interface Picked { item: HTMLElement; kind: string; id: string; lock?: boolean; grip?: HTMLElement; look?: string }
export interface Box { left: number; right: number; top: number; bottom: number; midx: number; midy: number }
/** Something that is being dragged. px and py: the pointer. x and y: its middle. */
export interface Drag extends Picked {
  px: number; py: number; x: number; y: number; box: DOMRect; /** The place it is in now, and the one it came from. */ key: string; home: string; i0: number;
  /** Where something is when nothing glides. */ at(k: Element): Box;
  /** Puts it back in the page as it was. */ back?(): void; clean?(): void;
}
export interface Lifts<D extends Drag> {
  /** Those that slide aside, and those it is measured against. */ slides: string; stops: string;
  scroller(): HTMLElement; pick(e: PointerEvent): (Picked & Partial<D>) | null | undefined;
  start?(d: D): void; home(d: D): string;
  /** Where it would go: a name for the place, and `how` puts it there in the page. */ aim(d: D): { key: string; how(): void };
  /** Makes the change. */ drop(d: D): void; /** Finds it afterwards. */ land(d: D): Element | null | undefined;
}

let now: ((to: boolean) => void) | undefined; // what is being dragged
export const lifting = () => !!now;
export const dropLift = () => now?.(false);

const gliding = new WeakMap<Element, Animation>();
/** Runs `how`, which moves things in the page, and lets everything glide from where it was seen to its new place. */
function slide(root: Element, sel: string, how: () => void, keep?: () => void) {
  const key = (e: HTMLElement) => e.dataset.ep ?? e.dataset.pg ?? e.dataset.it ?? e.querySelector<HTMLElement>('[data-it]')?.dataset.it ?? e.className;
  const was = new Map([...root.querySelectorAll<HTMLElement>(sel)].map((e) => [key(e), e.getBoundingClientRect()]));
  how();
  const list = [...root.querySelectorAll<HTMLElement>(sel)];
  for (const e of list) gliding.get(e)?.cancel();
  keep?.(); // the moment when nothing is on its way, to measure in
  const go = calm.matches ? [] : list.flatMap((e) => { const a = was.get(key(e)), b = e.getBoundingClientRect(); return a && b.width && (Math.abs(a.left - b.left) > .5 || Math.abs(a.top - b.top) > .5) ? [[e, a.left - b.left, a.top - b.top] as const] : []; });
  for (const [e, x, y] of go) gliding.set(e, e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: TIME, easing: EASE }));
}

/** Lets the things in `root` be dragged. It outlives what is drawn in it. */
export function liftable<D extends Drag>(root: HTMLElement, { pick, slides, stops, scroller, start, aim, home, drop, land }: Lifts<D>) {
  const frame = root.closest('dialog') ?? root;
  let held = false; // the click that ends a drag is no click
  root.addEventListener('click', (e) => { if (held) (held = false), e.stopImmediatePropagation(), e.preventDefault(); }, true);
  root.addEventListener('dragstart', (e) => e.preventDefault());
  root.addEventListener('pointerdown', (e) => {
    held = false;
    if (now || e.button || e.pointerType === 'touch' || (e.target as Element).closest('input,textarea,select')) return;
    const what = pick(e);
    if (!what) return;
    const stop = new AbortController(), { signal } = stop, list = scroller(), d = { ...what, px: e.clientX, py: e.clientY, key: '' } as D;
    let lift: HTMLElement | undefined, tick = 0, turned: { key: string; x: number; y: number } | undefined, off = { x: 0, y: 0 }, top = 0, side = 0, seen = new Map<Element, { r: DOMRect; lane: Element | null; side: number }>();
    const measure = () => { (top = list.scrollTop), (side = list.scrollLeft), (seen = new Map([...root.querySelectorAll(stops)].map((k) => { const lane = k.closest('.lane'); return [k, { r: k.getBoundingClientRect(), lane, side: lane?.scrollLeft ?? 0 }]; }))); };
    d.at = (k) => { const { r, lane, side: was } = seen.get(k)!, y = top - list.scrollTop, x = side - list.scrollLeft + (lane ? was - lane.scrollLeft : 0); return { left: r.left + x, right: r.right + x, top: r.top + y, bottom: r.bottom + y, midx: r.left + x + r.width / 2, midy: r.top + y + r.height / 2 }; };
    const go = ({ key, how }: { key: string; how(): void }) => {
      if (key === d.key) return;
      if (turned?.key === key && Math.hypot(d.px - turned.x, d.py - turned.y) < 12) return; // never back and forth on the spot
      (turned = { key: d.key, x: d.px, y: d.py }), (d.key = key), lift!.classList.toggle('in', /^(in|on) /.test(key)), slide(root, slides, how, measure);
    };
    const place = () => { const dx = d.px - e.clientX, x = d.box.left + (d.lock ? Math.max(-12, Math.min(12, dx * .12)) : dx), y = d.box.top + d.py - e.clientY; (lift!.style.transform = `translate(${x - off.x}px,${y - off.y}px)`), (d.x = x + d.box.width / 2), (d.y = y + d.box.height / 2); };
    const begin = () => {
      (now = finish), (held = true), (d.box = (d.grip ?? d.item).getBoundingClientRect());
      const copy = d.item.cloneNode(!d.grip) as HTMLElement;
      if (d.grip) copy.append(d.grip.cloneNode(true));
      const drawn = (d.grip ?? d.item).querySelectorAll('canvas');
      copy.querySelectorAll('canvas').forEach((c, i) => { if (drawn[i].width) c.getContext('2d')!.drawImage(drawn[i], 0, 0); }); // a copy of a canvas is empty
      for (const k of [copy, ...copy.querySelectorAll('*')]) for (const n of ['data-it', 'data-ep', 'data-lv', 'data-pg', 'data-a', 'id', 'title']) k.removeAttribute(n);
      lift = document.createElement('div'), (lift.className = `lift ${d.look ?? ''}`), (lift.inert = true), (lift.style.width = `${d.box.width}px`), (lift.style.height = `${d.box.height}px`), lift.append(copy);
      root.append(lift);
      const o = lift.getBoundingClientRect();
      (off = { x: o.left, y: o.top }), frame.classList.add('lifting'), place(), requestAnimationFrame(() => lift!.classList.add('up'));
      slide(root, slides, () => { d.item.classList.add('slot'), start?.(d); }, measure), (d.key = d.home = home(d));
      const roll = () => {
        const wide = [...list.querySelectorAll('.lane')].find((k) => { const q = k.getBoundingClientRect(); return d.py > q.top && d.py < q.bottom; }) ?? list; // the line under the pointer goes along on its own
        const r = list.getBoundingClientRect(), up = r.top + EDGE - d.py, down = d.py - (r.bottom - EDGE), was = list.scrollTop, went = wide.scrollLeft, before = r.left + EDGE * 2 - d.px, after = d.px - (r.right - EDGE * 2);
        if (d.px > r.left && d.px < r.right && d.py > r.top - EDGE && d.py < r.bottom + EDGE) list.scrollTop += up > 0 ? -Math.min(14, 2 + up / 4) : down > 0 ? Math.min(14, 2 + down / 4) : 0;
        if (wide.scrollWidth > wide.clientWidth && d.py > r.top && d.py < r.bottom) wide.scrollLeft += before > 0 ? -Math.min(18, 2 + before / 4) : after > 0 ? Math.min(18, 2 + after / 4) : 0;
        if (list.scrollTop !== was || wide.scrollLeft !== went) go(aim(d));
        tick = requestAnimationFrame(roll);
      };
      roll();
    };
    const finish = (to: boolean) => {
      stop.abort(), cancelAnimationFrame(tick);
      if (!lift) return;
      const copy = lift;
      frame.classList.remove('lifting');
      if (to) setTimeout(() => { held = false; });
      if (!to && d.key !== d.home) go({ key: d.home, how: () => d.back?.() });
      now = undefined;
      slide(root, slides, () => { d.clean?.(), d.item.classList.remove('slot'); if (to && d.key !== d.home) drop(d); });
      // it settles where it belongs, and the real one takes over
      const el = land(d), t = el?.getBoundingClientRect(), end = () => { copy.remove(), el?.classList.remove('landing'); };
      if (calm.matches || !el || !t?.width) return end();
      const same = Math.abs(t.width - d.box.width) < 160 && Math.abs(t.height - d.box.height) < 40;
      if (same) el.classList.add('landing');
      copy.classList.remove('up', 'in'), gliding.get(el)?.cancel();
      const x = same ? t.left : t.left + (t.width - d.box.width) / 2, y = same ? t.top : t.top + (t.height - d.box.height) / 2;
      copy.animate([{ transform: copy.style.transform, opacity: 1, width: `${d.box.width}px` }, { transform: `translate(${x - off.x}px,${y - off.y}px)`, opacity: same ? 1 : 0, width: `${same ? t.width : d.box.width}px` }], { duration: TIME, easing: EASE, fill: 'forwards' }).finished.then(end, end);
    };
    addEventListener('pointermove', (q) => {
      if (q.pointerId !== e.pointerId) return;
      (d.px = q.clientX), (d.py = q.clientY);
      if (!lift) { if (Math.hypot(d.px - e.clientX, d.py - e.clientY) < FAR) return; begin(); }
      place(), go(aim(d));
    }, { signal });
    addEventListener('pointerup', (q) => { if (q.pointerId === e.pointerId) finish(true); }, { signal });
    addEventListener('pointercancel', () => finish(false), { signal });
    addEventListener('keydown', (k) => { if (lift && k.key === 'Escape') k.preventDefault(), k.stopImmediatePropagation(), finish(false); }, { signal, capture: true });
  });
}
