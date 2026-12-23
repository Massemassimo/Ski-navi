// Auswertung aufgezeichneter GPS-Punkte: Liftfahrten, Anstehen, Abfahrten je Piste, Pausen.
// Punkt: [Zeit in ms, Breite, Länge, Genauigkeit in m]
(function (root) {
  const COS = Math.cos(47.48 * Math.PI / 180), KX = 111195 * COS, KY = 111195;
  const xy = q => [q[1] * KX, q[0] * KY];
  const hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const MIN_PAUSE = 20e3;   // ab 20 s Stillstand zählt es als Pause
  const FULL = .8;          // ab 80 % des Höhenunterschieds zählt eine Piste als ganz gefahren
  const GAP = 45e3;         // ab 45 s ohne Punkt gilt die Aufzeichnung als unterbrochen
  const CELL = 120;

  function proj(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return [Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]), t];
  }

  function prepare(d) {
    const N = d.nodes, X = N.map(xy);
    // Gleiche Nummer (oder gleicher Name) und zusammenhängend = eine Piste
    const par = d.pistes.map((_, i) => i), find = i => par[i] === i ? i : (par[i] = find(par[i]));
    const name = p => p.r ? 'r' + p.r : p.n ? 'n' + p.n.toLowerCase() : '';
    const by = {};
    d.pistes.forEach((p, i) => { const k = name(p); if (k) (by[k] = by[k] || []).push(i); });
    for (const l of Object.values(by)) for (const a of l) for (const b of l) if (a < b && find(a) !== find(b)) {
      const A = d.pistes[a].p, B = d.pistes[b].p;
      if ([A[0], A.at(-1)].some(i => B.some(j => hyp(X[i], X[j]) < 80)) || [B[0], B.at(-1)].some(i => A.some(j => hyp(X[i], X[j]) < 80))) par[find(b)] = find(a);
    }
    const groups = {}, gid = [];
    d.pistes.forEach((p, i) => {
      if (!name(p)) { gid[i] = null; return; }
      const r = find(i), ways = d.pistes.map((_, k) => k).filter(k => name(d.pistes[k]) && find(k) === r);
      const id = d.pistes[Math.min(...ways)].id; gid[i] = 'p' + id;
      if (!groups[gid[i]]) groups[gid[i]] = { ways, r: p.r, n: ways.map(k => d.pistes[k].n).find(Boolean) || `Piste ${p.r}`, ...span(ways) };
    });
    function span(ways) { // größter zusammenhängender Höhenunterschied und längster Weg bergab
      const nx = new Map(), nodes = new Set();
      for (const w of ways) { const p = d.pistes[w].p; p.forEach((a, k) => { nodes.add(a); if (k) { const b = p[k - 1]; if (!nx.has(b)) nx.set(b, []); nx.get(b).push(a); } }); }
      for (const w of ways) { const e = d.pistes[w].p.at(-1); for (const b of nodes) if (b !== e && hyp(X[e], X[b]) < 60 && N[b][2] <= N[e][2]) { if (!nx.has(e)) nx.set(e, []); nx.get(e).push(b); } }
      const memo = new Map(); const low = n => { if (memo.has(n)) return memo.get(n); memo.set(n, [N[n][2], 0]); let m = N[n][2], L = 0; for (const b of nx.get(n) || []) { const [e, l] = low(b); m = Math.min(m, e); L = Math.max(L, l + hyp(X[n], X[b])); } memo.set(n, [m, L]); return [m, L]; };
      let drop = 0, len = 0; for (const n of nodes) { const [e, l] = low(n); drop = Math.max(drop, N[n][2] - e); len = Math.max(len, l); }
      return { drop, len };
    }
    const grid = new Map();
    d.pistes.forEach((p, w) => { for (let k = 1; k < p.p.length; k++) { const a = X[p.p[k - 1]], b = X[p.p[k]]; const cs = new Set([a, b].map(q => `${Math.floor(q[0] / CELL)},${Math.floor(q[1] / CELL)}`)); cs.forEach(c => { if (!grid.has(c)) grid.set(c, []); grid.get(c).push([w, k]); }); } });
    const lifts = d.lifts.map(l => { const P = l.p.map(i => X[i]), at = [0]; for (let k = 1; k < P.length; k++) at[k] = at[k - 1] + hyp(P[k - 1], P[k]); return { P, at, len: at.at(-1), stops: l.stops, both: l.both }; });
    return { d, N, X, gid, groups, grid, lifts, huts: d.pois.filter(p => p.k === 'hut' || p.k === 'food').map(p => ({ n: p.n, q: xy(p.c) })) };
  }

  const onLift = (l, p) => { let b = [1e9, 0]; for (let k = 1; k < l.P.length; k++) { const [d, t] = proj(p, l.P[k - 1], l.P[k]); if (d < b[0]) b = [d, l.at[k - 1] + t * (l.at[k] - l.at[k - 1])]; } return b; };

  function rides(M, T, P) {
    const n = T.length, out = [];
    M.lifts.forEach((l, f) => {
      const R = Math.min(60, Math.max(25, l.len * .2));
      for (let a = 0; a < l.stops.length; a++) for (let b = 0; b < l.stops.length; b++) {
        if (a === b || (a > b && !l.both)) continue;
        const A = l.P[l.stops[a]], B = l.P[l.stops[b]], L = Math.abs(l.at[l.stops[b]] - l.at[l.stops[a]]);
        for (let i = 0; i < n - 1; i++) {
          if (hyp(P[i], A) > R || hyp(P[i + 1], A) <= R) continue; // letzter Punkt an der Einstiegsstelle
          const tmax = L / .7 * 1000 + 600e3; let j = i + 1, ok = 0, bad = 0, sum = 0, far = 0, back = false;
          for (; j < n && T[j] - T[i] < tmax; j++) {
            const [dd, s0] = onLift(l, P[j]), s = Math.abs(s0 - l.at[l.stops[a]]);
            if (dd < 45) ok++; else if (++bad > 6 && bad > ok * .25) { back = true; break; }
            if (s < far - 90) { back = true; break; } far = Math.max(far, s); sum += dd;
            if (hyp(P[j], B) <= R) break;
          }
          if (back || j >= n || hyp(P[j], B) > R) continue;
          const v = L / ((T[j] - T[i]) / 1000); if (v < .4 || v > 13) continue;
          if (L < 120 && ok < 3) continue;
          // Abfahrt mit der Bahn: Skifahrer auf paralleler Piste ausschließen (Tempo und Lage müssen passen)
          if (a > b && (v > 8 || sum / (j - i) > 14)) continue;
          out.push({ f, i, j, L, down: a > b, q: sum / (j - i) });
        }
      }
    });
    // Überschneidungen: längere und genauer passende Fahrt gewinnt
    out.sort((a, b) => (b.L - b.q * 20) - (a.L - a.q * 20));
    const keep = []; for (const r of out) if (!keep.some(k => r.i < k.j && r.j > k.i)) keep.push(r);
    return keep.sort((a, b) => a.i - b.i);
  }

  function pauses(T, P, from, to) { // Stillstand: 20 s lang höchstens 14 m Versatz (GPS wandert auch im Stehen)
    const m = []; let k = from;
    for (let i = from; i < to; i++) {
      while (k < to && T[k] - T[i] < 20e3) k++;
      if (T[k] - T[i] < 20e3 || hyp(P[i], P[k]) > 14 + (T[k] - T[i] > GAP ? 35 : 0)) continue;
      const l = m.at(-1); if (l && i <= l[1]) l[1] = k; else m.push([i, k]);
    }
    return m.map(([s, e]) => { // Ränder abschneiden, an denen noch gefahren wird
      const mid = P.slice(s, e + 1), x = mid.map(q => q[0]).sort((a, b) => a - b)[mid.length >> 1], y = mid.map(q => q[1]).sort((a, b) => a - b)[mid.length >> 1];
      while (s < e && hyp(P[s], [x, y]) > 14) s++; while (e > s && hyp(P[e], [x, y]) > 14) e--; return [s, e];
    }).filter(([s, e]) => T[e] - T[s] >= MIN_PAUSE);
  }

  function match(M, T, P, idx) { // Viterbi über Pistenlinien
    const C = idx.map((i, z) => {
      const p = P[i], a = P[idx[Math.max(0, z - 1)]], b = P[idx[Math.min(idx.length - 1, z + 1)]], v = [b[0] - a[0], b[1] - a[1]], vl = Math.hypot(...v) || 1, best = new Map();
      const cx = Math.floor(p[0] / CELL), cy = Math.floor(p[1] / CELL);
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (const [w, k] of M.grid.get(`${cx + x},${cy + y}`) || []) {
        const q = M.d.pistes[w].p, A = M.X[q[k - 1]], B = M.X[q[k]], [dd, t] = proj(p, A, B); if (dd > 75) continue;
        const cosv = ((B[0] - A[0]) * v[0] + (B[1] - A[1]) * v[1]) / (hyp(A, B) || 1) / vl;
        const c = (dd / 16) ** 2 / 2 + (cosv < -.2 && !M.d.pistes[w].both ? 4 : cosv < .5 ? 1 : 0);
        if (!best.has(w) || c < best.get(w)[0]) best.set(w, [c, M.N[q[k - 1]][2] + t * (M.N[q[k]][2] - M.N[q[k - 1]][2])]);
      }
      best.set(-1, [6, null]); return best;
    });
    let S = new Map([...C[0]].map(([w, c]) => [w, c[0]])); const back = [];
    const tr = (a, b) => a === b ? 0 : a < 0 || b < 0 ? 5 : M.gid[a] && M.gid[a] === M.gid[b] ? .7 : 4;
    for (let z = 1; z < C.length; z++) { const n = new Map(), bk = new Map(); for (const [w, c] of C[z]) { let m = 1e9, mw; for (const [u, s] of S) { const x = s + tr(u, w); if (x < m) { m = x; mw = u; } } n.set(w, m + c[0]); bk.set(w, mw); } back.push(bk); S = n; }
    let w = [...S].reduce((a, b) => b[1] < a[1] ? b : a)[0]; const r = [];
    for (let z = C.length - 1; z >= 0; z--) { r[z] = [w, C[z].get(w)[1]]; if (z) w = back[z - 1].get(w); }
    return r;
  }

  function analyse(M, pts) {
    const q = pts.filter(p => p[3] <= 60); if (q.length < 5) return { ev: [], sum: {} };
    const T = q.map(p => p[0]), R = q.map(p => xy([p[1], p[2]]));
    // Rauschen dämpfen (Mittel über Nachbarn innerhalb von 4 s)
    const P = R.map((p, i) => { let x = 0, y = 0, n = 0; for (let k = Math.max(0, i - 2); k <= Math.min(R.length - 1, i + 2); k++) if (Math.abs(T[k] - T[i]) <= 4000) { x += R[k][0]; y += R[k][1]; n++; } return [x / n, y / n]; });
    const ev = [], rd = rides(M, T, P), last = T.length - 1; let c = 0;
    const descent = (a, b) => {
      if (b - a < 2) return;
      const ps = pauses(T, P, a, b), inP = i => ps.some(p => i > p[0] && i < p[1]);
      const idx = []; for (let i = a; i <= b; i++) if (!inP(i) && (!idx.length || hyp(P[i], P[idx.at(-1)]) > 9)) idx.push(i);
      for (const [s, e] of ps) { const h = M.huts.map(h => [hyp(h.q, P[s]), h.n]).sort((x, y) => x[0] - y[0])[0]; ev.push({ t: 'pause', a: T[s], b: T[e], hut: h && h[0] < 60 && T[e] - T[s] > 300e3 ? h[1] : null }); }
      if (idx.length < 4) return;
      const m = match(M, T, P, idx), runs = [];
      m.forEach(([w, e], z) => { const g = w < 0 ? null : M.gid[w], r = runs.at(-1); if (r && r.g === g) { r.z1 = z; r.e.push(e); r.w.add(w); } else runs.push({ g, z0: z, z1: z, e: [e], w: new Set([w]) }); });
      const dist = (x, y) => { let s = 0; for (let z = x + 1; z <= y; z++) s += hyp(P[idx[z]], P[idx[z - 1]]); return s; };
      // Kurze Aussetzer innerhalb derselben Piste überbrücken
      for (let k = 1; k < runs.length - 1; k++) if (runs[k - 1].g && runs[k - 1].g === runs[k + 1].g && dist(runs[k].z0, runs[k].z1) < 90) { runs[k - 1].z1 = runs[k + 1].z1; runs[k - 1].e.push(...runs[k + 1].e); runs[k + 1].w.forEach(w => runs[k - 1].w.add(w)); runs.splice(k, 2); k--; }
      runs.forEach((r, k) => {
        if (!r.g) return; const G = M.groups[r.g], i0 = idx[r.z0], i1 = idx[Math.min(idx.length - 1, k < runs.length - 1 ? r.z1 + 1 : r.z1)], len = dist(r.z0, r.z1); if (len < 40) return;
        let gap = false; for (let i = i0 + 1; i <= i1; i++) if (T[i] - T[i - 1] > GAP && hyp(P[i], P[i - 1]) > 60) gap = true;
        const stop = ps.reduce((s, p) => s + Math.max(0, Math.min(T[p[1]], T[i1]) - Math.max(T[p[0]], T[i0])), 0), z = r.e.filter(x => x != null);
        const f = G.drop > 15 ? (Math.max(...z) - Math.min(...z)) / G.drop : len / (G.len || 1);
        if (len < 90 && f < FULL) return; // nur gestreift
        ev.push({ t: 'run', g: r.g, n: G.n, r: G.r, d: M.d.pistes[[...r.w].find(w => w >= 0)].d, a: T[i0], b: T[i1], ride: T[i1] - T[i0] - stop, stop, m: len, f: Math.min(1, f), full: f >= FULL && !gap, gap });
      });
    };
    for (const r of rd) {
      const S = M.lifts[r.f], A = P[r.i]; let w = r.i; while (w > c && hyp(P[w - 1], A) < 90) w--;
      // Anstehen beginnt, sobald jemand im Stationsbereich langsam wird
      while (w < r.i) { let k = w; while (k < r.i && T[k] - T[w] < 8000) k++; if (hyp(P[w], P[k]) / Math.max(1, (T[k] - T[w]) / 1000) < 1.6) break; w++; }
      descent(c, w);
      ev.push({ t: 'lift', f: r.f, id: M.d.lifts[r.f].id, a: T[w], s: T[r.i], b: T[r.j], wait: T[r.i] - T[w], ride: T[r.j] - T[r.i], down: r.down, m: r.L }); c = r.j;
    }
    descent(c, last); ev.sort((x, y) => x.a - y.a);
    let gaps = 0; for (let i = 1; i < T.length; i++) if (T[i] - T[i - 1] > GAP && hyp(P[i], P[i - 1]) > 60 && !rd.some(r => i > r.i && i <= r.j)) gaps += T[i] - T[i - 1];
    const S = (t, k) => ev.filter(e => e.t === t).reduce((s, e) => s + (k ? e[k] : e.b - e.a), 0);
    return { ev, sum: { a: T[0], b: T[last], ride: S('run', 'ride'), wait: S('lift', 'wait'), lift: S('lift', 'ride'), pause: S('pause'), runs: ev.filter(e => e.t === 'run').length, lifts: ev.filter(e => e.t === 'lift').length, m: S('run', 'm'), gaps } };
  }

  // Bestzeit und Durchschnitt je Piste und Lift aus mehreren Aufzeichnungen
  function stats(recs) {
    const p = {}, l = {};
    for (const r of recs) for (const e of r.ev) {
      if (e.t === 'run') { const s = p[e.g] = p[e.g] || { g: e.g, n: e.n, r: e.r, d: e.d, full: [], part: 0, ms: 0, m: 0 }; if (e.full) { s.full.push({ ride: e.ride, stop: e.stop, at: e.a, m: e.m }); } else s.part++; if (!e.gap && e.m > 100) { s.ms += e.ride; s.m += e.m; } }
      if (e.t === 'lift' && !e.down) { const s = l[e.id] = l[e.id] || { n: 0, wait: 0, ride: 0 }; s.n++; s.wait += e.wait; s.ride += e.ride; }
    }
    for (const s of Object.values(p)) { const n = s.full.length; if (n) { s.avg = s.full.reduce((a, x) => a + x.ride, 0) / n; s.avgStop = s.full.reduce((a, x) => a + x.stop, 0) / n; s.best = s.full.reduce((a, x) => x.ride < a.ride ? x : a); } }
    for (const s of Object.values(l)) { s.wait /= s.n; s.ride /= s.n; }
    return { p, l };
  }
  const api = { prepare, analyse, stats };
  if (typeof module !== 'undefined') module.exports = api; else root.Track = api;
})(typeof self !== 'undefined' ? self : this);
