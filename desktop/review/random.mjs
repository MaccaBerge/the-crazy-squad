// Random landscapes: how long until the pictures are there, the one tried on, and used.
export default async ({ go, level, ev, log, args }) => {
  for (const a of args) {
    const how = JSON.parse(a);
    await go('/editor.html', 500); await level(how); await go('/editor.html', 1500); await ev(() => (review.ready(), review.wait(800)));
    log(`\nRandom landscapes, ${how.size}`, await ev(async () => {
      const t0 = performance.now(), pics = () => [...document.querySelectorAll('#side canvas[data-art^="land-idea:"]')], out = [];
      review.tool('land'), review.act('tab', 'random');
      const timed = async (f, most = 60000) => { const a = performance.now(); while (!f() && performance.now() - a < most) await review.wait(15); return Math.round(performance.now() - a); };
      await review.wait(20);
      for (let n = 1; n <= 4; n++) { await timed(() => pics().filter((c) => !c.classList.contains('making')).length >= n); out.push(Math.round(performance.now() - t0)); }
      const before = review.E().options.land; review.act('land-idea', '0');
      const tried = await timed(() => before.ready.has(0));
      await review.wait(600);
      const moving = await review.hover(1200), use = await review.settle(() => review.act('land-use'), 4000), undo = await review.settle(() => review.click('undo'), 2500);
      return JSON.stringify({ pictures: out, tried, moving, use, undo }, null, 1);
    }));
  }
};
