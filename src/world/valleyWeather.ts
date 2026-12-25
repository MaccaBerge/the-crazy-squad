import { isTwilight, sheet } from './look';
import { rainfall, shower, wetGround } from './rain';
import { snowfall } from './snowfall';
import { RUSH, toward } from './turning';
import { beamLight } from './canopy';
import { rayLean, type valleyLight } from './valleyLight';
import { probe } from '../valleyPerf';
import { terrainShadows, type ShadowReceiver } from './terrainShadows';
import * as Phaser from 'phaser';
import { windFrame } from '../nature/wind';
import { mixLight, type WindParams } from '../nature/weather';
import { lampLight, tintLit, type Lit } from './lamps';
import { steadyCloud, type LevelWeather } from './levelWeather';
import { lampPower, MIST_BANKS, mistAt, moodSky, multiply, phaseAt, underCloud, windowPower, type Lamp, type LevelLight } from './lighting';
import { ValleyClock, daySeconds, shadowAt } from './valleyClock';

type Image = Phaser.GameObjects.Image;
type Caster = Image | Phaser.GameObjects.Sprite;
type Sky = ReturnType<typeof moodSky>;
const wrap = (n:number) => n-Math.floor(n);

function glowTexture(scene:Phaser.Scene) {
  if (scene.textures.exists('valley-glow')) return;
  const tex=scene.textures.createCanvas('valley-glow',64,64)!;
  const ctx=tex.getContext();
  const g=ctx.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'#ffffff');
  g.addColorStop(.4,'#ffffff88');
  g.addColorStop(1,'#ffffff00');
  ctx.fillStyle=g;
  ctx.fillRect(0,0,64,64);
  tex.refresh();
}

// Capture the scenery before actors are spawned. Combat flashes, HUD and pickups
// keep their own colours while the terrain changes throughout the day.
export function valleyWeather(scene:Phaser.Scene, scenery:Image[], falls:Image[], lighting:ReturnType<typeof valleyLight>, casters:Map<Caster,number>, receivers:ShadowReceiver[],
  windows:{x:number;y:number;depth:number;wall:Image;loft:boolean}[], spill:Image[], water:{update:(dt:number,rain:number,wind:number,heights:Float32Array)=>void}|undefined,
  light:LevelLight, lamps:Lamp[], snowy:boolean, weather:LevelWeather) {
  const clock=new ValleyClock();
  clock.phase=phaseAt(light.time);
  clock.running=light.moves;
  const params=new URLSearchParams(location.search);
  const preview=params.has('rain')?'heavy':params.get('weather');
  let mode:string|null=preview ?? weather.rain;
  let overcast=preview ? 0 : steadyCloud(weather.rain);
  const drawRain=snowy ? snowfall() : shower(lighting.sites);
  let rain=rainfall(0,mode),wetness=rain && !snowy ? 1 : 0,drift=0,cloudCover=Math.max(rain,overcast);
  let pours=rain,grey:number|undefined;
  const preset=['dawn','midday','golden-hour','night'].indexOf(params.get('time') ?? '');
  if (preset>=0) clock.select(preset);
  const {gaps}=lighting;
  let cloudX=0,cloudY=0;
  const ground=lighting.layers.filter(img=>img.texture.key==='valley-light');
  const objects=scenery.map(img=>({
    img, base:img.tintTopLeft,
    absorb:img.texture.key==='crossing' && Number(img.frame.name)<4 ? 1 :
      img.texture.key===sheet('iso-ground') && Number(img.frame.name)>0 ? .82 : 0,
    // Not the summer banks: they contain meadow pixels too, so their light stays identical to the grass beside them.
    wet:img.texture.key==='banks' || (img.texture.key==='crossing' && Number(img.frame.name)>=4),
  }));
  const foliage=scenery.filter(img=>/^(rooted:|nature:fern|meadow-tufts)/.test(img.texture.key));
  const bounds=scene.cameras.main.getBounds();
  const veil=scene.add.rectangle(bounds.centerX,bounds.centerY,bounds.width,bounds.height,0xffffff).setDepth(21);
  glowTexture(scene);
  const glow=()=>scene.add.image(0,0,'valley-glow').setDepth(22).setBlendMode('ADD');
  const panes=windows.map(w=>({
    ...w, light:glow().setPosition(w.x,w.y).setDepth(w.depth).setTint(0xffa337)
      .setDisplaySize(w.loft?18:32,w.loft?24:39),
  }));
  const lamplight=lampLight(scene,lamps,scenery);
  const spray=falls.flatMap(fall=>Array.from({length:12},(_,i)=>({fall,i,puff:glow()})));
  // Three steps that share no rhythm, or the banks that show at one moment all lie in one corner.
  const fog=Array.from({length:MIST_BANKS},(_,i)=>({i,puff:glow(),x:wrap(i*.8192),y:wrap(i*.671),age:i*.5497}));
  const dust=scene.add.graphics().setDepth(23);
  const motes=Array.from({length:120},(_,i)=>({
    x:wrap(i*.618034),y:wrap(i*.41421356),halo:i%3===0?glow().setTint(0xffdf63):undefined,
  }));
  let elapsed=0, nextLight=0, enabled=true, lastCloud=-1, lastWet=-1, nextFlicker=0;
  let lastX:number|undefined, lastY:number|undefined;
  let sky=moodSky(light,clock.phase);
  /** The light through the leaves and the cast shadows follow the same sun. */
  const castShadow=()=>{
    const sun=shadowAt(clock.phase);
    return {...sun,strength:Math.min(.85,sun.strength*light.shadows/100)};
  };
  const shadows=terrainShadows(scene,receivers);
  let waterDt=0;
  const projectShadows=()=>{
    const start=probe.enabled ? performance.now() : 0;
    shadows(casters,castShadow(),enabled && probe.mode!=='noShadows');
    if(probe.enabled) probe.shadow=performance.now()-start;
    water?.update(waterDt,snowy?0:rain,drift,lighting.heights);
    waterDt=0;
  };
  // Actor movement and animation are resolved after weather in LevelScene.update.
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE,projectShadows);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>scene.events.off(Phaser.Scenes.Events.POST_UPDATE,projectShadows));
  // Scenery in lamplight: the sky's colour on it, kept so the flames can flicker while the hour stands still.
  const skyOn=new Map<Image,{tint:number;base:number}>();
  const paint=(l:Lit,strength:number)=>{
    const {tint,base}=skyOn.get(l.img)!;
    tintLit(l,tint,strength,c=>multiply(base,c));
  };
  const relight=(all=true)=>lamplight.update(elapsed,enabled?lampPower(sky,light):0,paint,all);
  let inside=false;
  const moonlit=isTwilight(), around=moonlit?0x0b2530:0x24452f; // the twilight look's beams are the moon's
  function illuminate(s:Sky) {
    veil.setFillStyle(s.haze,s.veil).setVisible(enabled);
    if(!inside) scene.cameras.main.setBackgroundColor(enabled?mixLight(around,0x091a36,s.night):around);
    const skyTint=underCloud(s.tint,cloudCover,s.night);
    const damp=mixLight(skyTint,0x293944,wetness*.38);
    const path=mixLight(skyTint,damp,.82);
    for(const {img,base,wet,absorb} of objects) {
      const tint=!enabled ? 0xffffff : wet?s.water:absorb===1?damp:absorb?path:skyTint;
      if(lamplight.lit.has(img)) { skyOn.set(img,{tint,base}); continue; } // tinted by relight
      img.setTint(multiply(base,tint));
    }
    relight();
    const lightTint=mixLight(0xffffff,0x6ba5ff,s.night);
    for(const layer of ground) layer.setVisible(enabled).setAlpha(s.shade*(moonlit?.5:1)).setTint(lightTint);
  }
  const keys=scene.input.keyboard!;
  if(import.meta.env.DEV) keys.on('keydown',(e:KeyboardEvent)=>{
    if(e.repeat) return;
    if (/^Digit[5-8]$/.test(e.code)) clock.select(Number(e.code.slice(-1))-5);
    else if(e.code==='KeyC') clock.running=!clock.running;
    else if(e.code==='KeyY') {
      clock.fast=!clock.fast;
      clock.running=true;
    }
    else if(e.code==='KeyH') enabled=!enabled;
    else return;
    nextLight=0;
  });
  illuminate(sky);
  function step(dt:number,wind:WindParams) {
    const start=probe.enabled ? performance.now() : 0;
    waterDt+=dt;
    elapsed+=dt;
    clock.advance(dt*daySeconds/(60*light.day));
    // Changed from the editor, the weather turns. By itself it never changes this fast.
    pours=toward(pours,rainfall(elapsed,mode),dt*RUSH);
    rain=enabled ? pours : 0;
    const over=Math.max(overcast,pours,rainfall(elapsed+4,mode),rainfall(Math.max(0,elapsed-4),mode));
    grey=toward(grey ?? over,over,dt*RUSH);
    cloudCover=enabled ? grey : 0;
    wetness=wetGround(wetness,snowy?0:rain,1-sky.night,dt);
    if(elapsed>=nextLight && (clock.running || nextLight===0 || lastCloud!==cloudCover || lastWet!==wetness)) {
      lastCloud=cloudCover;
      lastWet=wetness;
      sky=moodSky(light,clock.phase);
      illuminate(sky);
      nextLight=elapsed+(clock.fast ? .04 : .15);
    }
    if(elapsed>=nextFlicker) {
      nextFlicker=elapsed+.08;
      relight(false);
    }
    const t=elapsed, cam=scene.cameras.main, view=cam.worldView;
    const scrollX=view.x-(lastX??view.x), scrollY=view.y-(lastY??view.y);
    lastX=view.x;
    lastY=view.y;
    if(inside) return;
    const windAt=windFrame(t,wind);
    const breeze=windAt(view.centerX,view.centerY);
    drift=breeze.x;
    for(const img of foliage) {
      if(Math.abs(img.x-view.centerX)>view.width/2+70 || Math.abs(img.y-view.centerY)>view.height/2+110) continue;
      const gust=windAt(img.x,img.y);
      const tall=img.height>100;
      img.rotation=(gust.x+.04*Math.sin(t*3+img.x))*(tall ? .12 : .44);
    }
    const sun=shadowAt(clock.phase);
    const rayAngle=rayLean(sun.angle);
    const sin=Math.sin(rayAngle),cos=Math.cos(rayAngle);
    cloudX+=dt*(4+breeze.x*32);
    cloudY+=dt*breeze.y*24;
    for(const gap of gaps) {
      const {beam,pool,samples}=gap;
      const cloud=.7+.3*Math.sin((beam.x-cloudX)/42+(beam.y-cloudY)/65);
      const intensity=enabled ? Math.min(1,light.beams/100*beamLight(sky,samples,sun,moonlit)*cloud*(1-cloudCover*.94)) : 0;
      gap.light=intensity;
      beam.setRotation(rayAngle).setAlpha(intensity);
      pool.setAlpha(intensity*.82);
    }
    const warmth=enabled ? windowPower(sky,light) : 0;
    for(const {wall,light} of panes) light.setAlpha(wall.alpha*warmth);
    for(const pool of spill) pool.setAlpha(windows[0].wall.alpha*warmth*.65);
    const vapor=mixLight(0xd2f6ff,0x8abcef,sky.night);
    for(const {fall,i,puff} of spray) {
      const age=wrap(t/(1.2+(i%4)*.23)+i*.619);
      const along=wrap(i*.713);
      puff.setDisplaySize(9+age*34,4+age*20).setTint(vapor)
        .setPosition(fall.x-16+16*along+age*(breeze.x*18-9),fall.y+24+8*along-age*19)
        .setAlpha(Math.sin(age*Math.PI)*(.106+sky.fog*.036));
    }
    const mist=mistAt(light.mist,sky.fog);
    // Mist that covers is lit by the sky; mist that only brightens is a light itself.
    const bank=mist.covers?mixLight(0xdfe9ec,0x5b78a6,sky.night):vapor;
    for(const patch of fog) {
      const {i,puff}=patch;
      patch.x=wrap(patch.x+((3+breeze.x*15)*dt-scrollX)/(view.width+260));
      patch.y=wrap(patch.y+(breeze.y*dt*8-scrollY)/(view.height+110));
      puff.setVisible(enabled && i<mist.banks && mist.alpha>0);
      if(!puff.visible) continue;
      const age=wrap(t/24+patch.age);
      puff.setDisplaySize(mist.covers?260:175,mist.tall[0]+i%4/3*mist.tall[1]).setTint(bank).setBlendMode(mist.covers?'NORMAL':'ADD')
        .setPosition(view.x+patch.x*(view.width+260)-130,view.y+patch.y*(view.height+110)-55+5*Math.sin(t*.3+i))
        .setAlpha(mist.alpha*Math.sin(age*Math.PI));
    }
    dust.clear();
    drawRain(dust,view,rain,drift,dt,scrollX,scrollY);
    const alive=motes.length/2*light.motes/100;
    motes.forEach((m,i)=>{
      if(i>=alive) return void m.halo?.setVisible(false);
      m.x=wrap(m.x+(dt*(breeze.x*55+Math.sin(i+t)*2)-scrollX)/(view.width+20));
      m.y=wrap(m.y+(dt*(breeze.y*26+3+Math.cos(i+t)*2)-scrollY)/(view.height+20));
      const x=view.x-10+m.x*(view.width+20), y=view.y-10+m.y*(view.height+20);
      const pulse=.5+.5*Math.sin(i*33+t*(1+i%4*.33));
      const night=enabled ? sky.night : 0;
      const fire=m.halo ? night : 0;
      m.halo?.setVisible(true).setPosition(x,y).setDisplaySize(12,12).setAlpha(fire*pulse*.6);
      let shaft=0;
      for(const {beam,light} of gaps) {
        const dy=beam.y-y;
        if(!light || dy<0 || dy>160) continue;
        const along=(beam.x-x)*sin+dy*cos;
        if(along>160) continue;
        const dx=Math.abs((x-beam.x)*cos-dy*sin);
        shaft=Math.max(shaft,light*Math.max(0,1-dx/25));
      }
      const alpha=pulse*(fire+(.24+.76*shaft)*(1-night)*(1-cloudCover*.9));
      dust.fillStyle(fire>.3?0xfffc89:i%5?0xffe6a1:0xe6ba52,alpha)
        .fillRect(Math.round(x),Math.round(y),i%5===0?2:1,1);
    });
    if(probe.enabled) probe.weather=performance.now()-start;
  }
  /** Changes the light and the weather while the level runs. The hour jumps only when the starting hour was changed. */
  function tune(next:LevelLight,sky:LevelWeather) {
    if(next.time!==light.time) clock.phase=phaseAt(next.time);
    clock.running=next.moves;
    Object.assign(light,next);
    mode=sky.rain;
    overcast=steadyCloud(sky.rain);
    nextLight=0;
  }
  /** In a room there is no mist, rain or dust in the air. The day goes on outside. */
  function indoors(on:boolean) {
    inside=on;
    nextLight=0;
    lastX=lastY=undefined;
    if(!on) return;
    dust.clear();
    for(const {puff} of fog) puff.setVisible(false);
    for(const m of motes) m.halo?.setVisible(false);
  }
  return Object.assign(step,{tune,indoors,light:light as Readonly<LevelLight>,/** What the hour and the rain are now, for the sounds. */ air:()=>({night:enabled?sky.night:0,rain})});
}
