import * as Phaser from 'phaser';

/**
 * Wind in hair and cloth, on one image (as an internal filter, so the map lines up with its texture): a map the
 * image's size says how much each pixel moves (red) and which way (green, blue: x, y; 0.5 is none); waves run out
 * from where the weight starts (the roots) to where it's full (the tips). Maps are made by art/title.mjs.
 */
export class Wind extends Phaser.Filters.Controller {
  time = 0; // s, drives the waves
  amp = 3; // px a pixel of full weight moves at most
  glTexture: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;

  constructor(camera: Phaser.Cameras.Scene2D.Camera, map: string) {
    super(camera, 'FilterWind');
    this.glTexture = camera.scene.sys.textures.getFrame(map).glTexture!;
  }
}

const FRAG = `
#pragma phaserTemplate(shaderName)
precision mediump float;
uniform sampler2D uMainSampler;
uniform sampler2D uWindSampler;
uniform vec2 resolution;
uniform float time;
uniform float amp;
varying vec2 outTexCoord;
#pragma phaserTemplate(fragmentHeader)

void main() {
  vec3 w = texture2D(uWindSampler, outTexCoord).rgb;
  vec2 dir = (w.gb - 0.5) * 2.0;
  float wave = 0.7 * sin(time * 3.1 - w.r * 5.0) + 0.3 * sin(time * 5.3 - w.r * 8.0 + 1.7);
  vec2 off = dir * w.r * amp * wave;
  gl_FragColor = boundedSampler(uMainSampler, outTexCoord - off / resolution);
}`;

export class WindNode extends Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super('FilterWind', manager, undefined, FRAG);
  }

  setupTextures(c: Wind, textures: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper[]) {
    textures[1] = c.glTexture;
  }

  setupUniforms(c: Wind, dc: Phaser.Renderer.WebGL.DrawingContext) {
    const pm = this.programManager;
    pm.setUniform('uWindSampler', 1);
    pm.setUniform('resolution', [dc.width, dc.height]);
    pm.setUniform('time', c.time);
    pm.setUniform('amp', c.amp);
  }
}
