// Dragging things in a list to sort them: the steps of a scene, folders, and levels into folders. The list is drawn by whoever
// owns it, and says with `data-` names what can be dragged. It is told where something was let go, and does the moving itself.
//
//   data-sort="<kind>:<id>"  can be dragged, by anything in it, or only by its data-grab if it has one of its own
//   data-into="<kind>:<id>"  takes that kind: a folder for levels

/** `by`: the one it was let go beside, `after` it or before. Without `by` it goes into `into`, last. */
export interface Dropped { by?: string; after?: boolean; into?: string }
interface Sorts {
  drop(kind: string, id: string, to: Dropped): void; may?(): boolean;
  /** All that go along when this one is dragged, itself too, because they are chosen together. */ along?(kind: string, id: string): readonly string[] | undefined;
}

const FAR = 5, EDGE = 36; // px: a drag and not a click; how near the edge the list scrolls
const split = (v: string) => { const i = v.indexOf(':'); return [v.slice(0, i), v.slice(i + 1)] as const; };
/** Which half of a box the pointer is in. */
const below = (b: Element, y: number) => { const r = b.getBoundingClientRect(); return y > r.top + r.height / 2; };

let going: (() => void) | undefined;
/** Something is being dragged in a list: nothing may draw it again until it is let go. */
export const sorting = () => !!going;

/** Where `kind` would go if it was let go here. */
function placeAt(root: Element, kind: string, ids: readonly string[], x: number, y: number): (Dropped & { mark: Element }) | undefined {
  const at = document.elementFromPoint(x, y);
  if (!at || !root.contains(at)) return;
  const by = at.closest(`[data-sort^="${kind}:"]`), box = at.closest<HTMLElement>(`[data-into^="${kind}:"]`), into = box ? { into: split(box.dataset.into!)[1] } : {};
  if (!by) return box ? { ...into, mark: box } : undefined;
  const beside = split((by as HTMLElement).dataset.sort!)[1];
  return ids.includes(beside) ? undefined : { ...into, by: beside, after: below(by, y), mark: by };
}

/** Lets the things in `root` be dragged. It outlives what is drawn in it. */
export function sortable(root: HTMLElement, { drop, may, along }: Sorts) {
  let held = false; // the click that ends a drag is no click
  root.addEventListener('click', (e) => { if (held) held = false, e.stopImmediatePropagation(), e.preventDefault(); }, true);
  root.addEventListener('dragstart', (e) => e.preventDefault());
  root.addEventListener('pointerdown', (e) => {
    held = false;
    const t = e.target as Element, item = t.closest<HTMLElement>('[data-sort]'), grab = t.closest('[data-grab]');
    // A finger scrolls the list, unless it is on the handle. Fields are for typing.
    if (!item || e.button || going || may?.() === false || t.closest('input, textarea, select') || (e.pointerType === 'touch' ? !t.closest('.grip') : !grab || !item.contains(grab))) return;
    const [kind, id] = split(item.dataset.sort!), stop = new AbortController(), { signal } = stop;
    const ids = along?.(kind, id) ?? [id], items = ids.flatMap((k) => root.querySelector(`[data-sort="${kind}:${k}"]`) ?? []);
    let last = e, tick = 0, ghost: HTMLElement | undefined, to: ReturnType<typeof placeAt>, mark: Element | undefined;
    const unmark = () => { mark?.classList.remove('sort-before', 'sort-after', 'sort-into'), (mark = undefined); };
    const end = () => { stop.abort(), cancelAnimationFrame(tick), unmark(), ghost?.remove(), items.forEach((k) => k.classList.remove('sorting')), document.body.classList.remove('grabbing'), (going = undefined); };
    const draw = () => {
      if (!item.isConnected) return end();
      ghost!.style.transform = `translate(${last.clientX + 12}px, ${last.clientY - 16}px)`;
      const list = scroller(item), r = list.getBoundingClientRect(), up = r.top + EDGE - last.clientY, down = last.clientY - (r.bottom - EDGE);
      if (last.clientX > r.left && last.clientX < r.right) list.scrollTop += up > 0 ? -Math.min(14, 2 + up / 4) : down > 0 ? Math.min(14, 2 + down / 4) : 0;
      unmark(), (to = placeAt(root, kind, ids, last.clientX, last.clientY));
      if (to) (mark = to.mark).classList.add(to.by === undefined ? 'sort-into' : to.after ? 'sort-after' : 'sort-before');
      tick = requestAnimationFrame(draw);
    };
    addEventListener('pointermove', (q) => {
      if (q.pointerId !== e.pointerId) return;
      last = q;
      if (going || Math.hypot(q.clientX - e.clientX, q.clientY - e.clientY) < FAR) return;
      (going = end), (held = true);
      ghost = document.createElement('div'), (ghost.className = 'sortghost'), (ghost.textContent = item.dataset.name ?? '');
      const pic = item.querySelector('canvas');
      if (pic) { const c = document.createElement('canvas'); (c.width = pic.width), (c.height = pic.height), c.getContext('2d')!.drawImage(pic, 0, 0), ghost.prepend(c); }
      if (ids.length > 1) ghost.append(Object.assign(document.createElement('b'), { textContent: ids.length }));
      (root.closest('dialog') ?? document.body).append(ghost), items.forEach((k) => k.classList.add('sorting')), document.body.classList.add('grabbing'), draw();
    }, { signal });
    addEventListener('pointerup', (q) => {
      if (q.pointerId !== e.pointerId) return;
      const on = !!going, there = to;
      end(), setTimeout(() => { held = false; }); // let go somewhere else, no click comes
      if (on && there) { const { mark: _, ...where } = there; drop(kind, id, where); }
    }, { signal });
    addEventListener('pointercancel', end, { signal });
    addEventListener('keydown', (k) => { if (going && k.key === 'Escape') k.preventDefault(), k.stopImmediatePropagation(), end(); }, { signal, capture: true });
  });
}
function scroller(e: HTMLElement): HTMLElement {
  for (let b = e.parentElement; b; b = b.parentElement) if (b.scrollHeight > b.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(b).overflowY)) return b;
  return document.documentElement;
}

/** The handle, for lists where it isn't plain that things can be dragged. */
export const GRIP = '<span class="grip" data-grab title="Drag to sort"><svg viewBox="0 0 24 24"><path d="M9 6h.1M15 6h.1M9 12h.1M15 12h.1M9 18h.1M15 18h.1" stroke-width="3"/></svg></span>';
