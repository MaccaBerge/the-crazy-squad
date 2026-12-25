// The release notes in notes/, for the editor's What's new. Git says when each reached main, and in which build.

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..'), folder = join(root, 'notes');
export const PLACES = ['editor', 'game', 'both'], KINDS = ['new', 'better', 'fixed'];

/** What is wrong with a note, or undefined. */
export function wrong({ in: place, kind, title, text }) {
  if (!PLACES.includes(place)) return `"in" has to be one of ${PLACES.join(', ')}`;
  if (!KINDS.includes(kind)) return `"kind" has to be one of ${KINDS.join(', ')}`;
  if (!title || title.length > 60) return `the title has to be 1 to 60 letters, not ${title?.length ?? 0}`;
  if (!text || text.length > 320) return `the text has to be 1 to 320 letters, not ${text?.length ?? 0}`;
  if (/`|#\d|\w\.(ts|mjs|json|css|md)\b|\bsrc\//.test(`${title} ${text}`)) return 'it has code or the number of a pull request in it. Say what a person can do now';
}
export function readNote(file, name) {
  const [, head, title, text] = /^---\n([^]*?)\n---\s*\n# (.+)\n([^]*)$/.exec(file.replace(/\r/g, '')) ?? [];
  if (!head) throw new Error(`${name} is not written as notes/AGENTS.md says.`);
  const note = { ...Object.fromEntries(head.split('\n').map((l) => l.split(/:\s*/, 2).map((s) => s.trim()))), title: title.trim(), text: text.trim().replace(/\s+/g, ' ') }, no = wrong(note);
  if (no) throw new Error(`${name}: ${no}.`);
  return { in: note.in, kind: note.kind, title: note.title, text: note.text };
}
export const noteFiles = () => readdirSync(folder).filter((f) => f.endsWith('.md') && f !== 'AGENTS.md');
export const earlier = () => JSON.parse(readFileSync(join(folder, 'earlier.json'), 'utf8'));

/** This build, and every note up to it with the newest first. `news` is the build of the newest one. */
export function release() {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const count = (commit) => Number(git('rev-list', '--count', commit));
  const build = { build: count('HEAD'), commit: git('rev-parse', '--short', 'HEAD'), date: git('log', '-1', '--format=%cI') };
  // Main itself, one step for each pull request. The first time a file came is the one that counts.
  const came = new Map(), builds = new Map();
  for (const step of git('log', '--first-parent', '--diff-merges=first-parent', '--diff-filter=A', '--no-renames', '--format=%x00%H %cI', '--name-only', '--', 'notes').split('\0').slice(1)) {
    const [head, ...files] = step.split('\n').filter(Boolean), [commit, date] = head.split(' ');
    for (const f of files) came.set(f.replace('notes/', ''), { commit, date });
  }
  const buildOf = (commit) => builds.get(commit) ?? builds.set(commit, count(commit)).get(commit);
  const notes = [...noteFiles().map((f) => {
    const at = came.get(f); // none while it is being written
    return { build: at ? buildOf(at.commit) : build.build, date: at?.date ?? build.date, ...readNote(readFileSync(join(folder, f), 'utf8'), f) };
  }), ...earlier()].sort((a, b) => b.build - a.build || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || (a.title < b.title ? -1 : 1));
  return { build: { ...build, news: notes[0]?.build ?? 0 }, notes };
}
