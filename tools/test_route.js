const R=require('../route.js'),d=JSON.parse(require('fs').readFileSync(__dirname+'/../data/map.json'));
const st=JSON.parse(require('fs').readFileSync(__dirname+'/../data/status.json')),S={};st.lifts.forEach(l=>S[l.id]=l.status);
const g=R.build(d),sw=d.lifts.map((l,i)=>[l,i]).filter(x=>x[0].lr);
const offAll=(t,f)=>t==='lift'&&!d.lifts[f].lr, off=(t,f)=>offAll(t,f)||t==='lift'&&S[d.lifts[f].lr]==='closed';
let bad=[],n=0,wk=0,mx=[];
for(const [a] of sw)for(const [b] of sw)if(a!==b){n++;const r=R.find(g,{node:a.p.at(-1)},{node:b.p[0]},{closed:offAll});if(r.err)bad.push(a.n+'>'+b.n);else{const w=Math.max(0,...r.steps.filter(s=>s.t=='walk').map(s=>s.m));if(w>250)mx.push([Math.round(w),a.n,b.n])}}
const c={};bad.forEach(x=>{const[a,b]=x.split('>');c['von '+a]=(c['von '+a]||0)+1;c['nach '+b]=(c['nach '+b]||0)+1});
console.log(n,'Paare, ohne Weg',bad.length,Object.entries(c).filter(x=>x[1]>10).sort((a,b)=>b[1]-a[1]).slice(0,20));
const m2={};mx.forEach(([w,a,b])=>{m2[a]=(m2[a]||0)+1;m2[b]=(m2[b]||0)+1});console.log('lange Fußwege',mx.length,Object.entries(m2).sort((a,b)=>b[1]-a[1]).slice(0,14));
const show=(r)=>r.err||r.steps.map(s=>`${s.t} ${s.t=='walk'?'':(s.t=='lift'?d.lifts[s.f].r+' '+d.lifts[s.f].n:d.pistes[s.f].r+' '+d.pistes[s.f].n+' '+d.pistes[s.f].d)} ${Math.round(s.m)}m ${Math.round(s.s/60)}min${s.down?' TALFAHRT':''}`).join('\n  ')+`\n  = ${Math.round(r.s/60)} min`;
const L=n=>d.lifts.find(l=>l.n===n);
for(const [a,b,o] of [['Alpenrosenbahn I','Hartkaiserbahn'],['Hartkaiserbahn','Salvenbahn I'],['Hexenwasserbahn','Choralmbahn'],['Hohe Salve','Hexenwasserbahn',{max:1}],['SkiWeltbahn','Astbergbahn']]){console.time('t');console.log(a,'->',b,'\n ',show(R.find(g,{node:L(a).p[0]},{node:L(b).p[0]},{closed:off,...o})));console.timeEnd('t')}
