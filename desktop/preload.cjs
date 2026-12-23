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
  started: () => later('started'),
  /** Calls `show` with { ready, newApp } now and whenever it changes. */
  onUpdate: (show) => { ipcRenderer.on('update', (_event, state) => show(state)); return later('update:state').then(show); },
  update: () => later('update:use'),
});
