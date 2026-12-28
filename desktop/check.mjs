// SQUAD_CHECK=1 (npm run check): the app tries itself out and quits, with 0 if all of it worked. Everything it writes goes in a folder of
// its own, so it can run on a Mac with real levels, and beside an open editor.

import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OLDER } from './files.mjs';
import { APP, pack, sha256 } from './updates.mjs';

/** Said when all of it worked. The exit code alone proves nothing (try.mjs). */
export const DONE = 'The whole check passed.';

/** A folder for the app's own files, with a shared folder already chosen in it. */
export function checkHome() {
  const home = mkdtempSync(join(tmpdir(), 'squad-check-')), folder = join(home, 'Shared'), artFolder = join(home, 'Art');
  for (const f of [folder, artFolder]) mkdirSync(f);
  writeFileSync(join(home, 'settings.json'), JSON.stringify({ folder, artFolder }));
  return home;
}

/** Adds new art from the inbox, shares a level, paints, saves, shares again, opens the app's page anew and plays: as a person would, with the mouse. */
export async function check(win, home, site) {
  const page = win.webContents, shared = join(home, 'Shared');
  const ask = (js) => page.executeJavaScript(js);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (what, test) => {
    for (let i = 0; i < 150; i++) { try { if (await test()) return console.log(`ok  ${what}`); } catch { /* not there yet */ } await wait(200); }
    throw new Error(`This never happened: ${what}`);
  };
  const click = (selector) => ask(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const water = (file) => file.ground.join('').split('~').length - 1;
  const saved = () => { const { levels, open } = JSON.parse(readFileSync(join(home, 'Work/levels.json'), 'utf8')); return levels[open]; };
  const inShared = () => readdirSync(shared).filter((f) => f.endsWith('.json'));
  const sharedLevel = () => JSON.parse(readFileSync(join(shared, inShared()[0]), 'utf8'));
  const share = async () => { await click('#prefsbtn'); await click('#prefs [data-page=mac]'); await click('#prefs [data-do=other]'); await click('#prefs header button'); };
  const copies = []; // levels saved as files, without the window that asks where
  page.session.on('will-download', (_e, file) => { const to = join(home, file.getFilename()); file.setSavePath(to); file.once('done', () => copies.push(to)); });
  const copy = async () => { await click('#lvl'); await click('[data-now] [data-m=more]'); await ask("[...document.querySelectorAll('.moremenu button')].find((b) => b.textContent.includes('as a file')).click()"); await click('#lvl'); };
  const paint = async () => {
    const [x, y] = await ask('(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2].map(Math.round); })()');
    const mouse = (type, x, y) => page.sendInputEvent({ type, x, y, button: 'left', clickCount: 1, ...(type === 'mouseMove' ? { modifiers: ['leftButtonDown'] } : {}) });
    mouse('mouseDown', x - 90, y);
    for (let i = -80; i <= 90; i += 10) { mouse('mouseMove', x + i, y); await wait(15); }
    mouse('mouseUp', x + 90, y);
  };
  const planned = () => ask("JSON.parse(localStorage.getItem('crazy-squad/plan'))?.plan.eps.length === 1");
  const planning = async () => {
    await click('#planbtn');
    await until('the game plan opens', () => ask("!!document.querySelector('#gameplan[open] [data-a=newep]')"));
    await click('#gameplan [data-a=newep]');
    await until('an episode is saved', planned);
    for (let n = 0; n < 5 && await ask("document.querySelector('#gameplan').open"); n++) await click('#gp-shut');
  };
  /** A pretended GitHub offers a good update, then one that never gets the editor up. */
  const updating = async () => {
    const build = async () => (await ask("fetch('/build.json').then((r) => r.json())")).build;
    const shown = () => ask("!document.getElementById('update').hidden"), before = JSON.stringify(saved());
    const publish = (n, change) => {
      const made = join(home, 'Made'), file = `site-${n}.bin`;
      cpSync(site.now(), made, { recursive: true });
      writeFileSync(join(made, 'build.json'), JSON.stringify({ build: n, date: new Date().toISOString(), news: n }));
      writeFileSync(join(made, 'notes.json'), JSON.stringify([{ build: n, date: new Date().toISOString(), in: 'editor', kind: 'new', title: `Note ${n}`, text: 'Something.' }, ...JSON.parse(readFileSync(join(made, 'notes.json'), 'utf8'))]));
      change?.(made);
      const packed = pack(made);
      rmSync(made, { recursive: true });
      site.online = { [file]: packed, 'update.json': JSON.stringify({ build: n, app: APP, file, sha256: sha256(packed) }) };
      return site.look();
    };
    const next = (await build()) + 1, settled = async () => (await ready()) && (await build()) === next && !(await shown());
    await publish(next);
    await until('an update is offered', shown);
    await click('#prefsbtn');
    await until('a window says so, with what it brings, over Settings too', () => ask(`[...document.querySelectorAll('#prefs[open] #offer:not([hidden]) li b')].map((b) => b.textContent).join() === 'Note ${next}'`));
    await click('#prefs header button');
    await until('and stays when Settings is closed', () => ask("!!document.querySelector('body > #offer:not([hidden])')"));
    await click('#offer [data-do=later]');
    await site.look();
    if (await ask("!document.getElementById('offer').hidden")) throw new Error('Later did not put the window away.');
    await click('#update');
    await until('the app turns to the update', settled);
    const told = () => ask("!document.getElementById('news').hidden");
    await until('it says that something is new', told);
    await click('#news');
    await until('what is new since last time stands first, alone', () => ask(`[...document.querySelectorAll('#prefs .fresh li b')].map((b) => b.textContent).join() === 'Note ${next}'`));
    if (await told()) throw new Error('What was read is still new.');
    await click('#prefs header button');
    await publish(next + 1, (made) => writeFileSync(join(made, 'editor.html'), '<p>Broken'));
    await until('a broken update is offered', shown);
    await click('#offer [data-do=update]');
    await until('the broken update is shown', () => ask("document.body.textContent === 'Broken'"));
    await until('the app goes back by itself', settled);
    if (JSON.stringify(saved()) !== before) throw new Error('An update changed the level.');
    await click('#from');
    await until('the game plays after an update', () => ask("!!document.getElementById('game')?.contentDocument?.querySelector('canvas')"));
  };
  /** A pretended GitHub. Returns the paths of the files that are sent there. */
  const putting = () => {
    const answers = { '/login/device/code': { device_code: 'd', user_code: 'ABCD-1234', expires_in: 60, interval: 1 }, '/login/oauth/access_token': { access_token: 'ghu_check', expires_in: 28800, refresh_token: 'ghr_check' }, '/user': { login: 'checker' }, '/pulls': [], '/git/ref/heads/main': { object: { sha: 'm' } }, '/git/trees/m': { tree: [] }, '/git/refs': {}, '/graphql': { data: {} } }, files = [];
    site.github = async (url, { method, body } = {}) => {
      const path = new URL(url).pathname.replace(/^\/repos\/[^/]+\/[^/]+/, ''), a = method === 'POST' && path === '/pulls' ? { number: 1 } : answers[path];
      if (path === '/graphql') files.push(...JSON.parse(body).variables.input.fileChanges.additions.map((f) => f.path));
      return new Response(JSON.stringify(a ?? {}), { status: a ? 200 : 404 });
    };
    return files;
  };
  /** Signs in there, and sends the art. */
  const sending = async () => {
    const files = putting();
    await click('#artlib [data-do=connect]');
    await until('the app is connected to GitHub', () => ask("!!document.querySelector('#artlib [data-do=send]')"));
    if (Buffer.from(readFileSync(join(home, 'github.key'), 'utf8'), 'base64').includes('ghu_check')) throw new Error('The key is not encrypted.');
    await click('#artlib [data-do=send]');
    await until('approved art is sent', () => files.length === 2 && ask("document.querySelector('#artlib .artwaits').textContent.includes('sent')"));
  };
  /** Codex saves a drawing in the inbox, and it is approved. */
  const art = async () => {
    const at = join(home, 'Art'), colour = readFileSync(join(at, 'squad-64.hex'), 'utf8').trim().split(/\s+/)[20].replace('#', '');
    const png = await ask(`(() => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 24; c.height = 30; x.fillStyle = '#${colour}'; x.fillRect(4, 6, 15, 20); x.clearRect(7, 9, 5, 3); return c.toDataURL().split(',')[1]; })()`);
    writeFileSync(join(at, 'inbox/check-box.json'), JSON.stringify({ format: 1, id: 'check-box', name: 'Check box', group: 'prop', frame: [24, 30], foot: [12, 24], blocks: [0.6, 0.6] }));
    writeFileSync(join(at, 'inbox/check-box.png'), Buffer.from(png, 'base64'));
    await until('new art is noticed', () => ask("!document.querySelector('#libbtn .badge').hidden"));
    await click('#libbtn');
    await until('new art follows the rules', () => ask("document.querySelector('#artlib [data-do=add]')?.disabled === false"));
    await click('#artlib [data-do=add]');
    await until('approved art is in the library folder', () => readdirSync(join(at, 'library/check-box')).length === 2 && !readdirSync(join(at, 'inbox')).length);
    await until('the window says so', () => ask("document.querySelector('#artlib header p').textContent.includes('is in the library')"));
    await click('#artlib [data-do=tab][data-v=library]');
    await until('the library shows it', () => ask("!!document.querySelector('#artlib .artwaits')"));
    if (await ask("!!document.querySelector('#artlib [data-do=connect]')")) await sending();
    await click('#artlib [data-do=close]');
  };
  /** Joins a pretended shared project with an invite, and shares the level that is open. */
  const joining = async () => {
    const me = { id: 'c', name: 'Checker', role: 'builder', access: { levels: 'all', create: true, restore: true, away: false, approve: false, art: false } }, levels = [], pine = JSON.stringify({ format: 1, id: 'check-pine', name: 'Check pine', group: 'prop', frame: [24, 30], foot: [12, 24], blocks: [0.6, 0.6], rev: 1 });
    let sent, png;
    site.project = async (url, { method, headers, body }) => {
      const path = new URL(url).pathname, sent_ = body ? JSON.parse(body) : {};
      if (path === '/join') return Response.json({ key: 'project_check', me });
      if (headers.Authorization !== 'Bearer project_check') return Response.json({ error: 'Who?' }, { status: 401 });
      if (method === 'PUT') levels.push({ id: path.split('/')[2], name: sent_.name, version: 1, by: me.name, at: 0, away: false, mayEdit: true });
      return Response.json(path === '/sync' ? { me, levels, yours: true, art: 1 } : path === '/art' ? [{ id: 'check-pine', rev: 1, sum: 'x' }] : path === '/art/check-pine' ? { text: pine, png } : path.endsWith('/sent') ? (sent = sent_) : { version: 1 });
    };
    png = readFileSync(join(home, 'Art/library/check-box/check-box.png')).toString('base64');
    process.env.SQUAD_PROJECT = 'https://project.test';
    page.reload();
    await wait(500);
    await until('the editor opens with a shared project', ready);
    await wait(300);
    await click('#lvl');
    await click('[data-m=openmore]');
    await click('.moremenu [data-row="1"]'); // the sample can be played, so it may go in the game
    await click('#sharebtn');
    await click('[data-m=join]');
    await ask("(() => { const f = document.querySelector('#prefs form'); f.querySelector('input').value = 'ABCD-2345-WXYZ-6789'; f.requestSubmit(); })()");
    await until('the invite is taken', () => ask("!!document.querySelector('#prefs [data-do=signout]')"));
    await click('#prefs header button');
    if (Buffer.from(readFileSync(join(home, 'project.key'), 'utf8'), 'base64').includes('project_check')) throw new Error('The key is not encrypted.');
    await click('#sharebtn');
    await click('[data-m=sharethis]');
    await until('a level is in the shared project', () => levels.length === 1 && JSON.parse(readFileSync(join(home, 'Work/levels.json'), 'utf8')).shared?.some((t) => t?.version === 1));
    await until('art approved elsewhere is here', () => readdirSync(join(home, 'Art/library/check-pine')).length === 2);
    await click('#share [data-m=file]');
    await until('a level in the shared project can be saved as a file too', () => copies.length === 2);
    if (await ask("window.desktop.github.who().then((w) => !w)")) return;
    // The same person as the admin, with the level approved.
    const files = putting();
    (me.role = 'admin'), Object.assign(me.access, { approve: true, art: true }), (levels[0].review = { state: 'approved', version: 1, by: me.name, at: 0 });
    await ask("dispatchEvent(new Event('online'))");
    await until('an approved level can be put in the game', () => ask("!!document.querySelector('#share [data-step=put]')"));
    await click('#share [data-step=put]');
    await until('the level is on GitHub', () => files.some((f) => f.startsWith('public/assets/levels/')) && sent?.number === 1);
  };
  /** The menus at the top, chosen from as with the mouse. */
  const menus = async () => {
    const find = (name, list = site.menu().items) => list.reduce((hit, i) => hit ?? (i.label === name && !i.submenu ? i : i.submenu && find(name, i.submenu.items)), undefined);
    const choose = (name) => find(name).click(), told = (test) => () => { const i = find('Tile Grid'); return i && test(i); };
    await until('the editor fills in the menus', () => !!find('Save') && find('Save').accelerator === 'CommandOrControl+S');
    await choose('Tile Grid');
    await until('a tick follows the level', told((i) => i.checked));
    await choose('Tile Grid');
    await until('and goes again', told((i) => !i.checked));
    await choose('Save');
    await until('Save says so', () => ask("document.getElementById('saved').textContent === 'Saved ✓'"));
    const levels = () => site.menu().items.flatMap((m) => m.submenu.items).find((i) => i.label === 'Open Level').submenu.items;
    levels()[1].click();
    await until('another level opens from the menu', () => levels()[1].checked && JSON.parse(readFileSync(join(home, 'Work/levels.json'), 'utf8')).open === 1);
    const before = JSON.stringify(saved()), changed = () => JSON.stringify(saved()) !== before;
    await choose('Select');
    page.selectAll(); // what the Mac's own item does
    await until('Select All in the menu chooses things', () => ask("document.getElementById('side').textContent.includes('things chosen')"));
    page.cut(); // what the role in the menu does
    await until('Cut in the menu takes what is chosen', changed);
    await choose('Undo');
    await until('Undo in the menu brings it back', () => !changed());
    await choose('Rename…');
    await until('Rename opens the name', () => ask("document.activeElement.id === 'lname'"));
    await page.insertText('Words');
    await choose('Undo');
    await until('Undo is for the words while typing', async () => !(await ask("document.activeElement.value")).includes('Words') && !changed());
    levels()[0].click();
    await until('the first level opens again', () => levels()[0].checked);
  };
  const ready = () => ask("!document.getElementById('loading') && !!window.desktop");
  try {
    await until('the editor opens', ready);
    await menus();
    await art();
    await share();
    await until('a level lands in the shared folder', () => inShared().length === 1 && water(sharedLevel()) >= 0);
    await copy();
    await until('a copy is saved as a file', () => copies.length === 1 && readFileSync(copies[0], 'utf8') === readFileSync(join(shared, inShared()[0]), 'utf8'));
    let wet = water(sharedLevel());
    await click('#lvl');
    await click('[data-tool=land]');
    await click('[data-act=ground][data-v=water]');
    await ask(`(() => { const s = document.querySelector('#brush-size'); s.value = '5'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await paint();
    await until('painted water is saved', () => water(saved()) > wet);
    await share();
    await until('sharing again keeps the version before it', () => water(sharedLevel()) > wet && readdirSync(join(shared, OLDER)).length === 1);
    wet = water(saved());
    page.reload();
    await wait(500);
    await until('the editor opens again', ready);
    await share();
    await wait(500);
    if (water(sharedLevel()) !== wet) throw new Error('The level changed when it was opened again.');
    await click('#from');
    await until('the game plays the level', () => ask("!!document.getElementById('game')?.contentDocument?.querySelector('canvas')"));
    await click('#stop');
    await planning();
    await updating();
    await click('#stop');
    if (!await planned()) throw new Error('An update lost the game plan.');
    await joining();
    if (process.env.SQUAD_PICTURES) await pictures(page, process.env.SQUAD_PICTURES, wait);
    console.log(DONE);
    return true;
  } catch (e) {
    console.error(e);
    return false;
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

/** SQUAD_PICTURES=<folder>: also keeps pictures of the game running, to look at how it is drawn on this Mac. */
async function pictures(page, folder, wait) {
  mkdirSync(folder, { recursive: true });
  await wait(6000);
  for (let i = 0; i < 6; i++) { writeFileSync(join(folder, `game-${i}.png`), (await page.capturePage()).toPNG()); await wait(150); }
}
