// Files on their way in: finds the packages among them. A package is a picture and a description with the same name.

import type { Pixels } from './picture';
import { unzip, type Packed } from './zip';

/** What came in, before anyone has looked at it. */
export interface Parcel { stem: string; text?: string; png?: Uint8Array<ArrayBuffer> }

const wanted = (name: string) => /\.(png|json)$/i.test(name) && !/(^|\/)(\.|__MACOSX)/.test(name);
export async function parcelsOf(files: readonly Packed[]): Promise<Parcel[]> {
  const all: Packed[] = [];
  for (const f of files) if (/\.zip$/i.test(f.name)) all.push(...await unzip(f.bytes, wanted)); else if (wanted(f.name)) all.push(f);
  const out = new Map<string, Parcel>();
  for (const { name, bytes } of all) {
    const key = name.slice(0, name.lastIndexOf('.')), stem = key.slice(key.lastIndexOf('/') + 1), p = out.get(key) ?? { stem };
    if (/\.png$/i.test(name)) p.png = bytes; else p.text = new TextDecoder().decode(bytes);
    out.set(key, p);
  }
  // A lone description is something else, such as a list of what is in the ZIP file, unless it reads like one of ours.
  return [...out.values()].filter((p) => p.png || /"(blocks|foot)"/.test(p.text ?? ''));
}

const SIDE = 8192; // px: a picture larger than this is not looked at
/** The pixels as they are in the file: no colour profile, nothing blended. */
export async function decode(png: Uint8Array<ArrayBuffer>): Promise<Pixels | undefined> {
  const head = new DataView(png.buffer, png.byteOffset, png.length);
  if (png.length < 33 || head.getUint32(0) !== 0x89504e47 || head.getUint32(16) > SIDE || head.getUint32(20) > SIDE) return;
  try {
    const img = await createImageBitmap(new Blob([png], { type: 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = new OffscreenCanvas(img.width, img.height), ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    return { w: img.width, h: img.height, px: ctx.getImageData(0, 0, img.width, img.height).data };
  } catch { return; }
}
export async function encode({ w, h, px }: Pixels): Promise<Uint8Array<ArrayBuffer>> {
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0);
  return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
}
