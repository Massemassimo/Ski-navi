const {chromium,devices}=require('/opt/node22/lib/node_modules/playwright');(async()=>{const s=require('child_process').spawn('python3',['-m','http.server','8129','-d',__dirname+'/..'],{stdio:'ignore'});await new Promise(r=>setTimeout(r,600));const b=await chromium.launch();
const c=await b.newContext({...devices['iPhone 13'],serviceWorkers:'block'});await c.addInitScript(()=>{localStorage.getItem('view')||localStorage.setItem('view',JSON.stringify({c:{lat:47.475,lng:12.225},z:12.75}));let cb;Object.defineProperty(navigator,'geolocation',{value:{watchPosition:f=>{cb=f;return 1},clearWatch(){}}});window.__f=(a,o)=>cb({coords:{latitude:a,longitude:o,accuracy:8},timestamp:Date.now()})});await c.route('https://liftradar.eu/**',r=>r.abort());
const p=await c.newPage();p.on('pageerror',e=>console.log('ERR',e.message));await p.clock.install({time:new Date('2026-12-23T15:20:00+01:00')});
const go=async()=>{await p.goto('http://localhost:8129/');await p.waitForSelector('#load',{state:'detached'});await p.waitForTimeout(600)};const shot=n=>p.screenshot({path:`${__dirname}/shots/N${n}.jpg`,type:'jpeg',quality:75}),txt=async()=>(await p.innerText('#sheet')).replace(/\n+/g,' / ');
await go();await shot(0);await p.evaluate(()=>localStorage.setItem('view',JSON.stringify({c:{lat:47.4805,lng:12.246},z:15.5})));await go();await shot(1);
await p.fill('#q','71');console.log((await p.$$eval('#res .row',a=>a.map(x=>x.innerText.replace(/\n+/g,' / ')))).slice(0,4).join(' | '));
await p.fill('#q','aualm');await p.click('#res .row');await p.waitForTimeout(500);await shot(2);console.log(await txt());
await p.evaluate(()=>{document.querySelector('#sheet').scrollTop=400});await shot(3);
await p.click('#sheet [data-a=close]');await p.fill('#q','hartkaiserbahn');await p.click('#res .row');await p.click('[data-a=from]');await p.fill('#q','salvenbahn i');await p.click('#res .row');await p.waitForTimeout(400);await shot(4);console.log(await txt());
await p.click('[data-a=go]');await p.waitForTimeout(300);await p.click('[data-a=next]');await p.waitForTimeout(200);await shot(5);
for(const q of [[47.4745,12.2130]]){await p.evaluate(q=>__f(...q),q)}console.log('NAV',await txt());
await b.close();s.kill()})().catch(e=>{console.error(e);process.exit(1)})
