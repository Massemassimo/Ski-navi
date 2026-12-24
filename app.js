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
let HOURS = null;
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
// Betriebszeiten: Momentaufnahme aus data/hours.json, in Minuten nach Mitternacht (Ortszeit Tirol)
const mins = t => { const [h, m] = t.split(':'); return h * 60 + +m; };
const nowMin = () => mins(new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Vienna' }));
const hoursOf = l => HOURS?.lifts[l.lr] || null;
const hoursDay = () => { const [, m, d] = HOURS.date.split('-'); return `${+d}.${+m}.`; };
function paintStat() {
  const e = $('stat');
  if (!status) { e.className = 'old'; e.innerHTML = '<i></i>Liftstatus unbekannt'; return; }
  const a = D.lifts.filter(l => l.lr), n = Object.values(status.l), o = n.filter(x => x === 'open').length;
  e.className = fresh() ? '' : 'old';
  e.innerHTML = fresh() ? `<i></i>${o} von ${n.length} Liften offen, Stand ${stamp()}` : `<i></i>Letzter Liftstatus: ${stamp()}`;
}
async function loadStatus() {
  try { HOURS = await (await fetch('data/hours.json')).json(); } catch {}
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
let gA, gP, gL, gR, gS, rR, gMark, rA, rT, meM, meC, meHead;
const ll = i => [D.nodes[i][0], D.nodes[i][1]];
const cls = l => fresh() ? stL(l) : 'unknown';
function initMap() {
  const [S, W, N, E] = D.bounds, b = L.latLngBounds([S, W], [N, E]);
  map = L.map('map', { zoomControl: false, minZoom: 11, maxZoom: 18, maxBounds: b.pad(.6), maxBoundsViscosity: .8, attributionControl: false, zoomSnap: .25, wheelPxPerZoomLevel: 90 });
  L.control.attribution({ prefix: false, position: 'bottomleft' }).addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende · Status: <a href="https://liftradar.eu">LiftRadar</a> · <a href="#" id="info">Info</a>').addTo(map);
  ['relief', 'area', 'line', 'route'].forEach((n, i) => { map.createPane(n).style.zIndex = 210 + i * 20; });
  rA = L.canvas({ pane: 'area', padding: .3 }); rT = L.canvas({ pane: 'line', padding: .3, tolerance: 12 });
  rR = L.canvas({ pane: 'route', padding: .3 });
  L.imageOverlay('data/relief.webp', b, { pane: 'relief' }).addTo(map);
  D.roads.forEach(r => L.polyline(r, { renderer: rA, pane: 'area', color: '#b9a98a', weight: 2, opacity: .8, interactive: false }).addTo(map));
  D.rail.forEach(r => L.polyline(r, { renderer: rA, pane: 'area', color: '#59636e', weight: 1.5, dashArray: '6 4', interactive: false }).addTo(map));
  gA = L.layerGroup().addTo(map); gP = L.layerGroup().addTo(map); gL = L.layerGroup().addTo(map); gS = L.layerGroup().addTo(map); gR = L.layerGroup().addTo(map); gMark = L.layerGroup().addTo(map);
  const v = store.get('view');
  if (v) map.setView(v.c, v.z); else map.fitBounds([[47.428, 12.155], [47.528, 12.325]]);
  map.on('moveend', () => { store.set('view', { c: map.getCenter(), z: map.getZoom() }); marks(); });
  map.on('dragstart', () => { follow = false; });
  map.on('click', e => { if (pick) setPoint({ k: 'pt', n: 'Punkt auf der Karte', c: [e.latlng.lat, e.latlng.lng] }); else if (!nav && !route) closeSheet(); });
  map.on('contextmenu', e => pointSheet(e.latlng));
}
// Während eines laufenden Zooms ignoriert Leaflet neue Ausschnitte, deshalb warten
const fit_ = (b, o) => { const f = () => map.fitBounds(b, { ...o, animate: false }); map._animatingZoom ? map.once('zoomend', () => setTimeout(f)) : f(); };
// Linie mit Richtungspfeilen. every: Abstand in Pixeln, at: feste Stellen als Anteil der Länge
const Arrow = L.Polyline.extend({
  _updatePath() {
    L.Polyline.prototype._updatePath.call(this);
    const R = this._renderer, c = R._ctx, o = this.options; if (!R._drawing || !o.arrow || !this._parts.length) return;
    const B = R._bounds.pad(.02);
    for (const pts of this._rings) {
      const at = [0]; for (let k = 1; k < pts.length; k++) at[k] = at[k - 1] + pts[k].distanceTo(pts[k - 1]);
      const T = at.at(-1), S = o.arrow, pos = []; if (T < 26) continue;
      if (S.at && T > 450) { const n = Math.round(T / 180); for (let i = 0; i < n; i++) if (n % 2 === 0 || i !== n >> 1) pos.push((i + .5) * T / n); } else if (S.at && T > 110) pos.push(...S.at.map(f => f * T)); else if (S.at || T < S.every) pos.push(T * (S.at ? .8 : .5)); else { const n = Math.floor(T / S.every); for (let i = 0; i < n; i++) pos.push((i + .5) * T / n); }
      let k = 1; c.save(); c.setLineDash([]); c.globalAlpha = 1; c.lineJoin = 'round';
      for (const q of pos) {
        while (k < pts.length - 1 && at[k] < q) k++;
        const pt = m => { let j = k; while (j > 1 && at[j - 1] > m) j--; while (j < pts.length - 1 && at[j] < m) j++; const f = Math.max(0, Math.min(1, (m - at[j - 1]) / (at[j] - at[j - 1] || 1))); return [pts[j - 1].x + (pts[j].x - pts[j - 1].x) * f, pts[j - 1].y + (pts[j].y - pts[j - 1].y) * f]; };
        const p = pt(q); if (!B.contains(L.point(p))) continue;
        const a = pt(q - 7), b = pt(q + 7), w = Math.atan2(b[1] - a[1], b[0] - a[0]), z = S.size;
        c.save(); c.translate(p[0], p[1]); c.rotate(w); c.beginPath(); c.moveTo(z, 0); c.lineTo(-z * .75, z * .85); c.lineTo(-z * .3, 0); c.lineTo(-z * .75, -z * .85); c.closePath();
        c.lineWidth = 3; c.strokeStyle = S.edge || '#fff'; c.stroke(); c.fillStyle = S.fill; c.fill(); c.restore();
      }
      c.restore();
    }
  }
});
const arrowed = (g, o) => new Arrow(g, o);
const weight = () => { const z = map.getZoom(); return z < 13 ? 1.6 : z < 14 ? 2.4 : z < 15.5 ? 3.6 : 5; };
const stage = () => { const z = map.getZoom(); return [weight(), z >= 12.5, z >= 13, z >= 14, z >= 14.5].join(); };
const vis = d => filt[d === 'novice' || d === 'unknown' ? 'easy' : d];
let wz = 0, st = '';
function draw() {
  gA.clearLayers(); gP.clearLayers(); gL.clearLayers(); wz = weight(); st = stage();
  D.areas.forEach(a => { const d = a.d === 'expert' || a.d === 'freeride' ? 'route' : a.d; if (vis(d)) L.polygon(a.g, { renderer: rA, pane: 'area', stroke: false, fillColor: COL[d] || COL.unknown, fillOpacity: .13, interactive: false }).addTo(gA); });
  D.pistes.forEach((p, i) => {
    if (!vis(p.d)) return;
    const shut = fresh() && stP(p) === 'closed'; if (filt.openOnly && shut) return;
    arrowed(p.p.map(ll), { arrow: !p.both && map.getZoom() >= 13 ? { every: 120, size: map.getZoom() < 14.5 ? 6 : 8, fill: COL[p.d] || COL.unknown } : null, renderer: rT, pane: 'line', color: COL[p.d] || COL.unknown, weight: wz, opacity: shut ? .4 : .95, dashArray: shut ? '3 7' : p.d === 'route' ? '10 6' : null })
      .on('click', e => { L.DomEvent.stop(e); hit(items.find(x => x.k === 'piste' && x.i.includes(i)) || { k: 'piste', i: [i], n: p.n || 'Piste ohne Namen', c: ll(p.p[0]) }); }).addTo(gP);
  });
  D.lifts.forEach((l, i) => {
    if (!l.lr && !filt.other) return;
    const s = cls(l); if (filt.openOnly && s === 'closed') return;
    const c = l.lr ? '#14212e' : '#7b8794', g = l.p.map(ll);
    L.polyline(g, { renderer: rT, pane: 'line', color: '#fff', weight: wz + 3, opacity: .75, interactive: false }).addTo(gL);
    arrowed(g, { arrow: map.getZoom() >= 12.5 ? { at: [.22, .8], size: map.getZoom() < 14 ? 6.5 : 9, fill: s === 'closed' ? '#c4161c' : c } : null, renderer: rT, pane: 'line', color: s === 'closed' ? '#c4161c' : c, weight: Math.max(2, wz - .6), dashArray: s === 'closed' ? '6 6' : null })
      .on('click', e => { L.DomEvent.stop(e); hit(items.find(x => x.k === 'lift' && x.i[0] === i)); }).addTo(gL);
  });
  marks();
}
const mk = (c, html, z, it, extra = '') => L.marker(c, { icon: L.divIcon({ html: `<div class="mk ${extra}">${html}</div>`, iconSize: [0, 0] }), zIndexOffset: z, keyboard: false, interactive: !!it }).on('click', e => { if (it) { L.DomEvent.stop(e); hit(it); } }).addTo(gMark);
function marks() {
  if (!gMark) return;
  if (stage() !== st) { draw(); return; }
  gMark.clearLayers();
  const z = map.getZoom(), b = map.getBounds().pad(.1), size = map.getSize();
  // Bedienelemente gelten als belegt, damit nichts darunter verschwindet
  const taken = ['.search', '#stat', '#rec', '#side', '#sheet'].map(q => document.querySelector(q).getBoundingClientRect()).filter(r => r.width).map(r => [r.left, r.top, r.right, r.bottom]);
  const ui = taken.slice(), px = c => map.latLngToContainerPoint(c), hits = r => taken.some(t => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1]);
  const box = (p, w, h) => [p.x - w / 2, p.y - h / 2, p.x + w / 2, p.y + h / 2];
  const free = (p, w, h) => { const r = box(p, w, h); if (hits(r)) return false; taken.push(r); return true; };
  const inb = x => b.contains([(x.m || x.c)[0], (x.m || x.c)[1]]), names = [];
  // 1. Orte und Symbole
  for (const x of items) if (x.k === 'place' && inb(x)) {
    const big = x.v !== 'hamlet'; if ((big ? z < 11 : z < 15) || !free(px(x.c), x.n.length * 8, 20)) continue;
    mk(x.c, `<div class="pl ${big ? '' : 's'}">${esc(x.n)}</div>`, 100, x);
  }
  if (z >= 12.25) for (const x of items) if (x.k === 'lift') {
    const l = D.lifts[x.i[0]]; if (!l.lr && (!filt.other || z < 13)) continue;
    const s = cls(l); if (filt.openOnly && s === 'closed') continue;
    if (z < 13.5 && (l.k === 'drag' || l.k === 'carpet')) continue;
    // Schild auf dem sichtbaren Teil des Lifts, möglichst mittig
    const far = z < 13.25, num = l.r && l.r !== '0' ? l.r : '', w = (far ? 6 : 26) + (num ? num.length * 7.8 + 7 : far ? 14 : 0), h = far ? 18 : 26;
    const pts = l.p.map(n => px(ll(n))), run = [];
    for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], c = pts[k], n = Math.max(1, Math.round(a.distanceTo(c) / 9)); for (let t = 0; t < n; t++) { const q = { x: a.x + (c.x - a.x) * t / n, y: a.y + (c.y - a.y) * t / n }; if (q.x > w / 2 && q.y > 15 && q.x < size.x - w / 2 && q.y < size.y - 15 && !ui.some(r => q.x > r[0] && q.x < r[2] && q.y > r[1] && q.y < r[3])) run.push(q); } }
    if (!run.length || (run.length < 4 && pts[0].distanceTo(pts.at(-1)) > 40)) continue;
    const mid = run.length >> 1, spot = run.map((q, i) => [Math.abs(i - mid), q]).sort((a, b) => a[0] - b[0]).find(([, q]) => free(q, w + 2, h + 2)); if (!spot) continue;
    const p = spot[1], c = map.containerPointToLatLng([p.x, p.y]);
    mk(c, `<div class="badge ${s} ${far ? 'mini' : ''}">${far && num ? '' : ICON[l.k]}${num ? `<b>${esc(num)}</b>` : ''}</div>`, 500, x, l.lr ? '' : 'other'); if (!far) names.push([x, c, p.x, p.y + 21]);
  }
  if (z >= 13.5 && filt.hut) for (const x of items) if ((x.k === 'hut' || (x.k === 'food' && z >= 15)) && inb(x)) {
    const p = px(x.c); if (!free(p, 22, 22)) continue;
    mk(x.c, `<div class="hu ${x.k}">${ICON[x.k]}</div>`, 400, x); if (z >= 14) names.push([x, x.c, p.x, p.y + 19]);
  }
  // 2. Pistennummern haben Vorrang vor Namen von Liften und Hütten
  pisteLabels(z, size, taken, hits, box, ui);
  // 3. Namen, wo noch Platz ist
  for (const [x, c, u, v] of names) if (free({ x: u, y: v }, x.n.length * 7, 14)) mk(c, `<span class="lbl" style="top:${x.k === 'lift' ? 14 : 12}px">${esc(x.n)}</span>`, 200, null);
  if (z >= 12.5) for (const x of items) if (x.k === 'peak' && inb(x) && (z >= 14 || x.c[2] > 1700) && free(px(x.c), x.n.length * 7, 30)) mk(x.c, `<div class="pk">▲ ${esc(x.n)}<br>${x.c[2]} m</div>`, 50, x);
}
// Eine Piste bekommt ihre Nummer, sobald mindestens MINPX ihrer Linie frei sichtbar sind (etwa so lang wie das Schild selbst).
// Das Schild sitzt möglichst mittig auf dem sichtbaren Stück; lange Stücke bekommen alle EVERY Pixel eins.
const MINPX = 40, EVERY = 300;
function pisteLabels(z, size, taken, hits, box, ui) {
  if (z < 12.5) return;
  const by = new Map(); let miss = 0, put = 0;
  for (const x of items) if (x.k === 'piste' && (x.r || z >= 14)) for (const i of x.i) {
    const p = D.pistes[i]; if (!vis(p.d)) continue; const shut = fresh() && stP(p) === 'closed'; if (shut && filt.openOnly) continue;
    const pts = p.p.map(n => map.latLngToContainerPoint(ll(n))); let run = null;
    const key = `${x.r || x.n}|${p.d}|${shut}`; if (!by.has(key)) by.set(key, { x, p, shut, runs: [] });
    for (let k = 1; k < pts.length; k++) { // Linie alle 7 px abtasten, verdeckte Punkte auslassen
      const a = pts[k - 1], c = pts[k], L = Math.hypot(c.x - a.x, c.y - a.y), n = Math.max(1, Math.round(L / 7));
      if (Math.max(a.x, c.x) < 0 || Math.min(a.x, c.x) > size.x || Math.max(a.y, c.y) < 0 || Math.min(a.y, c.y) > size.y) { run = null; continue; }
      for (let t = 0; t < n; t++) { const q = { x: a.x + (c.x - a.x) * t / n, y: a.y + (c.y - a.y) * t / n, s: L / n, nx: -(c.y - a.y) / (L || 1), ny: (c.x - a.x) / (L || 1) };
        if (q.x < 4 || q.y < 4 || q.x > size.x - 4 || q.y > size.y - 4 || ui.some(r => q.x > r[0] && q.x < r[2] && q.y > r[1] && q.y < r[3])) { run = null; continue; }
        if (!run) by.get(key).runs.push(run = []); run.push(q); }
    }
  }
  const all = [...by.values()].map(g => ({ ...g, len: g.runs.reduce((a, r) => a + r.reduce((s, q) => s + q.s, 0), 0) })).filter(g => g.len >= (g.x.r ? MINPX : 90)).sort((a, b) => !!b.x.r - !!a.x.r || a.len - b.len); // kurze Stücke haben weniger Ausweichplätze und kommen zuerst
  for (const g of all) {
    const t = g.x.r || (g.x.n.length > 22 ? g.x.n.slice(0, 21) + '…' : g.x.n), w = Math.max(24, t.length * 7.6 + 12), h = 22, set = [];
    const cand = g.runs.flatMap(r => r.map((q, i) => ({ q, m: Math.min(i, r.length - 1 - i) * 7 }))).sort((a, b) => b.m - a.m);
    const inside = r => r[0] > 2 && r[1] > 2 && r[2] < size.x - 2 && r[3] < size.y - 2;
    const want = 1 + Math.floor(g.len / EVERY);
    for (const side of [0, 1, -1]) for (const { q } of cand) { // erst auf der Linie, sonst knapp daneben
      if (set.length >= (side ? 1 : want)) break;
      const o = side * (Math.abs(q.nx) * w / 2 + Math.abs(q.ny) * h / 2 + 4), c = { x: q.x + q.nx * o, y: q.y + q.ny * o }, r = box(c, w + 2, h + 2);
      if (!inside(r) || hits(r) || set.some(s => Math.hypot(s.x - c.x, s.y - c.y) < EVERY * .7)) continue;
      set.push(c); taken.push(r); mk(map.containerPointToLatLng([c.x, c.y]), `<div class="pn ${g.p.d} ${g.shut ? 'shut' : ''}">${esc(t)}</div>`, 600, g.x);
    }
    set.length ? put++ : g.x.r && miss++;
  }
  map.getContainer().dataset.labels = `${put}/${miss}`;
}

/* ---------- Suche ---------- */
function index() {
  const len = p => { let m = 0; for (let k = 1; k < p.length; k++) m += Route.dist(D.nodes[p[k - 1]], D.nodes[p[k]]); return m; };
  D.lifts.forEach((l, i) => items.push({ k: 'lift', i: [i], n: l.n || LN[l.t], r: l.r, c: ll(l.p[0]), m: l.p.length > 2 ? ll(l.p[l.p.length >> 1]) : [0, 1].map(a => (D.nodes[l.p[0]][a] + D.nodes[l.p[1]][a]) / 2), len: len(l.p) }));
  const g = new Map();
  D.pistes.forEach((p, i) => { p.len = len(p.p); if (!p.n && !p.r) return; const k = p.r ? `${p.r}|${p.d}` : `${norm(p.n)}|${p.d}`; if (!g.has(k)) g.set(k, { k: 'piste', i: [], n: '', r: p.r, d: p.d }); const x = g.get(k); x.i.push(i); if (p.n && !x.n) x.n = p.n; });
  for (const x of g.values()) { x.n = x.n || `Piste ${x.r}`; const top = x.i.reduce((a, i) => D.nodes[D.pistes[i].p[0]][2] > D.nodes[D.pistes[a].p[0]][2] ? i : a, x.i[0]); x.top = D.pistes[top].p[0]; x.c = ll(x.top); x.len = x.i.reduce((a, i) => a + D.pistes[i].len, 0); x.lr = x.i.some(i => D.pistes[i].lr.length); items.push(x); }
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
  }).filter(Boolean).sort((a, b) => b[0] - a[0] || a[1].n.localeCompare(b[1].n, 'de') || (b[1].len || 0) - (a[1].len || 0)).slice(0, 40).map(a => a[1]);
}
const isLift = x => x.k === 'lift' && D.lifts[x.i[0]];
function icon(x) {
  if (x.k === 'lift') return `<span class="ic ${cls(isLift(x))}">${ICON[isLift(x).k]}</span>`;
  if (x.k === 'piste') return `<span class="ic ${x.d}">${esc(x.r && x.r.length < 5 ? x.r : '')}</span>`;
  return `<span class="ic ${x.k}">${ICON[x.k] || ''}</span>`;
}
function sub(x) {
  if (x.k === 'lift') { const l = isLift(x); return `${x.r && x.r !== '0' ? `Nr. ${x.r}, ` : ''}${LN[l.t]}${l.lr ? ', ' + (fresh() ? SN[stL(l)] : 'Status von heute fehlt').toLowerCase() : ', nicht in der SkiWelt-Liste'}`; }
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
const sheet = (h, c = '') => { const s = $('sheet'); s.className = c; document.body.classList.toggle('plan', c === 'plan'); s.innerHTML = h; s.hidden = false; s.scrollTop = 0; document.body.classList.add('up'); document.documentElement.style.setProperty('--sh', Math.min(s.offsetHeight, innerHeight * .62) + 'px'); if (Math.abs(s.offsetHeight - (sheet.h || 0)) > 40) { sheet.h = s.offsetHeight; setTimeout(marks); } };
const closeSheet = () => { gS?.clearLayers(); sheet.h = 0; setTimeout(marks); $('sheet').hidden = true; document.body.classList.remove('up', 'plan'); pick = null; };
const head = (x, t) => `<div class="hd">${x}<h2>${t}</h2><button class="x" data-a="close" aria-label="Schließen">×</button></div>`;
const fact = (a, b, c = '') => b ? `<div><dt>${a}</dt><dd class="${c}">${b}</dd></div>` : '';
let cur = null;
function fly(c, z = 15.5) { const up = innerWidth < 760 ? innerHeight * .16 : 0, zz = Math.max(map.getZoom(), z), p = map.project(c, zz).add([0, up]); map.setView(map.unproject(p, zz), zz, { animate: !matchMedia('(prefers-reduced-motion:reduce)').matches }); }
// Ausgewählte Strecke hervorheben und beide Enden beschriften
function selectOn(x) {
  gS.clearLayers(); if (x.k !== 'lift' && x.k !== 'piste') return;
  const w = x.k === 'lift' ? [D.lifts[x.i[0]].p] : x.i.map(i => D.pistes[i].p), ends = w.flatMap(p => [p[0], p.at(-1)]);
  const hi = ends.reduce((a, b) => D.nodes[b][2] > D.nodes[a][2] ? b : a), lo = ends.reduce((a, b) => D.nodes[b][2] < D.nodes[a][2] ? b : a);
  w.forEach(p => L.polyline(p.map(ll), { renderer: rA, pane: 'area', color: '#ffd21f', weight: wz + 12, opacity: .95, interactive: false }).addTo(gS));
  if (hi === lo || D.nodes[hi][2] - D.nodes[lo][2] < 2) return;
  const dy = D.nodes[hi][0] >= D.nodes[lo][0] ? 1 : -1; // Schild vom Streckenverlauf weg setzen
  [[hi, 'Oben', dy], [lo, 'Unten', -dy]].forEach(([n, t, d]) => L.marker(ll(n), { icon: L.divIcon({ html: `<div class="mk" style="top:${-22 * d}px"><div class="tag">${t}, ${Math.round(D.nodes[n][2])} m</div></div>`, iconSize: [0, 0] }), interactive: false, zIndexOffset: 1500 }).addTo(gS));
}
// Pisten, die an der Bergstation beginnen oder vorbeiführen
function from_(l) {
  const T = D.nodes[l.p.at(-1)], out = [];
  for (const y of items) if (y.k === 'piste') { let b = 1e9; for (const i of y.i) { const p = D.pistes[i].p; for (let k = 0; k < p.length - 4; k++) { const n = D.nodes[p[k]]; if (Math.abs(n[0] - T[0]) > .002 || n[2] > T[2] + 12) continue; const m = Route.dist(n, T); if (m < b && (k < 4 || m < 60)) b = m; } } if (b < 140) out.push([b, y]); }
  return out.sort((a, b) => a[0] - b[0]).slice(0, 10).map(a => a[1]);
}
function hit(x, move) {
  if (!x) return; if (pick) { setPoint(x); return; } if (nav) return;
  cur = x; selectOn(x);
  const track = x.k === 'lift' || x.k === 'piste'; if (move && !track) fly(x.c, x.k === 'place' ? 14 : 15.5);
  let b = '';
  if (x.k === 'lift') {
    const l = isLift(x), a = D.nodes[l.p[0]][2], z = D.nodes[l.p.at(-1)][2], s = stL(l), h = hoursOf(l), t = nowMin(), own = mine.l[l.id];
    const zeit = h ? `${h[0]} bis ${h[1]} Uhr` : '';
    b = `<dl class="facts">${fact('Status', l.lr ? fresh() ? SN[s] : 'Heute unbekannt' : 'Unbekannt', fresh() ? 'st-' + s : '')}${l.lr ? fact('Betriebszeit', zeit || 'Nicht bekannt') : ''}</dl>
    ${h && s !== 'closed' ? `<p class="${t >= mins(h[0]) && t < mins(h[1]) - 45 ? 'mut' : 'warn'}">${t < mins(h[0]) ? `Öffnet laut Plan um ${h[0]} Uhr.` : t >= mins(h[1]) ? 'Laut Plan hat der Lift für heute schon geschlossen.' : `Schließt laut Plan in ${min((mins(h[1]) - t) * 60)}.`}</p>` : ''}
    <div class="acts"><button class="btn go" data-a="to">Route hierher</button><button class="btn" data-a="from">Als Start</button></div>
    <dl class="facts">${fact('Lifttyp', LN[l.t])}${fact('Plätze', l.o > 1 ? (l.k === 'gondola' ? `${l.o} je Kabine` : l.t === 'mixed_lift' ? `Bis zu ${l.o}` : `${l.o} je Sessel`) : '')}${fact('Fahrzeit', l.s ? `${min(l.s)}` : '')}${fact('Länge', km(x.len))}${fact('Unten', `${Math.round(a)} m`)}${fact('Oben', `${Math.round(z)} m`)}${fact('Höhenunterschied', `${Math.round(z - a)} m`)}${fact('Kapazität', l.c ? `${l.c.toLocaleString('de-DE')} Personen/h` : '')}${l.k === 'chair' ? fact('Wetterhaube', l.bub == null ? '' : l.bub ? 'Ja' : 'Nein') : ''}${fact('Sitzheizung', l.heat == null ? '' : l.heat ? 'Ja' : 'Nein')}${fact('Fahrt', l.both ? 'Bergauf, meist auch bergab' : 'Nur bergauf')}</dl>
    ${own ? `<dl class="facts">${fact('Dein Schnitt beim Anstehen', dur(own.wait))}${fact('Deine Fahrzeit', dur(own.ride))}${fact('Fahrten', own.n)}</dl>` : ''}`;
    const top = from_(l); if (top.length) b += `<h3>Pisten ab oben</h3><div class="chips pi">${top.map(y => `<button data-j="${items.indexOf(y)}"><span class="pn ${y.d}">${esc(y.r || '')}</span>${esc(y.n)}</button>`).join('')}</div>`;
    b += `<p class="mut">${!l.lr ? 'Dieser Lift steht nicht in der Statusliste der SkiWelt. Er kann zu einem anderen Skigebiet gehören und einen anderen Skipass brauchen.' : `${fresh() ? `Status: Stand ${stamp()}, LiftRadar.` : status ? `Letzter bekannter Status: ${SN[s].toLowerCase()} (${stamp()}).` : ''}${h ? ` Betriebszeit: Stand ${hoursDay()}, laut <a href="${esc(HOURS.source)}">wilderkaiser.info</a>. Sie kann sich ändern, es gilt der Aushang.` : ''}`}</p>`;
  } else if (x.k === 'piste') {
    const s = x.i.map(i => stP(D.pistes[i])), u = s.every(v => v === s[0]) ? s[0] : 'part', z = x.i.flatMap(i => [D.nodes[D.pistes[i].p[0]][2], D.nodes[D.pistes[i].p.at(-1)][2]]);
    b = `<dl class="facts">${fact('Status', fresh() ? SN[u] === SN.part && !s.includes('closed') ? 'Teils ohne Status' : SN[u] : 'Heute unbekannt', fresh() ? 'st-' + u : '')}${fact('Schwierigkeit', DN[x.d])}${fact('Nummer', esc(x.r))}${fact('Länge auf der Karte', km(x.i.reduce((a, i) => a + D.pistes[i].len, 0)))}${fact('Oben', `${Math.round(Math.max(...z))} m`)}${fact('Unten', `${Math.round(Math.min(...z))} m`)}${x.i.every(i => D.pistes[i].both) ? fact('Verlauf', 'Fast eben') : ''}</dl>${status ? `<p class="mut">Stand ${stamp()}, Quelle LiftRadar.</p>` : ''}${myTimes(x)}`;
  } else {
    const web = x.w && /^https?:/.test(x.w) ? `<a class="btn" style="text-align:center;text-decoration:none;color:inherit;line-height:30px" href="${esc(x.w)}" target="_blank" rel="noopener">Website</a>` : '';
    b = `<dl class="facts">${fact('Art', PK[x.k])}${fact('Höhe', x.c[2] && x.c[2] + ' m')}${fact('Telefon', x.tel && `<a href="tel:${esc(x.tel.replace(/[^+\d]/g, ''))}">${esc(x.tel)}</a>`)}</dl>${x.k === 'hut' || x.k === 'food' ? '<p class="mut">Ob heute geöffnet ist, weiß die Karte nicht. Ruf im Zweifel kurz an.</p>' : ''}`;
    if (web) b += `<div class="acts">${web}</div>`;
  }
  sheet(`${head(icon(x), (x.k === 'lift' && x.r && x.r !== '0' ? `${esc(x.r)} ` : '') + esc(x.n))}${b}${x.k === 'lift' ? '' : '<div class="acts"><button class="btn go" data-a="to">Route hierher</button><button class="btn" data-a="from">Als Start</button></div>'}`, 'info');
  // Lift oder Piste ganz zeigen, damit oben und unten im Bild sind
  if (move && track) { follow = false; fit_(L.latLngBounds((x.k === 'lift' ? [D.lifts[x.i[0]].p] : x.i.map(i => D.pistes[i].p)).flat().map(ll)), { paddingTopLeft: [innerWidth >= 760 ? 430 : 40, 150], paddingBottomRight: [80, innerWidth < 760 ? $('sheet').offsetHeight + 40 : 50], maxZoom: 16 }); }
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
  route = Route.find(G, a, b, { max: +opt.max, closed: closedFn(opt), cost: ownCost() });
  if (!route.err) { route.steps = Say.tidy(D, route.steps); paintRoute(true); }
}
const said = i => Say.say(D, route.steps, i, to && to.n);
const stepIcon = (s, i) => {
  if (s.t === 'walk') return `<span class="ic place">${ICON.walk}</span>`;
  if (s.t === 'lift') { const l = D.lifts[s.f]; return `<span class="ic ${l.r ? 'lf ' : ''}${cls(l)}">${ICON[l.k]}${l.r ? `<i>${esc(l.r)}</i>` : ''}</span>`; }
  const r = D.pistes[s.f].r, g = !r && Say.target(D, route.steps, i), q = g && g.t === 'piste' && D.pistes[g.f].r;
  return `<span class="ic ${s.d}">${esc(r ? r.length < 5 ? r : '' : q && q.length < 4 ? '→' + q : '→')}</span>`;
};
function stepSub(s, i) {
  const a = said(i), o = [a.t];
  if (s.t === 'lift') { const l = D.lifts[s.f], h = hoursOf(l), q = stL(l); o.push(`${LN[l.t]}, etwa ${min(s.s)} mit Einstieg.`, fresh() && q === 'open' ? `Offen${h ? `, Betrieb bis ${h[1]} Uhr` : ''}.` : q === 'closed' ? 'Geschlossen.' : `Status unbekannt${h ? `, Betrieb laut Plan bis ${h[1]} Uhr` : ''}.`); }
  else if (s.t === 'piste') { const p = D.pistes[s.f]; o.push(`${p.r && p.n && !/^Piste/.test(p.n) ? p.n + ', ' : ''}${km(s.m)}.`); }
  else o.push(`${km(s.m)}, ${min(s.s)}.`);
  return esc(o.filter(Boolean).join(' '));
}
// Lifte, die laut Plan schon zu wären, wenn man jetzt losfährt
function late() {
  const n = nowMin(); if (n < 7 * 60 || n > 16 * 60 + 45) return []; let t = n; const out = [];
  for (const s of route.steps) { if (s.t === 'lift') { const h = hoursOf(D.lifts[s.f]); if (h && t > mins(h[1]) - 5) out.push([D.lifts[s.f], h[1]]); } t += s.s / 60; } return out;
}
function paintRoute(fit) {
  gR.clearLayers(); const all = [];
  route.steps.forEach(s => { const p = s.pts.map(q => [q[0], q[1]]); all.push(...p); L.polyline(p, { renderer: rR, pane: 'route', color: '#12304f', weight: 11, opacity: .95, interactive: false }).addTo(gR); });
  route.steps.forEach(s => arrowed(s.pts.map(q => [q[0], q[1]]), { renderer: rR, arrow: { every: 100, size: 9, fill: '#12304f', edge: '#ffd21f' }, pane: 'route', color: '#ffd21f', weight: 6, dashArray: s.t === 'lift' ? '2 9' : null, interactive: false }).addTo(gR));
  if (all.length) { [all[0], all.at(-1)].forEach(c => L.marker(c, { icon: L.divIcon({ html: '<div class="mk"><div class="end"></div></div>', iconSize: [0, 0] }), interactive: false, zIndexOffset: 900 }).addTo(gR));
    if (fit) follow = false; if (fit) fit_(L.latLngBounds(all), { paddingTopLeft: [innerWidth >= 760 ? 430 : 30, 115], paddingBottomRight: [70, innerWidth < 760 ? innerHeight * .64 : 40], maxZoom: 16 }); }
}
function planSheet() {
  gS.clearLayers(); let r = '';
  if (route && route.err) r = `<p class="warn">${{ gps: 'Dein Standort ist noch nicht bekannt. Schalte ihn ein oder wähle einen Start auf der Karte.', start: 'Der Start liegt zu weit von Pisten und Liften entfernt. Wähle einen Start im Skigebiet.', ziel: 'Das Ziel liegt zu weit von Pisten und Liften entfernt.', weg: 'Mit diesen Einstellungen gibt es keinen durchgehenden Weg. Erlaube schwierigere Pisten oder geschlossene Lifte, um einen zu sehen.' }[route.err]}</p>`;
  else if (route) {
    const n = route.steps.filter(s => s.t === 'lift'), un = n.filter(s => !fresh() || stL(D.lifts[s.f]) !== 'open').length, pm = route.steps.filter(s => s.t === 'piste').reduce((a, s) => a + s.m, 0);
    r = `<div class="sum">${min(route.s)}<small>${n.length} ${n.length === 1 ? 'Lift' : 'Lifte'}, ${km(pm)} Piste. ${ownCost() ? `Berechnet mit den Zeiten von ${esc(prof().n)}, wo es welche gibt. Ohne Pausen.` : 'Geschätzte Zeit ohne Pausen und lange Schlangen.'}</small></div>
    ${un ? `<p class="warn">${un === n.length ? 'Für die Lifte dieser Route fehlt ein bestätigter Status von heute.' : `Bei ${un} ${un === 1 ? 'Lift' : 'Liften'} dieser Route ist nicht bestätigt, dass er heute offen ist.`}</p>` : ''}
    ${late().slice(0, 2).map(([l, h]) => `<p class="warn">Lift ${esc(Say.lift(l))} schließt laut Plan um ${h} Uhr. Wenn du jetzt startest, kommst du dort sehr knapp oder zu spät an.</p>`).join('')}
    <div class="acts"><button class="btn go" data-a="go">Navigation starten</button></div>
    <div class="steps">${route.steps.map((s, i) => `<button class="row" data-s="${i}">${stepIcon(s, i)}<span class="tx"><b>${esc(said(i).h)}</b><small>${stepSub(s, i)}</small></span></button>`).join('')}</div>`;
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
  lock();
}
function focusStep() { const s = route.steps[nav.i]; if (!me && s) fit_(L.latLngBounds(s.pts.map(q => [q[0], q[1]])), { paddingTopLeft: [innerWidth >= 760 ? 430 : 40, 120], paddingBottomRight: [80, innerWidth < 760 ? 260 : 40], maxZoom: 16 }); }
function navSheet(rest) {
  const s = route.steps[nav.i], n = route.steps[nav.i + 1]; if (!s) return;
  const left = route.steps.slice(nav.i).reduce((a, x) => a + x.s, 0) - (rest != null ? s.s * (1 - Math.min(1, rest / (s.m || 1))) : 0);
  const A = said(nav.i), B = n && said(nav.i + 1), soon = rest != null && rest < 250;
  sheet(`<div class="now">${stepIcon(s, nav.i)}<div style="flex:1"><b>${esc(A.h)}</b><span>${rest != null ? `Noch ${km(rest)}` : km(s.m)}${A.t ? `. ${esc(A.t)}` : ''}</span></div><button class="x" data-a="stop" aria-label="Navigation beenden">×</button></div>
  <div class="nxt ${soon ? 'soon' : ''}">${n ? stepIcon(n, nav.i + 1) : ''}<div><b>${soon ? `In ${km(rest)}` : 'Danach'}: ${n ? esc(B.short) : `Ziel ${esc(to.n)}`}</b>${n && B.t ? `<span>${esc(B.t)}</span>` : ''}</div></div>
  <p class="mut">Noch etwa ${min(left)} bis ${esc(to.n)}.</p>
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
function stopNav() { nav = null; if (rec) return; try { wake?.release(); } catch {} wake = null; }

/* ---------- Standort ---------- */
function gps(quiet) {
  if (watch != null) { if (me) { follow = true; map.setView(me.ll.slice(0, 2), Math.max(15, map.getZoom())); } return; }
  if (!navigator.geolocation) { toast('Dieser Browser gibt keinen Standort frei.'); return; }
  watch = navigator.geolocation.watchPosition(p => {
    recFix(p); const first = !me; me = { ll: [p.coords.latitude, p.coords.longitude], acc: p.coords.accuracy, t: p.timestamp };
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
  }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
}

/* ---------- Aufzeichnung und Profile (nur auf diesem Gerät) ---------- */
let db = null, M = null, profs = [], pid = null, recs = [], mine = { p: {}, l: {} }, rec = null, pocket = false, ask = '';
const rq = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = (st, m = 'readonly') => db.transaction(st, m).objectStore(st);
async function openDb() {
  const o = indexedDB.open('skinavi', 1);
  o.onupgradeneeded = () => { const d = o.result; d.createObjectStore('prof', { keyPath: 'id' }); d.createObjectStore('rec', { keyPath: 'id' }).createIndex('p', 'p'); d.createObjectStore('pts', { keyPath: ['r', 'n'] }); };
  db = await rq(o);
  profs = await rq(tx('prof').getAll()); pid = store.get('pid'); if (!profs.some(p => p.id === pid)) pid = profs[0]?.id ?? null;
  await loadRecs();
}
async function loadRecs() { recs = pid ? (await rq(tx('rec').index('p').getAll(pid))).filter(r => !r.live).sort((a, b) => b.a - a.a) : []; mine = Track.stats(recs); }
const points = async id => (await rq(tx('pts').getAll(IDBKeyRange.bound([id, 0], [id, Infinity])))).flatMap(c => c.q);
const prof = () => profs.find(p => p.id === pid);
const TZ = { timeZone: 'Europe/Vienna' };
const clock = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', ...TZ });
const day = t => new Date(t).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', ...TZ });
const dur = ms => { const x = Math.round(ms / 1000), h = Math.floor(x / 3600), m = Math.floor(x / 60) % 60, z = v => String(v).padStart(2, '0'); return h ? `${h}:${z(m)}:${z(x % 60)} h` : `${m}:${z(x % 60)} min`; };
// Fahrzeiten für die Route: eigene Werte, wo es welche gibt, sonst die Annahmen aus route.js
function ownCost() {
  const ps = Object.values(mine.p), ls = Object.values(mine.l), by = {};
  for (const x of ps) if (x.m > 0) { const b = by[x.d] = by[x.d] || { m: 0, ms: 0 }; b.m += x.m; b.ms += x.ms; }
  const wait = ls.length ? ls.reduce((a, l) => a + l.wait * l.n, 0) / ls.reduce((a, l) => a + l.n, 0) / 1000 : null;
  if (!ps.length && !ls.length) return null;
  return e => {
    if (e.t === 'piste') { const g = M.gid[e.f], x = g && mine.p[g], b = by[D.pistes[e.f].d], v = x && x.m > 300 ? x.m / x.ms * 1000 : b && b.m > 1000 ? b.m / b.ms * 1000 : 0; return v > .5 && e.s <= e.m / (Route.SPEED[D.pistes[e.f].d] || 6) + .01 ? e.m / v : e.s; }
    if (e.t === 'lift') { const o = mine.l[D.lifts[e.f].id], L_ = D.lifts[e.f], plain = Route.rideTime(L_, e.m, L_.len || (L_.len = items.find(q => q.k === 'lift' && q.i[0] === e.f).len)); return (o ? o.wait / 1000 + Math.max(plain * .5, Math.min(plain * 2, o.ride / 1000)) : wait != null ? wait + plain : Route.BOARD + plain) + (e.down ? 600 : 0); }
    return e.s;
  };
}
async function startRec(old) {
  if (!db || !pid || rec) return;
  if (!navigator.geolocation) { toast('Dieser Browser gibt keinen Standort frei.'); return; }
  rec = old || { id: Date.now(), p: pid, a: Date.now(), n: 0, buf: [], all: [], live: null, last: 0 };
  if (!old) await rq(tx('rec', 'readwrite').put({ id: rec.id, p: pid, a: rec.a, live: true, ev: [], sum: {} }));
  navigator.storage?.persist?.().catch(() => {});
  gps(); lock(); rec.timer = setInterval(recTick, 1000); recPill();
}
async function lock() { try { if (!wake || wake.released) wake = await navigator.wakeLock.request('screen'); if (rec) rec.awake = true; } catch { if (rec) rec.awake = false; } }
function recFix(p) {
  if (!rec || p.coords.accuracy > 100) return;
  const q = [p.timestamp > 1e12 ? Math.round(p.timestamp) : Date.now(), +p.coords.latitude.toFixed(6), +p.coords.longitude.toFixed(6), Math.round(p.coords.accuracy)], l = rec.all.at(-1);
  if (l && (q[0] <= l[0] || (q[0] - l[0] < 5000 && Route.dist([q[1], q[2]], [l[1], l[2]]) < 4) || q[0] - l[0] < 900)) return;
  rec.all.push(q); rec.buf.push(q); if (rec.buf.length >= 15) flush();
}
function flush() { if (!rec || !rec.buf.length) return Promise.resolve(); const b = rec.buf; rec.buf = []; return rq(tx('pts', 'readwrite').put({ r: rec.id, n: rec.n++, q: b })).catch(() => { toast('Der Speicher dieses Geräts ist voll oder gesperrt. Die Aufzeichnung wird nicht gesichert.', 8000); }); }
function recTick() {
  if (!rec) return; const t = Date.now();
  if (t - rec.last > 45e3) { rec.last = t; rec.live = Track.analyse(M, rec.all); }
  recPill(); if (pocket) paintPocket();
}
function nowDoing() {
  const l = rec.all.at(-1); if (!l) return 'Warte auf GPS'; if (Date.now() - l[0] > 30e3) return 'Kein GPS-Signal';
  const e = rec.live?.ev.at(-1); return e ? (e.t === 'lift' && Date.now() - e.b < 60e3 ? `Zuletzt ${D.lifts[e.f].n}` : e.t === 'pause' && Date.now() - e.b < 60e3 ? 'Pause' : e.t === 'run' ? `Zuletzt ${e.n}` : 'Unterwegs') : 'Läuft';
}
function recPill() { const e = $('rec'); e.hidden = !rec; $('bRec').setAttribute('aria-pressed', String(!!rec)); if (rec) e.innerHTML = `<i></i>${dur(Date.now() - rec.a)}, ${esc(nowDoing())}`; }
async function stopRec() {
  const r = rec; if (!r) return; await flush(); clearInterval(r.timer); rec = null; pocket = false; $('pocket').hidden = true; if (!nav) { try { wake?.release(); } catch {} wake = null; }
  recPill(); await finish(r.id, r.p, r.a, r.all);
}
async function finish(id, p, a, all) {
  const x = Track.analyse(M, all);
  if (!x.ev.length) { await dropRec(id); toast('Es wurde keine Lift- oder Pistenfahrt erkannt. Die Aufzeichnung wurde nicht gespeichert.', 7000); trips(); return; }
  const o = { id, p, a, ev: x.ev, sum: x.sum }; const before = mine; await rq(tx('rec', 'readwrite').put(o)); await loadRecs(); recSheet(o, before);
}
async function dropRec(id) { await rq(tx('rec', 'readwrite').delete(id)); await rq(tx('pts', 'readwrite').delete(IDBKeyRange.bound([id, 0], [id, Infinity]))); await loadRecs(); }
async function resume() { // iOS beendet Webseiten manchmal; eine laufende Aufzeichnung geht danach weiter
  const o = (await rq(tx('rec').getAll())).filter(r => r.live);
  for (const r of o) {
    const all = await points(r.id), end = all.at(-1)?.[0] || r.a;
    if (!rec && Date.now() - end < 45 * 60e3) { pid = r.p; store.set('pid', pid); await loadRecs(); await startRec({ id: r.id, p: r.p, a: r.a, n: Date.now(), buf: [], all, live: null, last: 0 }); toast('Deine Aufzeichnung läuft weiter.'); }
    else { const x = Track.analyse(M, all); if (x.ev.length) { await rq(tx('rec', 'readwrite').put({ id: r.id, p: r.p, a: r.a, ev: x.ev, sum: x.sum })); await loadRecs(); } else await dropRec(r.id); }
  }
}
const tm = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
const sums = s => `<dl class="facts">${tm('Fahrzeit', dur(s.ride))}${tm('Pausen auf der Piste', dur(s.pause))}${tm('Anstehen', dur(s.wait))}${tm('Im Lift', dur(s.lift))}${tm('Piste', km(s.m))}${tm('Lifte', s.lifts)}</dl>`;
function trips() {
  if (!db) { sheet(`${head('', 'Meine Fahrten')}<p class="warn">Dieser Browser erlaubt hier keinen Speicher. Öffne die Karte in Safari und nicht im privaten Modus.</p>`); return; }
  const P = prof(), pt = Object.values(mine.p).sort((a, b) => b.full.length - a.full.length || a.n.localeCompare(b.n, 'de'));
  sheet(`${head('', 'Meine Fahrten')}
  ${P ? `<div class="chips">${profs.map(p => `<button data-p="${p.id}" aria-pressed="${p.id === pid}" ${rec ? 'disabled' : ''}>${esc(p.n)}</button>`).join('')}${rec ? '' : '<button data-a="pnew">Neues Profil</button>'}</div>` : '<p>Lege ein Profil an, damit die Karte deine Zeiten speichern kann. Alles bleibt auf diesem Handy.</p>'}
  ${ask === 'new' || !P ? `<form class="acts" id="pform"><input id="pname" class="inp" maxlength="24" placeholder="Name" autocomplete="off" aria-label="Name des Profils"><button class="btn pri">Anlegen</button></form>` : ''}
  ${!P ? '' : rec ? `${rec.live?.sum.ride != null ? sums(rec.live.sum) : '<p class="mut">Die erste Auswertung kommt nach etwa einer Minute.</p>'}<div class="acts"><button class="btn go" data-a="pocket">Taschenmodus</button><button class="btn pri" data-a="rstop">Beenden</button></div><p class="${rec.awake === false ? 'warn' : 'mut'}">${rec.awake === false ? 'Dein Handy hält den Bildschirm nicht wach. Stelle die automatische Sperre in den Einstellungen auf „Nie“, sonst bricht die Aufzeichnung ab.' : 'Sperre den Bildschirm nicht: Im Browser stoppt GPS dann. Der Taschenmodus macht ihn schwarz und verhindert Fehltipps.'}</p>`
    : `<div class="acts"><button class="btn go" data-a="rstart">Aufzeichnung starten</button></div>
  ${pt.length ? `<h3>Zeiten je Piste</h3><p class="mut">Fahrzeit ohne Pausen. Gewertet wird, wer mindestens 80 % des Höhenunterschieds fährt.</p><div class="steps">${pt.map(x => `<button class="row" data-g="${x.g}"><span class="ic ${x.d}">${esc((x.r || '').length < 5 ? x.r : '')}</span><span class="tx"><b>${esc(x.n)}</b><small>${x.full.length ? `${x.full.length} ${x.full.length === 1 ? 'Fahrt' : 'Fahrten'}${x.part ? `, ${x.part} Teilstück${x.part > 1 ? 'e' : ''}` : ''}` : `Nur Teilstücke (${x.part})`}</small></span>${x.full.length ? `<span class="tim"><b>${dur(x.best.ride)}</b><small>Ø ${dur(x.avg)}</small></span>` : ''}</button>`).join('')}</div>` : ''}
  ${recs.length ? `<h3>Aufzeichnungen</h3><div class="steps">${recs.map(x => `<button class="row" data-r="${x.id}"><span class="tx"><b>${day(x.a)}</b><small>${clock(x.sum.a)} bis ${clock(x.sum.b)}, ${x.sum.lifts} Lifte, ${km(x.sum.m)} Piste</small></span></button>`).join('')}</div>` : '<p class="mut">Noch keine Aufzeichnung in diesem Profil.</p>'}
  <div class="acts"><button class="btn" data-a="bout">Daten sichern</button><button class="btn" data-a="bin">Sicherung laden</button><button class="btn" data-a="pdel">${ask === 'pdel' ? `${esc(P.n)} mit ${recs.length} Aufzeichnungen löschen?` : 'Profil löschen'}</button></div>
  <p class="mut">Die Daten liegen nur auf diesem Handy. Löschst du die Karte oder die Browserdaten, sind sie weg. Die Sicherung enthält deinen Standortverlauf.</p>`}`, 'plan');
}
const evRow = e => e.t === 'lift' ? `<div class="row"><span class="ic gr">${ICON[D.lifts[e.f]?.k] || ''}</span><span class="tx"><b>${esc(D.lifts[e.f]?.n || 'Lift')}</b><small>${clock(e.a)}, angestanden ${dur(e.wait)}</small></span><span class="tim"><b>${dur(e.ride)}</b></span></div>`
  : e.t === 'pause' ? `<div class="row"><span class="ic gr">II</span><span class="tx"><b>${e.hut ? `Pause bei ${esc(e.hut)}` : 'Pause auf der Piste'}</b><small>${clock(e.a)}</small></span><span class="tim"><b>${dur(e.b - e.a)}</b></span></div>`
  : `<div class="row"><span class="ic ${e.d}">${esc((e.r || '').length < 5 ? e.r : '')}</span><span class="tx"><b>${esc(e.n)}</b><small>${clock(e.a)}, ${e.gap ? 'GPS unterbrochen, nicht gewertet' : e.full ? 'ganze Piste' : `Teilstück, ${Math.round(e.f * 100)} %`}${e.stop ? `, ${dur(e.stop)} gestanden` : ''}</small></span><span class="tim"><b>${dur(e.ride)}</b><small>${km(e.m)}</small></span></div>`;
let shown = null;
function recSheet(o, before) {
  shown = o; const best = before ? o.ev.filter(e => e.t === 'run' && e.full && mine.p[e.g]?.best.at === e.a && before.p[e.g]?.best && e.ride < before.p[e.g].best.ride) : [];
  sheet(`${head('', day(o.a))}<p class="mut">${esc(profs.find(p => p.id === o.p)?.n || '')}, ${clock(o.sum.a)} bis ${clock(o.sum.b)}</p>
  ${best.length ? `<p class="warn">Neue Bestzeit: ${best.map(e => `${esc(e.n)} in ${dur(e.ride)}`).join(', ')}</p>` : ''}${sums(o.sum)}
  ${o.sum.gaps > 60e3 ? `<p class="warn">Die Aufzeichnung war insgesamt ${dur(o.sum.gaps)} unterbrochen, zum Beispiel durch einen gesperrten Bildschirm.</p>` : ''}
  <div class="acts"><button class="btn" data-a="rmap">Auf der Karte</button><button class="btn" data-a="rback">Alle Fahrten</button><button class="btn" data-a="rdel">${ask === 'rdel' ? 'Wirklich löschen?' : 'Löschen'}</button></div>
  <div class="steps">${o.ev.map(evRow).join('')}</div>`, 'plan');
}
function pisteTimes(g) {
  const x = mine.p[g], all = recs.flatMap(r => r.ev.filter(e => e.t === 'run' && e.g === g)).sort((a, b) => b.a - a.a);
  sheet(`${head(`<span class="ic ${x.d}">${esc((x.r || '').length < 5 ? x.r : '')}</span>`, esc(x.n))}
  ${x.full.length ? `<dl class="facts">${tm('Bestzeit', dur(x.best.ride))}${tm('Durchschnitt', dur(x.avg))}${tm('Ø gestanden', dur(x.avgStop))}${tm('Ganze Fahrten', x.full.length)}</dl><p class="mut">Bestzeit vom ${day(x.best.at)}. Zeiten ohne Pausen.</p>` : '<p class="mut">Bisher nur Teilstücke. Bestzeit und Durchschnitt gibt es, sobald du die Piste ganz fährst.</p>'}
  <div class="acts"><button class="btn" data-a="rback">Alle Fahrten</button></div><div class="steps">${all.map(e => evRow(e).replace(clock(e.a), `${day(e.a)}, ${clock(e.a)}`)).join('')}</div>`, 'plan');
}
function myTimes(x) {
  if (!M || !db || !pid) return ''; const g = [...new Set(x.i.map(i => M.gid[i]))].map(k => mine.p[k]).filter(Boolean); if (!g.length) return '';
  return g.map(t => t.full.length ? `<dl class="facts">${tm('Deine Bestzeit', dur(t.best.ride))}${tm('Dein Schnitt', dur(t.avg))}${tm('Fahrten', t.full.length)}</dl>` : `<p class="mut">${esc(prof().n)}: bisher ${t.part} Teilstück${t.part > 1 ? 'e' : ''}, noch keine ganze Fahrt.</p>`).join('');
}
function paintPocket() { $('pockt').innerHTML = `<b>${dur(Date.now() - rec.a)}</b>${esc(nowDoing())}`; }
{ let h; const p = $('pocket'), up = () => { clearTimeout(h); $('punl').classList.remove('hold'); };
  p.addEventListener('pointerdown', e => { e.preventDefault(); if (e.target.id !== 'punl') return; $('punl').classList.add('hold'); h = setTimeout(() => { pocket = false; p.hidden = true; up(); trips(); }, 1500); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => p.addEventListener(t, up)); p.addEventListener('contextmenu', e => e.preventDefault()); p.addEventListener('touchmove', e => e.preventDefault(), { passive: false }); }
async function backup() {
  const out = { app: 'pistenkarte', v: 1, prof: profs, rec: [] };
  for (const r of await rq(tx('rec').getAll())) if (!r.live) out.rec.push({ ...r, q: await points(r.id) });
  const f = new File([JSON.stringify(out)], `pistenkarte-${new Date().toLocaleDateString('sv-SE')}.json`, { type: 'application/json' });
  try { if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
async function restore(file) {
  try {
    const j = JSON.parse(await file.text()); if (j.app !== 'pistenkarte' || !Array.isArray(j.prof) || !Array.isArray(j.rec)) throw 0;
    const ids = new Set(profs.map(p => p.id)), have = new Set((await rq(tx('rec').getAllKeys()))); let n = 0;
    for (const p of j.prof) if (typeof p.id === 'number' && !ids.has(p.id)) await rq(tx('prof', 'readwrite').put({ id: p.id, n: String(p.n).slice(0, 24) }));
    for (const r of j.rec) if (typeof r.id === 'number' && !have.has(r.id) && Array.isArray(r.q)) {
      const q = r.q.filter(a => Array.isArray(a) && a.length === 4 && a.every(Number.isFinite)), x = Track.analyse(M, q); if (!x.ev.length) continue; // neu auswerten statt fremden Werten zu vertrauen
      await rq(tx('pts', 'readwrite').put({ r: r.id, n: 0, q })); await rq(tx('rec', 'readwrite').put({ id: r.id, p: +r.p, a: +r.a, ev: x.ev, sum: x.sum })); n++;
    }
    profs = await rq(tx('prof').getAll()); pid = pid ?? profs[0]?.id; store.set('pid', pid); await loadRecs(); trips(); toast(`${n} ${n === 1 ? 'Aufzeichnung' : 'Aufzeichnungen'} geladen.`);
  } catch { toast('Diese Datei ist keine Sicherung der Pistenkarte.'); }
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
  ${HOURS ? `<p><b>Betriebszeiten:</b> Stand ${hoursDay()}, laut <a href="${esc(HOURS.source)}">wilderkaiser.info</a>. Sie werden nicht automatisch aktualisiert.</p>` : ''}
  <p><b>Karte:</b> Daten © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende (ODbL), Stand ${new Date(D.osm).toLocaleDateString('de-DE')}. Neuere Änderungen fehlen. ${n} Lifte haben einen Status.</p>
  <p><b>Gelände:</b> <a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a>, Höhendaten Österreich: offene Daten Österreichs, Digitales Geländemodell (DGM).</p>
  <p><b>Routen:</b> Zeiten und Tempo sind geschätzt. Verbindungen zwischen Pisten und Liften berechnet die Karte aus der Nähe, sie können im Einzelfall falsch sein.</p>
  <p><b>Aufzeichnungen:</b> Profile, Zeiten und Standortverlauf bleiben auf diesem Gerät und werden nirgends hochgeladen. Alle Zeiten kommen aus GPS-Punkten und können einige Sekunden abweichen.</p>
  <p><b>Ohne Empfang:</b> ${offline ? 'Die Karte ist auf diesem Gerät gespeichert.' : 'Auf diesem Gerät noch nicht gespeichert.'} Am iPhone: in Safari auf „Teilen“ und „Zum Home-Bildschirm“ tippen, dann einmal mit Empfang vom Home-Bildschirm öffnen.</p>
  ${ver ? `<p>Version ${ver.slice(3)}</p>` : ''}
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
$('bRec').onclick = $('rec').onclick = () => { if (!nav) { ask = ''; trips(); } };
$('bNav').onclick = () => { if (!nav) plan(); };
document.addEventListener('click', e => { if (e.target.id === 'info') { e.preventDefault(); if (!nav) info(); } });
$('sheet').addEventListener('click', e => {
  const s = e.target.closest('[data-s]'); if (s) { const p = route.steps[s.dataset.s].pts; fit_(L.latLngBounds(p.map(q => [q[0], q[1]])), { paddingTopLeft: [innerWidth >= 760 ? 430 : 40, 120], paddingBottomRight: [80, innerWidth < 760 ? innerHeight * .64 : 40], maxZoom: 16.5 }); return; }
  const pb = e.target.closest('[data-p]'), rb = e.target.closest('[data-r]'), gb = e.target.closest('[data-g]');
  if (pb) { pid = +pb.dataset.p; store.set('pid', pid); ask = ''; loadRecs().then(trips); return; }
  const jb = e.target.closest('[data-j]'); if (jb) { hit(items[+jb.dataset.j], true); return; }
  if (rb) { ask = ''; recSheet(recs.find(r => r.id === +rb.dataset.r)); return; } if (gb) { pisteTimes(gb.dataset.g); return; }
  const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
  ({
    close() { closeSheet(); endRoute(); }, to() { to = cur; from = from || (me ? HERE : null); plan(); }, from() { from = cur; plan(); },
    pf() { pick = 'from'; planSheet(); }, pt() { pick = 'to'; planSheet(); }, pc() { pick = null; planSheet(); },
    here() { from = HERE; pick = to ? null : 'to'; gps(); calc(); planSheet(); }, swap() { [from, to] = [to, from]; if (to === HERE) to = me ? { k: 'pt', n: 'Startpunkt', c: me.ll.slice(0, 2) } : null; plan(); },
    go, stop() { stopNav(); planSheet(); paintRoute(true); }, prev() { nav.i = Math.max(0, nav.i - 1); navSheet(); focusStep(); }, next() { if (nav.i < route.steps.length - 1) { nav.i++; navSheet(); focusStep(); } else { stopNav(); endRoute(); closeSheet(); toast('Ziel erreicht.'); } },
    pull() { pullLive(true); },
    rstart() { startRec().then(trips); }, rstop() { stopRec(); }, rback() { ask = ''; gR.clearLayers(); trips(); }, pocket() { pocket = true; $('pocket').hidden = false; paintPocket(); lock(); },
    async rmap() { const p = (await points(shown.id)).map(q => [q[1], q[2]]); gR.clearLayers(); L.polyline(p, { pane: 'route', color: '#fff', weight: 7, interactive: false }).addTo(gR); L.polyline(p, { pane: 'route', color: '#8a1fb8', weight: 4, interactive: false }).addTo(gR); follow = false; fit_(L.latLngBounds(p), { paddingTopLeft: [innerWidth >= 760 ? 430 : 30, 115], paddingBottomRight: [30, innerWidth < 760 ? innerHeight * .64 : 40] }); },
    async rdel() { if (ask !== 'rdel') { ask = 'rdel'; recSheet(shown); return; } ask = ''; await dropRec(shown.id); gR.clearLayers(); trips(); },
    pnew() { ask = 'new'; trips(); $('pname').focus(); },
    async pdel() { if (ask !== 'pdel') { ask = 'pdel'; const y = $('sheet').scrollTop; trips(); $('sheet').scrollTop = y + 60; return; } ask = ''; for (const r of [...recs]) await dropRec(r.id); await rq(tx('prof', 'readwrite').delete(pid)); profs = profs.filter(p => p.id !== pid); pid = profs[0]?.id ?? null; store.set('pid', pid); await loadRecs(); trips(); },
    bout: backup, bin() { $('bfile').value = ''; $('bfile').click(); }
  })[a]();
});
$('sheet').addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.f) { filt[t.dataset.f] = t.checked ? 1 : 0; store.set('filt', filt); draw(); return; }
  if (!['oMax', 'oAv', 'oSw'].includes(t.id)) return;
  if (t.id === 'oMax') opt.max = +t.value; if (t.id === 'oAv') opt.avoid = +t.checked; if (t.id === 'oSw') opt.sw = +t.checked;
  store.set('opt', opt); calc(); planSheet();
});
$('sheet').addEventListener('submit', async e => {
  e.preventDefault(); const n = $('pname').value.trim(); if (!n) return; const p = { id: Date.now(), n }; await rq(tx('prof', 'readwrite').put(p)); profs.push(p); pid = p.id; store.set('pid', pid); ask = ''; await loadRecs(); trips();
});
$('bfile').onchange = e => { if (e.target.files[0]) restore(e.target.files[0]); };
addEventListener('pagehide', () => flush());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
document.addEventListener('visibilitychange', async () => { if (document.visibilityState !== 'visible') return; paintStat(); pullLive(); if (nav || rec) lock(); });
addEventListener('online', () => { pullLive(); lookUp(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') lookUp(); renew(); });

/* ---------- Neue Version: sofort laden, aber nie mitten in Navigation, Aufzeichnung oder Eingabe ---------- */
let swr = null, newer = false, ver = '';
function lookUp() { swr?.update().catch(() => {}); }
function renew() { if (!newer || nav || rec || route || $('q').value || !$('sheet').hidden) return; newer = false; location.reload(); }

(async () => {
  try {
    const r = await fetch('data/map.json'); if (!r.ok) throw new Error(r.status);
    const rd = r.body.getReader(), ch = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; $('loadt').textContent = `${(n / 1e6).toFixed(1).replace('.', ',')} MB geladen`; }
    D = JSON.parse(await new Blob(ch).text());
  } catch { $('load').innerHTML = '<b>Die Karte konnte nicht geladen werden.</b><span>Prüfe den Empfang und lade die Seite neu.</span>'; return; }
  G = Route.build(D); index(); await loadStatus(); initMap(); draw(); paintStat(); $('load').remove(); pullLive();
  M = Track.prepare(D); try { await openDb(); } catch { db = null; } if (db) try { await resume(); } catch (e) { console.error(e); }
  setInterval(() => { paintStat(); pullLive(); lookUp(); }, 10 * 60e3); setInterval(renew, 15e3);
  if ('serviceWorker' in navigator) try { 
    const old = navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (old) { newer = true; renew(); } });
    swr = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; ver = (await caches.keys()).filter(k => k.startsWith('pk-')).pop() || '';
    const first = !store.get('off'); offline = true; store.set('off', 1); if (first) toast('Karte gespeichert. Sie funktioniert jetzt auch ohne Empfang.'); } catch {}
})();
}
