// Pictures and sounds that come from a computer. The plan only holds their names. They lie beside it in this browser, and in the
// shared project, called after what is in them: the same file is there once, and never changes.

import { cardsOf, type Plan } from '../../server/plan.ts';
import { bytesOf, letters } from '../../server/pack.ts';

/** Asks the shared project. Throws when it can't be reached, or says no. */
export type Ask = <T>(method: string, path: string, body?: object) => Promise<T>;
const BIGGEST = 1_350_000, WIDEST = 1600; // bytes, as the service has it, and px
const idOf = (ref: string) => (ref.startsWith('u:') ? ref.slice(2, 42) : undefined);

/** Every file in the plan, by id. */
export const filesIn = (p: Plan) => new Set(cardsOf(p).flatMap((k) => k.pages ?? []).flatMap((g) => [g.music, g.sound, ...g.shots.flatMap((s) => [s.pic, s.back, s.sound])]).flatMap((r) => (r && idOf(r)) || []));

export class PlanFiles {
  private readonly here = new Map<string, string>(); // the addresses of those that are ready to show
  private readonly asked = new Map<string, number>(); // when one that isn't here was last looked for
  private there?: Set<string>; // those the project has
  private readonly refused = new Set<string>();
  private readonly db = new Promise<IDBDatabase | undefined>((done) => {
    try { const q = indexedDB.open('crazy-squad-plan', 1); q.onupgradeneeded = () => q.result.createObjectStore('files'); q.onsuccess = () => done(q.result); q.onerror = () => done(undefined); } catch { done(undefined); }
  });
  /** `ask`: the project, when this Mac is signed in to it. `came`: one more can be shown. */
  constructor(private readonly ask: () => Ask | undefined, private readonly came: () => void) {}

  private async read(id: string) { const db = await this.db; return db && new Promise<Blob | undefined>((done) => { const q = db.transaction('files').objectStore('files').get(id); q.onsuccess = () => done(q.result); q.onerror = () => done(undefined); }); }
  private async keep(id: string, file: Blob) {
    const db = await this.db;
    if (db) await new Promise<void>((done, no) => { const t = db.transaction('files', 'readwrite'); t.objectStore('files').put(file, id), (t.oncomplete = () => done()), (t.onabort = t.onerror = () => no(t.error)); });
    if (!this.here.has(id)) this.here.set(id, URL.createObjectURL(file));
  }

  /** Where one can be shown from. '' until it is here: it is fetched, and `came` tells. */
  url(ref: string): string {
    const id = idOf(ref)!, at = this.here.get(id);
    if (at) return at;
    if (Date.now() - (this.asked.get(id) ?? 0) > 60_000) this.asked.set(id, Date.now()), void this.fetch(id).then((got) => got && this.came()).catch((e) => console.warn('A file of the game plan did not come:', e));
    return '';
  }
  private async fetch(id: string) {
    const mine = await this.read(id), ask = this.ask();
    if (mine) return this.here.set(id, URL.createObjectURL(mine));
    if (!ask) return;
    const { type, data } = await ask<{ type: string; data: string }>('GET', `planfiles/${id}`);
    await this.keep(id, new Blob([bytesOf(data)], { type }));
    return true;
  }

  private async add(file: Blob, name: string) {
    if (file.size > BIGGEST) throw new Error('too big');
    const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(letters(new Uint8Array(await file.arrayBuffer())))), id = [...new Uint8Array(sum)].map((n) => n.toString(16).padStart(2, '0')).join('').slice(0, 40);
    await this.keep(id, file);
    return `u:${id}/${name.replace(/\.\w+$/, '').replace(/[\u0000-\u001f]/g, '').slice(0, 40)}`;
  }
  /** Takes a picture in, no bigger than it is ever shown. Throws when it is none. */
  async picture(file: File) {
    const bmp = await createImageBitmap(file), k = Math.min(1, WIDEST / Math.max(bmp.width, bmp.height)), c = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k)));
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height), bmp.close();
    let made = await c.convertToBlob({ type: 'image/webp', quality: .86 });
    if (made.size > BIGGEST) made = await c.convertToBlob({ type: 'image/webp', quality: .6 });
    return this.add(made, file.name);
  }
  async sound(file: File) {
    const at = URL.createObjectURL(file);
    try { await new Promise((done, no) => { const a = new Audio(at); (a.onloadedmetadata = done), (a.onerror = no); }); } finally { URL.revokeObjectURL(at); }
    return this.add(new Blob([file], { type: file.type.split(';')[0] }), file.name);
  }

  /** Sends those the project doesn't have, before the plan that shows them. */
  async send(p: Plan, ask: Ask) {
    const all = filesIn(p);
    if (!all.size) return;
    this.there ??= new Set(await ask<string[]>('GET', 'planfiles'));
    for (const id of all) {
      if (this.there.has(id) || this.refused.has(id)) continue;
      const file = await this.read(id);
      if (!file) continue; // someone else has it, and will send it
      try { await ask('PUT', `planfiles/${id}`, { type: file.type, data: letters(new Uint8Array(await file.arrayBuffer())) }), this.there.add(id); } catch (e) {
        if (![400, 413].includes((e as { status?: number }).status ?? 0)) throw e;
        this.refused.add(id), console.warn('A file of the game plan was not shared:', (e as Error).message);
      }
    }
  }
}
