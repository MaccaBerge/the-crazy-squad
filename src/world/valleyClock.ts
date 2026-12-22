import { mixLight } from '../nature/weather';

// One game hour every ten seconds. Light values follow the four Phase 3A studies.
export const daySeconds = 240;

// Sunrise is on the right of the valley. The low evening sun is on the left,
// matching the golden-hour study. Fade through twilight as the moon takes over.
export function shadowAt(phase:number) {
  const p = ((phase%4)+4)%4;
  const moon = p>2.4 && p<3.6;
  const offset = moon ? (p-3)/.6 : ((p>3 ? p-4 : p)-1)/1.4;
  const elevation = Math.max(0, Math.cos(offset*Math.PI/2));
  const fade = Math.min(1,elevation*4);
  const angle = offset*1.26;
  const length = moon ? .74 : .48+1.32*(1-elevation);
  const strength = fade*fade*(3-2*fade)*(moon ? .18 : .46-.12*elevation);
  return {angle,length,strength,moon};
}
export const skies = [
  { name:'Dawn', tint:0xc9e5ef, water:0xaddfe7, haze:0xb7dadd, veil:.115, beam:.47, shade:.72, fog:1, night:0 },
  { name:'Midday', tint:0xf7ffed, water:0xbbffef, haze:0xfff4bf, veil:.012, beam:.12, shade:.48, fog:0, night:0 },
  { name:'Golden hour', tint:0xfff4da, water:0xfff9ef, haze:0xffb44c, veil:.025, beam:1, shade:1, fog:.09, night:0 },
  { name:'Night', tint:0x487aca, water:0x78c2ff, haze:0x09255a, veil:.26, beam:0, shade:.55, fog:.25, night:1 },
] as const;

export function skyAt(phase:number) {
  const start = Math.floor(phase), f = phase-start;
  const a = skies[start%4], b = skies[(start+1)%4];
  const k = f*f*(3-2*f);
  const blend = (x:number,y:number) => x+(y-x)*k;
  return {
    tint:mixLight(a.tint,b.tint,k), water:mixLight(a.water,b.water,k), haze:mixLight(a.haze,b.haze,k),
    veil:blend(a.veil,b.veil), beam:blend(a.beam,b.beam), shade:blend(a.shade,b.shade),
    fog:blend(a.fog,b.fog), night:blend(a.night,b.night),
  };
}

export class ValleyClock {
  phase = 2;
  running = true;
  fast = false;
  select(index:number) {
    this.phase = index;
    this.running = false;
    this.fast = false;
  }
  advance(seconds:number) {
    if (this.running) this.phase = (this.phase+seconds*4*(this.fast?12:1)/daySeconds)%4;
  }
}
