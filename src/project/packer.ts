// Packs levels (server/pack.ts) without the page waiting for it: in a worker, and where there is none, a little at a time.

import { packSteps, unpackSteps } from '../../server/pack.ts';
import { goOn, type Slices } from '../slices';

export interface Packer { pack(text: string): Promise<Uint8Array>; unpack(packed: Uint8Array): Promise<string> }
/** What goes to the worker, and what comes back. */
export type Job = { id: number; text: string } | { id: number; packed: Uint8Array };
export type Done = { id: number; value: string | Uint8Array } | { id: number; error: string };

const PART = 8; // ms
const pause = () => new Promise<void>((go) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(), go(); }; port2.postMessage(0); }); // a timer waits a whole second in a hidden window
export async function inParts<T>(work: Slices<T>): Promise<T> { for (;;) { const r = goOn(work, PART); if (r) return r.value; await pause(); } }
export const herePacker: Packer = { pack: (text) => inParts(packSteps(text)), unpack: (packed) => inParts(unpackSteps(packed)) };

/** The worker is started by the first level that needs it. If it can't run, the page does the work itself. */
export function workerPacker(start: () => Worker): Packer {
  let worker: Worker | undefined, dead = false, last = 0;
  const waiting = new Map<number, { done(v: any): void; no(e: Error): void; instead(): void }>();
  const give = () => { dead = true, worker?.terminate(), (worker = undefined); const all = [...waiting.values()]; waiting.clear(), all.forEach((w) => w.instead()); };
  const ask = <T>(job: { text: string } | { packed: Uint8Array }, here: () => Promise<T>) => new Promise<T>((done, no) => {
    const instead = () => void here().then(done, no);
    if (dead) return instead();
    try {
      if (!worker) {
        (worker = start()), (worker.onerror = give), (worker.onmessageerror = give);
        worker.onmessage = ({ data }: MessageEvent<Done>) => { const w = waiting.get(data.id); waiting.delete(data.id); if ('error' in data) w?.no(new Error(data.error)); else w?.done(data.value); };
      }
      const id = ++last;
      waiting.set(id, { done, no, instead }), worker.postMessage({ id, ...job } satisfies Job);
    } catch { waiting.delete(last), give(), instead(); }
  });
  return { pack: (text) => ask({ text }, () => herePacker.pack(text)), unpack: (packed) => ask({ packed }, () => herePacker.unpack(packed)) };
}
