import { shadeRiver } from './riverDepth.mjs';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { decode, png } from './png.mjs';

function source(folder, id) {
  const dir = new URL('./pixellab/'+folder+'/',import.meta.url);
  const name = readdirSync(dir).find(n => n.endsWith('_'+id+'.png'));
  if (!name) throw Error('Missing '+folder+' frame '+id);
  return decode(readFileSync(new URL(name,dir)));
}
function save(name,w,h,data) {
  writeFileSync(new URL('../public/assets/iso/'+name+'.png',import.meta.url),png(w,h,data));
}

// PixelLab controls the four vertices of a diamond. Shift the texture by half a
// cell in both world axes so the shoreline follows the centres used for collision.
const banks = Array.from({length:16},(_,i)=>source('bank',i));
const atlas = new Uint8Array(2048*512*4);
for (let mask=0;mask<512;mask++) {
  for(let y=0;y<32;y++) for(let x=0;x<64;x++) {
    if(Math.abs(x-31.5)+2*Math.abs(y-15.5)>32) continue;
    const u = x-31.5 + 2*(y-15.5) < 0 ? -1 : 0;
    const v = 31.5-x + 2*(y-15.5) < 0 ? -1 : 0;
    const n = 4+u+3*v;
    const wet = k => (mask >> (n+k)) & 1;
    const tile = banks[15 ^ (wet(0)*8+wet(1)*4+wet(3)*2+wet(4))];
    let sx = x-32*(u-v), sy = y-16*(u+v+1);
    if (Math.abs(sx-31.5)+2*Math.abs(sy-15.5)>=30) {
      if(Math.abs(sx-31.5)>2) sx+=sx<32?2:-2;
      if(Math.abs(sy-15.5)>1) sy+=sy<16?1:-1;
    }
    const src = 4*(sy*64+sx);
    if(tile.px[src+3]!==255) throw Error('Hole in bank '+mask);
    const dst=4*((y+32*(mask>>5))*2048+(mask%32)*64+x);
    atlas.set(tile.px.subarray(src,src+4),dst);
    if(mask) shadeRiver(atlas,dst,x,y,mask);
  }
}
save('banks',2048,512,atlas);

// Two deck panels, rear/front rail, two eight-frame falls and two sets of eight glint frames.
const strip = new Uint8Array(18*64*128*4);
function offset(frame,x,y) {
  return 4*((y+64*Math.floor(frame/18))*18*64+(frame%18)*64+x);
}
function dot(frame,x,y,color,alpha=255) {
  if(x<0||x>=64||y<0||y>=64) return;
  strip.set([color>>16,color>>8&255,color&255,alpha],offset(frame,x,y));
}
function sample(frame,x,y,img,sx,sy) {
  const p=4*(sy*64+sx);
  if(img.px[p+3]) strip.set(img.px.subarray(p,p+4),offset(frame,x,y));
}
for (let f=0;f<2;f++) {
  const deck=source('deck',f);
  for(let x=0;x<64;x++) {
    const edge=Math.floor(Math.abs(x-31.5)/2);
    for(let y=edge;y<32-edge;y++) {
      dot(f,x,y+32,0x503221);
      sample(f,x,y+32,deck,x,y+16);
    }
    if(x<32) {
      const y=47+Math.floor(x/2);
      for(let k=0;k<5;k++) dot(f,x,y+k,[0xb58448,0x744321,0x553423,0x38251c,0x221e1a][k]);
    }
  }
  // Rails are separate so the player passes between them.
  const rail=2+f;
  for(let x=0;x<32;x++) {
    const b=32+f*16+Math.floor(x/2), u=x+32*(1-f);
    for(let k=0;k<5;k++) dot(rail,u,b-18+k,[0xf5cd83,0xc28a4c,0x86512a,0x59311f,0x30211b][k]);
    if(x<5||x>=27) for(let k=0;k<=22;k++)
      dot(rail,u,b-k,k>20?0xe7b871:[0x39271a,0xb57e41,0x945932,0x72401e,0x39271a][x<5?x:x-27]);
  }
}
for (let side=0;side<2;side++) {
  const fall=source('fall',side?5:0);
  for(let t=0;t<8;t++) for(let x=0;x<32;x++) {
    const lip=16+Math.floor(x/2), f=4+side*8+t;
    for(let k=-4;k<32;k++) {
      const y=lip+k;
      dot(f,x,y,0x527f89);
      sample(f,x,y,fall,x,y);
      const streak=(k-4*t+64+Math.floor(6*Math.sin(x*3)))%32;
      if(streak<6 && x%4!==0 && k>0) dot(f,x,y,0xe3ffff,96);
    }
    for(let k=0;k<4;k++) {
      const y=lip+30-k+Math.round(2*Math.sin(x*2+t*Math.PI/4));
      dot(f,x,y,k===0?0x9fd9e1:0xf2ffff,220-k*28);
    }
  }
}
// Keep both glint patterns within the central wet portion of a diamond.
for(let t=0;t<8;t++) {
  for(const [x,y,offset] of [[17,15,0],[33,10,3],[36,20,5],[25,17,6]]) {
    const phase=(t+offset)%8, width=Math.min(phase,8-phase);
    for(let j=0;j<width*2;j++) if(j!==3) dot(20+t,x+j+phase,y,0xb7eddd,27*width);
  }
  for(let i=0;i<19;i++) {
    const phase=(t+i*3)%8;
    const x=19+i*13%28-phase, y=10+i*7%10+Math.floor(phase/2);
    for(let j=0;j<2+i%5;j++) if(j!==2)
      dot(28+t,x+j,y,i%3?0x9fe8df:0xe1fff6,70+26*Math.min(phase,8-phase));
  }
}
save('crossing',18*64,128,strip);
