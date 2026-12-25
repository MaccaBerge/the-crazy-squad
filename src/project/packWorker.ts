// Packs and unpacks levels beside the page (packer.ts).

import { pack, unpack } from '../../server/pack.ts';
import type { Done, Job } from './packer';

const page = self as unknown as { onmessage: (e: MessageEvent<Job>) => void; postMessage(d: Done): void };
page.onmessage = ({ data }) => {
  try { page.postMessage({ id: data.id, value: 'text' in data ? pack(data.text) : unpack(data.packed) }); } catch (e) { page.postMessage({ id: data.id, error: (e as Error).message }); }
};
