{
const $ = id => document.getElementById(id), LIVE = 'https://liftradar.eu/json/at/skiwelt.details.json';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const norm = s => String(s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const km = m => m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
const min = s => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const COL = { novice: '#0b62c4', easy: '#0b62c4', intermediate: '#d3131b', advanced: '#111111', route: '#c75a00', unknown: '#51606f' };
const DN = { novice: 'Blau (leicht)', easy: 'Blau (leicht)', intermediate: 'Rot (mittel)', advanced: 'Schwarz (schwer)', route: 'Skiroute', unknown: 'Schwierigkeit unbekannt' };
const LN = { gondola: 'Gondelbahn', cable_car: 'Seilbahn', chair_lift: 'Sesselbahn', mixed_lift: 'Kombibahn (Sessel und Gondeln)', 't-bar': 'Schlepplift (Bügel)', 'j-bar': 'Schlepplift', platter: 'Schlepplift (Teller)', drag_lift: 'Schlepplift', rope_tow: 'Seillift', magic_carpet: 'Förderband' };
const PK = { hut: 'Hütte', food: 'Gastronomie', peak: 'Gipfel', place: 'Ort', parking: 'Parkplatz' };
const SN = { open: 'Offen', closed: 'Geschlossen', preparation: 'In Vorbereitung', part: 'Teilweise offen', unknown: 'Status unbekannt' };
const ICON = {
  gondola: '<svg viewBox="0 0 24 24"><path d="M3 5l18-2M12 4v4M6 8h12v8a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4zM6 13h12"/></svg>',
  chair: '<svg viewBox="0 0 24 24"><path d="M3 5l18-2M12 4v5M7 9v7h10M7 12h10M17 16v4"/></svg>',
  drag: '<svg viewBox="0 0 24 24"><path d="M3 5l18-2M12 4v14M7 18h10"/></svg>',
  carpet: '<svg viewBox="0 0 24 24"><path d="M3 17 21 8M3 21l18-9M8 11V6"/></svg>',
  walk: '<svg viewBox="0 0 24 24"><path d="M12 4v0M12 8v6l-3 6M12 14l3 6M8 11l4-3 4 3"/></svg>',
  hut: '<svg viewBox="0 0 24 24"><path d="M3 12 12 5l9 7M6 11v8h12v-8"/></svg>', food: '<svg viewBox="0 0 24 24"><path d="M8 4v16M5 4v5h6V4M16 20V4c3 1 3 7 0 9"/></svg>',
  peak: '<svg viewBox="0 0 24 24"><path d="m3 19 9-14 9 14z"/></svg>', place: '<svg viewBox="0 0 24 24"><path d="M12 21s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12z"/></svg>', parking: 'P' };
let D, G, map, status = null, items = [], filt = Object.assign({ easy: 1, intermediate: 1, advanced: 1, route: 1, hut: 1, other: 1, openOnly: 0 }, store.get('filt'));
let opt = Object.assign({ max: 3, avoid: 1, sw: 1 }, store.get('opt'));
let from = null, to = null, pick = null, route = null, me = null, watch = null, follow = false, nav = null, wake = null, offline = false;

const toast = (t, ms = 4500) => { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, ms); };

/* ---------- Status ---------- */
const sameDay = d => new Date(d).toDateString() === new Date().toDateString();
const fresh = () => status && sameDay(status.at);
function useStatus(j) {
  if (!j || !Array.isArray(j.lifts) || isNaN(Date.parse(j.fetched_at))) return false;
  if (status && Date.parse(j.fetched_at) <= Date.parse(status.at)) return false;
  const m = a => { const o = {}; (a || []).forEach(x => o[x.id] = x.status); return o; };
  status = { at: j.fetched_at, l: m(j.lifts), s: m(j.slopes) }; return true;
}
const stL = l => (l.lr && status && status.l[l.lr]) || 'unknown';
function stP(p) {
  if (!status || !p.lr.length) return 'unknown';
  const s = p.lr.map(i => status.s[i] || 'unknown');
  return s.every(x => x === s[0]) ? s[0] : 'unknown';
}
const stamp = () => { const d = new Date(status.at), t = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Vienna' }); return sameDay(d) ? `heute ${t}` : `${d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Vienna' })} ${t}`; };
function paintStat() {
  const e = $('stat');
  if (!status) { e.className = 'old'; e.innerHTML = '<i></i>Liftstatus unbekannt'; return; }
  const a = D.lifts.filter(l => l.lr), n = Object.values(status.l), o = n.filter(x => x === 'open').length;
  e.className = fresh() ? '' : 'old';
  e.innerHTML = fresh() ? `<i></i>${o} von ${n.length} Liften offen, Stand ${stamp()}` : `<i></i>Letzter Liftstatus: ${stamp()}`;
}
async function loadStatus() {
  useStatus(store.get('live'));
  try { useStatus(await (await fetch('data/status.json')).json()); } catch {}
}
async function pullLive(force) {
  // LiftRadar bittet um höchstens einen Abruf pro Stunde
  if (Date.now() - (store.get('liveAt') || 0) < 36e5) { if (force) toast('Der Status wurde in der letzten Stunde schon abgefragt.'); return; }
  try {
    const r = await fetch(LIVE); if (!r.ok) throw 0;
    const j = await r.json(), k = x => ({ id: x.id, status: x.status });
    const s = { fetched_at: j.fetched_at, lifts: j.lifts.map(k), slopes: j.slopes.map(k) };
    store.set('liveAt', Date.now()); store.set('live', s);
    if (useStatus(s)) { paintStat(); draw(); }
    if (force) toast('Liftstatus aktualisiert.');
  } catch { if (force) toast('Der Status lässt sich gerade nicht abrufen. Es gilt der gezeigte Stand.'); }
}

/* ---------- Karte ---------- */
let gA, gP, gL, gR, gMark, rA, rT, meM, meC, meHead;
const ll = i => [D.nodes[i][0], D.nodes[i][1]];
const cls = l => fresh() ? stL(l) : 'unknown';
function initMap() {
  const [S, W, N, E] = D.bounds, b = L.latLngBounds([S, W], [N, E]);
  map = L.map('map', { zoomControl: false, minZoom: 11, maxZoom: 18, maxBounds: b.pad(.6), maxBoundsViscosity: .8, attributionControl: false, zoomSnap: .25, wheelPxPerZoomLevel: 90 });
  L.control.attribution({ prefix: false, position: 'bottomleft' }).addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende · Status: <a href="https://liftradar.eu">LiftRadar</a> · <a href="#" id="info">Info</a>').addTo(map);
  ['relief', 'area', 'line', 'route'].forEach((n, i) => { map.createPane(n).style.zIndex = 210 + i * 20; });
  rA = L.canvas({ pane: 'area', padding: .3 }); rT = L.canvas({ pane: 'line', padding: .3, tolerance: 12 });
  L.imageOverlay('data/relief.webp', b, { pane: 'relief' }).addTo(map);
  D.roads.forEach(r => L.polyline(r, { renderer: rA, pane: 'area', color: '#b9a98a', weight: 2, opacity: .8, interactive: false }).addTo(map));
  D.rail.forEach(r => L.polyline(r, { renderer: rA, pane: 'area', color: '#59636e', weight: 1.5, dashArray: '6 4', interactive: false }).addTo(map));
  gA = L.layerGroup().addTo(map); gP = L.layerGroup().addTo(map); gL = L.layerGroup().addTo(map); gR = L.layerGroup().addTo(map); gMark = L.layerGroup().addTo(map);
  const v = store.get('view');
  if (v) map.setView(v.c, v.z); else map.fitBounds([[47.428, 12.155], [47.528, 12.325]]);
  map.on('moveend', () => { store.set('view', { c: map.getCenter(), z: map.getZoom() }); marks(); });
  map.on('dragstart', () => { follow = false; });
  map.on('click', e => { if (pick) setPoint({ k: 'pt', n: 'Punkt auf der Karte', c: [e.latlng.lat, e.latlng.lng] }); else if (!nav && !route) closeSheet(); });
  map.on('contextmenu', e => pointSheet(e.latlng));
}
// Während eines laufenden Zooms ignoriert Leaflet neue Ausschnitte, deshalb warten
const fit_ = (b, o) => { const f = () => map.fitBounds(b, { ...o, animate: false }); map._animatingZoom ? map.once('zoomend', () => setTimeout(f)) : f(); };
const weight = () => { const z = map.getZoom(); return z < 13 ? 1.6 : z < 14 ? 2.4 : z < 15.5 ? 3.6 : 5; };
const vis = d => filt[d === 'novice' || d === 'unknown' ? 'easy' : d];
let wz = 0;
function draw() {
  gA.clearLayers(); gP.clearLayers(); gL.clearLayers(); wz = weight();
  D.areas.forEach(a => { const d = a.d === 'expert' || a.d === 'freeride' ? 'route' : a.d; if (vis(d)) L.polygon(a.g, { renderer: rA, pane: 'area', stroke: false, fillColor: COL[d] || COL.unknown, fillOpacity: .13, interactive: false }).addTo(gA); });
  D.pistes.forEach((p, i) => {
    if (!vis(p.d)) return;
    const shut = fresh() && stP(p) === 'closed'; if (filt.openOnly && shut) return;
    L.polyline(p.p.map(ll), { renderer: rT, pane: 'line', color: COL[p.d] || COL.unknown, weight: wz, opacity: shut ? .4 : .95, dashArray: shut ? '3 7' : p.d === 'route' ? '10 6' : null })
      .on('click', e => { L.DomEvent.stop(e); hit(items.find(x => x.k === 'piste' && x.i.includes(i)) || { k: 'piste', i: [i], n: p.n || 'Piste ohne Namen', c: ll(p.p[0]) }); }).addTo(gP);
  });
  D.lifts.forEach((l, i) => {
    if (!l.lr && !filt.other) return;
    const s = cls(l); if (filt.openOnly && s === 'closed') return;
    const c = l.lr ? '#14212e' : '#7b8794', g = l.p.map(ll);
    L.polyline(g, { renderer: rT, pane: 'line', color: '#fff', weight: wz + 3, opacity: .75, interactive: false }).addTo(gL);
    L.polyline(g, { renderer: rT, pane: 'line', color: s === 'closed' ? '#c4161c' : c, weight: Math.max(2, wz - .6), dashArray: s === 'closed' ? '6 6' : null })
      .on('click', e => { L.DomEvent.stop(e); hit(items.find(x => x.k === 'lift' && x.i[0] === i)); }).addTo(gL);
  });
  marks();
}
const mk = (c, html, z, it, extra = '') => L.marker(c, { icon: L.divIcon({ html: `<div class="mk ${extra}">${html}</div>`, iconSize: [0, 0] }), zIndexOffset: z, keyboard: false, interactive: !!it }).on('click', e => { if (it) { L.DomEvent.stop(e); hit(it); } }).addTo(gMark);
function marks() {
  if (!gMark) return;
  if (weight() !== wz) { draw(); return; }
  gMark.clearLayers();
  const z = map.getZoom(), b = map.getBounds().pad(.1), taken = [];
  // Beschriftungen nur setzen, wo Platz ist
  const free = (c, w, h) => { const p = map.latLngToContainerPoint(c), r = [p.x - w / 2, p.y - h / 2, p.x + w / 2, p.y + h / 2]; if (taken.some(t => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1])) return false; taken.push(r); return true; };
  for (const x of items) {
    if (!b.contains([x.c[0], x.c[1]])) continue;
    if (x.k === 'place') {
      const big = x.v !== 'hamlet'; if ((big ? z < 11 : z < 15) || !free(x.c, x.n.length * 8, 20)) continue;
      mk(x.c, `<div class="pl ${big ? '' : 's'}">${esc(x.n)}</div>`, 100, x);
    }
  }
  for (const x of items) if (x.k === 'lift' && b.contains([x.m[0], x.m[1]])) {
    const l = D.lifts[x.i[0]]; if (!l.lr && (!filt.other || z < 13)) continue;
    const s = cls(l); if (filt.openOnly && s === 'closed') continue;
    if (z < 13.5 && (l.k === 'drag' || l.k === 'carpet')) continue;
    const far = z < 13; if (!free(x.m, far ? 16 : 26, far ? 16 : 26)) continue;
    const m = map.latLngToContainerPoint(x.m), lab = !far && free(map.containerPointToLatLng([m.x, m.y + 21]), x.n.length * 7, 14);
    mk(x.m, `<div class="badge ${s}">${ICON[l.k]}</div>${lab ? `<span class="lbl">${esc(x.n)}</span>` : ''}`, 500, x, `${far ? 'far' : ''} ${l.lr ? '' : 'other'}`);
  }
  if (z >= 13.5 && filt.hut) for (const x of items) if ((x.k === 'hut' || (x.k === 'food' && z >= 15)) && b.contains([x.c[0], x.c[1]])) {
    if (!free(x.c, 22, 22)) continue;
    const m = map.latLngToContainerPoint(x.c), lab = z >= 14 && free(map.containerPointToLatLng([m.x, m.y + 19]), x.n.length * 7, 14);
    mk(x.c, `<div class="hu ${x.k}">${ICON[x.k]}</div>${lab ? `<span class="lbl">${esc(x.n)}</span>` : ''}`, 400, x);
  }
  if (z >= 13.5) for (const x of items) if (x.k === 'piste' && x.r) for (const i of x.i) {
    const p = D.pistes[i], c = ll(p.p[p.p.length >> 1]); if (p.p.length < 6 || !vis(p.d) || !b.contains(c) || !free(c, 30, 24)) continue;
    const s = fresh() && stP(p) === 'closed'; if (s && filt.openOnly) continue;
    mk(c, `<div class="pn ${p.d} ${s ? 'shut' : ''}">${esc(p.r)}</div>`, 300, x);
  }
  if (z >= 12.5) for (const x of items) if (x.k === 'peak' && b.contains([x.c[0], x.c[1]]) && (z >= 14 || x.c[2] > 1700) && free(x.c, x.n.length * 7, 30)) mk(x.c, `<div class="pk">▲ ${esc(x.n)}<br>${x.c[2]} m</div>`, 50, x);
}

/* ---------- Suche ---------- */
function index() {
  const len = p => { let m = 0; for (let k = 1; k < p.length; k++) m += Route.dist(D.nodes[p[k - 1]], D.nodes[p[k]]); return m; };
  D.lifts.forEach((l, i) => items.push({ k: 'lift', i: [i], n: l.n || LN[l.t], r: l.r, c: ll(l.p[0]), m: l.p.length > 2 ? ll(l.p[l.p.length >> 1]) : [0, 1].map(a => (D.nodes[l.p[0]][a] + D.nodes[l.p[1]][a]) / 2), len: len(l.p) }));
  const g = new Map();
  D.pistes.forEach((p, i) => { p.len = len(p.p); if (!p.n && !p.r) return; const k = p.r ? `${p.r}|${p.d}` : `${norm(p.n)}|${p.d}`; if (!g.has(k)) g.set(k, { k: 'piste', i: [], n: '', r: p.r, d: p.d }); const x = g.get(k); x.i.push(i); if (p.n && !x.n) x.n = p.n; });
  for (const x of g.values()) { x.n = x.n || `Piste ${x.r}`; const top = x.i.reduce((a, i) => D.nodes[D.pistes[i].p[0]][2] > D.nodes[D.pistes[a].p[0]][2] ? i : a, x.i[0]); x.top = D.pistes[top].p[0]; x.c = ll(x.top); x.lr = x.i.some(i => D.pistes[i].lr.length); items.push(x); }
  D.pois.forEach(p => items.push(p));
  items.forEach(x => { x.s = norm(x.n) + (x.r ? ' ' + norm(x.r) : ''); });
}
const RK = { lift: 0, hut: 1, piste: 2, place: 3, peak: 4, food: 5, parking: 6 };
function search(q) {
  const w = norm(q).split(' ').filter(Boolean); if (!w.length) return [];
  const cat = { lift: 'lift', lifte: 'lift', hutte: 'hut', hutten: 'hut', piste: 'piste', pisten: 'piste', parkplatz: 'parking', gipfel: 'peak' };
  const c = cat[w[0]], ws = c && w.length > 1 ? w.slice(1) : w;
  return items.map(x => {
    if (c && w.length === 1 && x.k === c) return [5, x];
    const t = x.s.split(' '); let s = c && x.k === c ? 3 : 0;
    for (const a of ws) { if (x.r && norm(x.r) === a) s += 6; else if (t.includes(a)) s += 4; else if (t.some(y => y.startsWith(a))) s += 3; else if (a.length > 2 && x.s.replace(/ /g, '').includes(a)) s += 1.5; else return null; }
    if (x.s.startsWith(ws.join(' '))) s += 2; if (x.k === 'lift' && !D.lifts[x.i[0]].lr) s -= 2;
    return [s - RK[x.k] * .3, x];
  }).filter(Boolean).sort((a, b) => b[0] - a[0] || a[1].n.localeCompare(b[1].n, 'de')).slice(0, 40).map(a => a[1]);
}
const isLift = x => x.k === 'lift' && D.lifts[x.i[0]];
function icon(x) {
  if (x.k === 'lift') return `<span class="ic ${cls(isLift(x))}">${ICON[isLift(x).k]}</span>`;
  if (x.k === 'piste') return `<span class="ic ${x.d}">${esc(x.r && x.r.length < 5 ? x.r : '')}</span>`;
  return `<span class="ic ${x.k}">${ICON[x.k] || ''}</span>`;
}
function sub(x) {
  if (x.k === 'lift') { const l = isLift(x); return `${LN[l.t]}${l.lr ? ', ' + (fresh() ? SN[stL(l)] : 'Status von heute fehlt').toLowerCase() : ', nicht in der SkiWelt-Liste'}`; }
  if (x.k === 'piste') return `${DN[x.d]}${x.lr ? '' : ', ohne Status'}`;
  return `${PK[x.k]}${x.c[2] ? `, ${x.c[2]} m` : ''}`;
}
let found = [];
function showRes() {
  const q = $('q').value, r = $('res'); $('qx').hidden = !q; found = search(q);
  r.hidden = !q.trim(); if (r.hidden) return;
  r.innerHTML = found.length ? found.map((x, i) => `<button class="row" data-i="${i}">${icon(x)}<span class="tx"><b>${esc(x.n)}</b><small>${esc(sub(x))}</small></span></button>`).join('') : `<div class="none">Nichts gefunden für „${esc(q)}“.</div>`;
  r.scrollTop = 0;
}
function choose(x) { $('q').value = ''; showRes(); $('q').blur(); hit(x, true); }

/* ---------- Blatt unten ---------- */
const sheet = (h, c = '') => { const s = $('sheet'); s.className = c; document.body.classList.toggle('plan', c === 'plan'); s.innerHTML = h; s.hidden = false; s.scrollTop = 0; document.body.classList.add('up'); document.documentElement.style.setProperty('--sh', Math.min(s.offsetHeight, innerHeight * .62) + 'px'); };
const closeSheet = () => { $('sheet').hidden = true; document.body.classList.remove('up', 'plan'); pick = null; };
const head = (x, t) => `<div class="hd">${x}<h2>${t}</h2><button class="x" data-a="close" aria-label="Schließen">×</button></div>`;
const fact = (a, b, c = '') => b ? `<div><dt>${a}</dt><dd class="${c}">${b}</dd></div>` : '';
let cur = null;
function fly(c, z = 15.5) { const up = innerWidth < 760 ? innerHeight * .16 : 0, zz = Math.max(map.getZoom(), z), p = map.project(c, zz).add([0, up]); map.setView(map.unproject(p, zz), zz, { animate: !matchMedia('(prefers-reduced-motion:reduce)').matches }); }
function hit(x, move) {
  if (!x) return; if (pick) { setPoint(x); return; } if (nav) return;
  cur = x;
  if (move) fly(x.k === 'lift' ? x.m : x.c, x.k === 'place' ? 14 : 15.5);
  let b = '';
  if (x.k === 'lift') {
    const l = isLift(x), a = D.nodes[l.p[0]][2], z = D.nodes[l.p.at(-1)][2], s = stL(l);
    b = `<dl class="facts">${l.lr ? (fresh() ? fact('Status', SN[s], 'st-' + s) : fact('Status', 'Heute unbekannt')) : fact('Status', 'Unbekannt')}${fact('Lifttyp', LN[l.t] + (l.o > 1 ? `, ${l.o} Plätze` : ''))}${fact('Nummer', esc(l.r))}${fact('Länge', km(x.len))}${fact('Höhe', `${Math.round(a)} bis ${Math.round(z)} m`)}</dl>`;
    b += `<p class="mut">${!l.lr ? 'Dieser Lift steht nicht in der Statusliste der SkiWelt. Er kann zu einem anderen Skigebiet gehören und einen anderen Skipass brauchen.' : fresh() ? `Stand ${stamp()}, Quelle LiftRadar.` : status ? `Letzter bekannter Stand: ${SN[s].toLowerCase()} (${stamp()}).` : ''}</p>`;
  } else if (x.k === 'piste') {
    const s = x.i.map(i => stP(D.pistes[i])), u = s.every(v => v === s[0]) ? s[0] : 'part', z = x.i.flatMap(i => [D.nodes[D.pistes[i].p[0]][2], D.nodes[D.pistes[i].p.at(-1)][2]]);
    b = `<dl class="facts">${fact('Status', fresh() ? SN[u] === SN.part && !s.includes('closed') ? 'Teils ohne Status' : SN[u] : 'Heute unbekannt', fresh() ? 'st-' + u : '')}${fact('Schwierigkeit', DN[x.d])}${fact('Nummer', esc(x.r))}${fact('Länge auf der Karte', km(x.i.reduce((a, i) => a + D.pistes[i].len, 0)))}${fact('Höhe', `${Math.round(Math.max(...z))} bis ${Math.round(Math.min(...z))} m`)}</dl>${status ? `<p class="mut">Stand ${stamp()}, Quelle LiftRadar.</p>` : ''}`;
  } else {
    const web = x.w && /^https?:/.test(x.w) ? `<a class="btn" style="text-align:center;text-decoration:none;color:inherit;line-height:30px" href="${esc(x.w)}" target="_blank" rel="noopener">Website</a>` : '';
    b = `<dl class="facts">${fact('Art', PK[x.k])}${fact('Höhe', x.c[2] && x.c[2] + ' m')}${fact('Telefon', x.tel && `<a href="tel:${esc(x.tel.replace(/[^+\d]/g, ''))}">${esc(x.tel)}</a>`)}</dl>${x.k === 'hut' || x.k === 'food' ? '<p class="mut">Ob heute geöffnet ist, weiß die Karte nicht. Ruf im Zweifel kurz an.</p>' : ''}`;
    if (web) b += `<div class="acts">${web}</div>`;
  }
  sheet(`${head(icon(x), esc(x.n))}${b}<div class="acts"><button class="btn go" data-a="to">Route hierher</button><button class="btn" data-a="from">Als Start</button></div>`);
}
function pointSheet(e) { if (nav || pick) return; cur = { k: 'pt', n: 'Punkt auf der Karte', c: [e.lat, e.lng] }; sheet(`${head('', 'Punkt auf der Karte')}<div class="acts"><button class="btn go" data-a="to">Route hierher</button><button class="btn" data-a="from">Als Start</button></div>`); }

/* ---------- Route ---------- */
const HERE = { k: 'me', n: 'Mein Standort' };
function endpoint(x, dest) {
  if (x.k === 'me') return me ? { ll: me.ll } : null;
  if (x.k === 'lift') { const l = isLift(x); return { node: dest ? l.p[0] : l.p.at(-1) }; }
  if (x.k === 'piste') return { node: x.top };
  return { ll: x.c };
}
const label = (x, dest) => !x ? 'Auswählen' : esc(x.n) + (x.k === 'lift' ? (dest ? ' (Talstation)' : ' (Bergstation)') : x.k === 'piste' ? ' (oben)' : '');
const sel = (id, v, o) => `<select id="${id}">${o.map(([a, t]) => `<option value="${a}" ${a == v ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
function closedFn(o) { return (t, f) => t === 'lift' ? (o.sw && !D.lifts[f].lr) || (o.avoid && stL(D.lifts[f]) === 'closed') : o.avoid && stP(D.pistes[f]) === 'closed'; }
function calc() {
  route = null; gR.clearLayers();
  if (!from || !to) return;
  const a = endpoint(from, false), b = endpoint(to, true); if (!a) { route = { err: 'gps' }; return; }
  route = Route.find(G, a, b, { max: +opt.max, closed: closedFn(opt) });
  if (!route.err) paintRoute(true);
}
const stepName = s => s.t === 'walk' ? 'Zu Fuß' : s.t === 'lift' ? D.lifts[s.f].n || LN[D.lifts[s.f].t] : (p => p.n ? p.n : p.r ? `Piste ${p.r}` : 'Verbindungspiste')(D.pistes[s.f]);
const stepIcon = s => s.t === 'walk' ? `<span class="ic place">${ICON.walk}</span>` : s.t === 'lift' ? `<span class="ic ${cls(D.lifts[s.f])}">${ICON[D.lifts[s.f].k]}</span>` : `<span class="ic ${s.d}">${esc((D.pistes[s.f].r || '').length < 5 ? D.pistes[s.f].r : '')}</span>`;
const stepSub = s => s.t === 'walk' ? `${km(s.m)}, ${min(s.s)}` : s.t === 'lift' ? `${s.down ? 'Talfahrt mit der ' : ''}${LN[D.lifts[s.f].t]}, etwa ${min(s.s)} mit Einstieg${fresh() && stL(D.lifts[s.f]) === 'open' ? ', offen' : stL(D.lifts[s.f]) === 'closed' ? ', geschlossen' : ', Status unbekannt'}` : `${DN[s.d]}, ${km(s.m)}`;
function paintRoute(fit) {
  gR.clearLayers(); const all = [];
  route.steps.forEach(s => { const p = s.pts.map(q => [q[0], q[1]]); all.push(...p); L.polyline(p, { pane: 'route', color: '#12304f', weight: 11, opacity: .95, interactive: false }).addTo(gR); });
  route.steps.forEach(s => L.polyline(s.pts.map(q => [q[0], q[1]]), { pane: 'route', color: '#ffd21f', weight: 6, dashArray: s.t === 'lift' ? '2 9' : null, interactive: false }).addTo(gR));
  if (all.length) { [all[0], all.at(-1)].forEach(c => L.marker(c, { icon: L.divIcon({ html: '<div class="mk"><div class="end"></div></div>', iconSize: [0, 0] }), interactive: false, zIndexOffset: 900 }).addTo(gR));
    if (fit) follow = false; if (fit) fit_(L.latLngBounds(all), { paddingTopLeft: [innerWidth >= 760 ? 430 : 30, 115], paddingBottomRight: [70, innerWidth < 760 ? innerHeight * .64 : 40], maxZoom: 16 }); }
}
function planSheet() {
  let r = '';
  if (route && route.err) r = `<p class="warn">${{ gps: 'Dein Standort ist noch nicht bekannt. Schalte ihn ein oder wähle einen Start auf der Karte.', start: 'Der Start liegt zu weit von Pisten und Liften entfernt. Wähle einen Start im Skigebiet.', ziel: 'Das Ziel liegt zu weit von Pisten und Liften entfernt.', weg: 'Mit diesen Einstellungen gibt es keinen durchgehenden Weg. Erlaube schwierigere Pisten oder geschlossene Lifte, um einen zu sehen.' }[route.err]}</p>`;
  else if (route) {
    const n = route.steps.filter(s => s.t === 'lift'), un = n.filter(s => !fresh() || stL(D.lifts[s.f]) !== 'open').length, pm = route.steps.filter(s => s.t === 'piste').reduce((a, s) => a + s.m, 0);
    r = `<div class="sum">${min(route.s)}<small>${n.length} ${n.length === 1 ? 'Lift' : 'Lifte'}, ${km(pm)} Piste. Geschätzte Zeit ohne Pausen und lange Schlangen.</small></div>
    ${un ? `<p class="warn">${un === n.length ? 'Für die Lifte dieser Route fehlt ein bestätigter Status von heute.' : `Bei ${un} ${un === 1 ? 'Lift' : 'Liften'} dieser Route ist nicht bestätigt, dass er heute offen ist.`}</p>` : ''}
    <div class="acts"><button class="btn go" data-a="go">Navigation starten</button></div>
    <div class="steps">${route.steps.map((s, i) => `<button class="row" data-s="${i}">${stepIcon(s)}<span class="tx"><b>${esc(stepName(s))}</b><small>${stepSub(s)}</small></span></button>`).join('')}</div>`;
  }
  sheet(`${head('', 'Route planen')}
  <div class="fields"><button class="fld ${pick === 'from' ? 'act' : ''}" data-a="pf"><span>Start</span><b>${label(from)}</b></button><button class="fld ${pick === 'to' ? 'act' : ''}" data-a="pt"><span>Ziel</span><b>${label(to, 1)}</b></button></div>
  ${pick ? `<p class="mut">Tippe auf die Karte oder nutze oben die Suche.</p><div class="acts">${pick === 'from' ? '<button class="btn pri" data-a="here">Mein Standort</button>' : ''}<button class="btn" data-a="pc">Abbrechen</button></div>` : `
  <div class="acts"><button class="btn" data-a="swap">Tauschen</button></div>
  ${r}
  <label class="opt"><span>Pisten höchstens</span>${sel('oMax', opt.max, [[1, 'Blau'], [2, 'Rot'], [3, 'Schwarz'], [4, 'Auch Skirouten']])}</label>
  <label class="opt"><span>Geschlossene Lifte und Pisten meiden</span><input type="checkbox" id="oAv" ${opt.avoid ? 'checked' : ''}></label>
  <label class="opt"><span>Nur Lifte aus der SkiWelt-Liste</span><input type="checkbox" id="oSw" ${opt.sw ? 'checked' : ''}></label>`}`, 'plan');
}
function setPoint(x) { if (pick === 'from') from = x; else to = x; pick = null; if (!from) pick = 'from'; else if (!to) pick = 'to'; calc(); planSheet(); }
function plan() { if (!from && me) from = HERE; pick = !from ? 'from' : !to ? 'to' : null; calc(); planSheet(); }
function endRoute() { route = null; from = to = null; gR.clearLayers(); }

/* ---------- Navigation ---------- */
const segDist = (p, a, b) => { const c = Math.cos(p[0] * Math.PI / 180), X = q => [(q[1] - p[1]) * c * 111195, (q[0] - p[0]) * 111195], [ax, ay] = X(a), [bx, by] = X(b), dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))); return [Math.hypot(ax + t * dx, ay + t * dy), t]; };
function progress(p) {
  // Nächster Punkt auf der Route; nur ab dem aktuellen Schritt suchen, damit Kreuzungen nicht zurückspringen
  let best = [1e9];
  route.steps.forEach((s, i) => { if (i < nav.i || i > nav.i + 2) return; let rest = 0; const seg = []; for (let k = 1; k < s.pts.length; k++) seg.push(Route.dist(s.pts[k - 1], s.pts[k])); for (let k = seg.length; k > 0; k--) { const [d, t] = segDist(p, s.pts[k - 1], s.pts[k]); const pen = d + (i - nav.i) * 15; if (pen < best[0]) best = [pen, i, rest + seg[k - 1] * (1 - t), d]; rest += seg[k - 1]; } });
  return best;
}
async function go() {
  if (!me) { gps(true); if (from !== HERE) toast('Ohne Standort läuft die Ansage von Hand: tippe auf „Weiter“.', 6000); }
  nav = { i: 0, off: 0, last: 0 }; follow = !!me; navSheet(); if (me) map.setView(me.ll, Math.max(15.5, map.getZoom())); focusStep();
  try { wake = await navigator.wakeLock?.request('screen'); } catch {}
}
function focusStep() { const s = route.steps[nav.i]; if (!me && s) fit_(L.latLngBounds(s.pts.map(q => [q[0], q[1]])), { paddingTopLeft: [innerWidth >= 760 ? 430 : 40, 120], paddingBottomRight: [80, innerWidth < 760 ? 260 : 40], maxZoom: 16 }); }
function navSheet(rest) {
  const s = route.steps[nav.i], n = route.steps[nav.i + 1]; if (!s) return;
  const left = route.steps.slice(nav.i).reduce((a, x) => a + x.s, 0) - (rest != null ? s.s * (1 - Math.min(1, rest / (s.m || 1))) : 0);
  sheet(`<div class="now">${stepIcon(s)}<div style="flex:1"><b>${esc(stepName(s))}</b><span>${rest != null ? `noch ${km(rest)}` : stepSub(s)}</span></div><button class="x" data-a="stop" aria-label="Navigation beenden">×</button></div>
  <p class="mut">${n ? `Danach: ${esc(stepName(n))}${n.t === 'piste' ? `, ${DN[n.d]}` : ''}` : `Danach: Ziel ${esc(to.n)}`}. Noch etwa ${min(left)}.</p>
  <div class="acts"><button class="btn" data-a="prev">Zurück</button><button class="btn" data-a="next">Weiter</button></div>`, 'nav');
}
function navTick() {
  const [, i, rest, d] = progress(me.ll);
  if (i == null) return;
  if (d > 70 + Math.min(60, me.acc)) { if (++nav.off >= 4 && Date.now() - nav.last > 20000) { nav.last = Date.now(); nav.off = 0; const old = [from, route]; from = HERE; calc(); if (!route || route.err) { [from, route] = old; paintRoute(false); toast('Du bist neben der Route. Von hier finde ich keinen neuen Weg.'); } else { nav.i = 0; paintRoute(false); toast('Route neu berechnet.'); navSheet(); } } return; }
  nav.off = 0; nav.i = i;
  if (i === route.steps.length - 1 && rest < 35) { stopNav(); toast(`Ziel erreicht: ${to.n}`, 7000); endRoute(); closeSheet(); return; }
  navSheet(rest);
}
function stopNav() { nav = null; try { wake?.release(); } catch {} wake = null; }

/* ---------- Standort ---------- */
function gps(quiet) {
  if (watch != null) { if (me) { follow = true; map.setView(me.ll.slice(0, 2), Math.max(15, map.getZoom())); } return; }
  if (!navigator.geolocation) { toast('Dieser Browser gibt keinen Standort frei.'); return; }
  watch = navigator.geolocation.watchPosition(p => {
    const first = !me; me = { ll: [p.coords.latitude, p.coords.longitude], acc: p.coords.accuracy, t: p.timestamp };
    $('bGps').setAttribute('aria-pressed', 'true');
    const [S, W, N, E] = D.bounds, inside = me.ll[0] > S && me.ll[0] < N && me.ll[1] > W && me.ll[1] < E;
    if (!meM) { meC = L.circle(me.ll, { radius: me.acc, pane: 'route', color: '#0a84ff', weight: 1, fillOpacity: .12, interactive: false }).addTo(map); meM = L.marker(me.ll, { icon: L.divIcon({ html: '<div class="mk"><div class="me"></div></div>', iconSize: [0, 0] }), interactive: false, zIndexOffset: 1000 }).addTo(map); }
    meM.setLatLng(me.ll); meC.setLatLng(me.ll).setRadius(me.acc);
    if (first) { if (!inside) toast('Dein Standort liegt außerhalb dieser Karte.'); else { follow = true; map.setView(me.ll, Math.max(15, map.getZoom())); } if (from === HERE && !nav) { calc(); planSheet(); } }
    else if (follow && inside) map.panTo(me.ll, { animate: false });
    if (nav) navTick();
  }, e => {
    if (e.code === 1) { navigator.geolocation.clearWatch(watch); watch = null; $('bGps').setAttribute('aria-pressed', 'false'); }
    if (e.code !== 1 && me && Date.now() - me.t < 20000) return;
    toast(e.code === 1 ? (self !== top ? 'In dieser Vorschau ist der Standort gesperrt. Auf der eigenen Webadresse der Karte funktioniert er.' : 'Der Standort ist nicht freigegeben. Erlaube ihn in den Einstellungen deines Browsers.') : 'Noch kein GPS-Empfang. Ich versuche es weiter.', 7000);
  }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
}

/* ---------- Ansicht und Info ---------- */
function layers() {
  const o = [['easy', 'Blaue Pisten'], ['intermediate', 'Rote Pisten'], ['advanced', 'Schwarze Pisten'], ['route', 'Skirouten'], ['hut', 'Hütten und Gastronomie'], ['other', 'Lifte anderer Skigebiete'], ['openOnly', 'Geschlossenes ausblenden']];
  sheet(`${head('', 'Ansicht')}${o.map(([k, t]) => `<label class="opt"><span>${t}</span><input type="checkbox" id="f-${k}" data-f="${k}" ${filt[k] ? 'checked' : ''}></label>`).join('')}`);
}
function info() {
  const n = D.lifts.filter(l => l.lr).length;
  sheet(`${head('', 'Über diese Karte')}
  <p>Private, inoffizielle Karte. Sie gehört nicht zur SkiWelt Wilder Kaiser – Brixental. Vor Ort gelten immer die Schilder, Sperren und Auskünfte der Bergbahnen.</p>
  <p><b>Liftstatus:</b> ${status ? `Stand ${stamp()}` : 'zurzeit nicht verfügbar'}, von <a href="https://liftradar.eu">LiftRadar (liftradar.eu)</a>, CC BY 4.0, nach Angaben von skimap.skiwelt.at. LiftRadar aktualisiert etwa um 8:20, 9:40 und 13:40 Uhr. Kurzfristige Sperren können fehlen.</p>
  <p><b>Karte:</b> Daten © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende (ODbL), Stand ${new Date(D.osm).toLocaleDateString('de-DE')}. Neuere Änderungen fehlen. ${n} Lifte haben einen Status.</p>
  <p><b>Gelände:</b> <a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a>, Höhendaten Österreich: offene Daten Österreichs, Digitales Geländemodell (DGM).</p>
  <p><b>Routen:</b> Zeiten und Tempo sind geschätzt. Verbindungen zwischen Pisten und Liften berechnet die Karte aus der Nähe, sie können im Einzelfall falsch sein.</p>
  <p><b>Ohne Empfang:</b> ${offline ? 'Die Karte ist auf diesem Gerät gespeichert.' : 'Auf diesem Gerät noch nicht gespeichert.'} Am iPhone: in Safari auf „Teilen“ und „Zum Home-Bildschirm“ tippen, dann einmal mit Empfang vom Home-Bildschirm öffnen.</p>
  <div class="acts"><button class="btn" data-a="pull">Status neu abrufen</button></div>`);
}

/* ---------- Bedienung ---------- */
$('q').addEventListener('input', showRes);
$('q').addEventListener('keydown', e => { if (e.key === 'Enter' && found[0]) choose(found[0]); if (e.key === 'Escape') { $('q').value = ''; showRes(); } });
$('qx').onclick = () => { $('q').value = ''; showRes(); $('q').focus(); };
$('res').onclick = e => { const b = e.target.closest('[data-i]'); if (b) choose(found[b.dataset.i]); };
$('stat').onclick = () => { if (!nav) info(); };
$('bLay').onclick = () => { if (!nav) layers(); };
$('bGps').onclick = () => gps();
$('bNav').onclick = () => { if (!nav) plan(); };
document.addEventListener('click', e => { if (e.target.id === 'info') { e.preventDefault(); if (!nav) info(); } });
$('sheet').addEventListener('click', e => {
  const s = e.target.closest('[data-s]'); if (s) { const p = route.steps[s.dataset.s].pts; fit_(L.latLngBounds(p.map(q => [q[0], q[1]])), { paddingTopLeft: [innerWidth >= 760 ? 430 : 40, 120], paddingBottomRight: [80, innerWidth < 760 ? innerHeight * .64 : 40], maxZoom: 16.5 }); return; }
  const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
  ({
    close() { closeSheet(); endRoute(); }, to() { to = cur; from = from || (me ? HERE : null); plan(); }, from() { from = cur; plan(); },
    pf() { pick = 'from'; planSheet(); }, pt() { pick = 'to'; planSheet(); }, pc() { pick = null; planSheet(); },
    here() { from = HERE; pick = to ? null : 'to'; gps(); calc(); planSheet(); }, swap() { [from, to] = [to, from]; if (to === HERE) to = me ? { k: 'pt', n: 'Startpunkt', c: me.ll.slice(0, 2) } : null; plan(); },
    go, stop() { stopNav(); planSheet(); paintRoute(true); }, prev() { nav.i = Math.max(0, nav.i - 1); navSheet(); focusStep(); }, next() { if (nav.i < route.steps.length - 1) { nav.i++; navSheet(); focusStep(); } else { stopNav(); endRoute(); closeSheet(); toast('Ziel erreicht.'); } },
    pull() { pullLive(true); }
  })[a]();
});
$('sheet').addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.f) { filt[t.dataset.f] = t.checked ? 1 : 0; store.set('filt', filt); draw(); return; }
  if (t.id === 'oMax') opt.max = +t.value; if (t.id === 'oAv') opt.avoid = +t.checked; if (t.id === 'oSw') opt.sw = +t.checked;
  store.set('opt', opt); calc(); planSheet();
});
document.addEventListener('visibilitychange', async () => { if (document.visibilityState !== 'visible') return; paintStat(); pullLive(); if (nav) try { wake = await navigator.wakeLock?.request('screen'); } catch {} });
addEventListener('online', () => pullLive());

(async () => {
  try {
    const r = await fetch('data/map.json'); if (!r.ok) throw new Error(r.status);
    const rd = r.body.getReader(), ch = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; $('loadt').textContent = `${(n / 1e6).toFixed(1).replace('.', ',')} MB geladen`; }
    D = JSON.parse(await new Blob(ch).text());
  } catch { $('load').innerHTML = '<b>Die Karte konnte nicht geladen werden.</b><span>Prüfe den Empfang und lade die Seite neu.</span>'; return; }
  G = Route.build(D); index(); await loadStatus(); initMap(); draw(); paintStat(); $('load').remove(); pullLive();
  setInterval(() => { paintStat(); pullLive(); }, 10 * 60e3);
  if ('serviceWorker' in navigator) try { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; const first = !store.get('off'); offline = true; store.set('off', 1); if (first) toast('Karte gespeichert. Sie funktioniert jetzt auch ohne Empfang.'); } catch {}
})();
}
