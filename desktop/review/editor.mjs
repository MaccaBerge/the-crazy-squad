// The editor, gesture by gesture. args: a level as JSON, then the groups to run (all without).
export default async ({ go, level, ev, log, profile, args }) => {
  const how = JSON.parse(args[0] ?? '{"size":128}'), only = args.slice(1), prof = !!process.env.PROF;
  await go('/editor.html', 600);
  const r = await level(how);
  log(`\n${how.kind ?? 'Deep forest'} ${how.size}, ${r.things} things`);
  const fresh = async () => { await go('/editor.html', 1500); await ev(() => (review.ready(), review.centre(), review.wait(1200))); };
  const show = (name, m) => log(`  ${name.padEnd(46)} ${m.fps !== undefined ? `${String(m.fps).padStart(3)} fps, work ${m.work} / ${m.workSlow}, gesture ${m.act} / ${m.actWorst}, worst frame ${m.worst}` : ''}${m.end ? ` | let go: ${JSON.stringify(m.end)}` : m.fps === undefined ? JSON.stringify(m) : ''}`);
  const one = async (name, f, ...a) => { try { show(name, prof ? await profile(() => ev(f, ...a)) : await ev(f, ...a)); } catch (e) { log(`  ${name}: ${e.message.split('\n')[0]}`); } };
  const groups = {
    async open() {
      const t = Date.now(); await go('/editor.html', 0); await ev(() => new Promise((r) => { const f = () => (window.editor ? r() : setTimeout(f, 5)); f(); })); log(`  open the editor: ${Date.now() - t} ms`);
      await fresh();
      await one('save now', () => review.settle(() => dispatchEvent(new KeyboardEvent('keydown', { key: 's', code: 'KeyS', metaKey: true, ctrlKey: true, bubbles: true }))));
      await one('open Checks', () => review.settle(() => review.click('checks')));
      await ev(() => review.click('checks'));
      await one('play (editor side)', () => review.settle(() => review.click('play'), 400));
      await ev(() => review.click('stop'));
      await one('copy the level', async () => { review.click('lvl'); [...document.querySelectorAll('#menu [data-now] [data-m=more]')][0].click(); await review.wait(100); const b = [...document.querySelectorAll('button')].find((b) => /Make a copy/.test(b.textContent)); return review.settle(() => b.click()); });
    },
    async move() {
      await fresh();
      for (const z of [0.3, 0.5, 1, 2, 4]) {
        const at = await ev((z) => review.zoomTo(z), z);
        await one(`hover in Select, ${at}×`, () => review.hover());
        await one(`move the view, ${at}×`, () => review.run(1500, (n) => review.view().dispatchEvent(new WheelEvent('wheel', { clientX: 700, clientY: 400, deltaX: Math.floor(n / 60) % 2 ? -14 : 14, deltaY: 7, bubbles: true, cancelable: true }))));
      }
    },
    async views() {
      await fresh();
      for (const z of [0.3, 0.5, 1, 2]) {
        const at = await ev((z) => review.zoomTo(z), z);
        for (const v of ['way', 'feet', 'order', 'height', 'dogs']) { await ev((v) => (review.over(v), review.wait(700)), v); await one(`${v}, moving, ${at}×`, () => review.run(1200, (n) => review.view().dispatchEvent(new WheelEvent('wheel', { clientX: 700, clientY: 400, deltaX: Math.floor(n / 60) % 2 ? -14 : 14, deltaY: 7, bubbles: true, cancelable: true })))); await ev((v) => review.over(v), v); }
        await ev(() => review.click('grid')); await one(`grid, moving, ${at}×`, () => review.run(1200, (n) => review.view().dispatchEvent(new WheelEvent('wheel', { clientX: 700, clientY: 400, deltaX: Math.floor(n / 60) % 2 ? -14 : 14, deltaY: 7, bubbles: true, cancelable: true })))); await ev(() => review.click('grid'));
      }
    },
    async land() {
      await fresh();
      for (const z of [0.5, 2]) {
        const at = await ev((z) => review.zoomTo(z), z);
        await ev(() => review.tool('land'));
        for (const [g, s] of [['trail', '5'], ['water', '5']]) { await ev(([g, s]) => (review.act('ground', g), review.act('size', s)), g, s); await one(`paint ${g}, size ${s}, ${at}×`, () => review.stroke()); await one('  undo', () => review.settle(() => review.click('undo'))); }
        await ev(() => (review.act('tab', 'height'), review.act('size', '5'))); await one(`pull land up, ${at}×`, async () => { const v = review, p = v.spot(0); v.ev('pointermove', p.x, p.y); v.ev('pointerdown', p.x, p.y); const r = await v.run(1500, (n) => v.ev('pointermove', p.x, p.y - 40 * Math.sin(n / 8), { buttons: 1 })); return { ...r, end: await v.settle(() => v.ev('pointerup', p.x, p.y - 20)) }; });
        await ev(() => review.act('tab', 'ground'));
        await ev(() => (review.act('ground', 'deep-floor'), review.act('size', 'fill'))); await one(`fill deep-floor, ${at}×: hover`, () => review.hover(1000));
      }
    },
    async erase() {
      await fresh();
      for (const z of [0.5, 2]) {
        const at = await ev((z) => review.zoomTo(z), z);
        await ev(() => { review.tool('erase'); });
        for (const size of [0, 5, 15, 100]) { await ev((s) => { review.E().options.eraser.size = s; review.E().options.eraser.what = 'things'; }, size); await one(`eraser size ${size}, hover, ${at}×`, () => review.hover(1200)); await one(`eraser size ${size}, stroke, ${at}×`, () => review.stroke(1200)); await one('  undo', () => review.settle(() => review.click('undo'))); }
      }
    },
    async place() {
      await fresh();
      for (const z of [0.5, 2]) {
        const at = await ev((z) => review.zoomTo(z), z);
        await ev(() => { review.tool('build'); }); await ev(() => { const b = document.querySelector('#side [data-act=thing]'); b.click(); }); await one(`a thing in the hand, ${at}×`, () => review.hover());
        await one(`put it down, ${at}×`, () => { const p = review.spot(3); review.ev('pointermove', p.x, p.y); return review.settle(() => { review.ev('pointerdown', p.x, p.y); review.ev('pointerup', p.x, p.y); }); });
        for (const t of ['enemies', 'effects', 'story', 'goals']) { await ev((t) => review.tool(t), t); await one(`${t} tool, hover, ${at}×`, () => review.hover(1000)); }
      }
    },
    async nature() {
      await fresh();
      for (const z of [0.5, 2]) {
        const at = await ev((z) => review.zoomTo(z), z);
        await ev(() => review.tool('nature')); await one(`choose an area to plant, 5 wide, ${at}×`, () => review.stroke());
        await one(`  hover over it, ${at}×`, () => review.hover(1000));
        await one('  a slider dragged', () => { const s = document.querySelector('#side input[type=range]'); return review.run(1500, (n) => { s.value = +s.min + (n * 7) % (s.max - s.min); s.dispatchEvent(new Event('input', { bubbles: true })); }); });
        await one('  plant it', () => review.settle(() => { const b = document.querySelector('#side [data-act="nat-plant"]'); b.click(); }));
        await one('  undo', () => review.settle(() => review.click('undo')));
        await one(`fill an area, ${at}×`, () => { document.querySelector('#side [data-act="nat-how"][data-v="fill"], #side [data-v="fill"]').click(); const p = review.spot(40); review.ev('pointermove', p.x, p.y); return review.settle(() => { review.ev('pointerdown', p.x, p.y); review.ev('pointerup', p.x, p.y); }); });
        await one(`  hover after, ${at}×`, () => (review.E().options.nature.cells.size, review.hover(1200)));
        log('   cells', await ev(() => review.E().options.nature.cells.size));
        await ev(() => (review.tool('select'), review.wait(100)));
      }
    },
    async choose() {
      await fresh();
      for (const z of [0.5, 2]) {
        const at = await ev((z) => review.zoomTo(z), z), key = { metaKey: true };
        await ev(() => review.tool('select'));
        await one(`a square round many, ${at}×`, async () => { const v = review; v.ev('pointermove', 330, 100, { metaKey: true }); v.ev('pointerdown', 330, 100, { metaKey: true }); const r = await v.run(1500, (n) => v.ev('pointermove', 330 + Math.min(600, n * 12), 100 + Math.min(600, n * 12), { metaKey: true, buttons: 1 })); return { ...r, end: await v.settle(() => v.ev('pointerup', 930, 700, { metaKey: true })) }; });
        log('   chosen', await ev(() => review.E().options.group.size));
        await one('  hover with them chosen', () => review.hover(1000));
        await one('  drag them', async () => { const v = review, { cam, options, doc } = v.E(), t = [...options.group].find((t) => t.kind.includes('spruce')) ?? [...options.group][0]; const p = { x: (((t.x - t.y) * 16 + (t.dx ?? 0) - (t.dy ?? 0)) * cam.scale + cam.origin.x) / cam.dpr, y: (((t.x + t.y + 1) * 8 - doc.level.grid.tiles[t.y * doc.level.grid.w + t.x].h * 16 - 3) * cam.scale + cam.origin.y) / cam.dpr }; v.ev('pointermove', p.x, p.y); v.ev('pointerdown', p.x, p.y); const r = await v.run(1200, (n) => v.ev('pointermove', p.x + n * 3, p.y + 6 * Math.sin(n / 5), { buttons: 1 })); return { ...r, end: await v.settle(() => v.ev('pointerup', p.x + 50, p.y)) }; });
        await ev(() => { if (review.E().doc.canUndo) review.click('undo'); });
        await one('  duplicate them', () => review.settle(() => document.querySelector('#side [data-act="group-copy"]').click()));
        await one('  undo', () => review.settle(() => review.click('undo')));
      }
      await one('choose everything (⌘A)', () => review.settle(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', metaKey: true, bubbles: true }))));
      await one('  hover with all chosen', () => review.hover(1200));
    },
    async copy() {
      await fresh();
      await ev(() => (review.tool('select'), review.zoomTo(0.5)));
      await one('pick an area', async () => { const v = review; v.E().doc; const { cam } = v.E(); v.click('in'); v.click('out'); v.E().options.copying = { ground: true, area: { x: v.E().doc.whole.grid.w / 2 - 12, y: v.E().doc.whole.grid.h / 2 - 12, w: 24, h: 24 } }; return v.hover(600); });
      await one('take a copy of 24 × 24 tiles', () => review.settle(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'c', code: 'KeyC', metaKey: true, bubbles: true }))));
      log('   in the hand:', await ev(() => !!review.E().options.copying.stamp));
      await one('the copy in the hand, hover, 0.5×', () => review.hover());
      await one('put it down', () => { const p = review.spot(3); review.ev('pointermove', p.x, p.y); return review.settle(() => { review.ev('pointerdown', p.x, p.y); review.ev('pointerup', p.x, p.y); }); });
      await one('undo', () => review.settle(() => review.click('undo')));
    },
    async settings() {
      await fresh();
      await ev(() => review.zoomTo(1));
      await ev(() => review.click('settings'));
      await one('the hour dragged', () => { const s = document.querySelector('#side input[type=range]'); if (!s) throw new Error('no slider'); return review.run(1500, (n) => { s.value = +s.min + (n % 40) / 40 * (s.max - s.min); s.dispatchEvent(new Event('input', { bubbles: true })); }); });
      await one('  let go', () => review.settle(() => document.querySelector('#side input[type=range]').dispatchEvent(new Event('change', { bubbles: true }))));
      await one('watch the day', () => { document.querySelector('#side [data-act=watchday]').click(); return review.run(2500); });
      await ev(() => document.querySelector('#side [data-act=watchday]')?.click());
      await one('rain', async () => { const { doc } = review.E(); doc.edit((l) => { l.weather = { ...l.weather, rain: 'storm' }; }); review.E().options.settings = 'weather'; await review.wait(4000); return review.run(1500); });
    },
  };
  for (const [name, f] of Object.entries(groups)) if (!only.length || only.includes(name)) { log(` ${name}`); try { await f(); } catch (e) { log(`  ${name} stopped: ${e.message.split('\n')[0]}`); } }
};
