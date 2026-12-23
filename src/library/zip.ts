// Reads and writes ZIP files: one is how a browser hands over a whole set of assets. Enough for that, and no more.

export interface Packed { name: string; bytes: Uint8Array<ArrayBuffer> }
const MOST = 64e6, FILES = 4000; // bytes unpacked, and files: far more than any set of pictures

async function inflate(bytes: Uint8Array<ArrayBuffer>, size: number): Promise<Uint8Array<ArrayBuffer>> {
  const how = new DecompressionStream('deflate-raw'), into = how.writable.getWriter(), reader = how.readable.getReader(), out = new Uint8Array(size);
  into.write(bytes).then(() => into.close()).catch(() => {}); // what is wrong with it shows below
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > size) throw new Error('This ZIP file is damaged.');
    out.set(value, at), (at += value.length);
  }
  if (at !== size) throw new Error('This ZIP file is damaged.');
  return out;
}

/** The files in it that `wanted` says yes to. */
export async function unzip(zip: Uint8Array<ArrayBuffer>, wanted: (name: string) => boolean): Promise<Packed[]> {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.length), out: Packed[] = [];
  let end = zip.length - 22, total = 0;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('This is not a ZIP file.');
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  if (count > FILES) throw new Error('There are too many files in this ZIP file.');
  for (let i = 0; i < count; i++) {
    if (p + 46 > zip.length || v.getUint32(p, true) !== 0x02014b50) throw new Error('This ZIP file is damaged.');
    const flags = v.getUint16(p + 8, true), how = v.getUint16(p + 10, true), sum = v.getUint32(p + 16, true), packed = v.getUint32(p + 20, true), size = v.getUint32(p + 24, true), long = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(zip.subarray(p + 46, p + 46 + long));
    p += 46 + long + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (name.endsWith('/') || !wanted(name)) continue;
    if (flags & 1) throw new Error('This ZIP file has a password.');
    if ((total += size) > MOST) throw new Error('This ZIP file is too big.');
    if (at + 30 > zip.length) throw new Error('This ZIP file is damaged.');
    const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), bytes = zip.slice(from, from + packed);
    if (how !== 0 && how !== 8) throw new Error(`${name} is packed in a way that can't be read.`);
    const file = how ? await inflate(bytes, size) : bytes;
    if (crc(file) !== sum) throw new Error('This ZIP file is damaged.');
    out.push({ name, bytes: file });
  }
  return out;
}

const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b: Uint8Array) => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };

/** Puts files in one, as they are: pictures are packed already. */
export function zip(files: readonly Packed[]): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [], list: Uint8Array[] = [];
  let at = 0;
  for (const { name, bytes } of files) {
    const n = new TextEncoder().encode(name), sum = crc(bytes);
    const head = (central: boolean) => {
      const b = new Uint8Array((central ? 46 : 30) + n.length), v = new DataView(b.buffer), k = central ? 2 : 0;
      v.setUint32(0, central ? 0x02014b50 : 0x04034b50, true);
      if (central) v.setUint16(4, 20, true), v.setUint32(42, at, true);
      v.setUint16(4 + k, 20, true), v.setUint16(6 + k, 0x800, true), v.setUint16(12 + k, 0x21, true); // names are UTF-8; the first day there is
      v.setUint32(14 + k, sum, true), v.setUint32(18 + k, bytes.length, true), v.setUint32(22 + k, bytes.length, true), v.setUint16(26 + k, n.length, true);
      b.set(n, central ? 46 : 30);
      return b;
    };
    list.push(head(true)), parts.push(head(false), bytes);
    at += 30 + n.length + bytes.length;
  }
  const end = new Uint8Array(22), v = new DataView(end.buffer), size = list.reduce((s, b) => s + b.length, 0);
  v.setUint32(0, 0x06054b50, true), v.setUint16(8, files.length, true), v.setUint16(10, files.length, true), v.setUint32(12, size, true), v.setUint32(16, at, true);
  const all = [...parts, ...list, end], out = new Uint8Array(all.reduce((s, b) => s + b.length, 0));
  let o = 0;
  for (const b of all) out.set(b, o), (o += b.length);
  return out;
}
