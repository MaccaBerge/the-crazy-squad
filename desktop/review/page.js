// Runs in the page. What the review measures: made-up levels, and gestures done by script. Nothing the person has made is touched.
window.review = (() => {
  const stood = [];
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => stood.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true }); } catch { /* not in this browser */ }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const mod = (p) => import(/* @vite-ignore */ p);
  const raf = requestAnimationFrame.bind(window);
  let work = 0, long = 0;
  window.requestAnimationFrame = (f) => raf((n) => { const a = performance.now(); try { f(n); } finally { const d = performance.now() - a; (work += d), (long = Math.max(long, d)); } });
  const q = (l, k) => +([...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * k))] ?? 0).toFixed(1);
  /** Lets it run and does `act` in every frame. ms between pictures, and ms the script worked for each: the gesture and the drawing. */
  const run = (ms, act) => new Promise((done) => {
    const gaps = [], works = [], acts = [], began = performance.now();
    let last = 0, n = 0;
    const go = (now) => {
      if (last) gaps.push(now - last), works.push(work);
      (last = now), (work = 0);
      if (now - began >= ms && gaps.length > 2) return done({ fps: Math.round((1000 * gaps.length) / gaps.reduce((a, b) => a + b, 0)), slow: q(gaps, 0.95), worst: q(gaps, 1), work: q(works, 0.5), workSlow: q(works, 0.95), act: q(acts, 0.5), actWorst: q(acts, 1), n: gaps.length });
      const a = performance.now();
      act?.(n++);
      const d = performance.now() - a;
      acts.push(d), (work += d);
      raf(go);
    };
    raf(go);
  });
  /** What comes after something is done once: the longest the page stands still, and all of it, in the time saving and Checks take to come. */
  const settle = async (act, ms = 2600) => {
    await wait(50);
    const t0 = performance.now(); await act(); const first = performance.now() - t0;
    let worst = first, last = performance.now(), total = first; const stops = first > 30 ? [[0, Math.round(first)]] : [];
    // One channel for all of it: a new one each time leaves so much to clean up that the cleaning is what is measured.
    const c = new MessageChannel(); let turn; c.port1.onmessage = () => turn();
    while (performance.now() - t0 < ms) { await new Promise((r) => { turn = r; c.port2.postMessage(0); }); const now = performance.now(), d = now - last; if (d > 30) (total += d), stops.push([Math.round(last - t0), Math.round(d)]); (worst = Math.max(worst, d)), (last = now); }
    return { first: +first.toFixed(1), worst: Math.round(worst), total: Math.round(total), stops: stops.slice(0, 12).map((s) => s.join('+')).join(' ') };
  };
  const dice = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32;

  /** A level as the Random tab makes it, with dogs, lamps, sounds and gates as wished. */
  async function level({ size = 128, kind = 'Deep forest', dogs = 0, near = 0, lamps = 0, rain, wind, hour, sounds = 0, treats = 0, walk = false }) {
    const [lf, ls] = await Promise.all([mod('/src/world/levelFile.ts'), mod('/src/editor/landscape.ts')]);
    const l = lf.newPainterly(`${kind} ${size}`, size), a = performance.now();
    ls.settleIn(l, ls.landscape(l, ls.lookFor(kind, 11, true, true)));
    const made = performance.now() - a, roll = dice(5), start = l.things.find((t) => t.kind === 'start'), g = l.grid;
    // The squad starts in the middle, where there is most round it.
    let best;
    const free = (x, y) => { const t = g.tiles[y * size + x]; return x >= 0 && y >= 0 && x < size && y < size && t && !t.water && !t.ramp && t.ground === 'grass'; };
    for (let r = 0; r < size / 2 && !best; r++) for (let y = -r; y <= r && !best; y++) for (let x = -r; x <= r; x++) if (Math.max(Math.abs(x), Math.abs(y)) === r && free((size >> 1) + x, (size >> 1) + y)) { best = { x: (size >> 1) + x, y: (size >> 1) + y }; break; }
    Object.assign(start, best);
    l.things = l.things.filter((t) => t.kind === 'start' || Math.abs(t.x - best.x) > 1 || Math.abs(t.y - best.y) > 1);
    const taken = new Set(l.things.map((t) => t.y * size + t.x));
    const put = (n, reach, what) => { for (let i = 0, k = 0; i < n && k < n * 60; k++) { const x = reach ? Math.round(best.x + (roll() - 0.5) * 2 * reach) : Math.floor(roll() * size), y = reach ? Math.round(best.y + (roll() - 0.5) * 2 * reach) : Math.floor(roll() * size); if (!free(x, y) || taken.has(y * size + x)) continue; taken.add(y * size + x), l.things.push({ ...what(i, x, y), x, y }), i++; } };
    const kinds = ['heavy-gunner', 'k9-cop', 'long-shot', 'bruiser', 'mad-bomber'];
    put(near, 14, (i) => ({ kind: kinds[i % 5] }));
    put(dogs, 0, (i, x, y) => ({ kind: kinds[i % 5], ...(walk ? { dog: { walk: [[Math.min(size - 1, x + 3), y]], round: true } } : {}) }));
    put(lamps, 0, (i) => ({ kind: i % 6 ? 'lantern' : 'campfire', lamp: { reach: 100, bright: 100, steady: false } }));
    put(sounds, 0, () => ({ kind: 'sound-river' }));
    put(treats, 0, () => ({ kind: 'treat' }));
    if (hour !== undefined) l.light = { ...l.light, time: hour };
    if (rain) l.weather = { ...l.weather, rain };
    if (wind) l.weather = { ...l.weather, wind };
    return { l, lf, made };
  }
  async function keep(how) {
    const { l, lf, made } = await level(how), f = lf.writeLevel(l);
    localStorage.setItem('crazy-squad/editor', JSON.stringify({ levels: [f], open: 0 })), sessionStorage.setItem('crazy-squad/draft', JSON.stringify(f));
    addEventListener('pagehide', (e) => e.stopImmediatePropagation(), true);
    return { things: l.things.length, made: Math.round(made), text: JSON.stringify(f).length };
  }

  // ---------- the editor ----------
  const view = () => document.getElementById('view'), E = () => window.editor;
  function ready() { const v = view(); v.setPointerCapture = () => {}; v.releasePointerCapture = () => {}; }
  const ev = (type, x, y, how = {}) => view().dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', buttons: type === 'pointermove' ? 0 : 1, ...how }));
  const zoomTo = async (want) => { const { cam } = E(); for (let i = 0; i < 14; i++) { const s = cam.scale / cam.dpr; if (Math.abs(s - want) < 0.01) break; const b = s > want ? 'out' : 'in'; document.getElementById(b).click(); const t = cam.scale / cam.dpr; if (t === s || (s > want) !== (t >= want)) break; } await wait(300); return +(cam.scale / cam.dpr).toFixed(2); };
  const centre = () => { const { cam, doc } = E(), s = doc.whole.things.find((t) => t.kind === 'start'); cam.x = (s.x - s.y) * 16; cam.y = (s.x + s.y) * 8; cam.keepIn(doc.whole.grid); };
  /** A round path of the pointer over the part no panel covers. */
  const spot = (n, wide = 0.22) => ({ x: innerWidth * 0.42 + Math.cos(n / 23) * innerWidth * wide, y: innerHeight * 0.5 + Math.sin(n / 17) * innerHeight * wide });
  const hover = (ms = 1500) => run(ms, (n) => { const p = spot(n); ev('pointermove', p.x, p.y); });
  const stroke = async (ms = 1500, how = {}) => {
    let p = spot(0); ev('pointermove', p.x, p.y, how); ev('pointerdown', p.x, p.y, how);
    const r = await run(ms, (n) => { p = spot(n); ev('pointermove', p.x, p.y, { buttons: 1, ...how }); });
    const end = await settle(() => ev('pointerup', p.x, p.y, how));
    return { ...r, end };
  };
  const click = (id) => document.getElementById(id).click();
  const tool = (id) => document.querySelector(`#rail [data-tool=${id}]`).click();
  const act = (what, v) => { const b = document.querySelector(v === undefined ? `#side [data-act="${what}"]` : `#side [data-act="${what}"][data-v="${v}"]`); if (!b) throw new Error(`no button ${what} ${v ?? ''}`); b.click(); };
  const over = (v) => { const b = document.querySelector('#overs [data-over]') ? 0 : (click('viewbtn'), 1); document.querySelector(`#overs [data-over=${v}]`).click(); if (b || !document.getElementById('views').hidden) click('viewbtn'); };
  return { tasks: () => stood, wait, run, settle, keep, level, ready, ev, zoomTo, centre, spot, hover, stroke, click, tool, act, over, E, view, mod };
})();
