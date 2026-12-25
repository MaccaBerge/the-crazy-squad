import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { needsNote } from './needsNote.mjs';
import { earlier, noteFiles, readNote, wrong } from './notes.mjs';

const note = (head = 'in: editor\nkind: new', title = 'Snap to grid', text = 'A button puts things\nin the middle.') => `---\n${head}\n---\n# ${title}\n\n${text}\n`;

test('every release note can be read', () => {
  for (const f of noteFiles()) readNote(readFileSync(resolve(import.meta.dirname, '../notes', f), 'utf8'), f);
  for (const n of earlier()) expect(wrong(n), n.title).toBeUndefined();
});
test('a note is a title and a short text in plain words', () => {
  expect(readNote(note(), 'a.md')).toEqual({ in: 'editor', kind: 'new', title: 'Snap to grid', text: 'A button puts things in the middle.' });
  for (const bad of ['Hello', note('in: app\nkind: new'), note('in: game'), note(undefined, 'x'.repeat(61)), note(undefined, undefined, 'x'.repeat(321)), note(undefined, undefined, 'Now in `main`.'), note(undefined, undefined, 'See #123.'), note(undefined, undefined, 'main.ts is faster.'), note(undefined, undefined, '')]) expect(() => readNote(bad, 'a.md')).toThrow('a.md');
});
test('a pull request that people will notice needs a note', () => {
  const code = ['M', 'src/editor/main.ts'];
  expect(needsNote([code])).toContain('no release note');
  expect(needsNote([code, ['M', 'notes/snap.md']])).toBeDefined(); // an old one was only put right
  expect(needsNote([code, ['A', 'notes/AGENTS.md']])).toBeDefined();
  expect(needsNote([code, ['A', 'notes/snap.md']])).toBeUndefined();
  expect(needsNote([code], 'Text\r\nNo release note: only tidying up')).toBeUndefined();
  expect(needsNote([code], 'No release note:\n\nMore')).toBeDefined();
  expect(needsNote([code], '<!--\nNo release note: why\n-->')).toBeDefined();
  expect(needsNote(['src/a.test.ts', 'docs/a.md', 'public/assets/levels/mill.json', 'src/audio/README.md', 'desktop/check.mjs'].map((f) => ['M', f]))).toBeUndefined();
});
