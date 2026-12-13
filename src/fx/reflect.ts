import * as Phaser from 'phaser';

/**
 * A live reflection in water, on a Layer (so it works on the camera's whole picture): every pixel below `horizon`
 * shows what is above `mirror`, mirrored and squashed by `squash`, in rows that ripple sideways in whole `pixel`
 * steps, darkened and blended over what was there. All in canvas px from the top.
 */
export class Reflect extends Phaser.Filters.Controller {
  horizon = 0;
  mirror = 0; // the line that touches the water: things there show right at the horizon
  squash = 0.58; // water px per px above
  pixel = 1; // canvas px per view px: the ripples move in these steps, so they stay chunky
  strength = 0.9; // how much of the old water the reflection covers, near the horizon
  time = 0; // s, drives the ripples

  constructor(camera: Phaser.Cameras.Scene2D.Camera) {
    super(camera, 'FilterReflect');
  }
}

const FRAG = `
#pragma phaserTemplate(shaderName)
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 resolution;
uniform float horizon;
uniform float mirror;
uniform float squash;
uniform float pixel;
uniform float strength;
uniform float time;
varying vec2 outTexCoord;
#pragma phaserTemplate(fragmentHeader)

void main() {
  vec4 here = texture2D(uMainSampler, outTexCoord);
  vec2 px = floor(outTexCoord * resolution) + 0.5;
  float y = resolution.y - px.y; // from the top
  float d = y - horizon;
  if (d <= 0.0) { gl_FragColor = here; return; }
  float deep = clamp(d / max(1.0, resolution.y - horizon), 0.0, 1.0);
  // Rows two view px tall slide sideways by whole view px: more, and slower, further out.
  float row = floor(d / (2.0 * pixel));
  float wave = sin(row * 1.13 - time * 2.2) * 0.6 + sin(row * 0.41 + time * 1.3) * 0.4;
  float off = floor(wave * (0.6 + 3.0 * deep) + 0.5) * pixel;
  float srcY = mirror - d / squash;
  if (srcY < 0.0) { gl_FragColor = here; return; }
  vec2 src = vec2(px.x + off, srcY);
  vec4 there = texture2D(uMainSampler, vec2(src.x / resolution.x, 1.0 - src.y / resolution.y));
  vec3 water = there.rgb * vec3(0.84, 0.74, 0.92); // darker and a little purple, as the painting has it
  float k = strength * mix(1.0, 0.7, deep) * smoothstep(0.0, 4.0 * pixel, d); // the bright horizon line stays
  gl_FragColor = vec4(mix(here.rgb, water, k), here.a);
}`;

export class ReflectNode extends Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super('FilterReflect', manager, undefined, FRAG);
  }

  setupUniforms(c: Reflect, dc: Phaser.Renderer.WebGL.DrawingContext) {
    const pm = this.programManager;
    pm.setUniform('resolution', [dc.width, dc.height]);
    pm.setUniform('horizon', c.horizon);
    pm.setUniform('mirror', c.mirror);
    pm.setUniform('squash', c.squash);
    pm.setUniform('pixel', c.pixel);
    pm.setUniform('strength', c.strength);
    pm.setUniform('time', c.time);
  }
}
