// The driver for a computer without Electron: node desktop/review/here.mjs <plan.mjs> [args]
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.env.URL ?? 'http://localhost:5297', page0 = readFileSync(new URL('./page.js', import.meta.url), 'utf8');
const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: +(process.env.W ?? 1440), height: +(process.env.H ?? 870) }, deviceScaleFactor: +(process.env.DPR ?? 1) }), page = await ctx.newPage();
await page.addInitScript(page0);
// DRY=1: the graphics card is asked for nothing, so what is left is the work of the script. Without a graphics card the rest says little.
if (process.env.DRY) await page.addInitScript(() => { for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) if (C.prototype[f]) C.prototype[f] = () => {}; const get = WebGLRenderingContext.prototype.getExtension; WebGLRenderingContext.prototype.getExtension = function (n) { const e = get.call(this, n); if (e && /instanced/i.test(n)) e.drawElementsInstancedANGLE = e.drawArraysInstancedANGLE = () => {}; return e; }; });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message)), page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300)); });
page.setDefaultTimeout(0);
const cdp = await ctx.newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
/** What the script spent its time on while `f` ran. */
const profile = async (f, top = 14) => {
  await cdp.send('Profiler.start'); const r = await f(); const { profile: p } = await cdp.send('Profiler.stop');
  const self = new Map(), total = new Map(), nodes = new Map(p.nodes.map((n) => [n.id, n])), name = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.replace(/.*\/src\//, '').replace(/\?.*/, '').replace(/.*node_modules\//, '')}:${n.callFrame.lineNumber + 1}`;
  const parent = new Map(); for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  p.samples.forEach((id, i) => { const d = (p.timeDeltas[i] ?? 0) / 1000; self.set(name(nodes.get(id)), (self.get(name(nodes.get(id))) ?? 0) + d); const seen = new Set(); for (let k = id; k !== undefined; k = parent.get(k)) { const m = name(nodes.get(k)); if (!seen.has(m)) seen.add(m), total.set(m, (total.get(m) ?? 0) + d); } });
  const show = (m) => [...m].filter(([k]) => !/^\((idle|program|root)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, top).map(([k, v]) => `      ${v.toFixed(0).padStart(6)} ms  ${k}`).join('\n');
  console.log(`   self:\n${show(self)}\n   with what it calls:\n${show(total)}`);
  return r;
};
const go = async (path, ms = 1500) => { await page.goto(url + path); await page.waitForTimeout(ms); };
/** A level, kept on disk so it is made once. */
const level = async (how) => {
  const file = `/tmp/review-${JSON.stringify(how).replace(/[^a-z0-9]+/gi, '-')}.json`;
  if (!existsSync(file)) { const { l, r } = await page.evaluate(async (how) => { const r = await review.keep(how); return { r, l: localStorage.getItem('crazy-squad/editor') }; }, how); writeFileSync(file, JSON.stringify({ r, l })); }
  const { r, l } = JSON.parse(readFileSync(file, 'utf8'));
  await page.evaluate((l) => { localStorage.setItem('crazy-squad/editor', l), sessionStorage.setItem('crazy-squad/draft', JSON.stringify(JSON.parse(l).levels[0])), addEventListener('pagehide', (e) => e.stopImmediatePropagation(), true); }, l);
  return r;
};
const plan = await import(resolve(process.argv[2]));
try { await plan.default({ go, level, ev: (f, ...a) => page.evaluate(f, a.length > 1 ? a : a[0]), profile, page, args: process.argv.slice(3), log: console.log }); } catch (e) { console.log('FAILED', e.message.slice(0, 1200)); }
await b.close();
