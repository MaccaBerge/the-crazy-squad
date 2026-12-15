import * as Phaser from 'phaser';

/**
 * Lit edges on one image (an internal filter, after its wind): finds the lines in its own picture, its outline and
 * the lines inside it (a jaw, a seam, a headband's edge), by how sharply the brightness changes, and draws them as
 * light in `color`. A soft fade, such as a body melting into clouds, has no sharp change, so it stays dark.
 * `rest` is how bright the lines are; `sweep` (0 at the top, 1 at the bottom, outside that none) runs a band of
 * extra light down them. Drawn additively.
 */
export class Edges extends Phaser.Filters.Controller {
  color = [1, 1, 1];
  rest = 0;
  sweep = -1;

  constructor(camera: Phaser.Cameras.Scene2D.Camera) {
    super(camera, 'FilterEdges');
    this.paddingOverride = new Phaser.Geom.Rectangle(-2, -2, 4, 4); // room for the outline just outside the edge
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
varying vec2 outTexCoord;
#pragma phaserTemplate(fragmentHeader)

float lum(vec2 o) {
  vec4 c = texture2D(uMainSampler, outTexCoord + o / resolution);
  return dot(c.rgb, vec3(0.3, 0.59, 0.11)); // premultiplied: outside them is dark, so the outline counts too
}

void main() {
  float tl = lum(vec2(-1.0, 1.0)), t = lum(vec2(0.0, 1.0)), tr = lum(vec2(1.0, 1.0));
  float l = lum(vec2(-1.0, 0.0)), r = lum(vec2(1.0, 0.0));
  float bl = lum(vec2(-1.0, -1.0)), b = lum(vec2(0.0, -1.0)), br = lum(vec2(1.0, -1.0));
  float gx = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
  float gy = (tl + 2.0 * t + tr) - (bl + 2.0 * b + br);
  float line = smoothstep(0.35, 0.9, length(vec2(gx, gy))); // only the clear lines, not every speck of shading
  float y = 1.0 - outTexCoord.y + 0.25 * outTexCoord.x; // from the top, a little slanted
  float band = exp(-pow((y - sweep * 1.4 + 0.1) / 0.09, 2.0));
  float v = line * (rest + 1.4 * band);
  gl_FragColor = vec4(color * v, v);
}`;

export class EdgesNode extends Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super('FilterEdges', manager, undefined, FRAG);
  }

  setupUniforms(c: Edges, dc: Phaser.Renderer.WebGL.DrawingContext) {
    const pm = this.programManager;
    pm.setUniform('resolution', [dc.width, dc.height]);
    pm.setUniform('color', c.color);
    pm.setUniform('rest', c.rest);
    pm.setUniform('sweep', c.sweep);
  }
}
