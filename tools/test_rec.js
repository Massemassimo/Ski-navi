// Aufzeichnung im simulierten iPhone: Punkte einspielen, beenden, Zeiten prüfen
const {chromium,devices}=require('/opt/node22/lib/node_modules/playwright'),{spawn}=require('child_process'),fs=require('fs');
const R=require('../route.js'),d=JSON.parse(fs.readFileSync(__dirname+'/../data/map.json')),G=R.build(d),L=n=>d.lifts.find(l=>l.n===n);
(async()=>{fs.mkdirSync(__dirname+'/shots',{recursive:true});const s=spawn('python3',['-m','http.server','8126','-d',__dirname+'/..'],{stdio:'ignore'});await new Promise(r=>setTimeout(r,700));
const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 13'],serviceWorkers:'block',locale:'de-AT',timezoneId:'Europe/Vienna'});await c.route('https://liftradar.eu/**',r=>r.abort());
await c.addInitScript(()=>{let cb;const fire=q=>cb&&cb({coords:{latitude:q[1],longitude:q[2],accuracy:8},timestamp:q[0]});Object.defineProperty(navigator,'geolocation',{value:{watchPosition:f=>{cb=f;return 1},clearWatch(){cb=null}}});window.__feed=a=>a.forEach(fire)});
const p=await c.newPage(),err=[];p.on('pageerror',e=>err.push(e.message));p.on('console',m=>m.type()==='error'&&!m.text().includes('ERR_FAILED')&&console.log('KONSOLE',m.text()));const shot=n=>p.screenshot({path:`${__dirname}/shots/${n}.jpg`,type:'jpeg',quality:70}),txt=async()=>(await p.innerText('#sheet')).replace(/\n+/g,' / ');
const open=async()=>{await p.goto('http://localhost:8126/');await p.waitForSelector('#load',{state:'detached'});await p.waitForTimeout(500)};await open();
await p.click('#bRec');await p.fill('#pname','Test A');await p.click('#pform button');await p.waitForSelector('[data-a=rstart]');
let t0=Date.now()-3*3600e3;const lap=(v,pause)=>{const q=[];const put=(x,n=1)=>{for(let i=0;i<n;i++){q.push([t0,x[0]+(Math.random()-.5)*6e-5,x[1]+(Math.random()-.5)*8e-5]);t0+=1000}};
 for(const [f,to] of [['a',L('SkiWeltbahn').p.at(-1)]]){const l=L('SkiWeltbahn').p.map(i=>d.nodes[i]);put(l[0],90);line(l,5,put);}
 const r=R.find(G,{node:L('SkiWeltbahn').p.at(-1)},{node:L('SkiWeltbahn').p[0]},{max:3});const pts=r.steps.flatMap(s=>s.pts);line(pts,v,put,pause);return q};
const line=(P,v,put,pause)=>{let m=0,done=0;for(let k=1;k<P.length;k++){const D=R.dist(P[k-1],P[k]);for(let x=0;x<D;x+=v){const f=x/D;const q=[P[k-1][0]+(P[k][0]-P[k-1][0])*f,P[k-1][1]+(P[k][1]-P[k-1][1])*f];put(q);m+=v;if(pause&&!done&&m>2000){done=1;put(q,pause)}}}};
const A=lap(8,70),B=lap(10,0),sh=Date.now()-B.at(-1)[0]-2000;for(const q of [...A,...B])q[0]+=sh;
await p.click('[data-a=rstart]');await p.evaluate(a=>__feed(a),A);await p.evaluate(a=>__feed(a),B);await p.waitForTimeout(1500);console.log('Anzeige:',await p.innerText('#rec'));
await open();console.log('Nach Neuladen:',await p.innerText('#rec'),'|',await p.textContent('#toast'));
await p.click('#bRec');await p.click('[data-a=pocket]');await shot('r1');await p.mouse.move(195,420);const bb=await(await p.$('#punl')).boundingBox();await p.mouse.move(bb.x+50,bb.y+20);await p.mouse.down();await p.waitForTimeout(1700);await p.mouse.up();console.log('Taschenmodus entsperrt:',!(await p.isVisible('#pocket')));
await p.click('[data-a=rstop]');await p.waitForTimeout(600);await shot('r2');console.log('ERGEBNIS',await txt());await p.click('[data-a=rmap]');await p.waitForTimeout(500);await shot('r3');
await p.click('[data-a=rback]');await p.waitForTimeout(200);await shot('r4');console.log('LISTE',await txt());await p.click('[data-g]');await shot('r5');console.log('PISTE',await txt());
await p.click('[data-a=close]');await p.fill('#q','kandleralm');await p.click('#res .row >> nth=0');console.log('BLATT',await txt());
await p.click('#sheet [data-a=close]');await p.fill('#q','skiweltbahn');await p.click('#res .row');await p.click('[data-a=from]');await p.fill('#q','kandleralm abfahrt');await p.waitForTimeout(100);await p.click('#res .row');await p.waitForTimeout(300);console.log('ROUTE',(await txt()).slice(0,300));await p.click('[data-a=close]');
// Sicherung: laden nach Löschen
await p.click('#bRec');const [dl]=await Promise.all([p.waitForEvent('download'),p.click('[data-a=bout]')]);await dl.saveAs('/tmp/b.json');await p.click('[data-a=pdel]');await p.click('[data-a=pdel]');await p.waitForTimeout(300);console.log('GELÖSCHT',(await txt()).slice(0,90));await p.setInputFiles('#bfile','/tmp/b.json');await p.waitForTimeout(700);console.log('GELADEN',(await txt()).slice(0,200),await p.textContent('#toast'));
await p.click('[data-a=pnew]');await p.fill('#pname','Test B');await p.click('#pform button');await p.waitForTimeout(300);console.log('ZWEITES PROFIL',(await txt()).slice(0,140));
console.log('Fehler',err);await b.close();s.kill()})().catch(e=>{console.error(e);process.exit(1)});
