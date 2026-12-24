// Prüft: neue Version wird von selbst geladen, aber nicht während der Navigation. Dazu Keat = 43.
const { chromium, devices } = require('/opt/node22/lib/node_modules/playwright'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
let srv; (async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pk')), src = path.join(__dirname, '..');
  for (const f of fs.readdirSync(src)) if (!['.git', 'tools'].includes(f)) fs.cpSync(path.join(src, f), path.join(dir, f), { recursive: true });
  const bump = v => { const f = path.join(dir, 'sw.js'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/'pk-\w+'/, `'pk-${v}'`)); const h = path.join(dir, 'index.html'); fs.writeFileSync(h, fs.readFileSync(h, 'utf8').replace(/<html[^>]*>/, `<html lang="de" data-v="${v}">`)); };
  bump(90); const s = srv = cp.spawn('python3', ['-m', 'http.server', '8131', '-d', dir], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 700));
  const b = await chromium.launch(), c = await b.newContext({ ...devices['iPhone 13'] }); await c.route('https://liftradar.eu/**', r => r.abort());
  const p = await c.newPage(), errs = []; p.on('pageerror', e => { errs.push(e.message); console.log('ERR', e.message); }); p.on('requestfailed', r => r.url().includes('liftradar') || console.log('Anfrage fehlgeschlagen', r.url()));
  const v = () => p.evaluate(() => document.documentElement.dataset.v), ready = () => p.waitForSelector('#load', { state: 'detached' });
  const pickFrom = async (q, a) => { await p.fill('#q', q); await p.click('#res .row'); await p.click(`[data-a=${a}]`); };
  await p.goto('http://localhost:8131/'); await ready(); await p.waitForTimeout(3000); console.log('Start', await v());
  bump(91); await p.reload(); await p.waitForTimeout(6000); await ready(); console.log('Einmal neu geladen, erwartet 91:', await v());
  await p.fill('#q', 'keat'); console.log((await p.$$eval('#res .row', a => a.map(x => x.innerText.replace(/\n+/g, ' / ')))).join(' | '));
  await p.click('#res .row:has-text("Sesselbahn")'); await p.click('[data-a=from]'); await p.fill('#q', 'skihütte keatalm'); await p.click('#res .row'); await p.waitForTimeout(500);
  console.log('ROUTE', (await p.innerText('#sheet')).replace(/\n+/g, ' / ').slice(0, 500));
  await p.click('#sheet [data-a=close]');
  const D = JSON.parse(fs.readFileSync(path.join(src, 'data/map.json'))), Say = require('../say.js'), f = D.lifts.findIndex(l => l.n === 'Keat'), k = D.pistes.findIndex(x => x.id === 330194414), P = x => x.p.map(i => D.nodes[i]);
  const st = [{ t: 'lift', f, pts: P(D.lifts[f]) }, { t: 'piste', f: k, d: 'easy', pts: P(D.pistes[k]) }]; console.log('ANSAGE', Say.say(D, st, 0).h, '| danach', Say.say(D, st, 1).short);
  await pickFrom('hartkaiserbahn', 'from'); await p.fill('#q', 'salvenbahn i'); await p.click('#res .row'); await p.click('[data-a=go]'); await p.waitForTimeout(300);
  bump(92); await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())); await p.waitForTimeout(18000); console.log('In der Navigation, erwartet 91:', await v());
  await p.click('#sheet [data-a=stop]'); await p.waitForTimeout(300); await p.click('#sheet [data-a=close]'); await p.waitForTimeout(18000); console.log('Danach, erwartet 92:', await v());
  console.log('Fehler', errs); await b.close(); s.kill(); fs.rmSync(dir, { recursive: true });
})().catch(e => { console.error(e); srv?.kill(); process.exit(1); });
