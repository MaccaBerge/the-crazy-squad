// The art that is on this computer: what was added to the library here and has not come back with an update yet, and what
// still waits in the inbox. In the browser's own database, which the editor and the game it plays share.

import { FLORA, shelve } from '../world/painterly/pack';
import { cardText, libId, readCard, type Card, type LibId } from './card';
import type { Parcel } from './intake';
import { setPicture } from './pictures';

export interface Kept { id: string; text: string; png: Uint8Array<ArrayBuffer> }
/** Something in the inbox. Of what lies in the inbox folder, only the changed description is kept here, with the one it `was` made from. */
export interface Waiting extends Parcel { key: string; at: number; was?: string; seen?: Seen }
/** Remarks that someone saw and found to be fine, on the picture that looks like `mark`. */
export interface Seen { mark?: string; notes: string[] }

type Store = 'library' | 'inbox';
let opened: Promise<IDBDatabase> | undefined;
const open = () => (opened ??= new Promise((done, fail) => {
  const r = indexedDB.open('crazy-squad-art', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('library', { keyPath: 'id' }), r.result.createObjectStore('inbox', { keyPath: 'key' }); };
  r.onsuccess = () => done(r.result);
  r.onerror = () => fail(r.error);
}));
async function ask<T>(store: Store, how: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | undefined): Promise<T | undefined> {
  const t = (await open()).transaction(store, how), r = work(t.objectStore(store));
  return new Promise((done, fail) => { (t.oncomplete = () => done(r?.result)), (t.onerror = t.onabort = () => fail(t.error ?? new Error('It could not be saved.'))); });
}
export const keptAll = async () => (await ask<Kept[]>('library', 'readonly', (s) => s.getAll())) ?? [];
export const keep = (k: Kept) => ask('library', 'readwrite', (s) => s.put(k));
export const waitingAll = async () => (await ask<Waiting[]>('inbox', 'readonly', (s) => s.getAll())) ?? [];
/** All in one go: either all of them are saved, or none. */
export const wait = (...all: Waiting[]) => ask('inbox', 'readwrite', (s) => all.map((w) => s.put(w))[0]);
export const unwait = (...keys: string[]) => ask('inbox', 'readwrite', (s) => keys.map((k) => s.delete(k))[0]);

/** What came with the game, before anything of this computer was put over it. */
const shipped = new Map<LibId, Card>([...FLORA.values()].flatMap((a) => (a.card ? [[a.id as LibId, a.card] as const] : [])));
export const shippedCard = (id: string) => shipped.get(libId(id));
/** The newer one of the two: this computer's. */
export const isAhead = (c: Card) => c.rev > (shippedCard(c.id)?.rev ?? -1);

const urls = new Map<LibId, string>();
/** Takes it into use, in place of an older one. */
export function use(card: Card, png: Uint8Array<ArrayBuffer>) {
  const id = libId(card.id), old = urls.get(id), url = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
  urls.set(id, url), setPicture(id, url), shelve(card);
  if (old) setTimeout(() => URL.revokeObjectURL(old), 60_000); // it may be loading right now
}

const TRIAL_KEY = 'crazy-squad/art-trial';
/** What is tried out in the game right now, saved or not. The game that the editor starts takes it into use over all else. */
export function setTrial(all?: readonly { card: Card; png: Uint8Array }[]) {
  if (!all) return sessionStorage.removeItem(TRIAL_KEY);
  sessionStorage.setItem(TRIAL_KEY, JSON.stringify(all.map(({ card, png }) => ({ card: cardText(card), png: Array.from(png, (b) => String.fromCharCode(b)).join('') }))));
}
export function useTrial() {
  try { for (const { card: text, png } of JSON.parse(sessionStorage.getItem(TRIAL_KEY) ?? '[]') as { card: string; png: string }[]) { const { card } = readCard(JSON.parse(text)); if (card) use(card, Uint8Array.from(png, (c) => c.charCodeAt(0))); } } catch (e) { console.error('The art to try could not be read:', e); }
}

/** Takes this computer's own art into use, where it is newer than what came with the game. */
export async function useMine(): Promise<void> {
  try {
    for (const { text, png } of await keptAll()) { const { card } = readCard(JSON.parse(text)); if (card && isAhead(card)) use(card, png); }
  } catch (e) { console.error('The art of this computer could not be read:', e); }
}
