import { meadow } from './meadow';
const terrain = new URLSearchParams(location.search).get('map') === 'terrain';
import * as Phaser from 'phaser';
import { SQUAD } from '../characters';
import { createAnims, preloadSprites, type AnimsFile } from '../art/sprites';
import { sheetDir, snapDir, type Dir } from '../art/facing';
import { screenToWorldDir, project } from '../world/iso';

// A fixed 384×256 logical view with two render pixels per game pixel.
// Only the terrain sampling changes. No campaign state or level assets needed.
export class DensityScene extends Phaser.Scene {
  constructor() { super('density'); }

  preload() {
    preloadSprites(this, SQUAD);
    if (terrain) {
      for (const key of ['ground', 'pixellab']) {
        this.load.spritesheet(key, 'assets/iso/' + key + '.png', { frameWidth: 64, frameHeight: 32 });
      }
    }
    else this.load.image('clearing', 'assets/density/clearing.png');
  }

  create() {
    createAnims(this, SQUAD);
    const label = (x: number, y: number, value: string) => this.add.text(x, y, value, {
      fontFamily: 'monospace', fontSize: '15px', color: '#fff2cf', backgroundColor: '#101914ef',
      padding: { x: 10, y: 7 },
    }).setOrigin(0.5).setDepth(700);
    if (terrain) {
      const select = meadow(this);
      const buttons = ['A  Procedural', 'B  PixelLab'].map((name, i) =>
        label(304 + 160*i, 24, name).setInteractive({useHandCursor:true})
          .on('pointerdown', () => choose(i === 1)));
      let pixel = true;
      function choose(next: boolean) {
        pixel = next;
        select(pixel);
        buttons.forEach((b,i) => b.setBackgroundColor(i === +pixel ? '#ffdc93' : '#101914ef')
          .setColor(i === +pixel ? '#16211a' : '#fff2cf'));
      }
      choose(true);
      this.input.keyboard!.on('keydown-SPACE', (e: KeyboardEvent) => { if (!e.repeat) choose(!pixel); });
      label(384, 59, 'Space A/B   Drag paint/erase   G grid   L light   F flowers   R reset');
    } else {
      const source = this.textures.get('clearing').getSourceImage() as HTMLImageElement;
      const [low, high] = [1, 2].map(scale => {
        const w = 384 * scale, h = 256 * scale;
        const tex = this.textures.createCanvas('terrain-' + scale, w, h)!;
        const ctx = tex.getContext();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(source, 0, 0, w, h);
        tex.refresh();
        tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
        return this.add.image(0, 0, tex.key).setOrigin(0).setScale(2 / scale);
      });
      const divider = this.add.rectangle(384, 256, 2, 512, 0xffdf9b).setDepth(600);
      let mode = 1, cut = 384;
      const tabs = ['A   32×16', 'SPLIT', 'B   64×32'].map((name, i) =>
        label(256 + i * 128, 28, name).setInteractive({ useHandCursor: true }).on('pointerdown', () => show(i)));
      function show(i: number) {
        mode = i;
        low.setVisible(i !== 2);
        high.setVisible(i !== 0).setCrop(i === 1 ? cut : 0, 0, i === 1 ? 768 - cut : 768, 512);
        divider.setVisible(i === 1).setX(cut);
        tabs.forEach((tab, j) => tab.setBackgroundColor(i === j ? '#ffdc93' : '#101914ef')
          .setColor(i === j ? '#16211a' : '#fff2cf'));
      }
      show(1);
      this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
        if (mode === 1 && p.isDown) {
          cut = Phaser.Math.Clamp(Math.round(p.x / 2) * 2, 4, 764);
          show(1);
        }
      });
      this.input.keyboard!.on('keydown-SPACE', () => show(mode === 2 ? 0 : 2));
      this.input.keyboard!.on('keydown-X', () => { cut = 384; show(1); });
    }
    let active = 0;
    const people = SQUAD.map(({ sprite }, i) => {
      const key = sprite!;
      const feet = (this.cache.json.get(key + '-anims') as AnimsFile).feet ?? 0;
      const actor = this.add.sprite(0, 0, key).setScale(2);
      actor.setOrigin(0.5, 1 - feet / actor.height);
      const shadow = this.add.ellipse(0, 0, 32, 10, 0x091406, 0.55).setDepth(1);
      return { actor, shadow, key, x: 258 + i * 84, y: [304, 312, 328, 342][i], dir: 'down' as Dir };
    });
    const hint = label(384, 486, '');
    const keyboard = this.input.keyboard!;
    const keys = keyboard.addKeys('W,A,S,D,LEFT,RIGHT,UP,DOWN') as Record<string, Phaser.Input.Keyboard.Key>;
    keyboard.on('keydown', (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (/^[1-4]$/.test(e.key)) active = Number(e.key) - 1;
    });
    this.events.on('update', (_time: number, ms: number) => {
      hint.setText(SQUAD[active].name + (terrain ? '    1–4 select    WASD move' : '   1–4 select   WASD move   Space A/B   X split   Drag divider'));
      const down = (a: string, b: string) => Number(keys[a].isDown || keys[b].isDown);
      const dx = down('D','RIGHT') - down('A','LEFT'), dy = down('S','DOWN') - down('W','UP');
      const world = screenToWorldDir({ x: dx, y: dy });
      const v = project(world.x, world.y);
      const step = 0.2 * Math.min(ms, 50) / (Math.hypot(dx, dy) || 1);
      people.forEach((p, i) => {
        const moving = active === i && (dx || dy);
        if (moving) {
          p.dir = snapDir(p.dir, v);
          // Keep feet below the painted ledge and spruce roots.
          p.x = Phaser.Math.Clamp(p.x + v.x * step, 24, 744);
          const edge = terrain ? 104 : p.x < 216 ? 228 : p.x > 572 ? 210 : 170;
          p.y = Phaser.Math.Clamp(p.y + v.y * step, edge, 452);
        }
        const { row, flip } = sheetDir(p.dir);
        const x = 2 * Math.round(p.x / 2), y = 2 * Math.round(p.y / 2);
        p.shadow.setPosition(x, y);
        p.actor.setPosition(x, y).setDepth(y).setFlipX(flip).play(p.key + (moving ? '/walk-' : '/idle-') + row, true);
      });
    });
  }
}
