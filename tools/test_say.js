const R=require('../route.js'),S=require('../say.js'),d=JSON.parse(require('fs').readFileSync(__dirname+'/../data/map.json')),G=R.build(d),L=n=>d.lifts.find(l=>l.n===n);
const off=(t,f)=>t==='lift'&&!d.lifts[f].lr;
for(const [a,b] of [['Hartkaiserbahn','Salvenbahn I'],['Hexenwasserbahn','Choralmbahn'],['Alpenrosenbahn I','KiWest'],['SkiWeltbahn','Astbergbahn']]){const r=R.find(G,{node:L(a).p[0]},{node:L(b).p[0]},{max:3,closed:off});console.log('\n##',a,'→',b,Math.round(r.s/60),'min');r.steps=S.tidy(d,r.steps);r.steps.forEach((s,i)=>{const x=S.say(d,r.steps,i,b);console.log(`- ${x.h} (${Math.round(s.m)} m) ${x.t}`)})}
let n=0,m=0,p=0;const bad=[],ex=new Map();let u=0,lg=0;const sw=d.lifts.filter(l=>l.lr);
for(const a of sw)for(const b of sw)if(a!==b){const r=R.find(G,{node:a.p.at(-1)},{node:b.p.at(-1)},{max:3,closed:off});if(r.err)continue;r.steps=S.tidy(d,r.steps);r.steps.forEach((s,i)=>{const x=S.say(d,r.steps,i,'Ziel');if(s.t==='piste'&&!d.pistes[s.f].r){u++;s.m>300&&lg++;ex.set(x.h+' | '+x.t+' '+Math.round(s.m)+' m',1)}if(/undefined|Verbindungspiste/.test(x.h+x.t+x.short))bad.push(x.h)});r.steps.forEach((s,i)=>{if(s.t==='lift'&&!s.down){n++;const w=S.whichLift(d,r.steps,i);if(w){m++;if(w.pos)p++}}})}
console.log('\nLifteinstiege',n,'mehrere Lifte',m,'davon mit Seite',p);

console.log('ohne Nummer',u,'davon über 300 m',lg,'kaputt',bad.length);const E=[...ex.keys()];for(let i=0;i<E.length;i+=Math.ceil(E.length/22))console.log(' ',E[i]);console.log(E.filter(x=>/lzboden|7a|rote 7 /.test(x)).slice(0,6))
