import type * as Phaser from 'phaser';
import { groundFrame, vertex } from '../world/isoGround';

export function meadow(scene: Phaser.Scene) {
  const edits = new Map<string, boolean>();
  const dirt = (i: number, j: number) => edits.get(i+','+j) ??
    (j === 9 && i <= 8 || i === 8 && j >= 6 && j <= 9 || j === 6 && i >= 8 ||
     i === 6 && j < 9 || i === 12 && j >= 6 && j < 11 || j === 10 && i >= 10 && i < 12);
  const cells: { i: number; j: number; tile: Phaser.GameObjects.Image }[] = [];
  for (let i=-8;i<24;i++) for (let j=-8;j<24;j++) {
    const x = 384 + (i-j)*32, y = (i+j+1)*16;
    if (x < 0 || x > 768 || y < 0 || y > 512) continue;
    cells.push({ i, j, tile: scene.add.image(x,y,'ground',groundFrame(i,j,dirt)) });
  }
  // A continuous canopy shadow crosses the diamonds independently of the tile variants.
  const light = scene.textures.createCanvas('canopy',768,512)!;
  const ctx = light.getContext();
  let seed = 173;
  const rand = () => (seed = seed*16807%2147483647)/2147483647;
  for (let k=0;k<340;k++) {
    const x=rand()*768, y=rand()*512, r=12+rand()*90;
    const grad=ctx.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0, Math.sin(x/67-y/51)+Math.cos(y/44)>0.1?'#ffcb4938':'#071f3566');
    grad.addColorStop(1,'transparent');
    ctx.fillStyle=grad;
    ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  // Break up the broad shadows with small pools of light.
  for (let k=0;k<250;k++) {
    const cx=rand()*768, cy=rand()*512;
    ctx.fillStyle=rand()<.55?'#ffe45932':'#0c302834';
    for(let n=0;n<40;n++) {
      const x=cx+(rand()+rand()-1)*44, y=cy+(rand()+rand()-1)*23;
      ctx.beginPath();
      ctx.ellipse(Math.floor(x),Math.floor(y),rand()*8+1,rand()*3+1,-.3,0,Math.PI*2);
      ctx.fill();
    }
  }
  light.refresh();
  const shade=scene.add.image(384,256,'canopy').setAlpha(.52);
  const grid=scene.add.graphics().setDepth(2).setVisible(false).lineStyle(1.5,0xfff8cd,.55);
  for(const {tile:{x,y}} of cells) grid.beginPath().moveTo(x-32,y).lineTo(x,y-16).lineTo(x+32,y).strokePath();
  const flowers=scene.add.graphics().setDepth(.25);
  let pixel = false;
  const refreshTiles = () => {
    for (const {i,j,tile} of cells) {
      const frame = groundFrame(i,j,dirt);
      tile.setTexture(pixel ? 'pixellab' : 'ground', pixel ? frame % 16 : frame);
      // Only solid terrain can be mirrored without moving a transition corner.
      const solid = pixel && (frame % 16 === 0 || frame % 16 === 15);
      tile.setFlip(solid && !!(frame & 16), solid && !!(frame & 32));
    }
  };
  const redraw = () => {
    flowers.clear();
    seed=33;
    for(let c=0;c<42;c++) {
      const cx=rand()*768, cy=rand()*512;
      for(let k=0;k<16;k++) {
        const x=Math.floor(cx+(rand()+rand()-1)*32), y=Math.floor(cy+(rand()+rand()-1)*15);
        const h=Math.floor(rand()*5)+3;
        const [i,j]=vertex(x,y);
        if(dirt(i,j)) continue;
        flowers.fillStyle(0x233b1b).fillRect(x-2,y,5,1).fillRect(x,y-h,1,h);
        flowers.fillStyle(0xabc446).fillRect(x-1,y-3,1,2).fillRect(x+1,y-2,1,2);
        if(k%3) continue;
        flowers.fillStyle(c%3?0xfff3cf:0xd099ef).fillRect(x-1,y-h,3,2).fillRect(x,y-h-1,1,1);
        flowers.fillStyle(0xffb739).fillRect(x,y-h,1,1);
      }
    }
    refreshTiles();
  };
  redraw();
  let brush=false, lastI=0, lastJ=0;
  function paint(p: Phaser.Input.Pointer, start: boolean) {
    const [i,j]=vertex(p.x,p.y);
    if(start) brush=!dirt(i,j);
    else {
      while(lastI!==i || lastJ!==j) {
        if(Math.abs(i-lastI)>Math.abs(j-lastJ)) lastI+=Math.sign(i-lastI);
        else lastJ+=Math.sign(j-lastJ);
        edits.set(lastI+','+lastJ,brush);
      }
    }
    lastI=i;
    lastJ=j;
    edits.set(i+','+j,brush);
    redraw();
  }
  const onGround = (y: number) => y > 76 && y < 468;
  scene.input.on('pointerdown',(p: Phaser.Input.Pointer)=>{ if(onGround(p.y)) paint(p,true); });
  scene.input.on('pointermove',(p: Phaser.Input.Pointer)=>{
    if(p.isDown && onGround(p.downY) && onGround(p.y)) paint(p,false);
  });
  scene.input.keyboard!.on('keydown-F',()=>flowers.setVisible(!flowers.visible));
  scene.input.keyboard!.on('keydown-G',()=>grid.setVisible(!grid.visible));
  scene.input.keyboard!.on('keydown-L',()=>shade.setVisible(!shade.visible));
  scene.input.keyboard!.on('keydown-R',()=>{ edits.clear(); redraw(); });
  return (usePixelLab: boolean) => { pixel = usePixelLab; refreshTiles(); };
}
