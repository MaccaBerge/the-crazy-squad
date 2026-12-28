// The things that stood out, one after the other. The same plan runs in Electron (mac.mjs) and in a headless browser (here.mjs).
const forest = (size, more = {}) => ({ size, ...more }), hills = (size) => ({ size, kind: 'Highlands' });
export default async ({ go, level, ev, log, args }) => {
  const only = new Set(args), wants = (n) => !only.size || only.has(n), t0 = Date.now(), at = () => `${Math.round((Date.now() - t0) / 1000)} s`;
  const open = async (how) => { await go('/editor.html', 400); const r = await level(how); await go('/editor.html', 1200); await ev(() => (review.ready(), review.centre(), review.wait(900))); log(`\n[${at()}] ${how.kind ?? 'Deep forest'} ${how.size}, ${r.things} things`); };
  const tell = (name, m) => log(`  ${name.padEnd(44)} ${m && m.fps !== undefined ? `${String(m.fps).padStart(3)} fps, worst frame ${m.worst}, work ${m.work} / ${m.workSlow}, gesture ${m.act} / ${m.actWorst}${m.end ? `, after it ${m.end.worst} at once, stops ${m.end.stops}` : ''}` : JSON.stringify(m)}`);
  const one = async (name, f, ...a) => { try { tell(name, await ev(f, ...a)); } catch (e) { log(`  ${name}: ${String(e.message).split('\n')[0]}`); } };
  const pan = (ms) => review.run(ms, (n) => review.view().dispatchEvent(new WheelEvent('wheel', { clientX: 700, clientY: 400, deltaX: Math.floor(n / 60) % 2 ? -14 : 14, deltaY: 7, bubbles: true, cancelable: true })));

  // The first moments after a level opens, picture by picture, and what the graphics card still has to do after each.
  if (wants('open')) for (const how of [hills(512), forest(512)]) for (const z of [1, 0.5]) for (const wait of [0, 1]) {
    await go('/editor.html', 400), await level(how), await go('/editor.html', 1200);
    log(`  ${how.kind ?? 'Deep forest'} ${how.size}, just opened, moving, ${z}×${wait ? ', waiting for the graphics card' : ''}: ${await ev(async ([z, wait]) => {
      review.ready(), review.centre(); const gl = document.getElementById('screen').getContext('webgl'), out = []; await review.zoomTo(z);
      let last = performance.now(); const r = await review.run(2500, () => { const now = performance.now(); if (wait) gl.finish(); out.push(`${Math.round(now - last)}${wait ? `/${Math.round(performance.now() - now)}` : ''}`), (last = now); review.E().cam.x += 3; review.ev('pointermove', 600, 400); });
      return `${r.fps} fps, work ${r.work} / ${r.workSlow}; ${out.slice(0, 60).join(' ')}`;
    }, z, wait)}`);
  }
  if (wants('way')) for (const how of [hills(128), forest(128), hills(512)]) {
    await open(how);
    await one('nothing drawn over it, 0.5×', async () => { await review.zoomTo(0.5); return review.run(900, () => { review.E().cam.x += 3; review.ev('pointermove', 600, 400); }); });
    await one('Checks opened, ms until the answer', async () => { const a = performance.now(); review.click('checks'); while (/Looking the level over/.test(document.getElementById('side').textContent) && performance.now() - a < 30000) await review.wait(30); return Math.round(performance.now() - a); });
    for (const z of [0.3, 0.5, 1, 2]) { await ev((z) => review.zoomTo(z), z); await one(`where the squad can walk, moving, ${z}×`, pan, 900); }
    await ev(() => review.click('checks'));
    await ev(() => review.zoomTo(0.5)); await ev(() => review.click('grid')); await one('Grid, moving, 0.5×', pan, 900); await ev(() => review.click('grid'));
    for (const v of ['feet', 'order']) { await ev((v) => (review.over(v), review.wait(400)), v); await one(`${v}, moving, 0.5×`, pan, 900); await ev((v) => review.over(v), v); }
  }
  if (wants('land')) for (const how of [forest(128), forest(256), forest(512)]) {
    await open(how);
    for (const z of [0.5, 2]) {
      await ev((z) => (review.zoomTo(z)), z);
      await one(`hover in Select, ${z}×`, () => (review.tool('select'), review.hover(900)));
      for (const g of ['trail', 'water']) { await ev((g) => (review.tool('land'), review.act('ground', g), review.act('brush-size', '5')), g); await one(`paint ${g}, 5 wide, ${z}×`, () => review.stroke(1200)); }
      await ev(() => (review.act('tab', 'height'), review.act('brush-size', '5')));
      await one(`pull land up, 5 wide, ${z}×`, async () => { const v = review, p = v.spot(0); v.ev('pointermove', p.x, p.y); v.ev('pointerdown', p.x, p.y); const r = await v.run(1200, (n) => v.ev('pointermove', p.x, p.y - 40 * Math.sin(n / 8), { buttons: 1 })); return { ...r, end: await v.settle(() => v.ev('pointerup', p.x, p.y - 20)) }; });
      await ev(() => review.act('tab', 'ground'));
      await ev(() => { review.tool('build'); document.querySelector('#side [data-act=thing]').click(); }); await one(`a thing in the hand, ${z}×`, () => review.hover(900));
    }
  }
  if (wants('erase')) for (const how of [forest(128), forest(512)]) {
    await open(how);
    for (const z of [0.5, 1]) {
      await ev((z) => (review.zoomTo(z), review.tool('erase')), z);
      for (const ground of [false, true]) for (const size of [8, 50, 100]) {
        await ev(([ground, size]) => { Object.assign(review.E().options.eraser, { how: 'brush', ground, size }); return review.wait(300); }, ground, size);
        await one(`eraser over ${ground ? 'the ground' : 'things'}, ${size} wide, ${z}×`, () => review.hover(1200));
      }
      await ev(() => Object.assign(review.E().options.eraser, { ground: false, size: 100 }));
      await one(`erase things, 100 wide, ${z}×`, () => review.stroke(900));
      await ev(() => (review.click('undo'), review.wait(900)));
    }
  }
  if (wants('mark')) for (const how of [forest(128), forest(512)]) {
    await open(how);
    for (const z of [0, 0.5, 1]) { // 0: all of it
      const at = `${z || 'all of it, '}×`.replace(', ×', '');
      await ev((z) => (z ? (review.centre(), review.zoomTo(z)) : review.click('fit'), review.tool('erase'), review.act('eraser-how', 'shape'), review.wait(900)), z);
      await one(`draw round an area, ${at}`, () => { const at = (n) => ({ x: innerWidth * 0.42 + Math.cos(n / 14) * innerWidth * 0.2, y: innerHeight * 0.5 + Math.sin(n / 14) * innerHeight * 0.25 }), p = at(0); review.ev('pointermove', p.x, p.y); review.ev('pointerdown', p.x, p.y); let q = p; return review.run(1200, (n) => { q = at(Math.min(80, n * 2)); review.ev('pointermove', q.x, q.y, { buttons: 1 }); }).then(async (r) => ({ ...r, end: await review.settle(() => review.ev('pointerup', q.x, q.y), 900) })); });
      await one(`move it, ${at}`, () => { const c = { x: innerWidth * 0.42, y: innerHeight * 0.5 }; review.ev('pointermove', c.x, c.y); review.ev('pointerdown', c.x, c.y); let q = c; return review.run(1200, (n) => { q = { x: c.x + 120 * Math.sin(n / 20), y: c.y + 60 * Math.sin(n / 13) }; review.ev('pointermove', q.x, q.y, { buttons: 1 }); }).then(async (r) => ({ ...r, end: await review.settle(() => review.ev('pointerup', q.x, q.y), 900) })); });
      await one('  tick the ground', () => review.settle(() => review.act('eraser-ground'), 900));
      await one('  and off again', () => review.settle(() => review.act('eraser-ground'), 900));
      await one('  hold to look', () => review.settle(() => document.querySelector('#act [data-do=look]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), 1500));
      await one('  let go', () => review.settle(() => dispatchEvent(new PointerEvent('pointerup')), 900));
      await one('  erase it', () => review.settle(() => document.querySelector('#act [data-do=erase]').click()));
      await one('  undo', () => review.settle(() => review.click('undo')));
      await ev(() => review.act('eraser-how', 'patch'));
      await one(`point at patches, ${at}`, () => review.hover(1500));
    }
  }
  if (wants('size')) for (const how of [forest(64), forest(256), forest(480)]) {
    await open(how);
    await one(`${how.size} × ${how.size}: open the size`, () => review.settle(() => review.click('mapsize'), 900));
    const pull = (dir) => { const { cam, doc } = review.E(), g = doc.whole.grid, o = cam.origin, at = { x: (o.x + (g.w - g.h / 2) * 16 * cam.scale) / cam.dpr, y: (o.y + (g.w + g.h / 2) * 8 * cam.scale) / cam.dpr }; review.ev('pointermove', at.x, at.y); review.ev('pointerdown', at.x, at.y); let q = at; return review.run(1200, (n) => { const k = dir * Math.min(40, n); q = { x: at.x + k, y: at.y + k / 2 }; review.ev('pointermove', q.x, q.y, { buttons: 1 }); }).then(async (r) => ({ ...r, end: await review.settle(() => review.ev('pointerup', q.x, q.y), 4000) })); };
    await one('pull an edge in', pull, -1);
    await ev(() => (review.click('undo'), review.wait(300)));
    await one('pull it out, and the new land comes', pull, 1);
    await one('forest instead', () => review.settle(() => review.act('size-land', 'forest'), 4000));
    await one('make it', () => review.settle(() => review.act('size-make'), 4000));
    await one('undo', () => review.settle(() => review.click('undo'), 2000));
  }
  if (wants('copy')) for (const how of [forest(128), forest(256), forest(512)]) {
    await open(how);
    await ev(() => (review.tool('select'), review.zoomTo(0.5)));
    const key = ([k, code]) => new Promise((done) => { const a = performance.now(); dispatchEvent(new KeyboardEvent('keydown', { key: k, code, metaKey: true, bubbles: true })); requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => done(Math.round(performance.now() - a)); c.port2.postMessage(0); }); });
    await ev(() => { const g = review.E().doc.whole.grid, p = review.spot(0); review.ev('pointermove', p.x, p.y); review.E().options.copying = { ground: true, area: { x: g.w / 2 - 12, y: g.h / 2 - 12, w: 24, h: 24 } }; });
    await ev(key, 'c', 'KeyC').catch(() => {});
    await one('24 × 24 tiles in the hand, ms for each tile moved', async () => { const out = []; for (let i = 0; i < 3; i++) { const p = { x: innerWidth * 0.4 + i * 40, y: innerHeight / 2 }, a = performance.now(); review.ev('pointermove', p.x, p.y); await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); out.push(Math.round(performance.now() - a)); } return out; });
    await one('put down', () => { const p = { x: innerWidth * 0.4 + 80, y: innerHeight / 2 }; return review.settle(() => { review.ev('pointerdown', p.x, p.y); review.ev('pointerup', p.x, p.y); }, 1500); });
    await ev(() => { dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); review.click('undo'); return review.wait(600); });
    await one('100 things duplicated', async () => { const { doc, options } = review.E(), g = doc.whole.grid; dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await review.wait(200); options.group = new Set(doc.level.things.filter((t) => Math.abs(t.x - g.w / 2) < 9 && Math.abs(t.y - g.h / 2) < 9 && t.kind !== 'start').slice(0, 100)); await review.wait(100); return { chosen: options.group.size, ...(await review.settle(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', metaKey: true, bubbles: true })), 900)) }; });
    await one('everything chosen, ms for each picture', async () => { dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await review.wait(100); dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', metaKey: true, bubbles: true })); const out = []; for (let i = 0; i < 3; i++) { const a = performance.now(); review.ev('pointermove', 600 + i * 9, 400); await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); out.push(Math.round(performance.now() - a)); } return { chosen: review.E().options.group.size, ms: out }; });
  }
  if (wants('trail')) for (const how of [forest(64), forest(128), forest(512)]) {
    await open(how);
    for (const z of [0.5, 2]) {
      await ev((z) => (review.centre(), review.tool('land'), review.act('tab', 'trail'), review.zoomTo(z)), z);
      await one(`draw a trail, ${z}×`, () => review.stroke(1200));
      await one('  another arrangement, ms until it shows', async () => { const { trail } = review.E().options; review.act('trail-other'); const a = performance.now(); while (!trail.ready && performance.now() - a < 20000) await review.wait(4); return Math.round(performance.now() - a); });
      await one('  look at it, moving', pan, 900);
      await one('  make it', () => review.settle(() => review.act('trail-use')));
      await one('  undo', () => review.settle(() => review.click('undo')));
    }
  }
  if (wants('random')) for (const how of [forest(128), forest(512)]) {
    await open(how);
    await one('random landscapes: pictures, then tried on', async () => {
      const t0 = performance.now(), pics = () => [...document.querySelectorAll('#side canvas[data-art^="land-idea:"]')], out = [], until = async (f) => { while (!f() && performance.now() - t0 < 60000) await review.wait(15); return Math.round(performance.now() - t0); };
      review.tool('land'), review.act('tab', 'random'), await review.wait(20);
      for (let n = 1; n <= 4; n++) out.push(await until(() => pics().filter((c) => !c.classList.contains('making')).length >= n));
      const { land } = review.E().options, a = performance.now(); review.act('land-idea', '0'); await until(() => land.ready.has(0));
      return { pictures: out, tried: Math.round(performance.now() - a) };
    });
  }
  if (wants('game')) for (const how of [forest(128), forest(128, { near: 12, dogs: 40 }), forest(128, { near: 12, dogs: 150 }), forest(128, { lamps: 400, hour: 23, rain: 'storm', near: 12 }), forest(512), hills(512)]) {
    await go('/editor.html', 400); const r = await level(how), { size, kind = 'Deep forest', ...more } = how;
    log(`\n[${at()}] game: ${kind} ${size}, ${r.things} things ${JSON.stringify(more)}`);
    await go('/?map=iso&level=draft', 4500);
    tell('loading, stood still (when + ms)', await ev(() => review.tasks().filter((t) => t[1] >= 80).map((t) => t.join('+')).join(' ')));
    await one('standing', () => review.run(1500));
    await one('walking', () => { const key = (type, code, keyCode) => dispatchEvent(Object.assign(new KeyboardEvent(type, { code, key: code.slice(-1).toLowerCase(), keyCode, bubbles: true }))), ways = [['KeyD', 68], ['KeyS', 83], ['KeyA', 65], ['KeyW', 87]]; let on; return review.run(4000, (n) => { const w = ways[Math.floor(n / 60) % 4]; if (on !== w) { if (on) key('keyup', ...on); key('keydown', ...w), (on = w); } }).then((r) => (key('keyup', ...on), r)); });
  }
  log(`\ndone after ${at()}`);
};
