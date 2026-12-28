// The pictures of the birds on one sheet, a row for each kind and its eight poses side by side (`POSE` in birds.ts). They come
// from the art library (`lib:bird-robin` and so on). Until a bird is there, plain little shapes stand in for it.

import { BIRD_KINDS, birdArt, POSES, type BirdKind } from './birds';
import { FLORA } from './pack';

export const BIRD_CELL = { w: 32, h: 32, foot: [15, 23] } as const;
export const BIRD_SHEET = { w: BIRD_CELL.w * POSES, h: BIRD_CELL.h * BIRD_KINDS.length } as const;

/** b: back, c: breast, k: beak, l: legs, e: eye; the back is h where the light falls on it. All look to the right, and stand on the last row. */
const SMALL = {
  sits: ['......bbb.', '.....bbebk', '.....bbcc.', '...bbbccc.', '..bbbbccc.', '.bbbbbcc..', 'bb..bbc...', '.....l....'], looks: ['.....bbb..', '....kbebb.', '.....ccbb.', '...bbbccc.', '..bbbbccc.', '.bbbbbcc..', 'bb..bbc...', '.....l....'],
  sings: ['.......bk.', '......bbb.', '.....bbebk', '.....bccc.', '...bbbccc.', '..bbbccc..', '.bbbbcc...', 'bb...l....'], pecks: ['bb........', '.bbbb.....', '..bbbbbb..', '...bbbbbbb', '....cccbeb', '....ccc.k.', '.....l..k.'],
  up: ['..bbb......', '...bbb.....', '...bbbb....', '....bbbbbb.', '.bbbbbbbebk', 'bb.bccccc..', '.....ccc...'], level: ['...........', '...........', '..bbbbb....', '...bbbbbbb.', '.bbbbbbbebk', 'bb.bccccc..', '.....ccc...'], down: ['...........', '.......bbb.', '.bbbbbbbebk', 'bb.bbbcccc.', '...bbbbcc..', '...bbb.....', '..bbb......'],
};
const LARGE = {
  sits: ['......bbb..', '.....bbebk.', '.....bbbbkk', '....bbbb...', '...bbbbb...', '..bbbbbb...', '.bbbbbb....', 'bbb.bb.....', '....l.l....'], looks: ['......bbb..', '.....kbeb..', '....kkbbb..', '....bbbb...', '...bbbbb...', '..bbbbbb...', '.bbbbbb....', 'bbb.bb.....', '....l.l....'],
  sings: ['.........k.', '......bbbk.', '.....bbeb..', '.....bbbbkk', '...bbbbb...', '..bbbbbb...', '.bbbbbb....', 'bbb.bb.....', '....l.l....'], pecks: ['bb.........', '.bbbb......', '..bbbbbb...', '...bbbbbb..', '....bb.beb.', '....bb..bk.', '....l.l..k.'],
  up: ['...bb........', '...bbbb......', '....bbbb.....', '....bbbbb....', '.bbbbbbbbbbk.', 'bb..bbbbbbekk', '......bbb....'], level: ['.............', '.............', '...bbbbbb....', '.bbbbbbbbbbk.', 'bb..bbbbbbekk', '......bbb....'], down: ['.............', '.bbbbbbbbbbk.', 'bb..bbbbbbekk', '....bbbbb....', '....bbbb.....', '...bbbb......', '...bb........'],
};
const OWL = ['.bb.bb.', '.bbbbb.', '.bebeb.', '.bbkbb.', 'bbcccbb', 'bbcccbb', 'bbcccbb', '.bcccb.', '..bbb..', '..l.l..'], ASLEEP = OWL.map((r) => r.replace(/e/g, 'c'));
const flat = (s: typeof SMALL) => [s.sits, s.looks, s.sings, s.pecks, s.up, s.level, s.down, s.level];
const SHAPES: Record<BirdKind, string[][]> = { robin: flat(SMALL), blackbird: flat(SMALL), crow: flat(LARGE), owl: [OWL, ASLEEP, OWL, ASLEEP, ...flat(LARGE).slice(4)] };
const COLOURS: Record<BirdKind, Record<string, string>> = {
  robin: { h: '#ED9872', b: '#AA5752', c: '#EB7427', k: '#1D0A22', e: '#050219', l: '#3F1B2E' }, blackbird: { h: '#9B81A9', b: '#231437', c: '#432E52', k: '#FC9831', e: '#FCC549', l: '#8B3E47' },
  crow: { h: '#7882BB', b: '#1E2250', c: '#1E2250', k: '#050219', e: '#9B81A9', l: '#050219' }, owl: { h: '#ED9872', b: '#8B3E47', c: '#ED9872', k: '#1D0A22', e: '#FCC549', l: '#8B3E47' },
};

/** Whether that bird is drawn. Its strip must have all eight poses. */
export const hasArt = (k: BirdKind) => FLORA.get(birdArt(k))?.card?.frames === POSES;

export function paintBirds(ctx: CanvasRenderingContext2D, library: (k: BirdKind) => CanvasImageSource | undefined) {
  const { w, h, foot } = BIRD_CELL;
  ctx.imageSmoothingEnabled = false;
  BIRD_KINDS.forEach((k, row) => {
    const a = hasArt(k) ? FLORA.get(birdArt(k))! : undefined, img = a && library(k);
    for (let n = 0; n < POSES; n++) {
      const x = n * w + foot[0], y = row * h + foot[1]; // where its feet are
      if (img) { ctx.drawImage(img, n * a!.w, 0, a!.w, a!.h, x - a!.anchor[0], y - a!.anchor[1], a!.w, a!.h); continue; }
      const shape = SHAPES[k][n], left = x - (shape[0].length >> 1), top = y - (n < 4 ? shape.length - 1 : shape.length + 1);
      shape.forEach((line, j) => [...line].forEach((c, i) => { if (c !== '.') (ctx.fillStyle = COLOURS[k][c === 'b' && (shape[j - 1]?.[i] ?? '.') === '.' ? 'h' : c]), ctx.fillRect(left + i, top + j, 1, 1); }));
    }
  });
}
