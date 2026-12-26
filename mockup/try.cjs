const { chromium } = require('playwright');
module.exports = async (fn, size = { width: 1440, height: 870 }) => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: size });
  p.on('pageerror', (e) => console.log('ERR', e.message, (e.stack || '').slice(0, 600))); p.on('console', (m) => ['error','warning'].includes(m.type()) && !/GPU stall/.test(m.text()) && console.log('LOG', m.text().slice(0, 300)));
  p.setDefaultTimeout(6000); await p.goto('file://' + __dirname + '/dist/page.html'); await p.waitForFunction(() => window.mock, null, { timeout: 60000 }); await p.waitForTimeout(800);
  await fn(p, async (n) => { await p.waitForTimeout(500); await p.screenshot({ path: `/tmp/m-${n}.png` }); }); await b.close();
};
