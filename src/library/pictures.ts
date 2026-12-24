// Where the picture of an asset from the library is: beside its description in the game, or on this device when it has not
// come with an update yet (mine.ts).

import { andLater, isUnknown } from '../world/painterly/pack';
import { isLib, type LibId } from './card';

const own = new Map<LibId, string>();
export const setPicture = (id: LibId, url: string | undefined) => { if (url) own.set(id, url); else own.delete(id); };
export const pictureOf = (id: LibId) => own.get(id) ?? `${import.meta.env.BASE_URL}assets/library/${id.slice(4)}/${id.slice(4)}.png`;

/** The assets in these levels, and those they turn into, as files. */
export function usedIn(levels: readonly unknown[]): LibId[] {
  const out = new Set<LibId>();
  const look = (things: unknown) => { if (Array.isArray(things)) for (const t of things) { if (isLib(t?.kind) && !isUnknown(t.kind)) out.add(t.kind); look(t?.inside?.things); } };
  for (const l of levels as ({ things?: unknown; plants?: { kinds?: unknown } } | null)[]) {
    look(l?.things);
    // A gigantic level keeps most of what stands in it as rows, with a list of what there is (world/compact.ts).
    const kinds = l?.plants?.kinds;
    if (Array.isArray(kinds)) for (const k of kinds) if (isLib(k) && !isUnknown(k)) out.add(k);
  }
  return [...andLater(out)] as LibId[];
}
