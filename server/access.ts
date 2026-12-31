// What a person may do. Shared by the service, which decides, and the editor, which only shows it.

/** `levels`: the ones a builder may change, or all of them. `approve`: levels, `art`: new art. Everything can be seen by everyone in the project. */
export interface Access { levels: 'all' | string[]; create: boolean; restore: boolean; away: boolean; approve: boolean; art: boolean }
export type Role = 'admin' | 'builder';

export const START: Access = { levels: 'all', create: true, restore: true, away: false, approve: false, art: false };
export const FULL: Access = { levels: 'all', create: true, restore: true, away: true, approve: true, art: true };

const id = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{8,40}$/.test(v);

/** Reads what the admin chose. What is missing or strange is a no, never a yes. */
export function readAccess(v: unknown): Access {
  const a = (typeof v === 'object' && v ? v : {}) as Record<string, unknown>;
  return { levels: a.levels === 'all' ? 'all' : Array.isArray(a.levels) ? [...new Set(a.levels.filter(id))] : [], create: a.create === true, restore: a.restore === true, away: a.away === true, approve: a.approve === true, art: a.art === true };
}

export const mayEdit = (a: Access, level: string) => a.levels === 'all' || a.levels.includes(level);

// ---------- what the service answers ----------
export interface Me { id: string; name: string; role: Role; access: Access }
/** A level in the list. `editing`: who has it open to change it, when that is someone else. */
export interface Listed { id: string; name: string; version: number; by: string; at: number; away: boolean; mayEdit: boolean; editing?: string; review?: Review; sent?: Sent }
/** Where a level is on its way into the game. `version`: the one it was said about. An approval is gone when the level changes, the rest is not. */
export interface Review { state: 'ready' | 'changes' | 'approved'; version: number; by: string; at: number; /** What to change. */ note?: string }
/** The version that was sent to GitHub, as which file, in which pull request. */
export interface Sent { version: number; file: string; number?: number; at: number }
export interface News { me: Me; levels: Listed[]; /** The level asked for is yours to change now. */ yours: boolean; /** Another number than last time: the approved art is not the same. */ art: number; /** The service takes levels packed (pack.ts). One from before that doesn't say so. */ packs?: true; /** Another number than last time: the folders are not the same. A service from before folders doesn't say. */ folders?: number; /** The same for the game plan. */ plan?: number; /** And for the bugs and ideas. */ reports?: number }
/** `sum`: of its two files, to tell two drawings with the same number apart. */
export interface ArtListed { id: string; rev: number; sum: string }
/** A level as it is kept: packed, or as text if it came from an editor from before that. */
export type LevelBody = { packed: string } | { text: string };
export interface Kept { version: number; name: string; by: string; at: number }
export type Kind = 'bug' | 'flaw' | 'idea';
export type Answer = 'new' | 'planned' | 'done' | 'no';
/** A bug or an idea somebody wrote. `where`: what they were at. `answer`: how it goes, with `note` from the admin. `news`: somebody else changed it last, and it is this person's own, or they are the admin. */
export interface Report { id: string; kind: Kind; text: string; where: string; picture: boolean; by: string; at: number; mine: boolean; answer: Answer; note: string; turn: number; news: boolean }
export interface Reports { turn: number; reports: Report[] }
export interface Person { id: string; name: string; role: Role; access: Access; macs: { id: string; name: string; seen: number; here: boolean }[] }
/** `person`: whom it lets back in, if they are in the project already. */
export interface Invite { id: string; name: string; until: number; person: string | null }
