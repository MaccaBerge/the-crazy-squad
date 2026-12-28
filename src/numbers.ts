// Performance numbers on screen, in the editor and in the game: how many frames a second, the longest one, and what holds
// them up. One choice for both. It asks for no frames of its own: it reads the clock of those the page draws anyway, and
// while it is off nothing is measured.

/** One frame: ms since the one before, and how much of that was our own code. */
export interface Beat { gap: number; work: number }
/** Longer than this, and a screen that shows 60 frames a second had to show the old picture again. */
const LATE = 25;
const KEPT = 5000, EVERY = 250; // ms: how far back it looks, and how often it is written

export interface Summary { fps: number; longest: number; /** The work of a usual frame. */ work: number; says: 'Smooth' | 'Small stutters' | 'Not smooth'; /** What the late frames waited for. */ why?: 'code' | 'graphics' }
/** `beats`: the last few seconds, oldest first. `fps` goes by the last second, the rest by all of them. */
export function sum(beats: readonly Beat[]): Summary | undefined {
  if (!beats.length) return undefined;
  let ms = 0, n = 0;
  while (n < beats.length && ms < 1000) ms += beats[beats.length - ++n].gap;
  const late = beats.filter((b) => b.gap > LATE), all = (of: readonly Beat[], what: keyof Beat) => of.reduce((a, b) => a + b[what], 0);
  const works = beats.map((b) => b.work).sort((a, b) => a - b), says = !late.length ? 'Smooth' : late.length <= beats.length / 20 ? 'Small stutters' : 'Not smooth';
  return { fps: Math.round((1000 * n) / ms), longest: Math.max(...beats.map((b) => b.gap)), work: works[works.length >> 1], says, ...(late.length ? { why: all(late, 'work') > all(late, 'gap') / 2 ? 'code' as const : 'graphics' as const } : {}) };
}

const KEY = 'crazy-squad/numbers';
export const numbersOn = () => { try { return localStorage.getItem(KEY) === 'on'; } catch { return false; } };

const INPUT = ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown'];
const COLOUR = { Smooth: '#86c95f', 'Small stutters': '#ffd75e', 'Not smooth': '#ff8a75' };
const WIDE = 216, HIGH = 40, TOP = 50; // the graph in px, and the ms at its top
let panel: HTMLElement | undefined, off = () => {};

function open() {
  const box = (panel = document.createElement('div')), beats: Beat[] = [], ask = window.requestAnimationFrame;
  box.id = 'numbers', box.popover = 'manual'; // the one way to lie over a window that is open
  box.style.cssText = `position:fixed;inset:76px auto auto 108px;margin:0;border:0;padding:8px 12px;width:${WIDE}px;box-sizing:content-box;border-radius:12px;background:#1c1d1ee6;color:#f0efec;font:13px/20px system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:pre;pointer-events:none`;
  box.innerHTML = `<b style="font-size:20px;line-height:28px"></b><canvas style="display:block;width:${WIDE}px;height:${HIGH}px;margin:4px 0"></canvas><span></span>`;
  const [head, graph, rest] = box.children as unknown as [HTMLElement, HTMLCanvasElement, HTMLElement], ctx = graph.getContext('2d')!;
  (graph.width = WIDE), (graph.height = HIGH);
  let last = 0, work = 0, kept = 0, wrote = 0, began = 0, over: Element | undefined;

  function write() {
    const s = sum(beats), front = [...document.querySelectorAll('dialog:modal')].pop();
    if (front !== over) (over = front), box.hidePopover(), box.showPopover();
    if (!s) return;
    head.textContent = `${s.fps} fps  ${s.says}`, (head.style.color = COLOUR[s.says]);
    rest.textContent = `Longest frame  ${Math.round(s.longest)} ms\nOur code  ${s.work.toFixed(1)} ms a frame\n${s.why ? `Waits for  ${s.why === 'code' ? 'our code' : 'graphics or computer'}` : 'Nothing holds it up'}`;
    ctx.clearRect(0, 0, WIDE, HIGH);
    beats.slice(-WIDE / 2).forEach(({ gap }, i) => { const h = Math.min(HIGH, (gap / TOP) * HIGH); (ctx.fillStyle = COLOUR[gap <= LATE ? 'Smooth' : gap <= 2 * LATE ? 'Small stutters' : 'Not smooth']), ctx.fillRect(i * 2, HIGH - h, 2, h); });
  }
  /** The first thing done in a frame. All that is done in one frame is told the same time. */
  function beat(now: number) {
    if (now === last) return;
    if (last) for (beats.push({ gap: now - last, work }), kept += now - last; kept > KEPT && beats.length > 1;) kept -= beats.shift()!.gap;
    (last = now), (work = 0);
    if (now - wrote > EVERY && !document.body.classList.contains('playing')) (wrote = now), write(); // over the game, the game's own shows
  }
  // Brushes and drags do their work as the pointer moves, before the frame.
  const before = () => { began = performance.now(); }, after = () => { if (began) (work += performance.now() - began), (began = 0); };
  // Nothing is drawn while the window is hidden, and that is no long frame.
  const anew = () => { (last = kept = 0), (beats.length = 0); };

  window.requestAnimationFrame = (f) => ask.call(window, (now) => { beat(now); const from = performance.now(); try { f(now); } finally { work += performance.now() - from; } });
  for (const what of INPUT) addEventListener(what, before, { capture: true, passive: true }), addEventListener(what, after, { passive: true });
  document.addEventListener('visibilitychange', anew);
  document.body.append(box), box.showPopover();
  off = () => {
    window.requestAnimationFrame = ask;
    for (const what of INPUT) removeEventListener(what, before, true), removeEventListener(what, after);
    document.removeEventListener('visibilitychange', anew);
    box.remove(), (panel = undefined);
  };
}
const follow = () => { if (numbersOn() !== !!panel) panel ? off() : open(); };

/** Remembers it, also for the game inside the editor. */
export function setNumbers(on: boolean) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* nowhere to remember it */ }
  follow();
}
/** Shows them if they were left on, and goes along when the other page switches them. */
export function startNumbers(changed = () => {}) {
  follow();
  addEventListener('storage', (e) => { if (e.key === KEY) follow(), changed(); });
}
