import type Phaser from 'phaser';
import type { Vec } from '../movement';

// Coordinates in the 224 x 192 painted cabin. Each wall runs 84 pixels
// from the front corner. Project into along-wall and outward distances.
export function windowSpill(x:number,y:number) {
  const lateral=Math.abs(x-114);
  const out=y-184+lateral/2;
  const along=lateral-out;
  if(out<0 || out>64 || along<0 || along>84) return 0;
  const offset=Math.min(Math.abs(along-21),Math.abs(along-63));
  const edge=Math.max(0,Math.min(1,(11+out*.34-offset)/7));
  const panes=offset<1.6 && out<34 ? .54 : 1;
  const threshold=x>114 && out<28 ? .28*Math.max(0,1-Math.abs(along-42)/18) : 0;
  return (edge*panes+threshold)*(1-out/64)**1.65;
}

// The fire faces down-left across the boards. Keep the far walls, bed
// and bookcases outside the pool, even at the peak of a flicker.
export function hearthSpill(x:number,y:number) {
  const forward= y-176-(x-244)*.5;
  const side=y-176+(x-244)*.5;
  if(forward<0 || forward>=101 || Math.abs(side)>42 || x+y*2>640) return 0;
  return Math.max(0,1-Math.abs(side)/(19+.3*forward))**1.4*(1-forward/101);
}

export function firelight(time:number) {
  return .77+.12*Math.sin(time*.013)+.075*Math.sin(time*.029)+.035*Math.sin(time*.047);
}

export function fireOnActor(feet:Vec) {
  const dx=248-feet.x,dy=feet.y-168;
  const power=Math.max(0,1-Math.hypot(dx,dy*1.45)/112);
  const side=Math.max(-1,Math.min(1,dx/26));
  return {left:power*(.56-.44*side),right:power*(.56+.44*side)};
}

// Generate each small alpha mask once, then only change sprite opacity.
export function warmMask(scene:Phaser.Scene,key:string,w:number,h:number,sample:(x:number,y:number)=>number) {
  if(!scene.textures.exists(key)) {
    const tex=scene.textures.createCanvas(key,w,h)!;
    const ctx=tex.getContext(),pixels=ctx.createImageData(w,h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const i=4*(y*w+x);
      pixels.data[i]=255;
      pixels.data[i+1]=147;
      pixels.data[i+2]=47;
      pixels.data[i+3]=Math.round(255*sample(x,y));
    }
    ctx.putImageData(pixels,0,0);
    tex.refresh();
  }
  return scene.add.image(0,0,key).setOrigin(0).setBlendMode('ADD');
}

export function facadeSpill(x:number,y:number) {
  const lateral=Math.abs(x-114),v=y+lateral/2;
  const step=x>=146 && x<=176 && v>=174 && v<191 && Math.abs(x-158-(v-178)*.55)<10;
  if(step) return .48*(1-(v-174)/22);
  if(lateral<2 || lateral>81 || v<128 || v>174) return 0;
  const distance=Math.min(Math.abs(lateral-21),Math.abs(lateral-63));
  return .46*Math.max(0,1-distance/18)*Math.max(0,1-Math.abs(v-145)/29);
}
