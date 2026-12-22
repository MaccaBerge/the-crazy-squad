import type Phaser from 'phaser';

/** Snowflakes in place of rain, on levels where snow lies. Takes what `shower` in rain.ts takes. */
export function snowfall() {
  const flakes = Array.from({ length: 170 }, (_, i) => ({ x: (i * 0.618034) % 1, y: (i * 0.414214) % 1 }));
  let t = 0;
  return (g: Phaser.GameObjects.Graphics, view: Phaser.Geom.Rectangle, amount: number, wind: number, dt: number, dx: number, dy: number) => {
    t += dt;
    const w = view.width + 20, h = view.height + 20;
    for (let i = 0; i < flakes.length * amount; i++) {
      const f = flakes[i], near = i % 5 === 0, speed = (near ? 34 : 21) + (i % 7);
      f.x = (f.x + ((wind * 46 + Math.sin(t * 1.3 + i) * 7) * dt - dx) / w + 2) % 1;
      f.y = (f.y + (speed * dt - dy) / h + 2) % 1;
      const size = near ? 2 : 1;
      g.fillStyle(0xf4f8ff, near ? 0.85 : 0.6).fillRect(Math.round(view.x - 10 + f.x * w), Math.round(view.y - 10 + f.y * h), size, size);
    }
  };
}
