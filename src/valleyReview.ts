// Opt-in production review. Each pass starts at the same spawn with a fresh clock.
export const routes=[
  'river=bridge&time=golden-hour&weather=heavy',
  'river=falls&time=midday&weather=heavy',
  'terrace=1&time=dawn',
  'cabin=door&time=night&weather=heavy',
  'time=golden-hour&weather=heavy',
];
export function reviewPass() {
  const pass=Number(new URLSearchParams(location.search).get('pass')??-1);
  const key='valley-review-v1';
  function go(n:number) {
    location.replace('?map=iso&perf=review&pass='+n+'&'+routes[Math.floor(n/3)]);
  }
  if(!Number.isInteger(pass) || pass<0 || pass>=routes.length*3) {
    sessionStorage.removeItem(key);
    go(0);
    return;
  }
  const rows:string[]=JSON.parse(sessionStorage.getItem(key)??'[]').slice(0,pass);
  return (header:string,line:string)=>{
    rows.push((pass+1)+' '+line);
    sessionStorage.setItem(key,JSON.stringify(rows));
    if(pass+1<routes.length*3) go(pass+1);
    return [header,...rows].join('\n');
  };
}
