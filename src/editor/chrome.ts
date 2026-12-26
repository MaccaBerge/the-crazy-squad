// The editor's frame: how the bars give way in a small window, the "…" menus, and the tips on buttons. Nothing is ever drawn smaller
// and nothing goes away: words go first, then the least needed buttons move into the "…" menu, then the layout changes.

import { esc } from './html';

const $ = (id: string) => document.getElementById(id)!;

/** What gives way in the top bar, one at a time until it fits. editor.css says how, by `b1` to `b10`. */
const GIVES = 10;
/** Which layout a window gets. `phone`: tools at the bottom. `slim`: narrow panels. `icons`: tools without words. `low`: little height. */
export const layoutFor = (w: number, h: number) => ({ phone: w <= 720, narrow: w < 1280, slim: w > 720 && w < 1000, icons: w > 720 && (w < 1000 || h < 660), low: h < 680 });

export function fitBars() {
  const c = document.documentElement.classList, left = $('tl'), right = $('tr'), hint = $('hint'), edge = innerWidth <= 720 ? 22 : 36;
  for (const [name, on] of Object.entries(layoutFor(innerWidth, innerHeight))) c.toggle(name, on);
  for (let i = 1; i <= GIVES; i++) c.remove(`b${i}`);
  for (let i = 1; i <= GIVES && left.offsetWidth + right.offsetWidth + edge > innerWidth; i++) c.add(`b${i}`);
  // The level map lies in the corner when there is room for it under the tools, and beside them when there is not.
  const tools = $('rail'), high = $('map').offsetHeight;
  c.toggle('corner', !!high && tools.offsetTop + tools.scrollHeight + 12 + high + 12 <= innerHeight);
  // The hint keeps to the middle between what stands beside it.
  const map = $('map').offsetWidth ? $('map').getBoundingClientRect().right : $('rail').getBoundingClientRect().right, side = $('side').getBoundingClientRect(), slim = c.contains('slim'), half = innerWidth / 2;
  const room = slim ? (side.width ? side.left : innerWidth) - 76 - 12 : 2 * Math.min(half - map - 12, $('zoom').getBoundingClientRect().left - 12 - half);
  hint.style.setProperty('--room', `${Math.max(0, Math.floor(room))}px`);
  hint.classList.toggle('none', room < 160);
  // One line, and the last parts give way first.
  const extra = [...hint.querySelectorAll<HTMLElement>('.extra')];
  for (const e of extra) e.hidden = false;
  while (extra.length && hint.scrollWidth > hint.clientWidth) extra.pop()!.hidden = true;
}
/** Keeps the bars right when the window or what they say changes. */
export function keepFitting() {
  const seen = new ResizeObserver(fitBars);
  for (const id of ['tl', 'tr', 'map', 'side']) seen.observe($(id));
  addEventListener('resize', fitBars);
  void document.fonts?.ready.then(fitBars);
  fitBars();
}
/** The buttons that have left the top bar, for its "…" menu. */
export const leftOut = () => [...$('tl').querySelectorAll<HTMLButtonElement>('button:not(#barmore,#back)')].filter((b) => !b.offsetWidth);

export interface Row { name: string; icon?: string; keys?: string; danger?: boolean; off?: boolean; /** Asked for once more: what the button says then. */ sure?: string; /** A line above it. */ apart?: boolean; /** Colours to choose from, in place of a button. */ inks?: { name: string; ink: string; on: boolean; run(): unknown }[]; /** Only a heading over what follows. */ head?: boolean; /** It has a tick, or could have one. */ on?: boolean; /** It leads to more of a menu. */ more?: boolean; run?(): unknown }
const TICK = '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>', MORE = '<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>';
/** The small menu behind a "…" button. One is open at a time. */
export class MoreMenu {
  box?: HTMLElement;
  private from?: HTMLElement;
  constructor() {
    addEventListener('pointerdown', (e) => { const t = e.target as Element; if (this.box && !this.box.contains(t) && !this.from?.contains(t)) this.close(); }, true);
    addEventListener('resize', () => this.close());
    // Before anything else hears it: Esc closes this and not what is behind it.
    addEventListener('keydown', (e) => {
      const { box } = this, step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!box) return;
      if (e.key === 'Escape') e.preventDefault(), e.stopImmediatePropagation(), this.from?.focus(), this.close();
      else if (step) { const all = [...box.querySelectorAll<HTMLElement>('button:not(:disabled)')]; e.preventDefault(), e.stopImmediatePropagation(), all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]?.focus(); }
    }, true);
  }
  get open() { return !!this.box; }
  close() { this.box?.remove(), this.from?.setAttribute('aria-expanded', 'false'), (this.box = this.from = undefined); }
  /** Opens beside `from`, or closes if it was open there. `spot`: at this place instead, for a right-click. Says whether it is open. */
  show(from: HTMLElement, rows: Row[], spot?: { x: number; y: number }) {
    const was = this.from === from;
    this.close();
    if (was) return false;
    const box = (this.box = document.createElement('div')), asked = new Set<Row>();
    box.className = 'box pop moremenu';
    box.setAttribute('role', 'menu');
    box.innerHTML = rows.map((r, i) => (r.apart ? '<hr>' : '') + (r.head ? `<h3>${esc(r.name)}</h3>` : r.inks ? `<h3>${esc(r.name)}</h3><div class="inks">${r.inks.map((k, n) => `<button role="menuitemradio" data-row="${i}" data-ink="${n}" style="--mark:${k.ink}" aria-label="${esc(k.name)}" aria-checked="${k.on}"></button>`).join('')}</div>` : `<button class="lv${r.danger ? ' danger' : ''}" ${r.on === undefined ? 'role="menuitem"' : `role="menuitemcheckbox" aria-checked="${r.on}"`} data-row="${i}"${r.off ? ' disabled' : ''}>${r.icon ?? ''}<span>${esc(r.name)}</span>${r.keys ? `<i>${esc(r.keys)}</i>` : ''}${r.more ? MORE : r.on ? TICK : ''}</button>`)).join('');
    box.onclick = (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-row]'), r = b && rows[+b.dataset.row!];
      e.stopPropagation(); // what is behind it stays as it is
      if (!r) return;
      if (r.sure && !asked.has(r)) return asked.add(r), void (b.querySelector('span')!.textContent = r.sure);
      this.close(), b.dataset.ink ? r.inks![+b.dataset.ink].run() : r.run?.();
      if (!e.detail) this.box?.querySelector<HTMLElement>('button:not(:disabled)')?.focus(); // from the keyboard, into the next menu
    };
    (from.closest('dialog') ?? document.body).append(box);
    const at = spot ? new DOMRect(spot.x, spot.y - 8) : from.getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = box;
    box.style.left = `${Math.max(8, Math.min(at.left, innerWidth - w - 8))}px`;
    box.style.top = `${Math.max(8, at.bottom + 8 + h > innerHeight ? at.top - h - 8 : at.bottom + 8)}px`;
    (this.from = from).setAttribute('aria-expanded', 'true');
    if (from.matches(':focus-visible')) box.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
    return true;
  }
}

/** A button's name with its shortcut, for `title`. The tip shows the key by itself. */
export const withKey = (name: string, key: string) => (key ? `${name}\t${key}` : name);
/** Our own tips in place of the computer's, which come late and can't show keys. Every `title` in the editor gets one. */
export function startTips() {
  const tip = document.createElement('div');
  let wait = 0, on: HTMLElement | undefined;
  tip.id = 'tip', tip.popover = 'manual', tip.setAttribute('aria-hidden', 'true');
  document.body.append(tip);
  const hide = () => { clearTimeout(wait), (on = undefined); if (tip.matches(':popover-open')) tip.hidePopover(); };
  const show = (b: HTMLElement) => {
    if (!b.isConnected || !b.offsetWidth) return;
    const [name, key] = b.dataset.tip!.split('\t'), at = b.getBoundingClientRect(), beside = !!b.closest('#rail') && innerWidth > 720;
    tip.innerHTML = `${esc(name)}${key ? `<kbd>${esc(key)}</kbd>` : ''}`;
    tip.showPopover();
    const { offsetWidth: w, offsetHeight: h } = tip;
    tip.style.left = `${beside ? at.right + 12 : Math.max(8, Math.min(at.left + at.width / 2 - w / 2, innerWidth - w - 8))}px`;
    tip.style.top = `${beside ? at.top + at.height / 2 - h / 2 : at.bottom + h + 12 > innerHeight ? at.top - h - 8 : at.bottom + 8}px`;
  };
  const over = (e: Event) => {
    const b = (e.target as Element).closest?.<HTMLElement>('[title],[data-tip]') ?? undefined;
    if (b?.title) (b.dataset.tip = b.title), b.removeAttribute('title');
    if (b === on) return;
    hide();
    if (b?.dataset.tip && b.getAttribute('aria-expanded') !== 'true') (on = b), (wait = window.setTimeout(() => show(b), 350));
  };
  addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch') over(e); });
  addEventListener('focusin', (e) => { if ((e.target as Element).matches(':focus-visible')) over(e); });
  for (const what of ['pointerdown', 'keydown', 'focusout', 'wheel']) addEventListener(what, hide, { capture: true, passive: true });
}
