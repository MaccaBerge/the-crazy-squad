import type Phaser from 'phaser';

const FADE = 1.2; // s a flake takes to come or go when it starts to snow more or less: it falls too slowly to wait for the ground

/** Snowflakes in place of rain, on levels where snow lies. Takes what `shower` in rain.ts takes. */
export function snowfall() {
  const flakes: { x: number; y: number; seen: number }[] = []; // by chance, or thousands of them would show a pattern
  let t = 0, wide = 0, was: number | undefined;
  return (g: Phaser.GameObjects.Graphics, view: Phaser.Geom.Rectangle, amount: number, wind: number, dt: number, dx: number, dy: number) => {
    t += dt;
    const w = view.width + 20, h = view.height + 20;
    // As many as fit how much of the level is in view: as thick at every zoom, and at once when the zoom steps.
    const count = Math.ceil(170 * amount * view.width * view.height / (427 * 240)), zoomed = Math.abs(Math.log(view.width / wide)) > 0.2, more = was !== undefined && amount > was && !zoomed;
    if (zoomed) flakes.length = Math.min(flakes.length, count);
    (wide = view.width), (was = amount);
    for (let i = 0; i < Math.max(count, flakes.length); i++) {
      const f = (flakes[i] ??= { x: Math.random(), y: Math.random(), seen: more ? 0 : 1 }), near = i % 5 === 0, speed = (near ? 34 : 21) + (i % 7);
      f.seen = Math.max(0, Math.min(1, f.seen + (i < count ? dt : -dt) / FADE));
      f.x = (f.x + ((wind * 46 + Math.sin(t * 1.3 + i) * 7) * dt - dx) / w + 2) % 1;
      f.y = (f.y + (speed * dt - dy) / h + 2) % 1;
      const size = near ? 2 : 1;
      if (f.seen) g.fillStyle(0xf4f8ff, (near ? 0.85 : 0.6) * f.seen).fillRect(Math.round(view.x - 10 + f.x * w), Math.round(view.y - 10 + f.y * h), size, size);
    }
    while (flakes.length > count && !flakes[flakes.length - 1].seen) flakes.pop();
  };
}
