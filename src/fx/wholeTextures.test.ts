import { expect, test } from 'vitest';
import getTexRes from '../../node_modules/phaser/src/renderer/webgl/shaders/GetTexRes-glsl.js?raw';
import getTexture from '../../node_modules/phaser/src/renderer/webgl/shaders/GetTexture-glsl.js?raw';
import { roundTexture } from './wholeTextures';

test("the texture number is rounded everywhere Phaser's shaders compare it", () => {
  for (const source of [getTexture, getTexRes]) {
    const uses = source.match(/outTexDatum/g)!.length, rounded = roundTexture(source);
    expect(uses).toBeGreaterThan(0);
    expect(rounded.match(/floor\(outTexDatum \+ 0\.5\)/g)).toHaveLength(uses);
  }
});
