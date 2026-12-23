const {chromium,devices}=require('/opt/node22/lib/node_modules/playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),out=path.join(__dirname,'shots');fs.mkdirSync(out,{recursive:true});
const T={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',webp:'image/webp',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'text/plain'});fs.createReadStream(f).pipe(r)});
(async()=>{await new Promise(r=>srv.listen(8123,r));
const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined,geolocation:{latitude:47.4889,longitude:12.2560,accuracy:12},permissions:['geolocation'],locale:'de-AT',timezoneId:'Europe/Vienna'});
const live=fs.readFileSync(path.join(__dirname,'../raw/at_skiwelt.details.json'));let hits=0;
await c.route('https://liftradar.eu/**',r=>{hits++;r.fulfill({body:live,contentType:'application/json',headers:{'access-control-allow-origin':'*'}})});
const p=await c.newPage(),err=[];p.on('pageerror',e=>err.push(e.message));p.on('console',m=>m.type()=='error'&&err.push(m.text()));
const shot=n=>p.screenshot({path:`${out}/${n}.jpg`,type:'jpeg',quality:70});
await p.goto('http://localhost:8123/');await p.waitForSelector('#load',{state:'detached'});await p.waitForTimeout(1200);await shot('1start');
console.log('Status:',await p.textContent('#stat'),'Abrufe',hits);
for(const q of['hohe salve','hexenwasser','jochstub','72','söll','rübezahl']){await p.fill('#q',q);console.log(q,'→',(await p.$$eval('#res .row',a=>a.slice(0,4).map(x=>x.innerText.replace(/\n+/g,' / ')))).join(' | '))}
await p.fill('#q','salvenbahn');await shot('2suche');await p.click('#res .row');await p.waitForTimeout(700);await shot('3lift');console.log((await p.innerText('#sheet')).replace(/\n+/g,' / '));
await p.click('[data-a=close]');await p.click('#bGps');await p.waitForTimeout(700);await shot('4gps');
await p.fill('#q','choralmbahn');await p.click('#res .row');await p.click('[data-a=to]');await p.waitForTimeout(700);await shot('5route');console.log((await p.innerText('#sheet')).replace(/\n+/g,' / '));
await p.click('[data-a=go]');await p.waitForTimeout(400);await shot('6nav');
const nav=()=>p.innerText('#sheet .now b').catch(()=>'(zu)');

// Fahrt simulieren: Netzroute nachrechnen und Punkte abfahren
const R=require('../route.js'),D=JSON.parse(fs.readFileSync(root+'/data/map.json')),G=R.build(D),J=JSON.parse(live),S={};J.lifts.forEach(l=>S[l.id]=l.status);J.slopes.forEach(l=>S['s'+l.id]=l.status);
const all=(a)=>a.length&&a.every(i=>S['s'+i]==='closed');
const rt=R.find(G,{ll:[47.4889,12.2560]},{node:D.lifts.find(l=>l.n==='Choralmbahn').p[0]},{max:3,closed:(t,f)=>t==='lift'?!D.lifts[f].lr||S[D.lifts[f].lr]==='closed':all(D.pistes[f].lr)});
const seq=[];const at=async q=>{await c.setGeolocation({latitude:q[0],longitude:q[1],accuracy:10});await p.waitForTimeout(60);const n=await p.evaluate(()=>document.querySelector('#sheet:not([hidden]) .now b')?.textContent||'');if(n&&seq.at(-1)!==n)seq.push(n)};
const P=rt.steps.flatMap(s=>s.pts);for(let i=0;i<P.length*.5;i+=3)await at(P[Math.floor(i)]);
await shot('6b');const pre=await p.innerText('#sheet');
const off=[47.4615,12.2300];for(let k=0;k<7;k++)await at([off[0]+k*1e-5,off[1]]);await p.waitForTimeout(300);console.log('Neben der Route:',await p.textContent('#toast'),'|',(await p.innerText('#sheet')).replace(/\n+/g,' / '));
console.log('Schritte erkannt:',seq.length,'geplant',rt.steps.length,seq.join(' > '));
await p.click('[data-a=stop]');await p.click('[data-a=close]');await c.setGeolocation({latitude:47.4889,longitude:12.2560,accuracy:12});await p.waitForTimeout(200);
await p.fill('#q','aualm');await p.click('#res .row');await p.click('[data-a=to]');await p.click('[data-a=go]');
const r2=R.find(G,{ll:[47.4889,12.2560]},{node:D.lifts.find(l=>l.n==='Aualm').p[0]},{max:3,closed:(t,f)=>t==='lift'?!D.lifts[f].lr||S[D.lifts[f].lr]==='closed':all(D.pistes[f].lr)});
seq.length=0;for(const s of r2.steps)for(const q of s.pts)await at(q);await p.waitForTimeout(300);console.log('Fahrt zur Aualm:',seq.join(' > '),'| Ende:',await p.textContent('#toast'));

console.log('Nav:',await nav());
await p.waitForFunction(()=>navigator.serviceWorker.controller||navigator.serviceWorker.ready.then(()=>1));await p.waitForTimeout(500);
await c.setOffline(true);await new Promise(r=>{srv.closeAllConnections();srv.close(r)});
await p.reload();await p.waitForSelector('#load',{state:'detached',timeout:8000});await p.waitForTimeout(800);await p.fill('#q','brandstadl');console.log('OFFLINE:',await p.textContent('#stat'),(await p.$$('#res .row')).length,'Treffer');await p.click('#res .row');await p.click('[data-a=from]');await p.fill('#q','astberg');await p.click('#res .row');await p.waitForTimeout(500);await shot('7offline');console.log('Offline-Route:',(await p.innerText('#sheet .sum')).replace(/\n+/g,' '));
await p.clock.install({time:new Date('2026-12-25T10:00:00+01:00')});await p.reload();await p.waitForSelector('#load',{state:'detached'});await p.waitForTimeout(500);console.log('Zwei Tage später offline:',await p.textContent('#stat'));await p.fill('#q','jochbahn');console.log(await p.innerText('#res .row'));await p.click('#res .row');console.log((await p.innerText('#sheet')).replace(/\n+/g,' / '));
console.log('Fehler',err);await b.close()})().catch(e=>{console.error(e);process.exit(1)});
