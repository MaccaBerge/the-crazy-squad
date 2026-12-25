// The game. args: levels as JSON. Loading, then standing and walking.
export default async ({ go, level, ev, log, profile, page, args }) => {
  for (const a of args) {
    const how = JSON.parse(a), { size, kind = 'Deep forest', ...more } = how;
    await go('/editor.html', 500); const r = await level(how);
    log(`\n${kind} ${size}, ${r.things} things ${JSON.stringify(more)}`);
    const t = Date.now(); await go('/?map=iso&level=draft', 6000);
    log('  loading, standing still for (ms from the start + how long):', await ev(() => review.tasks().filter((t) => t[1] >= 80).map((t) => t.join('+')).join(' ')));
    const walk = () => { const key = (type, code, keyCode) => dispatchEvent(Object.assign(new KeyboardEvent(type, { code, key: code.slice(-1).toLowerCase(), keyCode, bubbles: true }))), ways = [['KeyD', 68], ['KeyS', 83], ['KeyA', 65], ['KeyW', 87]]; let on; return review.run(4000, (n) => { const w = ways[Math.floor(n / 60) % 4]; if (on !== w) { if (on) key('keyup', ...on); key('keydown', ...w), (on = w); } }).then((r) => (key('keyup', ...on), r)); };
    const show = (n, m) => log(`  ${n.padEnd(9)} ${m.fps} fps, work ${m.work} / ${m.workSlow}, worst frame ${m.worst}`);
    show('standing', await ev(() => review.run(2000)));
    show('walking', process.env.PROF ? await profile(() => ev(walk), 22) : await ev(walk));
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${size}.png` });
  }
};
