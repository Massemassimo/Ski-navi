const R=require('../route.js'),S=require('../say.js'),d=JSON.parse(require('fs').readFileSync(__dirname+'/../data/map.json')),G=R.build(d),L=n=>d.lifts.find(l=>l.n===n);
const off=(t,f)=>t==='lift'&&!d.lifts[f].lr;
for(const [a,b] of [['Hartkaiserbahn','Salvenbahn I'],['Hexenwasserbahn','Choralmbahn'],['Alpenrosenbahn I','KiWest'],['SkiWeltbahn','Astbergbahn']]){const r=R.find(G,{node:L(a).p[0]},{node:L(b).p[0]},{max:3,closed:off});console.log('\n##',a,'→',b,Math.round(r.s/60),'min');r.steps.forEach((s,i)=>{const x=S.say(d,r.steps,i,b);console.log(`- ${x.h} (${Math.round(s.m)} m) ${x.t}`)})}
let n=0,m=0,p=0;const bad=[];const sw=d.lifts.filter(l=>l.lr);
for(const a of sw)for(const b of sw)if(a!==b){const r=R.find(G,{node:a.p.at(-1)},{node:b.p.at(-1)},{max:3,closed:off});if(r.err)continue;r.steps.forEach((s,i)=>{if(s.t==='lift'&&!s.down){n++;const w=S.whichLift(d,r.steps,i);if(w){m++;if(w.pos)p++}}})}
console.log('\nLifteinstiege',n,'mehrere Lifte',m,'davon mit Seite',p);
