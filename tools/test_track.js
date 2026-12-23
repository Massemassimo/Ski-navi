// Simulierte Skitage: bekannte Zeiten erzeugen, GPS-Rauschen dazu, Auswertung vergleichen
const R=require('../route.js'),K=require('../track.js'),d=JSON.parse(require('fs').readFileSync(__dirname+'/../data/map.json'));
const G=R.build(d);console.time('prepare');const M=K.prepare(d);console.timeEnd('prepare');
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,gau=()=>Math.sqrt(-2*Math.log(rnd()))*Math.cos(6.283*rnd());
const L=n=>d.lifts.find(l=>l.n===n);
function sim(stops,sig,{v=1,every=1}={}){ // Reihe von Liften, dazwischen Route
  let t=Date.parse('2026-12-23T09:00:00+01:00');const pts=[],truth=[];let nx=0,ny=0,tk=0;
  const put=q=>{nx=.92*nx+.4*gau()*sig;ny=.92*ny+.4*gau()*sig;if(tk++%every==0)pts.push([t,q[0]+ny/111195,q[1]+nx/75200,8]);t+=1000};
  const stay=(q,s)=>{for(let i=0;i<s;i++)put(q)};
  const move=(P,sp,onM)=>{let m=0;for(let k=1;k<P.length;k++){const D=R.dist(P[k-1],P[k]);let x=0;while(x<D){const f=x/D;put([P[k-1][0]+(P[k][0]-P[k-1][0])*f,P[k-1][1]+(P[k][1]-P[k-1][1])*f]);x+=sp;m+=sp;onM&&onM(m,P[k])}}};
  const off=(ty,f)=>ty==='lift'&&!d.lifts[f].lr;
  for(let i=1;i<stops.length;i++){const r=R.find(G,i==1?{node:L(stops[0]).p[0]}:{node:L(stops[i-1]).p[0]},{node:L(stops[i]).p[0]},{max:3,closed:off});if(r.err)throw stops[i];
    for(const s of r.steps){const a=t;if(s.t==='lift'){const w=60+Math.floor(rnd()*240);stay(s.pts[0],w);const b=t;move(s.pts,4.5);truth.push({t:'lift',n:d.lifts[s.f].n,wait:w,ride:(t-b)/1000})}
      else{let p=0;const D=s.pts.reduce((x,q,k)=>k?x+R.dist(s.pts[k-1],q):0,0),at=s.t==='piste'&&D>500&&rnd()<.6?D*(.3+rnd()*.4):1e9;let done=0;move(s.pts,s.t==='walk'?1.2:(6+rnd()*5)*v,(m,q)=>{if(m>at&&!done){done=1;p=30+Math.floor(rnd()*90);stay(q,p)}});truth.push({t:s.t,n:s.t==='piste'?(d.pistes[s.f].r||d.pistes[s.f].n):'',ride:(t-a)/1000-p,stop:p,m:D})}}}
  return{pts,truth}}
for(const [st,sig,o] of [[['Hartkaiserbahn','Salvenbahn I','Choralmbahn'],5,{}],[['Hexenwasserbahn','SkiWeltbahn','Astbergbahn'],8,{v:1.6,every:2}]]){
 const {pts,truth}=sim(st,sig,o);console.time('analyse '+pts.length);const a=K.analyse(M,pts);console.timeEnd('analyse '+pts.length);
 const f=x=>Math.round(x/1000);
 console.log('WAHR:',truth.filter(x=>x.t!='walk').map(x=>x.t=='lift'?`[${x.n} w${x.wait} f${Math.round(x.ride)}]`:`${x.n} ${Math.round(x.ride)}+${x.stop} (${Math.round(x.m)}m)`).join(' '));
 console.log('ERKANNT:',a.ev.map(e=>e.t=='lift'?`[${d.lifts[e.f].n} w${f(e.wait)} f${f(e.ride)}]`:e.t=='run'?`${e.r||e.n} ${f(e.ride)}+${f(e.stop)} (${Math.round(e.m)}m ${Math.round(e.f*100)}%)`:`<P${f(e.b-e.a)}>`).join(' '));
 const tw=truth.filter(x=>x.t=='lift');const s=(k,t)=>truth.filter(x=>x.t==t).reduce((q,x)=>q+x[k],0);
 console.log('Summe wahr: Lift',tw.length,'warten',s('wait','lift'),'fahren',Math.round(s('ride','piste')),'Pause',s('stop','piste'),'| erkannt',a.sum.lifts,f(a.sum.wait),f(a.sum.ride),f(a.sum.pause));
}
