// What the Mac app's menus at the top of the screen hold. The app only draws them (desktop/menu.mjs), so a change here reaches
// everyone as an ordinary update. Text in and a list out; main.ts knows how things are now and does the work.

import type { CheckView } from './checkView';
import type { Changes, Command } from './shortcuts';
import { keysNow } from './shortcuts';
import type { ToolId } from './tools';

/** What the app does by itself: its shared folder and its updates. */
export type AppOwn = 'folder' | 'change-folder' | 'updates';
export type MenuItem = '-'
  /** Told to the page when it is chosen. `on`: has a tick or could have one. `off`: grey. `keys`: as Electron writes them. */
  | { id: MenuId; name: string; keys?: string; on?: boolean; off?: boolean }
  | { name: string; off?: boolean; items: MenuItem[] }
  /** Something every Mac app has, by Electron's name for it. */
  | { role: string }
  | { app: AppOwn; name: string };
export interface MenuList { name: string; /** A menu the Mac knows: it gives Help its search field. */ role?: 'help' | 'window'; items: MenuItem[] }

export type MenuId = Command | 'new' | 'rename' | 'open-file' | 'copy-level' | 'copy-file' | 'share' | 'older' | 'library' | 'plan' | 'stop' | 'keys' | 'news' | 'report' | `open:${number}` | `over:${CheckView}`;

/** The keys as the app takes them, or none for a key the Mac would show as another one: [ and ] move about on a Norwegian keyboard. */
export function menuKeys(keys: string): string | undefined {
  const [, held, key] = /^((?:mod\+)?(?:alt\+)?(?:shift\+)?)(.+)$/.exec(keys) ?? [], named = { Enter: 'Return', Backspace: 'Backspace', Delete: 'Delete', '+': 'Plus' }[key];
  const name = named ?? (/^([a-z\d]|F\d\d?|[-=,./#])$/.test(key ?? '') ? key.toUpperCase() : undefined);
  return name && held.replace('mod+', 'CommandOrControl+').replace('alt+', 'Alt+').replace('shift+', 'Shift+') + name;
}

export interface MenuState {
  changes: Changes;
  /** What is in front: the level, the art library, the game plan, the game, or a window that has to be closed first. */
  front: 'level' | 'library' | 'plan' | 'game' | 'window';
  levels: readonly string[]; open: number; tool: ToolId; tools: readonly { id: ToolId; name: string }[]; indoors: boolean;
  /** Somebody else has the level, so its name stays. */ frozen: boolean;
  /** There is a shared project to be in. */ joinable: boolean;
  /** It is in the shared project, which keeps older versions. */ shared: boolean;
  map: boolean; special: boolean; grid: boolean; light: boolean; hear: boolean; numbers: boolean; snap: boolean; over?: CheckView; views: readonly (readonly [CheckView, string])[];
}
/** What the art library has a use for. */
const IN_LIBRARY: ReadonlySet<MenuId> = new Set<MenuId>(['save', 'undo', 'redo', 'duplicate', 'turn', 'remove', 'find', 'zoom-in', 'zoom-out', 'fit']);
/** And the game plan. */
const IN_PLAN: ReadonlySet<MenuId> = new Set<MenuId>(['undo', 'redo', 'find']);

export function appMenu(s: MenuState): MenuList[] {
  const now = keysNow(s.changes);
  const item = (id: MenuId, name: string, more: { on?: boolean; off?: boolean } = {}): MenuItem => {
    const own = id in now ? now[id as Command] : [], shown = own.find((k) => k.startsWith('mod+')) ?? own[0], keys = shown && menuKeys(shown); // the kind of keys menus are known for, if there is a choice
    const works = s.front === 'level' || ((id === 'save' || id === 'report') && s.front === 'game') || (s.front === 'library' && IN_LIBRARY.has(id)) || (s.front === 'plan' && IN_PLAN.has(id));
    return { id, name, ...(keys ? { keys } : {}), ...(more.on === undefined ? {} : { on: more.on }), ...(more.off || !works ? { off: true } : {}) };
  };
  const role = (r: string): MenuItem => ({ role: r }), away = s.front !== 'level';
  return [
    { name: 'Crazy Squad Editor', items: [role('about'), { app: 'updates', name: 'Check for Updates…' }, '-', item('settings', 'Settings…'), '-', role('services'), '-', role('hide'), role('hideOthers'), role('unhide'), '-', role('quit')] },
    { name: 'File', items: [
      item('new', 'New Level…'), { name: 'Open Level', off: away, items: s.levels.map((name, i) => item(`open:${i}`, name, { on: i === s.open })) }, item('open-file', 'Open a Level File…'), '-',
      item('save', 'Save'), item('copy-file', 'Save a Copy as a File…'), item('copy-level', 'Make a Copy'), item('rename', 'Rename…', { off: s.frozen }), '-',
      item('share', 'Share…'), ...(s.shared ? [item('older', 'Older Versions…')] : []), '-',
      { app: 'folder', name: 'Show Shared Folder' }, { app: 'change-folder', name: 'Change Shared Folder…' }, '-', role('close'),
    ] },
    { name: 'Edit', items: [
      item('undo', 'Undo'), item('redo', 'Redo'), '-', role('cut'), role('copy'), role('paste'), role('selectAll'), '-',
      item('duplicate', 'Duplicate'), item('turn', 'Flip or Turn'), item('remove', 'Remove'), '-', item('find', 'Find Anything…'),
    ] },
    { name: 'View', items: [
      item('zoom-in', 'Zoom In'), item('zoom-out', 'Zoom Out'), item('fit', 'See the Whole Level'), '-',
      item('map', 'Level Map', { on: s.map }), item('special', 'Special Things', { on: s.special }), item('grid', 'Tile Grid', { on: s.grid }), item('light', "The Level's Light", { on: s.light }), item('hear', 'Hear the Level', { on: s.hear }), item('numbers', 'Performance Numbers', { on: s.numbers }),
      { name: 'Draw over the Level', off: away, items: s.views.map(([v, name]) => item(`over:${v}`, name, { on: v === s.over, off: s.indoors && v !== 'way' })) }, '-',
      role('togglefullscreen'),
    ] },
    { name: 'Tools', items: [
      ...s.tools.map((t) => item(`tool-${t.id}`, t.name, { on: t.id === s.tool })), '-',
      item('ground', s.indoors ? 'Lay Floor' : 'Paint Ground'), item('height', 'Raise and Lower Land', { off: s.indoors }), '-', item('snap', 'Snap to Grid', { on: s.snap }), '-', item('library', 'Art Library…'), item('plan', 'Game Plan…'),
    ] },
    { name: 'Level', items: [
      item('play', 'Play from Here'), item('start', 'Play from the Start'), s.front === 'game' ? { id: 'stop', name: 'Stop Playing' } : item('stop', 'Stop Playing', { off: true }), '-',
      item('checks', 'Checks'), item('level', s.indoors ? 'Room Settings' : 'Level Settings'),
    ] },
    { name: 'Window', role: 'window', items: [role('minimize'), role('zoom'), '-', role('front')] },
    { name: 'Help', role: 'help', items: [item('news', "What's New"), item('keys', 'Shortcuts'), ...(s.joinable ? ['-' as const, item('report', 'Report a Bug or an Idea…')] : [])] },
  ];
}
