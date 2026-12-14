import * as Phaser from 'phaser';

/**
 * Rim light on one image (an internal filter, after its wind): a thin line of `color` just outside the edge of what
 * it shows, strongest where the edge is sharp (a soft fade, such as a body melting into clouds, gets almost none).
 * `rest` is how bright the whole rim is; `sweep` (0 at the top, 1 at the bottom, outside that none) puts a band of
 * extra light on it, so the light can run down them once. Drawn additively.
 */
export class Rim extends Phaser.Filters.Controller {
  color = [1, 1, 1];
  rest = 0;
  sweep = -1;
  width = 3; // px of the filter's picture (the texture's own px)

  constructor(camera: Phaser.Cameras.Scene2D.Camera) {
    super(camera, 'FilterRim');
    this.paddingOverride = new Phaser.Geom.Rectangle(-4, -4, 8, 8); // room for the line outside the edge
  }
}

const FRAG = `
#pragma phaserTemplate(shaderName)
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 resolution;
uniform vec3 color;
uniform float rest;
uniform float sweep;
uniform float width;
varying vec2 outTexCoord;
#pragma phaserTemplate(fragmentHeader)

void main() {
  vec2 d = width / resolution;
  float a = texture2D(uMainSampler, outTexCoord).a, m = 0.0;
  for (int i = 0; i < 8; i++) {
    float t = float(i) * 0.785398;
    m = max(m, texture2D(uMainSampler, outTexCoord + vec2(cos(t), sin(t)) * d).a);
  }
  float rim = clamp((m - a) * 1.5, 0.0, 1.0);
  float y = 1.0 - outTexCoord.y + 0.25 * outTexCoord.x; // from the top, a little slanted
  float band = exp(-pow((y - sweep * 1.4 + 0.1) / 0.09, 2.0));
  float v = rim * (rest + 1.6 * band);
  gl_FragColor = vec4(color * v, v);
}`;

export class RimNode extends Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super('FilterRim', manager, undefined, FRAG);
  }

  setupUniforms(c: Rim, dc: Phaser.Renderer.WebGL.DrawingContext) {
    const pm = this.programManager;
    pm.setUniform('resolution', [dc.width, dc.height]);
    pm.setUniform('color', c.color);
    pm.setUniform('rest', c.rest);
    pm.setUniform('sweep', c.sweep);
    pm.setUniform('width', c.width);
  }
}
