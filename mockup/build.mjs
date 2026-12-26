// Builds the mockup as one page: node mockup/build.mjs
import { build } from 'vite'; import { readFileSync, writeFileSync, readdirSync } from 'node:fs'; import { join } from 'node:path';
const here = import.meta.dirname, dist = join(here, 'dist');
await build({ configFile: join(here, 'vite.config.ts'), logLevel: 'warn' });
const files = readdirSync(join(dist, 'assets')), read = (end) => readFileSync(join(dist, 'assets', files.find((f) => f.endsWith(end))), 'utf8');
let html = readFileSync(join(dist, 'index.html'), 'utf8').replace(/\s*<script[^>]*><\/script>/, '').replace(/\s*<link rel="stylesheet"[^>]*>/, '');
html = html.replace('</head>', () => `<style>${read('.css')}</style></head>`).replace('</body>', () => `<script type="module">${read('.js').replaceAll('</script', '<\\/script')}</script></body>`);
writeFileSync(join(dist, 'page.html'), html);
