import { expect, test, vi } from 'vitest';
import { FIRST, template } from './menu.mjs';

test('the page is told what was chosen, and a tick waits for its answer', () => {
  const pick = vi.fn(), [{ submenu }] = template([{ name: 'View', items: [{ id: 'grid', name: 'Tile & Grid', keys: '#', on: false }, '-', { name: 'More', items: [{ id: 'fit', name: 'Fit', off: true }] }] }], { pick, own: {} });
  expect(submenu[0]).toMatchObject({ label: 'Tile && Grid', accelerator: '#', type: 'checkbox', checked: false, enabled: true });
  const item = { checked: true }; // Electron has moved it already
  submenu[0].click(item);
  expect(item.checked).toBe(false);
  expect(pick).toHaveBeenCalledWith('grid');
  expect(submenu[2].submenu[0]).toMatchObject({ label: 'Fit', enabled: false });
});

test('only known roles and the app\'s own work get through', () => {
  const folder = vi.fn(), [{ submenu }] = template([{ name: 'File', items: [{ role: 'toggleDevTools' }, { role: 'close' }, { app: 'folder', name: 'Folder' }, { app: 'constructor', name: 'No' }] }], { pick() {}, own: { folder } });
  expect(submenu.map((i) => i.role ?? i.label)).toEqual(['close', 'Folder']);
  submenu[1].click();
  expect(folder).toHaveBeenCalledOnce();
});

test('there is a menu before the page has said anything', () => {
  const own = { updates() {}, folder() {}, 'change-folder'() {} };
  expect(template(FIRST, { pick() {}, own }).map((m) => m.submenu.length)).toEqual(FIRST.map((m) => m.items.length));
});
