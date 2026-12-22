// Run node art/isoGround.mjs. Columns are N/E/S/W dirt bits, rows are alternate interiors.
import { png } from './png.mjs';
import { writeFileSync } from 'node:fs';
const sheet = new Uint8Array(1024 * 256 * 4);
const mix = (a,b,t) => a + (b-a)*t;
const clamp = n => Math.min(1,Math.max(0,n));
function hash(x,y,s) {
  let n = Math.imul(x,374761393) + Math.imul(y,668265263) + Math.imul(s,1274126177);
  n = Math.imul(n ^ (n>>>13),1274126177);
  return ((n ^ (n>>>16))>>>0)/4294967296;
}
function noise(x,y,s) {
  const i=Math.floor(x), j=Math.floor(y);
  const row = k => mix(hash(i,k,s),hash(i+1,k,s),x-i);
  return mix(row(j),row(j+1),y-j)-.5;
}
const grass = [0x233729,0x364829,0x4a5b29,0x5a692c,0x68762f,0x819037,0xa4af42,0xc5c85b];
const dirt = [0x5c402c,0x765137,0x906441,0xa8754a,0xbc8a56,0xd29e68,0xe4b67a,0xf3cf99];
for(let row=0;row<8;row++) for(let mask=0;mask<16;mask++) {
  function put(x,y,color) {
    if(Math.abs(x-31.5)+2*Math.abs(y-15.5)>32) return;
    sheet.set([color>>16,color>>8&255,color&255,255],4*((row*32+y)*1024+mask*64+x));
  }
  function field(x,y) {
    const u=(x-31.5)/64+(y+.5)/32, v=(31.5-x)/64+(y+.5)/32;
    const edge=Math.min(u,v,1-u,1-v);
    // Coordinate along the shared edge is identical on opposite sides.
    const a = Math.min(u,1-u)<Math.min(v,1-v)?v:u;
    const rim=noise(a*6,1,42)*.12+noise(a*19,2,99)*.09;
    const rough=mix(rim,noise(x/6,y/4,row)*.25+noise(x/2,y,row+7)*.15,clamp(edge*6));
    return mix(mix(mask&1,mask>>1&1,u),mix(mask>>3&1,mask>>2&1,u),v)
      +rough-.5-(mask===5||mask===10?.09:0);
  }
  for(let y=0;y<32;y++) for(let x=0;x<64;x++) {
    const d=field(x,y), path=d>0;
    const t=noise(x/9,y/5,row)*2.8+noise(x/3,y/1.7,row+31)*2.4+(hash(x,y,row)-.5)*1.6;
    const shade=path?4.1-2.5*clamp(1-d*5):3.1;
    put(x,y,(path?dirt:grass)[Math.round(7*clamp((shade+t)/7))]);
  }
  for(let i=0;i<130;i++) {
    const x=Math.floor(hash(i,1,row)*64), y=Math.floor(hash(i,2,row)*32);
    const d=field(x,y), r=hash(i,3,row);
    if(d>0.05) {
      if(r>.34) continue;
      const w=r<.09?3:1;
      for(let k=0;k<w;k++) {
        put(x+k,y+1,0x825937);
        put(x+k,y,k===0?0xeac48a:0xba9872);
      }
    } else if(r<.52||d>-.13) {
      put(x,y,0x364221);
      put(x+1,y,0x465626);
      put(x,y-1,r<.3?0x879431:0x64762c);
      if(r<.23||d>-.1) {
        put(x-1,y-2,0xa4ad3d);
        put(x+1,y-1,0x82902c);
        put(x+2,y-2,0xc3c554);
      }
    }
  }
}
writeFileSync(new URL('../public/assets/iso/ground.png', import.meta.url),png(1024,256,sheet));
