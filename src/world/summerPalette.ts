import type Phaser from 'phaser';

// Optional colour study. Bake each sheet once and keep the original frame
// coordinates so animated water, wind and the existing light cycle still work.
export function summerPalette(scene: Phaser.Scene, scenery: Phaser.GameObjects.Image[], gradeTerrain: boolean) {
  const keys = new Set(['crossing','ledge','valley-cabin',
    'rooted:spruce','rooted:birch','rooted:heather','nature:fern','meadow-tufts']);
  // The new PixelLab terrain already has summer colours baked in.
  if (gradeTerrain) {
    keys.add('iso-ground');
    keys.add('banks');
  }
  for (const img of scenery) {
    const source = img.texture;
    if (!keys.has(source.key.split('~')[0])) continue;
    const key = 'summer:' + source.key;
    if (!scene.textures.exists(key)) {
      const sheet = source.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
      const copy = scene.textures.createCanvas(key, sheet.width, sheet.height)!;
      const ctx = copy.context;
      ctx.drawImage(sheet, 0, 0);
      const pixels = ctx.getImageData(0, 0, sheet.width, sheet.height);
      const p = pixels.data;
      for (let i = 0; i < p.length; i += 4) {
        if (!p[i+3]) continue;
        const r = p[i], g = p[i+1], b = p[i+2];
        const y = .25*r + .65*g + .1*b;
        const light = Math.sin(Math.PI*y/255);
        const water = source.key === 'banks' && b > r && g > r;
        const leaf = g > r && g > b;
        const lift = (leaf ? 46 : 34)*light;
        p[i] = r + .32*(r-y) + (water ? -10 : lift);
        p[i+1] = g + .32*(g-y) + lift;
        p[i+2] = b + .32*(b-y) + (water ? 65*light : leaf ? lift*.42 : lift*.85);
      }
      ctx.putImageData(pixels, 0, 0);
      for (const name of source.getFrameNames()) {
        const frame = source.get(name);
        copy.add(name, 0, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight);
      }
      copy.refresh();
    }
    img.setTexture(key, img.frame.name);
  }
}
