import * as Phaser from 'phaser';
import { glowMode } from '../fx/squad64';
import type { Vec } from '../movement';
import { DEPTH } from '../world/constants';
import { drawLightning, type Lightning, lightning, SLOWMO } from './slowmo';

const TRAIL_MS = 600; // how far back the lightning trail reaches
const ARC_EVERY = 30; // ms between new arcs off the body
type Sprite = Phaser.GameObjects.Sprite;
type Arc = { l: Lightning; born: number; life: number };

/**
 * Christian's slow-mo, on him: arcs of lightning crackling off his body and swept back as he runs, a trail of live
 * lightning strands along his path, and glowing afterimages.
 * Everything is in the suit colours and drawn additively, so it reads as light, not paint.
 */
export class SpeedFx {
  private glow: Phaser.GameObjects.Graphics;
  private core: Phaser.GameObjects.Graphics;
  private trail: (Vec & { t: number })[] = [];
  private arcs: Arc[] = []; // relative to his chest, so they ride along with him
  private nextArc = 0;
  private nextGhost = 0;
  private lastGhost: Vec = { x: 0, y: 0 };

  constructor(private scene: Phaser.Scene) {
    this.glow = scene.add.graphics().setBlendMode(glowMode(scene.game)).setDepth(DEPTH.effects + 1);
    this.core = scene.add.graphics().setDepth(DEPTH.effects + 2);
  }

  /**
   * Per rendered frame. `k` is how strong slow-mo is right now (0 off, 1 full). `bolts` off: afterimages carry the look,
   * as copies one every `gap` px (~10+ separate figures, ~2 blended).
   */
  update(now: number, s: Sprite, v: Vec, k: number, { bolts = true, gap = 2, alpha = 0.5 } = {}) {
    const glow = this.glow.clear(), core = this.core.clear();
    if (k <= 0) {
      this.trail = [];
      this.arcs = [];
      return;
    }
    const speed = Math.hypot(v.x, v.y), moving = speed > 10, chest = { x: s.x, y: s.y - 13 };
    const back = moving ? { x: -v.x / speed, y: -v.y / speed } : { x: 0, y: 0 };

    // Trail: live strands of lightning along where he just ran, re-jagged every frame so they writhe, fading behind.
    if (!bolts) (this.trail = []), (this.arcs = []);
    if (moving && bolts) this.trail.push({ x: chest.x, y: chest.y, t: now });
    this.trail = this.trail.filter((p) => now - p.t < TRAIL_MS);
    if (this.trail.length > 3) {
      const pts = this.trail.filter((_, i) => i % 3 === 0 || i === this.trail.length - 1);
      for (let strand = 0; strand < 3; strand++) {
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i], fade = 1 - (now - a.t) / TRAIL_MS;
          const w = (p: Vec, j: number) => ({ x: p.x + (Math.random() * 2 - 1) * 2 * (1 - j * 0.5), y: p.y + (strand - 1) * 3 + (Math.random() * 2 - 1) * 2 });
          drawLightning(glow, core, lightning(w(a, 0), w(b, 1), { depth: 2, jag: 0.35, fork: 0.1 }), k * fade * (strand === 1 ? 1 : 0.75), { thin: true });
        }
      }
    }

    // Arcs off his body: they start on him and reach out, swept behind him when he runs. Each lives a few frames.
    if (bolts && now >= this.nextArc) {
      this.nextArc = now + ARC_EVERY;
      for (let n = 0; n < 2; n++) {
        const from = { x: (Math.random() * 2 - 1) * 5, y: (Math.random() * 2 - 1) * 10 };
        const ang = Math.random() * Math.PI * 2, reach = 7 + Math.random() * 11;
        const to = { x: from.x + Math.cos(ang) * reach + back.x * 12, y: from.y + Math.sin(ang) * reach * 1.3 + back.y * 12 };
        this.arcs.push({ l: lightning(from, to, { depth: 3, jag: 0.3, fork: 0.2 }), born: now, life: 60 + Math.random() * 80 });
      }
    }
    this.arcs = this.arcs.filter((a) => now - a.born < a.life);
    for (const a of this.arcs) {
      const flick = Math.random() < 0.15 ? 0.3 : 1; // the odd frame dims, so it crackles
      drawLightning(glow, core, a.l, k * flick * (1 - (now - a.born) / a.life), { at: chest, thin: true });
    }

    // Afterimages: copies of him left behind as he runs. With the lightning they're a faint orange glow; without, they
    // carry the look: brighter, longer, and cooling from gold through orange to red as they fade, a speedster's streak.
    if (moving && (bolts ? now >= this.nextGhost : Phaser.Math.Distance.BetweenPoints(s, this.lastGhost) >= gap)) {
      this.nextGhost = now + 45;
      this.lastGhost = { x: s.x, y: s.y };
      const ghost = this.scene.add.image(s.x, s.y, s.texture.key, s.frame.name).setOrigin(s.originX, s.originY).setFlipX(s.flipX).setDepth(s.depth - 1e-7)
        .setTint(bolts ? SLOWMO.orange : SLOWMO.gold).setTintMode(Phaser.TintModes.FILL).setBlendMode(glowMode(this.scene.game)).setAlpha((bolts ? 0.2 : alpha * Math.min(1, gap / 5)) * k * s.alpha); // closer copies overlap more, so each is fainter; they fade with his i-frame flicker too, or they pile into a white blob
      const ramp = [SLOWMO.gold, SLOWMO.orange, SLOWMO.red];
      this.scene.tweens.add({
        targets: ghost, alpha: 0, duration: bolts ? 200 : 380,
        onUpdate: (tw) => bolts || ghost.setTint(ramp[Math.min(2, Math.floor(tw.progress * 3))]), // stepped, not blended: pixel art
        onComplete: () => ghost.destroy(),
      });
    }
  }
}
