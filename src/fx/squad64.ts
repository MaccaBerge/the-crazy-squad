import * as Phaser from 'phaser';
import { ALIVE, SQUAD64 } from '../world/painterly/glsl';
import { squadTable } from '../world/painterly/stage';

/** Phaser puts pictures into the graphics card with their last row first. */
const upsideDown = (d: Uint8Array, wide: number) => { const out = new Uint8Array(d.length), n = d.length / wide; for (let y = 0; y < n; y++) out.set(d.subarray(y * wide, (y + 1) * wide), (n - 1 - y) * wide); return out; };

/** The last step of the Painterly Twilight look: every pixel gets the nearest Squad 64 colour, except where someone shows. Where that changes with the light is fixed to the ground. */
export class Squad64 extends Phaser.Filters.Controller {
  at = { x: 0, y: 0 }; // the level px in the top left corner
  readonly table: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;
  constructor(camera: Phaser.Cameras.Scene2D.Camera) {
    super(camera, 'FilterSquad64');
    const { textures } = camera.scene, key = 'squad-64';
    this.table = (textures.exists(key) ? textures.get(key) : textures.addUint8Array(key, upsideDown(squadTable(), 1024 * 4), 1024, 32)!).source[0].glTexture!;
  }
}

const modes = new WeakMap<Phaser.Renderer.WebGL.WebGLRenderer, number>();
/** The blend mode for people and dogs: drawn as always, and marked as someone (`ALIVE`) for the last step. Needs `readyAlive`. */
export function aliveMode(renderer: Phaser.Renderer.WebGL.WebGLRenderer): number {
  const { gl } = renderer;
  let mode = modes.get(renderer);
  if (mode === undefined) {
    renderer.addBlendMode([gl.ONE, gl.ONE_MINUS_SRC_ALPHA], gl.FUNC_ADD);
    modes.set(renderer, (mode = renderer.blendModes.length - 1)); // addBlendMode answers one too few
    renderer.blendModes[mode].func = [gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.CONSTANT_ALPHA, gl.ONE_MINUS_SRC_ALPHA];
  }
  return mode;
}

/** The number the mode marks with. Phaser clears it before each Extern, so each of ours sets it again. Nothing else in Phaser uses it. */
export const readyAlive = (renderer: Phaser.Renderer.WebGL.WebGLRenderer) => renderer.glWrapper.updateBlendColor({ blend: { color: [0, 0, 0, ALIVE] } } as never, true);

const FRAG = `
#pragma phaserTemplate(shaderName)
precision highp float;
uniform sampler2D uMainSampler;
uniform sampler2D uSquad;
uniform vec2 resolution;
uniform vec2 uAt;
varying vec2 outTexCoord;
#pragma phaserTemplate(fragmentHeader)
${SQUAD64}
void main() {
  vec4 c = boundedSampler(uMainSampler, outTexCoord);
  vec2 px = floor(vec2(outTexCoord.x, 1.0 - outTexCoord.y) * resolution);
  gl_FragColor = vec4(squad64(c.rgb, c.a, px + uAt), 1.0) * step(0.5, c.a);
}`;

export class Squad64Node extends Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) { super('FilterSquad64', manager, undefined, FRAG); }
  setupTextures(c: Squad64, textures: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper[]) { textures[1] = c.table; }
  setupUniforms(c: Squad64, dc: Phaser.Renderer.WebGL.DrawingContext) {
    const pm = this.programManager;
    pm.setUniform('uSquad', 1);
    pm.setUniform('resolution', [dc.width, dc.height]);
    pm.setUniform('uAt', [c.at.x, c.at.y]);
  }
}
