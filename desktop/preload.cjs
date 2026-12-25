// What the editor page can ask the app for (src/editor/desktop.ts). Nothing else of the Mac is within its reach.
const { contextBridge, ipcRenderer } = require('electron');

const now = (channel, ...args) => { // answered before the page goes on, so the last change is safe when the window closes
  const { value, error } = ipcRenderer.sendSync(channel, ...args);
  if (error) throw new Error(error);
  return value;
};
const later = async (channel, ...args) => {
  const { value, error } = await ipcRenderer.invoke(channel, ...args);
  if (error) throw new Error(error);
  return value;
};

contextBridge.exposeInMainWorld('desktop', {
  getItem: (key) => now('work:get', key),
  setItem: (key, text) => now('work:set', key, text),
  share: (name, text) => later('level:share', name, text),
  pick: () => later('level:pick'),
  /** The art folder: an inbox for new art, and the library (art.mjs). */
  art: {
    folder: () => later('art:folder'),
    choose: () => later('art:choose'),
    read: (where) => later('art:read', where),
    keep: (id, text, png) => later('art:keep', id, text, png),
    done: (names) => later('art:done', names),
    watch: (changed) => { ipcRenderer.on('art', () => changed()); },
  },
  /** The shared project (project.mjs). Its key stays in the app too. */
  project: {
    state: () => later('project:state'),
    ask: (method, path, body) => later('project:ask', method, path, body),
    join: (code) => later('project:join', code),
    admin: () => later('project:admin'),
    leave: () => later('project:leave'),
    address: () => later('project:address'),
    onInvite: (show) => { const look = () => later('project:invite').then((code) => { if (code) show(code); }); ipcRenderer.on('invite', look); return look(); },
  },
  /** GitHub (github.mjs). The key stays in the app. */
  github: {
    who: () => later('github:who'),
    connect: (client) => later('github:connect', client),
    cancel: () => later('github:cancel'),
    disconnect: () => later('github:disconnect'),
    send: (assets) => later('github:send', assets),
    put: (level) => later('github:put', level),
    show: (number) => later('github:show', number),
    /** Calls `show` with { who } or { error } when signing in ends. */
    onChange: (show) => { ipcRenderer.on('github', (_event, state) => show(state)); },
  },
  /** The menus at the top of the screen (menu.mjs). */
  menu: {
    show: (list) => later('menu:show', list),
    /** Calls `run` with the id of what was chosen. */
    onPick: (run) => { ipcRenderer.on('menu', (_event, id) => run(id)); },
    /** Undo or redo in the words being typed. */
    edit: (what) => later('menu:edit', what),
  },
  started: () => later('started'),
  /** Calls `show` with { ready, newApp } now and whenever it changes. */
  onUpdate: (show) => { ipcRenderer.on('update', (_event, state) => show(state)); return later('update:state').then(show); },
  update: () => later('update:use'),
});
