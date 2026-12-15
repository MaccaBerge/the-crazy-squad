import * as Phaser from 'phaser';

// A 5×5 pixel font drawn in code, so menu text stays as crisp as the art (art blueprint §8).
// shortcut: capitals, digits and a little punctuation only; swap for a proper bitmap font when text gets richer.
const GLYPHS: Record<string, string> = {
  A: '01110 10001 11111 10001 10001', B: '11110 10001 11110 10001 11110', C: '01111 10000 10000 10000 01111',
  D: '11110 10001 10001 10001 11110', E: '11111 10000 11110 10000 11111', F: '11111 10000 11110 10000 10000',
  G: '01111 10000 10011 10001 01111', H: '10001 10001 11111 10001 10001', I: '11111 00100 00100 00100 11111',
  J: '00111 00010 00010 10010 01100', K: '10001 10010 11100 10010 10001', L: '10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10001 10001', N: '10001 11001 10101 10011 10001', O: '01110 10001 10001 10001 01110',
  P: '11110 10001 11110 10000 10000', Q: '01110 10001 10101 10010 01101', R: '11110 10001 11110 10010 10001',
  S: '01111 10000 01110 00001 11110', T: '11111 00100 00100 00100 00100', U: '10001 10001 10001 10001 01110',
  V: '10001 10001 10001 01010 00100', W: '10001 10001 10101 11011 10001', X: '10001 01010 00100 01010 10001',
  Y: '10001 01010 00100 00100 00100', Z: '11111 00010 00100 01000 11111',
  0: '01110 10011 10101 11001 01110', 1: '00100 01100 00100 00100 01110', 2: '11110 00001 01110 10000 11111',
  3: '11110 00001 01110 00001 11110', 4: '10010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 11110',
  6: '01110 10000 11110 10001 01110', 7: '11111 00001 00010 00100 00100', 8: '01110 10001 01110 10001 01110',
  9: '01110 10001 01111 00001 01110',
  ' ': '00000 00000 00000 00000 00000', '.': '00000 00000 00000 00000 00100', ',': '00000 00000 00000 00100 01000',
  '!': '00100 00100 00100 00000 00100', '?': '01110 00001 00110 00000 00100', ':': '00000 00100 00000 00100 00000',
  '-': '00000 00000 01110 00000 00000', "'": '00100 00100 00000 00000 00000', '/': '00001 00010 00100 01000 10000',
  '>': '01000 00100 00010 00100 01000', '<': '00010 00100 01000 00100 00010', '(': '00010 00100 00100 00100 00010',
  ')': '01000 00100 00100 00100 01000',
};
const FONT = 'pixel5', CELL = 6; // 5 px glyph + 1 px gap

/** Builds the font texture once per game; call from the first scene. */
export function makeFont(scene: Phaser.Scene) {
  if (scene.cache.bitmapFont.exists(FONT)) return;
  const chars = Object.keys(GLYPHS).join('');
  const tex = scene.textures.createCanvas(FONT, chars.length * CELL, CELL)!, ctx = tex.getContext();
  ctx.fillStyle = '#ffffff';
  [...chars].forEach((ch, i) =>
    GLYPHS[ch].split(' ').forEach((row, y) => [...row].forEach((bit, x) => bit === '1' && ctx.fillRect(i * CELL + x, y, 1, 1))),
  );
  tex.refresh();
  const data = Phaser.GameObjects.RetroFont.Parse(scene, { image: FONT, width: CELL, height: CELL, chars, charsPerRow: chars.length, 'offset.x': 0, 'offset.y': 0, 'spacing.x': 0, 'spacing.y': 0, lineSpacing: 2 });
  scene.cache.bitmapFont.add(FONT, data);
}

/** Pixel text, centred on (x, y), with a 1 px dark shadow so it reads on light ground too. Lower case is shown as capitals. */
export function text(scene: Phaser.Scene, x: number, y: number, str: string, { scale = 1, color = 0xf1e0c6 } = {}) {
  // Whole pixels: centred on half of an odd screen width, every glyph lands between pixels and loses columns.
  return scene.add.bitmapText(Math.round(x), Math.round(y), FONT, str.toUpperCase()).setScale(scale).setTint(color).setOrigin(0.5).setDropShadow(1, 1, 0x1d1a24, 1);
}
