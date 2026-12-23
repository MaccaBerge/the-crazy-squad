// A level's way into the game: marked as ready, changes asked for, approved, and put in the game. What to say about it and
// what this person can do next. The service has the last word on who may (server/project.ts).

import type { Listed, Me } from '../../server/access';
import type { Level } from '../world/levelFile';
import { writeLevel } from '../world/levelFile';
import { isUnknown } from '../world/painterly/pack';
import { problems } from '../world/way';
import { isLib } from '../library/card';
import { levelText, slug } from './store';

export type Step = 'ready' | 'unready' | 'approve' | 'changes' | 'put' | 'pull';
export const STEPS: Record<Step, string> = { ready: 'Mark as ready', unready: 'Not ready after all', approve: 'Approve', changes: 'Ask for changes', put: 'Put in the game', pull: 'See it on GitHub' };
/** `bar`: it is this person's turn, so it is said over the level and not only in the menu. */
export interface Stage { text: string; steps: Step[]; bar: boolean }

export function stageOf(l: Listed | undefined, me: Me | undefined): Stage | undefined {
  if (!l || l.away || me?.access.approve === undefined) return; // a service from before this has no such thing
  const { review: r, sent } = l, { approve } = me.access, admin = me.role === 'admin', mine = r?.by === me.name;
  const done = sent?.version === l.version, seen: Step[] = admin && sent?.number ? ['pull'] : [], notes: Step[] = approve ? ['changes'] : [];
  if (r?.state === 'ready') return approve ? { text: mine ? 'You marked this level as ready.' : `${r.by} says this level is ready.`, steps: ['approve', 'changes', ...seen], bar: true } : { text: 'Ready. It waits to be approved.', steps: l.mayEdit ? ['unready'] : [], bar: false };
  if (r?.state === 'changes') return { text: `${mine ? 'You ask' : `${r.by} asks`} for changes: ${r.note}`, steps: [...(l.mayEdit && !mine ? ['ready' as const] : []), ...(approve ? ['approve' as const] : []), ...notes, ...seen], bar: l.mayEdit && !mine };
  if (r?.state === 'approved') return { text: done ? 'This version is sent to the game.' : 'Approved.', steps: [...(admin && !done ? ['put' as const] : []), ...notes, ...seen], bar: admin && !done };
  return { text: sent ? 'An older version is sent to the game.' : '', steps: [...(approve ? ['approve' as const] : l.mayEdit ? ['ready' as const] : []), ...(l.by === me.name ? [] : notes), ...seen], bar: false };
}
/** The levels where it is this person's turn, and what to call them. */
export function waiting(list: readonly Listed[], me: Me | undefined): { ids: string[]; text: string } {
  const all = list.filter((l) => stageOf(l, me)?.bar), n = all.length, is = (s: string) => all.every((l) => l.review!.state === s);
  return { ids: all.map((l) => l.id), text: `${n} ${n === 1 ? 'level' : 'levels'} ${is('ready') ? 'ready' : is('changes') ? 'to change' : is('approved') ? 'approved' : 'waiting'}` };
}
/** One word for it in the list of levels. */
export const wordFor = (l: Listed | undefined) => (l?.sent && l.sent.version === l.version ? 'Sent' : { ready: 'Ready', changes: 'To change', approved: 'Approved', '': '' }[l?.review?.state ?? '']);

/** The level as a file of the game. Throws when it is not fit for it. `inGame`: the files that are there. */
export function fileFor(level: Level, l: Listed, list: readonly Listed[], inGame: readonly string[]): { file: string; text: string; /** It would take the place of a level it did not come from. */ replaces: boolean } {
  const wrong = problems(level), file = l.sent?.file ?? slug(level.name);
  if (wrong.length) throw new Error(`Not sent. ${wrong[0]}${wrong.length > 1 ? ` There ${wrong.length === 2 ? 'is 1 more thing' : `are ${wrong.length - 1} more things`} to fix, in Checks.` : ''}`);
  const things = (writeLevel(level).things as { kind: string; inside?: { things?: { kind: string }[] } }[]).flatMap((t) => [t, ...(t.inside?.things ?? [])]);
  if (things.some((t) => isLib(t.kind) && isUnknown(t.kind))) throw new Error('Not sent. Some of its art is not on this computer.');
  if (list.some((o) => o.id !== l.id && o.sent?.file === file)) throw new Error('Not sent. Another level is in the game under this name. Give this one a name of its own.');
  return { file, text: levelText(level), replaces: !l.sent && inGame.includes(file) };
}
