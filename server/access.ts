// What a person may do. Shared by the service, which decides, and the editor, which only shows it.

/** `levels`: the ones a builder may change, or all of them. Everything can be seen by everyone in the project. */
export interface Access { levels: 'all' | string[]; create: boolean; restore: boolean; away: boolean }
export type Role = 'admin' | 'builder';

export const START: Access = { levels: 'all', create: true, restore: true, away: false };
export const FULL: Access = { levels: 'all', create: true, restore: true, away: true };

const id = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{8,40}$/.test(v);

/** Reads what the admin chose. What is missing or strange is a no, never a yes. */
export function readAccess(v: unknown): Access {
  const a = (typeof v === 'object' && v ? v : {}) as Record<string, unknown>;
  return { levels: a.levels === 'all' ? 'all' : Array.isArray(a.levels) ? [...new Set(a.levels.filter(id))] : [], create: a.create === true, restore: a.restore === true, away: a.away === true };
}

export const mayEdit = (a: Access, level: string) => a.levels === 'all' || a.levels.includes(level);

// ---------- what the service answers ----------
export interface Me { id: string; name: string; role: Role; access: Access }
/** A level in the list. `editing`: who has it open to change it, when that is someone else. */
export interface Listed { id: string; name: string; version: number; by: string; at: number; away: boolean; mayEdit: boolean; editing?: string }
export interface News { me: Me; levels: Listed[]; /** The level asked for is yours to change now. */ yours: boolean }
export interface Kept { version: number; name: string; by: string; at: number }
export interface Person { id: string; name: string; role: Role; access: Access; macs: { id: string; name: string; seen: number; here: boolean }[] }
export interface Invite { id: string; name: string; until: number }
