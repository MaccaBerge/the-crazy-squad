import { expect, it } from 'vitest';
import { parcelsOf } from './intake';
import { unzip, zip } from './zip';

const bytes = (s: string) => new TextEncoder().encode(s) as Uint8Array<ArrayBuffer>, text = (b: Uint8Array) => new TextDecoder().decode(b);

it('reads back what it packed', async () => {
  const back = await unzip(zip([{ name: 'a/å.json', bytes: bytes('{}') }, { name: 'b.png', bytes: bytes('x'.repeat(5000)) }]), () => true);
  expect(back.map((f) => [f.name, f.bytes.length])).toEqual([['a/å.json', 2], ['b.png', 5000]]);
  await expect(unzip(bytes('not a zip file at all, not at all'), () => true)).rejects.toThrow('not a ZIP');
});
it('reads files that are packed tight, as other programs make them', async () => {
  // python: zipfile.ZIP_DEFLATED, "oak/oak.json" = '{"foot": [1, 2]}' * 3
  const made = Uint8Array.from(atob('UEsDBBQAAAAIAAAAIVx7TOeTFQAAADAAAAAMAAAAb2FrL29hay5qc29uq1ZKy88vUbJSiDbUUTCKra0mwAcAUEsBAhQDFAAAAAgAAAAhXHtM55MVAAAAMAAAAAwAAAAAAAAAAAAAAIABAAAAAG9hay9vYWsuanNvblBLBQYAAAAAAQABADoAAAA/AAAAAAA='), (c) => c.charCodeAt(0));
  const [f] = await unzip(made, () => true);
  expect([f.name, text(f.bytes)]).toEqual(['oak/oak.json', '{"foot": [1, 2]}'.repeat(3)]);
  const broken = made.slice();
  broken[45] ^= 255;
  await expect(unzip(broken, () => true)).rejects.toThrow();
});
it('finds the packages among the files', async () => {
  const inside = zip([{ name: 'set/oak/oak.png', bytes: bytes('p') }, { name: 'set/oak/oak.json', bytes: bytes('{"foot":[1,1]}') }, { name: '__MACOSX/set/oak/._oak.png', bytes: bytes('') }, { name: 'set/manifest.json', bytes: bytes('{}') }, { name: 'set/README.md', bytes: bytes('') }]);
  const all = await parcelsOf([{ name: 'set.zip', bytes: inside }, { name: 'My rock.png', bytes: bytes('p') }]);
  expect(all.map((p) => [p.stem, !!p.png, p.text])).toEqual([['oak', true, '{"foot":[1,1]}'], ['My rock', true, undefined]]);
});
