import type Phaser from 'phaser';

/** Snowflakes in place of rain, on levels where snow lies. Takes what `shower` in rain.ts takes. */
export function snowfall() {
  const flakes: { x: number; y: number }[] = []; // by chance, or thousands of them would show a pattern
  let t = 0;
  return (g: Phaser.GameObjects.Graphics, view: Phaser.Geom.Rectangle, amount: number, wind: number, dt: number, dx: number, dy: number) => {
    t += dt;
    const w = view.width + 20, h = view.height + 20;
    // As many as fit how much of the level is in view: as thick at every zoom.
    for (let i = 0; i < 170 * amount * view.width * view.height / (427 * 240); i++) {
      const f = (flakes[i] ??= { x: Math.random(), y: Math.random() }), near = i % 5 === 0, speed = (near ? 34 : 21) + (i % 7);
      f.x = (f.x + ((wind * 46 + Math.sin(t * 1.3 + i) * 7) * dt - dx) / w + 2) % 1;
      f.y = (f.y + (speed * dt - dy) / h + 2) % 1;
      const size = near ? 2 : 1;
      g.fillStyle(0xf4f8ff, near ? 0.85 : 0.6).fillRect(Math.round(view.x - 10 + f.x * w), Math.round(view.y - 10 + f.y * h), size, size);
    }
  };
}
