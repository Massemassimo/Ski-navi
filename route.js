// Wegsuche über Pisten (nur bergab), Lifte (nur in Fahrtrichtung) und kurze Fußwege.
(function (root) {
  const RANK = { novice: 1, easy: 1, intermediate: 2, advanced: 3, route: 4, unknown: 2 };
  const SPEED = { novice: 4, easy: 6.5, intermediate: 7.5, advanced: 6, route: 4, unknown: 6 }; // m/s, Annahme
  const LIFT = { gondola: 5.5, cable_car: 8, mixed_lift: 5, chair_lift: 4, 't-bar': 2.8, 'j-bar': 2.8, platter: 2.8, drag_lift: 2.8, rope_tow: 1.5, magic_carpet: 0.8 }; // m/s, Annahme
  const BOARD = 180; // Sekunden Ein-/Ausstieg und Anstehen, Annahme
  const rad = Math.PI / 180;
  const dist = (a, b) => {
    const x = (b[1] - a[1]) * rad * Math.cos((a[0] + b[0]) / 2 * rad), y = (b[0] - a[0]) * rad;
    return Math.hypot(x, y) * 6371000;
  };
  const walk = (m, climb) => m / 0.8 + Math.max(0, climb) * 8;

  const rideTime = (l, m, all) => l.s ? l.s * m / all : m / (LIFT[l.t] || 3); // gemessene Fahrzeit aus den Kartendaten, sonst Annahme
  function build(d) {
    const N = d.nodes, adj = N.map(() => []), used = new Uint8Array(N.length);
    const add = (a, b, e) => { adj[a].push({ to: b, ...e }); used[a] = used[b] = 1; };
    d.pistes.forEach((p, i) => {
      for (let k = 1; k < p.p.length; k++) {
        const a = p.p[k - 1], b = p.p[k], m = dist(N[a], N[b]);
        add(a, b, { t: 'piste', f: i, m, s: m / (SPEED[p.d] || 6), path: [a, b] });
        if (p.both) add(b, a, { t: 'piste', f: i, m, s: walk(m, N[a][2] - N[b][2]), path: [b, a] });
      }
    });
    d.lifts.forEach((l, i) => {
      const at = [0]; for (let k = 1; k < l.p.length; k++) at[k] = at[k - 1] + dist(N[l.p[k - 1]], N[l.p[k]]);
      const st = l.stops;
      for (let x = 0; x < st.length; x++) for (let y = 0; y < st.length; y++) {
        if (x === y || (x > y && !l.both)) continue;
        const a = Math.min(st[x], st[y]), b = Math.max(st[x], st[y]), m = at[b] - at[a];
        const path = l.p.slice(a, b + 1); if (x > y) path.reverse();
        // Talfahrt mit der Gondel ist möglich, aber nur Notlösung (Aufschlag).
        add(path[0], path[path.length - 1], { t: 'lift', f: i, m, s: BOARD + rideTime(l, m, at[at.length - 1]) + (x > y ? 600 : 0), down: x > y, path });
      }
    });
    d.links.forEach(([a, b]) => {
      const m = dist(N[a], N[b]), c = N[b][2] - N[a][2];
      add(a, b, { t: 'walk', m, s: walk(m, c) + 5, path: [a, b] });
      add(b, a, { t: 'walk', m, s: walk(m, -c) + 5, path: [b, a] });
    });
    return { N, adj, used, d };
  }

  // Nächste Netzpunkte zu einer Koordinate
  function snap(g, ll, max = 900) {
    const c = [];
    for (let i = 0; i < g.N.length; i++) if (g.used[i]) { const m = dist(ll, g.N[i]); if (m <= max) c.push([m, i]); }
    c.sort((a, b) => a[0] - b[0]);
    if (!c.length) return [];
    const lim = Math.max(60, c[0][0] + 120), e0 = ll[2] ?? g.N[c[0][1]][2];
    return c.filter(x => x[0] <= lim).slice(0, 40).map(([m, i]) => ({ i, m, e0 }));
  }

  // from/to: {node} oder {ll:[lat,lon,ele?]}
  function find(g, from, to, opt = {}) {
    const n = g.N.length, D = new Float64Array(n).fill(Infinity), prev = new Array(n), done = new Uint8Array(n);
    const heap = []; // binärer Heap [kosten, knoten]
    const push = (c, i) => { let k = heap.length; heap.push([c, i]); while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[c], heap[k]] = [heap[k], heap[c]]; k = c; } } return r; };
    const S = from.node != null ? [{ i: from.node, m: 0, e0: 0 }] : snap(g, from.ll);
    const T = to.node != null ? [{ i: to.node, m: 0, e0: 0 }] : snap(g, to.ll);
    if (!S.length) return { err: 'start' };
    if (!T.length) return { err: 'ziel' };
    for (const s of S) { const c = s.m ? walk(s.m, g.N[s.i][2] - s.e0) : 0; if (c < D[s.i]) { D[s.i] = c; prev[s.i] = { start: s }; push(c, s.i); } }
    const end = new Map(T.map(t => [t.i, t.m ? walk(t.m, t.e0 - g.N[t.i][2]) : 0]));
    let best = Infinity, bi = -1;
    const max = opt.max || 4, off = opt.closed || (() => false);
    while (heap.length) {
      const [c, u] = pop();
      if (c >= best) break;
      if (done[u]) continue; done[u] = 1;
      if (end.has(u) && c + end.get(u) < best) { best = c + end.get(u); bi = u; }
      for (const e of g.adj[u]) {
        if (e.t === 'piste' && RANK[g.d.pistes[e.f].d] > max) continue;
        if (e.t !== 'walk' && off(e.t, e.f)) continue;
        const w = opt.cost ? opt.cost(e) : e.s, x = c + w;
        if (x < D[e.to]) { D[e.to] = x; prev[e.to] = { u, e, w }; push(x, e.to); }
      }
    }
    if (bi < 0) return { err: 'weg' };
    const es = []; let u = bi;
    while (prev[u] && prev[u].e) { es.push({ ...prev[u].e, s: prev[u].w }); u = prev[u].u; }
    es.reverse();
    const s0 = prev[u].start, t0 = T.find(t => t.i === bi), steps = [];
    const same = (a, e) => a && a.t === e.t && (e.t === 'walk' || a.f === e.f || (e.t === 'piste' && key(g.d.pistes[a.f]) && key(g.d.pistes[a.f]) === key(g.d.pistes[e.f])));
    const key = p => (p.r || p.n) ? `${p.r || ''}|${p.n || ''}|${p.d}` : '';
    if (from.ll && s0.m > 5) steps.push({ t: 'walk', m: s0.m, s: D[u], pts: [from.ll, g.N[u]] });
    for (const e of es) {
      let a = steps[steps.length - 1];
      if (!same(a, e) || (e.t === 'lift')) steps.push(a = { t: e.t, f: e.f, m: 0, s: 0, down: e.down, pts: [g.N[e.path[0]]] });
      a.m += e.m; a.s += e.s - (e.down ? 600 : 0);
      for (const i of e.path.slice(1)) a.pts.push(g.N[i]);
    }
    if (to.ll && t0.m > 5) {
      const w = { t: 'walk', m: t0.m, s: end.get(bi), pts: [g.N[bi], to.ll] }, a = steps[steps.length - 1];
      if (a && a.t === 'walk') { a.m += w.m; a.s += w.s; a.pts.push(to.ll); } else steps.push(w);
    }
    // Für die Anzeige: gleiche Piste zusammenfassen, namenlose Stücke und Schritte unter 40 m einem Nachbarn zuschlagen
    const P = s => g.d.pistes[s.f], out = [];
    const eat = (a, b, front) => { a.m += b.m; a.s += b.s; a.pts = front ? b.pts.concat(a.pts) : a.pts.concat(b.pts); };
    let hold = null;
    for (const s of steps) {
      if (s.t === 'piste') { s.d = P(s).d; s.dm = { [s.d]: s.m }; }
      const a = out[out.length - 1], tiny = (s.t === 'walk' && s.m < 40) || (s.t === 'piste' && (s.m < 40 || (!P(s).n && !P(s).r && s.m < 250)));
      if (tiny) { if (a && a.t !== 'lift') eat(a, s); else if (hold) eat(hold, s); else hold = s; continue; }
      if (hold) { if (s.t !== 'lift') eat(s, hold, true); else out.push(hold); hold = null; }
      const b = out[out.length - 1];
      if (b && b.t === 'piste' && s.t === 'piste' && ((P(b).r && P(b).r === P(s).r) || (P(b).n && P(b).n === P(s).n))) {
        eat(b, s); for (const k in s.dm) b.dm[k] = (b.dm[k] || 0) + s.dm[k]; b.d = Object.keys(b.dm).reduce((x, y) => b.dm[y] > b.dm[x] ? y : x); if (!P(b).n && P(s).n) b.f = s.f;
      } else if (b && b.t === 'walk' && s.t === 'walk') eat(b, s);
      else out.push(s);
    }
    if (hold) out.push(hold);
    // Winzige Verbindungen zwischen zwei Liften nicht einzeln ansagen
    return { steps: out, s: steps.reduce((a, x) => a + x.s, 0), m: steps.reduce((a, x) => a + x.m, 0) };
  }
  const api = { build, find, snap, dist, RANK, SPEED, LIFT, BOARD, rideTime };
  if (typeof module !== 'undefined') module.exports = api; else root.Route = api;
})(typeof self !== 'undefined' ? self : this);
