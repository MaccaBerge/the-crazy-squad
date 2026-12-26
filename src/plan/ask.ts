// Asking the game plan where things are, and moving a level in it. Used by the plan's own window, the level menu and Level settings.

import { cardsOf, type Card, type Episode, type Plan } from '../../server/plan';
import { newId } from '../project/sync';

export const epOf = (p: Plan, card: string) => p.eps.find((e) => e.items.some((k) => k.id === card));
/** The card a level is on, by the id it has in the folders. */
export const planned = (p: Plan, lv: string) => cardsOf(p).find((k) => k.lv === lv);
export const epNo = (p: Plan, e: Episode) => (e.intro ? 'P' : String(p.eps.filter((k) => !k.intro).indexOf(e) + 1));
export const epName = (p: Plan, e: Episode) => (e.intro ? e.name : `Episode ${epNo(p, e)}`);
/** With its own name too, for a list to choose from. */
export const epFull = (p: Plan, e: Episode) => (e.intro ? e.name : `${epName(p, e)}: ${e.name}`);
/** A level's number: 2.3 is the third level of episode 2. */
export const levelNo = (p: Plan, k: Card) => { const e = epOf(p, k.id)!; return `${epNo(p, e)}.${e.items.filter((x) => x.t === 'level').indexOf(k) + 1}`; };

export const freshCard = (t: Card['t'], name?: string, lv?: string): Card => ({ id: newId(), t, name: name ?? (t === 'level' ? 'New level' : 'New cutscene'), what: '', where: '', who: [], learn: [], st: 'Idea', lv: lv ?? null, notes: [] });

/** Takes a level out of the plan. What is written about it stays there, but a card with nothing on it goes too. */
export function unplan(p: Plan, lv: string) {
  const k = planned(p, lv);
  if (!k) return;
  if (k.what || k.where || k.who.length || k.learn.length || k.notes.length) k.lv = null;
  else { const { items } = epOf(p, k.id)!; items.splice(items.indexOf(k), 1); }
}
/** Puts a level in an episode, beside another level there or last. */
export function putLevel(p: Plan, lv: string, name: string, to: string, by?: string, after = false) {
  const e = p.eps.find((x) => x.id === to), k = planned(p, lv) ?? freshCard('level', name, lv), was = epOf(p, k.id);
  if (!e || (was === e && !by)) return;
  if (was) was.items.splice(was.items.indexOf(k), 1);
  const at = by ? e.items.findIndex((x) => x.lv === by) : -1;
  e.items.splice(at < 0 ? e.items.length : at + (after ? 1 : 0), 0, k);
}
/** Puts an episode beside another one. */
export function putEpisode(p: Plan, id: string, by: string, after = false) {
  const e = p.eps.find((x) => x.id === id);
  if (!e || id === by) return;
  p.eps.splice(p.eps.indexOf(e), 1);
  p.eps.splice(p.eps.findIndex((x) => x.id === by) + (after ? 1 : 0), 0, e);
}
