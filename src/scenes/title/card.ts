import * as Phaser from 'phaser';
import { text } from '../../ui/font';

/** What each card says: from docs/characters-abilities-blueprint.md §3 (basic attack, E, puzzle action, when to swap). */
const SAYS: Record<string, { lines: [string, string][]; swap: string }> = {
  Marcus: {
    lines: [
      ['Energy blade', 'Slash, backslash, then a wide slash that knocks dogs back.'],
      ['E: Drone buddy', 'Three drones hunt dogs on their own and zap them.'],
      ['Puzzle: Hack', 'Opens terminals, electronic doors and cameras.'],
    ],
    swap: 'Swap to him when a pack surrounds you.',
  },
  Christian: {
    lines: [
      ['Punch, punch, kick', 'Fast and light. Only the kick pushes.'],
      ['E: Slow-mo', 'He runs so fast the world slows down around him.'],
      ['Puzzle: Speed', 'Timed switches, and gaps only a sprint can reach.'],
    ],
    swap: 'Swap to him when you need to get away, or beat the clock.',
  },
  Kristian: {
    lines: [
      ['Wrench swing', 'Slow, wide and heavy, with a big knockback.'],
      ['E: Scrap mini-gun', 'Builds a mini-gun from scrap and fires for 4 seconds.'],
      ['Puzzle: Repair', 'Fixes broken machines, bridges, lifts and power.'],
    ],
    swap: 'Swap to him when a big dog needs breaking.',
  },
  Jonas: {
    lines: [
      ['Ice ball', 'Shot with his bandy stick. It slows the dog it hits.'],
      ['E: Deep freeze', 'A big ice ball that freezes every dog near it solid.'],
      ['Puzzle: Freeze', 'Turns water into paths and jams machines.'],
    ],
    swap: 'Swap to him when dogs must be kept at a distance.',
  },
};

const DEPTH = 20; // over everything on the title, the menu included

/**
 * A character card over the title: their full-body portrait (public/assets/title/card-<name>.png, made by
 * `npm run art:title`) on a dark veil, their name, role, attack, ability and puzzle action, and when to swap to them.
 * Made when it opens, destroyed when it closes; it comes in with a short slide.
 */
export class Card {
  private parts: Phaser.GameObjects.GameObject[] = [];
  private veil: Phaser.GameObjects.Rectangle;
  private glow!: Phaser.GameObjects.Image;
  private portrait!: Phaser.GameObjects.Image;
  private words: Phaser.GameObjects.BitmapText[] = [];
  private a = 0; // how far in it has come, 0–1
  private px = 0;

  constructor(scene: Phaser.Scene, vw: number, vh: number, who: { name: string; nick?: string; role: string; color: number }, pad: boolean) {
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.parts.push(o), o);
    this.veil = add(scene.add.rectangle(0, 0, vw, vh, 0x0a0412).setOrigin(0).setDepth(DEPTH).setAlpha(0));
    const key = `title-card-${who.name}`, tex = scene.textures.get(key), src = tex.getSourceImage();
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR); // shown at whatever size fits: smooth
    const foot = add(text(scene, vw / 2, vh - 8, `< >  the others     ${pad ? 'B' : 'Esc'}  back`, { color: 0x8a7aa0 }).setDepth(DEPTH).setAlpha(0));
    // Laid out big first; on a small screen (a narrow window, a phone) with a smaller portrait so the words get
    // more room, then without the details, last without when to swap, until it all fits above the footer.
    const top = foot.y - foot.height / 2 - 4; // the footer's top, with a little room
    const shown = who.nick ?? who.name, probe = text(scene, 0, 0, shown, { scale: 2 }), wide = probe.width; // the name, big
    probe.destroy();
    const tries = [[0.88, true, true], [0.7, true, true], [0.55, true, true], [0.6, false, true], [0.6, false, false]] as const;
    for (const [tall, details, swap] of tries) {
      const ph = Math.round(vh * tall), scale = ph / src.height, pw = src.width * scale, gap = 14;
      const colW = Math.min(220, vw - pw - gap - 24);
      this.px = Math.round(vw / 2 - (pw + gap + colW) / 2 + pw / 2);
      const x = Math.round(this.px + pw / 2 + gap), words: Phaser.GameObjects.BitmapText[] = [];
      let y = Math.round(vh * (details ? 0.16 : 0.08));
      const say = (str: string, color: number, gapAfter: number, size = 1) => {
        const t = text(scene, x, y, str, { color, scale: size }).setOrigin(0).setMaxWidth(colW / size).setDepth(DEPTH).setAlpha(0);
        words.push(t);
        y += Math.round(t.height) + gapAfter; // height is already scaled
      };
      say(shown, who.color, 4, wide > colW ? 1 : 2); // smaller if it wouldn't fit
      say(who.role, 0xf1e0c6, details ? 12 : 8);
      for (const [head, body] of SAYS[who.name].lines) details ? (say(head, who.color, 3), say(body, 0xb8a8c8, 9)) : say(head, who.color, 4);
      if (swap) say(SAYS[who.name].swap, 0xf1e0c6, 0);
      if (y > top && swap) { words.forEach((w) => w.destroy()); continue; }
      this.glow = add(scene.add.image(this.px, vh * 0.5, 'title-glow').setTint(who.color).setBlendMode(Phaser.BlendModes.ADD).setScale((ph * 1.1) / 64).setDepth(DEPTH).setAlpha(0));
      this.portrait = add(scene.add.image(this.px, Math.round(Math.min(vh * 0.95, top)), key).setOrigin(0.5, 1).setScale(scale).setDepth(DEPTH).setAlpha(0));
      words.forEach(add);
      this.words.push(...words, foot);
      break;
    }
  }

  update(dt: number, t: number) {
    this.a += (1 - this.a) * (1 - Math.exp(-12 * dt));
    const a = this.a;
    this.veil.setAlpha(0.86 * a);
    this.glow.setAlpha(a * (0.4 + 0.08 * Math.sin(t * 2)));
    this.portrait.setAlpha(a).setX(this.px + Math.round((1 - a) * 14));
    this.words.forEach((w, i) => w.setAlpha(Math.min(1, Math.max(0, a * 1.4 - i * 0.04))));
  }

  destroy() {
    this.parts.forEach((p) => p.destroy());
  }
}
