// Where snow settles on what stands in a Painterly Twilight level: trees, stones, houses, all that has its picture in the plants'
// sheet. Worked out once from the pictures themselves, as snowDress.ts does for the older looks, but as a number for each px: how
// early it turns white. So the shader can lay on any amount of snow, and no picture is drawn twice. No Phaser.

const light = (d: ArrayLike<number>, k: number) => 0.3 * d[k] + 0.6 * d[k + 1] + 0.1 * d[k + 2];
const grain = (x: number, y: number) => { const s = Math.imul(x + 7, 73856093) ^ Math.imul(y + 3, 19349663); return ((Math.imul(s ^ (s >>> 13), 1274126177) >>> 8) % 100) / 100; };
const STEP = 13; // so much lighter than the px above it, and a branch or a stone begins there
const FALL = 30, UNEVEN = 60; // how much later each px further down turns white, and how much that goes up and down

/** 255 for what is white first, 1 for what is white last, 0 for what never is. Row by row, a number a px. */
export function coatOf(d: ArrayLike<number>, w: number, h: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(w * h), left = new Int16Array(w); // of the snow that is coming down each column
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const k = i * 4;
    if (d[k + 3] <= 40) { left[x] = 0; continue; }
    const top = !y || d[k + 3 - 4 * w] <= 40, r = d[k], g = d[k + 1];
    // Bark is red: it catches snow only where nothing is above it, so trunks stay dark.
    if (top || (g >= 0.9 * r && light(d, k) - light(d, k - 4 * w) > STEP)) left[x] = Math.max(left[x], (top ? 255 : 215) - UNEVEN * grain(x >> 1, y >> 2));
    if (left[x] > 0) (out[i] = left[x]), (left[x] -= FALL);
  }
  return out;
}
/** The same for a sheet that was painted on a canvas. */
export const coatOn = ({ width: w, height: h }: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => coatOf(ctx.getImageData(0, 0, w, h).data, w, h);
