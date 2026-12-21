import { readFileSync, writeFileSync } from 'node:fs';
import { decode, png } from './png.mjs';

const path = name => new URL('./pixellab/summer/' + name, import.meta.url);

// Project square Wang tiles onto the game grid. Integer nearest samples keep
// pixels crisp. The pixel centres never land exactly on a diamond boundary.
function pack(name, columns, rows, sample) {
  const width = columns * 64;
  const out = new Uint8Array(width * 32 * rows * 4);
  for (let frame = 0; frame < columns * rows; frame++) {
    const left = frame % columns * 64;
    const top = Math.floor(frame / columns) * 32;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) {
      const u = (x - 31.5 + 2 * (y - 15.5)) / 64;
      const v = (31.5 - x + 2 * (y - 15.5)) / 64;
      if (Math.abs(u) >= .5 || Math.abs(v) >= .5) continue;
      const color = sample(frame, u, v);
      if (color[3] !== 255) throw Error('Incomplete ' + name + ' frame ' + frame);
      out.set(color, ((top + y) * width + left + x) * 4);
    }
  }
  writeFileSync(new URL('../public/assets/iso/summer-' + name + '.png', import.meta.url),
    png(width, rows * 32, out));
}

function wang(name) {
  const {tileset_data} = JSON.parse(readFileSync(path(name + '.json')));
  const {w, px} = decode(readFileSync(path(name + '.png')));
  const boxes = [];
  for (const {corners, bounding_box} of tileset_data.tiles) {
    const mask = ['NW','NE','SE','SW'].reduce((m, c, i) =>
      corners[c] === 'lower' ? m | (1 << i) : m, 0);
    boxes[mask] = bounding_box;
  }
  // Replace the shared lemon grass with meadow greens on both sheets.
  const graded = new Uint8ClampedArray(px);
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i+1], b = px[i+2];
    if (g >= r - 4 && g > b * 1.5) {
      graded.set([r*.68, g*.86, b+17], i);
    } else if (name === 'meadow') {
      graded.set([r+13,g+30,b+19], i);
    }
  }
  return (mask, u, v) => {
    const {x,y} = boxes[mask];
    const i = 4*((y + Math.floor(v*32))*w + x + Math.floor(u*32));
    return graded.slice(i,i+4);
  };
}

const meadow = wang('meadow');
pack('meadow',16,1,(frame,u,v) => meadow(frame,u+.5,v+.5));

// Shift by half a cell to put the river mask vertices at collision centres.
const banks = wang('banks');
pack('banks',32,16,(frame,u,v) => {
  const x = Math.floor(u), y = Math.floor(v);
  const n = 4 + x + y*3;
  const wet = k => (frame >> (n+k)) & 1;
  const mask = wet(0) + wet(1)*2 + wet(4)*4 + wet(3)*8;
  const color = banks(mask,u-x,v-y);
  const [r,g,b] = color;
  if (b > r && g > r) {
    let distance = 1.25;
    for (let j=-1;j<=1;j++) for (let i=-1;i<=1;i++) {
      if (!(frame & (1 << (4+i+3*j)))) distance = Math.min(distance,Math.hypot(u-i,v-j));
    }
    const depth = Math.max(0,distance-.5);
    color.set([r+4,g*.88-94*depth,b*.94-65*depth]);
  }
  return color;
});
