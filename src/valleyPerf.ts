import { reviewPass } from './valleyReview';
import type Phaser from 'phaser';

// Optional local diagnostics. Times are wall-clock intervals and CPU submission
// times, including any browser stalls. They do not measure GPU execution.
export const probe = { enabled:false, mode:'full', shadow:0, upload:0, pages:0, weather:0 };

export function profileValley(game: Phaser.Game, test: string) {
  const review=test==='review'?reviewPass():undefined;
  const status=()=>{document.title='Valley profile · '+document.visibilityState;};
  status();
  window.addEventListener('error',event=>{document.title='Valley error · '+event.message;});
  const output = document.createElement('pre');
  output.style.cssText='position:fixed;top:0;left:0;background:#000d;color:white;padding:8px;pointer-events:none;font:13px monospace;margin:0;z-index:999';
  document.body.append(output);
  output.textContent='Valley profile · warming up';
  window.addEventListener('resize',()=>{ reset(); lines.length=0; round=0; probe.mode=modes[0]; game.events.emit('valley-profile',probe.mode); });
  document.addEventListener('visibilitychange',()=>{
    reset();
    status();
    output.style.display=document.hidden?'none':'block';
  });
  const modes = test==='compare' ? ['original','batched'] :
    test==='isolate' ? ['full','noUpload','noShadows','full'] : ['full'];
  probe.mode=modes[0];
  const roundLimit=review ? 1 : test==='compare' ? 6 : Infinity;
  const seconds = test==='long' || review ? 60 : test==='isolate' ? 10 : 5;
  const warmup = test==='long' || review ? 10000 : 2000;
  let start=0, last=0, begin=0, render=0, round=0;
  let values:number[]=[];
  let previousEnd=0, previousWork=0, worst=0, work=0, gap=0;
  let shadow=0, upload=0, pages=0, weather=0, step=0, draw=0;
  const lines:string[]=[];
  let calls=0, frameCalls=0;
  const renderer=game.renderer;
  if ('drawElements' in renderer) {
    const drawElements=renderer.drawElements.bind(renderer);
    const drawInstances=renderer.drawInstancedArrays.bind(renderer);
    renderer.drawElements=(...args)=>{ frameCalls++; drawElements(...args); };
    renderer.drawInstancedArrays=(...args)=>{ frameCalls++; drawInstances(...args); };
  }
  probe.enabled=true;
  const reset=()=>{
    calls=last=start=previousEnd=previousWork=worst=work=gap=0;
    shadow=upload=pages=weather=step=draw=0;
    values=[];
  };
  game.events.on('prestep',()=>{
    frameCalls=0;
    begin=performance.now();
    probe.shadow=probe.upload=probe.pages=probe.weather=0;
  });
  game.events.on('prerender',()=>{render=performance.now()});
  game.events.on('postrender',()=>{
    if(round>=roundLimit) return;
    if(document.hidden || !game.scene.isActive('level')) {
      if(start) reset();
      return;
    }
    if(!start) start=begin;
    const end=performance.now();
    // The work that precedes a slow frame belongs to the previous tick.
    const interval=begin-last;
    if(begin-start>=warmup && interval>worst) {
      worst=interval;
      work=previousWork;
      gap=begin-previousEnd;
    }
    previousEnd=end;
    previousWork=end-begin;
    if(begin-start<warmup) {last=begin; return;}
    values.push(interval);
    last=begin;
    calls+=frameCalls;
    shadow+=probe.shadow;
    upload+=probe.upload;
    pages+=probe.pages;
    weather+=probe.weather;
    step+=render-begin;
    draw+=end-render;
    if(begin-start<warmup+seconds*1000) return;
    const n=values.length;
    const fps=1000*n/values.reduce((a,b)=>a+b,0);
    values.sort((a,b)=>a-b);
    const pct=(q:number)=>values[Math.ceil(q*n)-1].toFixed(1);
    const line=[probe.mode, fps.toFixed(1),pct(.5),pct(.95),pct(.99),pct(1),values.filter(t=>t>33.33).length,
      ...[step,shadow,upload,pages,weather,draw,calls].map(t=>(t/n).toFixed(2)),work.toFixed(1),gap.toFixed(1)].join(' ');
    lines.push(line);
    if(lines.length>6) lines.shift();
    output.textContent=[
      (game.renderer.type===2?'WebGL':'Canvas')+' '+innerWidth+'x'+innerHeight+' @'+devicePixelRatio+' buffer '+game.canvas.width+'x'+game.canvas.height+' '+seconds+'s',
      'mode fps p50 p95 p99 max >33 update shadow upload pages weather render calls worstWork worstGap',...lines
    ].join('\n');
    if(review) output.textContent=review(output.textContent.split('\n').slice(0,2).join('\n'),line);
    document.title=output.textContent.replaceAll('\n',' | ');
    round++;
    probe.mode=round===roundLimit ? 'full' : modes[round%modes.length];
    game.events.emit('valley-profile',probe.mode);
    reset();
  });
}
