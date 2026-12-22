// Shade the PixelLab water in place at pack time. Coordinates are measured
// from the tile centre in grid units, so neighbours agree along diamond edges.
function noise(x,y,seed) {
  let n=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(seed,1274126177);
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967296;
}
const clamp=n=>Math.max(0,Math.min(1,n));
export function shadeRiver(px,at,x,y,mask) {
  const r=px[at],g=px[at+1],b=px[at+2];
  // Leave the source grass and moss untouched.
  if(b<g*.76 || b<r) return;
  const u=(x-31.5+2*(y-15.5))/64, v=(31.5-x+2*(y-15.5))/64;
  let dist=1.4,back=false;
  for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++) {
    if(mask & (1<<(4+i+3*j))) continue;
    const d=Math.hypot(u-i,v-j);
    if(d<dist) { dist=d; back=i+j<u+v; }
  }
  const fleck=noise(x>>2,y,mask);
  const depth=dist+.045*(fleck-.5);
  const shallows=Math.round(7*clamp((1.12-depth)*2.1))/7;
  const lip=clamp((.59-depth)*12);
  // Blue-green pools, light over the gravel shelf and shade under the bank.
  // Retain local texture, muting the repeating white contour in the source.
  const detail=(g-82)*(g>120 ? .23 : .66);
  let red=6+38*shallows, green=60+85*shallows, blue=70+62*shallows;
  const shade=1-lip*(back ? .68 : .38);
  red*=shade; green*=shade; blue*=shade;

  // Small, irregular clusters with a lit top and a darker submerged foot.
  const cx=Math.floor(x/9),cy=Math.floor(y/5);
  const seed=noise(cx,cy,mask);
  const dx=x-cx*9-3-Math.floor(seed*3),dy=y-cy*5-2;
  if(seed>.61 && depth>.54 && depth<.86 && Math.abs(dx)+2*Math.abs(dy)<(seed>.81?5:4)) {
    const light=dy<0 || (dy===0 && dx<0);
    red=light?116:25; green=light?158:76; blue=light?124:78;
  }
  const sparkle=g>123 && fleck>.48 && !back ? 44 : 0;
  const lift=detail+sparkle;
  px[at]=Math.max(0,Math.round(red+lift*.72));
  px[at+1]=Math.round(green+lift);
  px[at+2]=Math.round(blue+lift);
}
