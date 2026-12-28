// The editor's shortcuts: what each one does, its usual keys, and the ones the person chose instead. No screen, so it has tests.

/** What a shortcut does, its group in Settings, and its usual keys. main.ts has the doing (`DO`). */
const LIST = {
  'tool-select': ['Select', 'Tools', '1'], 'tool-land': ['Land', 'Tools', '2'], 'tool-nature': ['Nature', 'Tools', '3'], 'tool-build': ['Build', 'Tools', '4'],
  'tool-enemies': ['Enemies', 'Tools', '5'], 'tool-goals': ['Goals', 'Tools', '6'], 'tool-story': ['Story', 'Tools', '7'], 'tool-effects': ['Effects', 'Tools', '8'], 'tool-erase': ['Erase', 'Tools', '9'],
  ground: ['Paint ground', 'Tools', 'g'], height: ['Raise and lower land', 'Tools', 'h'],
  smaller: ['Smaller brush', 'Brush', '['], bigger: ['Bigger brush', 'Brush', ']'], fill: ['Fill on or off', 'Brush', 'f'], auto: ['Automatic edges on or off', 'Brush', 'a'], plant: ['Plant the area you painted', 'Brush', 'Enter'],
  duplicate: ['Duplicate it', "What's picked", 'mod+d'], turn: ['Flip or turn it', "What's picked", 'r'], remove: ['Remove it', "What's picked", 'Backspace', 'Delete'],
  snap: ['Snap to grid on or off', "What's picked", 'n'],
  copy: ['Copy it', "What's picked", 'mod+c'], cut: ['Cut it', "What's picked", 'mod+x'], paste: ['Place what was copied', "What's picked", 'mod+v'],
  undo: ['Undo', 'Level', 'mod+z'], redo: ['Redo', 'Level', 'mod+shift+z'], save: ['Save now', 'Level', 'mod+s'], find: ['Find anything', 'Level', '/', 'mod+k'],
  level: ['Level settings', 'Level', 's'], checks: ['Checks', 'Level', 'w'], play: ['Play from here', 'Level', 'p'], start: ['Play from the start', 'Level', 'shift+p'],
  'zoom-in': ['Zoom in', 'View', '+', '='], 'zoom-out': ['Zoom out', 'View', '-'], fit: ['See the whole level', 'View', '0'],
  map: ['Level map on or off', 'View', 'm'], special: ['Signs on special things on or off', 'View', 't'], grid: ['Tile grid on or off', 'View', '#'], light: ["The level's light on or off", 'View', 'l'], hear: ['Hear the level on or off', 'View', 'k'], numbers: ['Performance numbers on or off', 'View', 'i'], settings: ['Settings', 'View', 'mod+,', '?'],
} as const satisfies Record<string, readonly [name: string, group: string, ...keys: string[]]>;

export type Command = keyof typeof LIST;
export const COMMANDS = Object.keys(LIST) as Command[];
export const GROUPS = ['Tools', 'Brush', "What's picked", 'Level', 'View'] as const;
export const nameOfCommand = (c: Command): string => LIST[c][0];
export const inGroup = (g: (typeof GROUPS)[number]) => COMMANDS.filter((c) => LIST[c][1] === g);
export const usual = (c: Command): string[] => LIST[c].slice(2);

/** Only what differs from the usual keys. An empty list: that shortcut is off. */
export type Changes = Partial<Record<Command, string[]>>;

type Press = Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'> & Partial<Pick<KeyboardEvent, 'getModifierState'>>;
/**
 * The keys held down, as text: `mod+shift+z`. `mod` is ⌘ or Ctrl. A sign is known by itself, however the keyboard makes it:
 * `/` is one key in the US and Shift 7 in Norway. Undefined while only ⌘, ⌥ or ⇧ is down.
 */
export function pressed(e: Press): string | undefined {
  if (['Shift', 'Alt', 'AltGraph', 'Meta', 'Control', 'CapsLock', 'Fn', 'Process', 'Unidentified', ''].includes(e.key)) return undefined;
  const altGr = e.ctrlKey && e.altKey && !!e.getModifierState?.('AltGraph'); // Windows says Ctrl + Alt for the key that makes [ and ]
  const mod = e.metaKey || (e.ctrlKey && !altGr) ? 'mod+' : '', letter = /^Key([A-Z])$/.exec(e.code)?.[1].toLowerCase(), digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1];
  const join = (key: string, alt = e.altKey, shift = e.shiftKey) => `${mod}${alt ? 'alt+' : ''}${shift ? 'shift+' : ''}${key}`;
  if (e.key === ' ') return join('Space');
  if (e.key.length > 1 && e.key !== 'Dead') return join(e.key);
  const key = e.key.toLowerCase();
  if (letter && !altGr && (e.altKey || !/^[!-~]$/.test(key))) return join(letter); // ⌥A types å, and a Greek keyboard types α
  if (e.key === 'Dead' || (e.altKey && !altGr && !/^[!-~]$/.test(key))) return digit ? join(digit, true, false) : undefined; // ⌥2 types ™
  return key.toLowerCase() !== key.toUpperCase() ? join(key, e.altKey && !altGr) : `${mod}${key}`;
}

const SIGNS: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', PageUp: 'Page Up', PageDown: 'Page Down' };
const MAC: Record<string, string> = { Enter: 'Return', Backspace: '⌫', Delete: '⌦' };
/** The keys one by one, as this kind of computer writes them. */
export function caps(keys: string, mac: boolean): string[] {
  const parts = keys.endsWith('+') ? [...keys.slice(0, -1).split('+').filter(Boolean), '+'] : keys.split('+'), last = parts.pop()!;
  const key = (mac && MAC[last]) || SIGNS[last] || (last.length === 1 ? last.toUpperCase() : last), held = (m: string, name: string) => (parts.includes(m) ? [name] : []);
  return mac ? [...held('alt', '⌥'), ...held('shift', '⇧'), ...held('mod', '⌘'), key] : [...held('mod', 'Ctrl'), ...held('alt', 'Alt'), ...held('shift', 'Shift'), key];
}
/** All together: ⇧⌘Z, or Ctrl + Shift + Z. */
export const written = (keys: string, mac: boolean) => caps(keys, mac).join(mac ? '' : ' + ');

/** Why these keys can't be chosen, or undefined. */
export function taken(keys: string): string | undefined {
  const key = keys.replace(/^(mod\+)?(alt\+)?(shift\+)?(?=.)/, '');
  if (key === 'Escape' || key === 'Space' || key === 'Tab' || key.startsWith('Arrow')) return 'always does the same';
  if (/^mod\+(alt\+)?(shift\+)?[qwtnhmar]$/.test(keys)) return 'belongs to the computer';
  return undefined;
}

/** The keys of every shortcut now. Chosen keys win: a usual key that was given to something else is gone from here. */
export function keysNow(changes: Changes): Record<Command, string[]> {
  const chosen = new Set(Object.values(changes).flat());
  return Object.fromEntries(COMMANDS.map((c) => [c, changes[c] ?? usual(c).filter((k) => !chosen.has(k))])) as Record<Command, string[]>;
}
export const whose = (keys: string, changes: Changes): Command | undefined => { const now = keysNow(changes); return COMMANDS.find((c) => now[c].includes(keys)); };

const same = (a: string[], b: string[]) => a.length === b.length && a.every((k) => b.includes(k));
/** Gives a shortcut these keys, and takes them from any other that was given them. */
export function give(changes: Changes, to: Command, keys: string[]): Changes {
  const next: Changes = {};
  for (const c of COMMANDS) {
    const own = c === to ? [...new Set(keys)] : changes[c]?.filter((k) => !keys.includes(k));
    if (own && !same(own, usual(c))) next[c] = own;
  }
  return next;
}

const KEY = 'crazy-squad/editor-keys';
export function readChanges(storage: Pick<Storage, 'getItem'>): Changes {
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? '{}') as Record<string, unknown>, used = new Set<string>();
    // A shortcut can go away in a later version, and two never share keys.
    return Object.fromEntries(COMMANDS.flatMap((c) => {
      const keys = saved?.[c];
      return Array.isArray(keys) ? [[c, keys.filter((k): k is string => typeof k === 'string' && !!k && !taken(k) && !used.has(k) && !!used.add(k))]] : [];
    }));
  } catch { return {}; }
}
export const writeChanges = (storage: Pick<Storage, 'setItem'>, changes: Changes) => storage.setItem(KEY, JSON.stringify(changes));
