// The folders levels are kept in. A change is a small step that says what moved where, not the whole list, so two people can tidy
// at the same time. The service and the editor take the same steps the same way: the editor shows its own at once, and sends them.

export const COLOURS = ['green', 'blue', 'teal', 'orange', 'pink', 'yellow'] as const;
export type Colour = (typeof COLOURS)[number];
export interface Folder { id: string; name: string; colour: Colour; /** By id, in order. Some may be on another Mac only, or put away. */ levels: string[] }
/** `loose`: levels in no folder, as far as someone has put them in order. */
export interface Folders { list: Folder[]; loose: string[] }
/** `before`: what it goes in front of. Without it, or when that has gone, it goes last. `folder` '' is no folder. */
export type FolderStep =
  | { do: 'folder'; id: string; name: string; colour: Colour }
  | { do: 'order'; id: string; before?: string }
  | { do: 'drop'; id: string }
  | { do: 'put'; level: string; folder: string; before?: string };

const MOST_FOLDERS = 200, MOST_LEVELS = 5000, LONGEST = 40;
export const noFolders = (): Folders => ({ list: [], loose: [] });
const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{8,40}$/.test(v);

/** What came from elsewhere, or nothing if it is not a step. */
export function readStep(v: unknown): FolderStep | undefined {
  const s = (typeof v === 'object' && v ? v : {}) as Record<string, unknown>, before = isId(s.before) ? { before: s.before } : {};
  if (s.do === 'put') return isId(s.level) && (s.folder === '' || isId(s.folder)) ? { do: 'put', level: s.level, folder: s.folder, ...before } : undefined;
  if (!isId(s.id)) return;
  if (s.do === 'order') return { do: 'order', id: s.id, ...before };
  if (s.do === 'drop') return { do: 'drop', id: s.id };
  const name = typeof s.name === 'string' ? s.name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, LONGEST) : '', colour = COLOURS.find((c) => c === s.colour);
  if (s.do === 'folder' && name && colour) return { do: 'folder', id: s.id, name, colour };
}

const insert = <T>(list: T[], v: T, at: number) => { list.splice(at < 0 ? list.length : at, 0, v); };

/** The folders after these steps. One that makes no sense any more, because of what someone else did, does nothing. */
export function stepped(from: Folders, steps: readonly FolderStep[]): Folders {
  if (!steps.length) return from;
  const now: Folders = { list: from.list.map((f) => ({ ...f, levels: [...f.levels] })), loose: [...from.loose] }, find = (id: string) => now.list.find((f) => f.id === id);
  let count = now.list.reduce((n, f) => n + f.levels.length, now.loose.length);
  for (const s of steps) {
    if (s.do === 'put') {
      const to = s.folder ? find(s.folder)?.levels : now.loose;
      if (!to || s.before === s.level) continue;
      for (const l of [now.loose, ...now.list.map((f) => f.levels)]) { const i = l.indexOf(s.level); if (i >= 0) l.splice(i, 1), count--; }
      if (count < MOST_LEVELS) insert(to, s.level, s.before ? to.indexOf(s.before) : -1), count++;
      continue;
    }
    const f = find(s.id);
    if (s.do === 'folder') {
      if (f) (f.name = s.name), (f.colour = s.colour); else if (now.list.length < MOST_FOLDERS) now.list.push({ id: s.id, name: s.name, colour: s.colour, levels: [] });
    } else if (f && !(s.do === 'order' && s.before === s.id)) {
      now.list.splice(now.list.indexOf(f), 1);
      if (s.do === 'order') insert(now.list, f, now.list.findIndex((k) => k.id === s.before)); else now.loose.push(...f.levels); // its levels are never lost
    }
  }
  return now;
}

/** The steps that make these folders from none. */
export const stepsTo = (f: Folders): FolderStep[] => [
  ...f.list.map(({ id, name, colour }): FolderStep => ({ do: 'folder', id, name, colour })),
  ...[...f.list, { id: '', levels: f.loose }].flatMap((k) => k.levels.map((level): FolderStep => ({ do: 'put', level, folder: k.id }))),
];

/** The steps that take back a step. `from`: the folders before it. */
export function back(from: Folders, s: FolderStep): FolderStep[] {
  const next = <T>(list: T[], v: T) => list[list.indexOf(v) + 1];
  if (s.do === 'put') {
    const f = from.list.find((k) => k.levels.includes(s.level)), before = next(f?.levels ?? from.loose, s.level);
    return [{ do: 'put', level: s.level, folder: f?.id ?? '', ...((f || from.loose.includes(s.level)) && before ? { before } : {}) }];
  }
  const f = from.list.find((k) => k.id === s.id);
  if (!f) return s.do === 'folder' ? [{ do: 'drop', id: s.id }] : [];
  const was: FolderStep = { do: 'folder', id: f.id, name: f.name, colour: f.colour }, after = next(from.list, f), there: FolderStep = { do: 'order', id: f.id, ...(after ? { before: after.id } : {}) };
  return s.do === 'folder' ? [was] : s.do === 'order' ? [there] : [was, there, ...f.levels.map((level): FolderStep => ({ do: 'put', level, folder: f.id }))];
}

export function readFolders(v: unknown): Folders {
  const f = (typeof v === 'object' && v ? v : {}) as Partial<Folders>, ids = (l: unknown) => (Array.isArray(l) ? l.filter(isId) : []);
  return stepped(noFolders(), [
    ...(Array.isArray(f.list) ? f.list : []).flatMap((k) => { const s = readStep({ ...k, do: 'folder' }); return s ? [s, ...ids(k.levels).map((level): FolderStep => ({ do: 'put', level, folder: k.id }))] : []; }),
    ...ids(f.loose).map((level): FolderStep => ({ do: 'put', level, folder: '' })),
  ]);
}
