import { warmMask, hearthSpill, fireOnActor, firelight } from '../world/cabinLight';
import * as Phaser from 'phaser';
import { sheetDir, snapDir, type Dir } from '../art/facing';
import type { AnimsFile } from '../art/sprites';
import { lastDevice } from '../input/gamepad';
import type { LocalController } from '../input/localController';
import { text } from '../ui/font';
import { cabinStart, moveInCabin, nearExit } from '../world/cabin';

interface Visit {
  controller: LocalController;
  texture: string;
}

/** The valley and HUD remain paused underneath this room. Share the existing
 * controller so held keys and gamepad buttons survive both transitions. */
export class CabinScene extends Phaser.Scene {
  private visit!: Visit;
  private spill!: Phaser.GameObjects.Image;
  private hearth!: Phaser.GameObjects.Image;
  private actor!: Phaser.GameObjects.Sprite;
  private shade!: Phaser.GameObjects.Ellipse;
  private prompt!: Phaser.GameObjects.BitmapText;
  private feet = { ...cabinStart };
  private dir: Dir = 'up-left';

  constructor() { super('cabin'); }

  create(visit: Visit) {
    this.visit = visit;
    visit.controller.clearPresses();
    this.feet = { ...cabinStart };
    this.dir = 'up-left';
    const cam = this.cameras.main;
    cam.setBackgroundColor('#111321');
    const layout = () => {
      cam.setZoom(Math.min(cam.width / 408, cam.height / 368, 2));
      cam.centerOn(192, 169);
    };
    layout();
    this.scale.on('resize', layout);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off('resize', layout));
    this.add.image(0, 0, 'cabin-room').setOrigin(0);
    this.spill=warmMask(this,'hearth-rug',192,96,(x,y)=>hearthSpill(x+96,y+150))
      .setPosition(96,150);
    this.hearth = this.add.image(248, 148, 'valley-glow').setTint(0xff8627)
      .setDisplaySize(116, 92).setBlendMode('ADD');
    // Woven threshold on the open edge, aligned with the exterior door.
    const mat = this.add.graphics();
    for (let i = 0; i < 16; i++) {
      const stripe = [1, 3, 12, 14].includes(i);
      const x = cabinStart.x + i - 5, y = cabinStart.y + i / 2 - 2;
      mat.fillStyle(stripe ? 0xffcb77 : i%2 ? 0x8c3031 : 0x6c222d);
      for (let j = -16; j < 16; j++) mat.fillRect(x+j, Math.floor(y-j/2), 1, 1);
    }
    const sheet = this.cache.json.get(visit.texture + '-anims') as AnimsFile | undefined;
    this.shade = this.add.ellipse(0, 0, 23, 9, 0x170d1b, .5);
    this.actor = this.add.sprite(0, 0, visit.texture).setScale(2);
    this.actor.setOrigin(.5, 1 - (sheet?.feet ?? 0) / this.actor.height);
    this.prompt = text(this, 192, 332, '', { scale: 2, color: 0xffdb93 });
    this.paint(false);
  }

  update(time: number, delta: number) {
    const glow=firelight(time);
    this.hearth.setAlpha(.41*glow);
    this.spill.setAlpha(.53*glow);
    const { controller } = this.visit;
    const intent = controller.getIntent(performance.now());
    if (intent.pressed.has('pause') || (intent.pressed.has('interact') && nearExit(this.feet))) {
      controller.clearPresses();
      this.scene.stop();
      this.scene.resume('level');
      this.scene.resume('hud');
      return;
    }
    controller.consume('interact');
    const before = this.feet;
    this.feet = moveInCabin(before, intent.move, Math.min(delta, 50) / 1000);
    const {left,right}=fireOnActor(this.feet);
    const amber=(amount:number)=>Math.round(amount*glow*85)*65536+Math.round(amount*glow*39)*256+Math.round(amount*glow*9);
    this.actor.setTintMode(Phaser.TintModes.ADD).setTint(amber(left),amber(right),amber(left*.6),amber(right*.6));
    this.dir = snapDir(this.dir, intent.move);
    this.paint(this.feet.x !== before.x || this.feet.y !== before.y);
  }

  private paint(moving: boolean) {
    const { row, flip } = sheetDir(this.dir);
    const anim = this.visit.texture + '/' + (moving ? 'walk-' : 'idle-') + row;
    const x = Math.round(this.feet.x), y = Math.round(this.feet.y);
    this.shade.setPosition(x, y);
    this.actor.setPosition(x, y).setFlipX(flip);
    if (this.anims.exists(anim)) this.actor.play(anim, true);
    const key = lastDevice.pad ? 'B' : 'F';
    this.prompt.setText(nearExit(this.feet) ? key + '  LEAVE CABIN' :
      lastDevice.pad ? 'START  RETURN OUTSIDE' : 'ESC / P  RETURN OUTSIDE');
  }
}
