// The menus at the top of the screen. What is in them comes from the editor page (src/editor/appMenu.ts), so an update can
// change them. Here it becomes Electron's own kind of list, and only what is known to be harmless gets through.

const ROLES = new Set(['about', 'services', 'hide', 'hideOthers', 'unhide', 'quit', 'close', 'cut', 'copy', 'paste', 'selectAll', 'togglefullscreen', 'minimize', 'zoom', 'front', 'help', 'window']);
const word = (s) => String(s).slice(0, 80).replace(/&/g, '&&'); // a single & marks a letter to press on other computers

/** `pick(id)`: the page does it. `own`: what the app does itself, by name. */
export function template(list, { pick, own, keys = true }) {
  const items = (all) => all.flatMap((i) => {
    if (i === '-') return [{ type: 'separator' }];
    if (Array.isArray(i.items)) return [{ label: word(i.name), enabled: !i.off, submenu: items(i.items) }];
    if (i.role) return ROLES.has(i.role) ? [{ role: i.role }] : [];
    if (i.app) return Object.hasOwn(own, i.app) ? [{ label: word(i.name), click: () => own[i.app]() }] : [];
    const ticks = typeof i.on === 'boolean';
    return [{
      label: word(i.name), enabled: !i.off, ...(keys && i.keys ? { accelerator: String(i.keys) } : {}), ...(ticks ? { type: 'checkbox', checked: i.on } : {}),
      click: (item) => { if (ticks) item.checked = i.on; pick(String(i.id)); }, // the page says when the tick has moved
    }];
  });
  return list.map((m) => ({ label: word(m.name), ...(ROLES.has(m.role) ? { role: m.role } : {}), submenu: items(m.items) }));
}

/** What is there until the page has said what it wants, and with an editor from before it could. */
export const FIRST = [
  { name: 'Crazy Squad Editor', items: [{ role: 'about' }, { app: 'updates', name: 'Check for Updates…' }, '-', { role: 'services' }, '-', { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, '-', { role: 'quit' }] },
  { name: 'File', items: [{ app: 'folder', name: 'Show Shared Folder' }, { app: 'change-folder', name: 'Change Shared Folder…' }, '-', { role: 'close' }] },
  { name: 'Edit', items: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
  { name: 'View', items: [{ role: 'togglefullscreen' }] },
  { name: 'Window', role: 'window', items: [{ role: 'minimize' }, { role: 'zoom' }, '-', { role: 'front' }] },
];
