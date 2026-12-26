// Rain and snow in the editor while the Weather settings are open, worked out by the game's own rain.ts and snowfall.ts, and
// the gusts of a storm.
// They have a canvas of their own at one px for each px of the level, so they can fall on every frame while the level behind them
// is drawn ten times a second, and the graphics card draws all of a frame's drops at once. Weather that comes and goes is left to Play.
// How hard it rains is given to it, so it can start and stop bit by bit (turning.ts).

import type { Vec } from '../movement';
import { ofWind, windFrame } from '../nature/wind';
import type { WindParams } from '../nature/weather';
import { gustLines } from '../world/painterly/gusts';
import { rainDrops, type RainPen } from '../world/rain';
import { snowfall } from '../world/snowfall';

type Pen = Parameters<ReturnType<typeof snowfall>>[0];
type Box = Parameters<ReturnType<typeof snowfall>>[1];

const VERT = `
attribute vec2 aPos;
attribute vec4 aColour;
uniform vec4 uView;
varying vec4 vColour;
void main() {
  vColour = vec4(aColour.rgb * aColour.a, aColour.a);
  vec2 p = (aPos - uView.xy) / uView.zw;
  gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
}`;
const FRAG = `
precision mediump float;
varying vec4 vColour;
void main() { gl_FragColor = vColour; }`;

const WET = 0xc2e3f4;
const packed = (c: number, a: number) => ((Math.round(a * 255) << 24) | ((c & 255) << 16) | (c & 0xff00) | (c >> 16)) >>> 0; // bytes r, g, b, a

/** Collects small rectangles and falling drops, each as two triangles: x, y and a colour for each corner. */
export class Rects implements RainPen {
  count = 0;
  private data = new ArrayBuffer(0);
  private at = new Float32Array(0);
  private colours = new Uint32Array(0);
  private colour = 0;

  /** The two calls that rain and snow make of Phaser's pen. */
  fillStyle(c: number, a: number) { this.colour = packed(c, a); return this; }
  fillRect(x: number, y: number, w: number, h: number) { this.shape(x, y, w, h, 0, this.colour, this.colour); return this; }
  dot(x: number, y: number, w: number, h: number, a: number) { const c = packed(WET, a); this.shape(x, y, w, h, 0, c, c); }
  drop(x: number, y: number, length: number, aside: number, tail: number, head: number) { this.shape(x, y, 1, length, aside, packed(WET, tail), packed(WET, head)); }
  /** `aside`: how far its foot stands beside its top. At one px for each px of the level the edge comes out in steps. */
  private shape(x: number, y: number, w: number, h: number, aside: number, above: number, below: number) {
    if ((this.count + 1) * 18 > this.at.length) this.grow();
    const { at, colours } = this;
    for (let i = this.count++ * 18, c = 0; c < 6; c++, i += 3) {
      const corner = c < 3 ? c : 6 - c, low = corner >> 1; // corners 0 1 2, 3 2 1
      (at[i] = x + (corner & 1) * w + low * aside), (at[i + 1] = y + low * h), (colours[i + 2] = low ? below : above);
    }
  }
  get floats() { return this.at.subarray(0, this.count * 18); }
  private grow() {
    const old = this.colours;
    this.data = new ArrayBuffer(Math.max(1024 * 72, this.data.byteLength * 2));
    (this.at = new Float32Array(this.data)), (this.colours = new Uint32Array(this.data));
    this.colours.set(old); // copied as whole numbers: some colours are not a number when read as a float
  }
}

export class WeatherScreen {
  readonly canvas = document.createElement('canvas');
  private rain = rainDrops();
  private snow = snowfall();
  private readonly rects = new Rects();
  private gl?: WebGLRenderingContext | null;
  private view?: WebGLUniformLocation | null;
  private last = 0;
  private corner: Vec = { x: 0, y: 0 };

  constructor() { this.canvas.hidden = true; }

  /** Made the first time it rains. Without WebGL no drops fall here; Play still shows them. */
  private start() {
    const gl = (this.gl = this.canvas.getContext('webgl', { antialias: false, depth: false, stencil: false }));
    if (!gl) return;
    const program = gl.createProgram()!;
    for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, text), gl.compileShader(s), gl.attachShader(program, s); }
    gl.linkProgram(program), gl.useProgram(program);
    this.view = gl.getUniformLocation(program, 'uView');
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    const pos = gl.getAttribLocation(program, 'aPos'), colour = gl.getAttribLocation(program, 'aColour');
    gl.enableVertexAttribArray(pos), gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 12, 0);
    gl.enableVertexAttribArray(colour), gl.vertexAttribPointer(colour, 4, gl.UNSIGNED_BYTE, true, 12, 8);
    gl.enable(gl.BLEND), gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (!this.canvas.dataset.kept) (this.canvas.dataset.kept = 'yes'), this.canvas.addEventListener('webglcontextlost', (e) => e.preventDefault()), this.canvas.addEventListener('webglcontextrestored', () => this.start());
  }

  /** Another level is shown, or nobody watched: what fell is gone, and what falls now has done so for a while. */
  fresh() { (this.rain = rainDrops()), (this.snow = snowfall()), (this.rects.count = 0); }

  /** `amount`: how hard it rains now, or snows when it is `snowy`. `origin` and `scale`: where the level is in a window of this size, as for everything else. `gusts`: the lines of hard wind show, over a level of so many tiles. */
  draw(size: { width: number; height: number }, dpr: number, gusts: { w: number; h: number } | undefined, amount: number, snowy: () => boolean, blows: WindParams, origin: Vec, scale: number, seconds: number) {
    const { canvas, rects } = this, { style } = canvas;
    const falls = amount > 0 || rects.count > 0 || !!gusts; // the last drops still fall to the ground
    if (canvas.hidden !== !falls) canvas.hidden = !falls;
    if (!falls) return void (this.last = seconds);
    if (this.gl === undefined) this.start();
    const { gl } = this;
    if (!gl || gl.isContextLost()) return;
    const x = Math.floor(-origin.x / scale), y = Math.floor(-origin.y / scale), width = Math.ceil(size.width / scale) + 1, height = Math.ceil(size.height / scale) + 1;
    const wind = ofWind(blows, (w) => (w.windBase + w.windGust / 2) * Math.cos((w.windDir * Math.PI) / 180)), dt = Math.max(0, Math.min(0.2, seconds - this.last));
    rects.count = 0;
    if (snowy()) this.snow(rects as unknown as Pen, { x, y, width, height } as Box, amount, wind, dt, x - this.corner.x, y - this.corner.y);
    else this.rain({ x, y, width, height }, amount, wind, dt, rects);
    if (gusts) gustLines(gusts, { x, y, w: width, h: height }, seconds, windFrame(seconds, blows), (px, py, w, a) => rects.dot(px, py, w, 1, a));
    (this.last = seconds), (this.corner = { x, y });
    if (canvas.width !== width || canvas.height !== height) (canvas.width = width), (canvas.height = height);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0), gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4f(this.view!, x, y, width, height);
    gl.bufferData(gl.ARRAY_BUFFER, rects.floats, gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, rects.count * 6);
    const place = `translate(${(origin.x + x * scale) / dpr}px,${(origin.y + y * scale) / dpr}px)`, wide = `${(width * scale) / dpr}px`, tall = `${(height * scale) / dpr}px`;
    if (style.transform !== place) style.transform = place;
    if (style.width !== wide) style.width = wide;
    if (style.height !== tall) style.height = tall;
  }
}
