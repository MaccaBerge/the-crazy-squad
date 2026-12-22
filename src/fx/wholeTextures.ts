import type * as Phaser from 'phaser';

/**
 * Phaser 4.2 draws many textures in one go and tells the shader which one to use by number, compared exactly. On some
 * graphics chips that number arrives a hair off on turned pictures, and blocks of a swaying tree go missing.
 * This rounds it first, as Phaser 4.3 does: delete this file with that upgrade.
 */
export function wholeTextures(game: Phaser.Game) {
  const renderer = game.renderer;
  if (!('createProgram' in renderer)) return; // drawing without WebGL
  const create = renderer.createProgram;
  renderer.createProgram = function (vertex: string, fragment: string) { return create.call(this, vertex, roundTexture(fragment)); };
}

export const roundTexture = (fragment: string) =>
  fragment.replace(/outTexDatum == /g, 'floor(outTexDatum + 0.5) == ').replace('float texId = outTexDatum;', 'float texId = floor(outTexDatum + 0.5);');
