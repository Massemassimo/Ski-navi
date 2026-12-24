// Ansagen für die Navigation: Farbe und Nummer der Piste, links oder rechts, welcher Lift von mehreren
(function (root) {
  const KX = 111195 * Math.cos(47.48 * Math.PI / 180), KY = 111195, xy = q => [q[1] * KX, q[0] * KY];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = v => Math.hypot(v[0], v[1]);
  const COLOR = { novice: 'blau', easy: 'blau', intermediate: 'rot', advanced: 'schwarz' };
  // Name einer Piste: kind 'nom' = "rote 71", 'dat' = "roten 71"
  function piste(p, d, dat) {
    const c = COLOR[d], e = dat ? 'en' : 'e', num = p.r ? p.r.replace(/,\s*/g, '/') : '';
    if (d === 'route') return num ? `Skiroute ${num}` : p.n && /skiroute/i.test(p.n) ? p.n : `Skiroute${p.n ? ` „${p.n}“` : ''}`;
    if (num) return c ? `${c}${e} ${num}` : `Piste ${num}`;
    return `${c ? c + e + ' ' : ''}${p.n ? `Piste „${p.n}“` : 'Verbindungspiste ohne Nummer'}`;
  }
  const back = (pts, m) => { let i = pts.length - 1, s = 0; while (i > 0 && s < m) { s += len(sub(pts[i], pts[i - 1])); i--; } return pts[i]; };
  const ahead = (pts, m) => { let i = 0, s = 0; while (i < pts.length - 1 && s < m) { s += len(sub(pts[i + 1], pts[i])); i++; } return pts[i]; };
  const turn = (a, b) => { let w = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) * 180 / Math.PI; return w; }; // links positiv

  // Welcher von mehreren Lifts an derselben Stelle? Blick aus der Anfahrt auf die Stationen.
  function whichLift(d, steps, i) {
    const s = steps[i], me = xy(s.pts[0]), all = [];
    d.lifts.forEach((l, f) => { if (l.k === 'carpet' && f !== s.f) return; for (const k of l.stops.slice(0, -1)) { const q = xy(d.nodes[l.p[k]]); if (len(sub(q, me)) < 110) { all.push({ f, q: f === s.f ? me : q, l }); break; } } });
    if (all.length < 2) return null;
    const path = steps.slice(0, i).flatMap(x => x.pts).map(xy), n = all.length, c = [all.reduce((a, x) => a + x.q[0], 0) / n, all.reduce((a, x) => a + x.q[1], 0) / n], out = { n, others: all.filter(x => x.f !== s.f).map(x => x.l), pos: null };
    if (path.length < 2) return out;
    let k = path.length - 1; while (k > 0 && Math.min(...all.map(x => len(sub(path[k], x.q)))) < 70) k--; // Standpunkt kurz vor den Stationen
    const eye = path[k], view = sub(c, eye), D = len(view); if (D < 35) return out;
    const lat = all.map(x => { const v = sub(x.q, eye); return { f: x.f, a: turn(view, v), side: (view[0] * v[1] - view[1] * v[0]) / D }; }).sort((a, b) => b.side - a.side); // links zuerst
    const at = lat.findIndex(x => x.f === s.f), clear = [at - 1, at + 1].every(j => !lat[j] || (Math.abs(lat[j].side - lat[at].side) > 12 && Math.abs(lat[j].a - lat[at].a) > 8));
    if (clear) out.pos = n === 2 ? ['linken', 'rechten'][at] : n === 3 ? ['linken', 'mittleren', 'rechten'][at] : at === 0 ? 'ganz linken' : at === n - 1 ? 'ganz rechten' : `${at + 1}. von links`;
    return out;
  }

  // Richtung am Beginn einer Piste
  function heading(d, steps, i, no) {
    if (!i) return ''; const s = steps[i], prev = steps[i - 1], A = prev.pts.map(xy), B = s.pts.map(xy), j = B[0];
    const din = sub(j, back(A, 60)), dout = sub(ahead(B, 60), j); if (len(din) < 15 || len(dout) < 15) return '';
    const w = turn(din, dout);
    if (prev.t === 'lift') return Math.abs(w) < 30 ? 'Oben geradeaus' : Math.abs(w) > 150 ? 'Oben umdrehen, zurück talwärts' : `Oben ${w > 0 ? 'links' : 'rechts'}`;
    if (prev.t !== 'piste') return '';
    // Gibt es an der Gabelung überhaupt eine Alternative?
    const alt = []; d.pistes.forEach((p, f) => { if (f === s.f || (p.r && p.r === d.pistes[s.f].r)) return; for (let k = 0; k < p.p.length - 1; k++) { const q = xy(d.nodes[p.p[k]]); if (len(sub(q, j)) < 30) { const v = sub(ahead(p.p.slice(k).map(n => xy(d.nodes[n])), 60), q); if (len(v) > 25) { const a = turn(din, v); if (Math.abs(a) < 130 && Math.abs(a - w) > 18) { alt.push(a); if (no && p.r) no.add(piste(p, p.d, true)); } } break; } } });
    if (!alt.length) return Math.abs(w) > 60 ? `Nach ${w > 0 ? 'links' : 'rechts'}` : '';
    return alt.every(a => a < w) ? 'An der Gabelung links' : alt.every(a => a > w) ? 'An der Gabelung rechts' : 'An der Gabelung in der Mitte';
  }
  // Nächstes Ziel, das auf Schildern steht: Piste mit Nummer oder Lift
  const target = (d, steps, i) => steps.slice(i + 1).find(s => s.t === 'lift' || (s.t === 'piste' && d.pistes[s.f].r));
  // Stücke ohne Nummer hintereinander zusammenfassen, wenn dazwischen keine Gabelung liegt
  function tidy(d, steps) {
    const out = [], bare = s => s.t === 'piste' && !d.pistes[s.f].r && !d.pistes[s.f].n;
    for (const s of steps) {
      const a = out[out.length - 1];
      if (a && bare(a) && bare(s) && !heading(d, [a, s], 1)) { a.m += s.m; a.s += s.s; a.pts = a.pts.concat(s.pts.slice(1)); for (const k in s.dm) a.dm[k] = (a.dm[k] || 0) + s.dm[k]; a.d = Object.keys(a.dm).reduce((x, y) => a.dm[y] > a.dm[x] ? y : x); }
      else out.push(s);
    }
    return out;
  }
  const lift = l => `${l.r ? l.r + ' ' : ''}${l.n || 'ohne Namen'}`;
  function say(d, steps, i, goal) {
    const s = steps[i], n = steps[i + 1];
    if (s.t === 'lift') {
      const l = d.lifts[s.f]; if (s.down) return { h: `Mit der ${lift(l)} ins Tal fahren`, t: '', short: `${lift(l)} talwärts` };
      const w = whichLift(d, steps, i), o = w && w.others.slice(0, 3).map(lift).join(', ');
      return { h: `Lift ${lift(l)} nehmen`, short: `Lift ${lift(l)}`, t: !w ? '' : w.pos ? `Hier sind ${w.n} Lifte, nimm den ${w.pos}.` : `Hier sind ${w.n} Lifte, achte auf die Nummer. Nicht nehmen: ${o}.`, which: w };
    }
    if (s.t === 'piste') {
      const p = d.pistes[s.f], no = new Set(), dir = heading(d, steps, i, no), extra = Object.keys(s.dm || {}).filter(k => k !== s.d && COLOR[k] !== COLOR[s.d] && s.dm[k] > 40).map(k => k === 'route' ? 'Skiroute' : COLOR[k]);
      if (!p.r) { // Ohne Nummer kann man keinem Schild folgen, deshalb das nächste beschilderte Ziel nennen
        const g = target(d, steps, i), name = !g ? goal || 'Ziel' : g.t === 'lift' ? `Lift ${lift(d.lifts[g.f])}` : piste(d.pistes[g.f], g.d), h = `Richtung ${name}`;
        if (g && g.t === 'piste') no.delete(piste(d.pistes[g.f], g.d, true));
        const not = /^An der Gabelung/.test(dir) && no.size ? `, nicht der ${[...no].slice(0, 2).join(' oder ')} folgen` : '';
        return { h, short: h, dir, to: g, t: [dir && dir + not + '.', p.n ? `Über „${p.n}“${COLOR[s.d] ? ` (${COLOR[s.d]})` : ''}, ohne Nummer.` : `${{ blau: 'Blaues', rot: 'Rotes', schwarz: 'Schwarzes' }[COLOR[s.d]] || 'Kurzes'} Stück ohne Nummer.`].filter(Boolean).join(' ') };
      }
      return { h: `Der ${piste(p, s.d, true)} folgen`, short: piste(p, s.d), dir, t: [dir && dir + '.', extra.length ? `Teilweise ${extra.join(' und ')}.` : ''].filter(Boolean).join(' ') };
    }
    const to = !n ? goal ? `bis ${goal}` : 'bis zum Ziel' : n.t === 'lift' ? `zum Lift ${lift(d.lifts[n.f])}` : n.t === 'piste' ? d.pistes[n.f].r ? `zur ${piste(d.pistes[n.f], n.d, true)}` : (g => g ? `Richtung ${g.t === 'lift' ? `Lift ${lift(d.lifts[g.f])}` : piste(d.pistes[g.f], g.d)}` : 'zur Piste')(target(d, steps, i)) : '';
    return { h: `Zu Fuß ${to}`, short: `zu Fuß ${to}`, t: '' };
  }
  const api = { say, tidy, target, piste, lift, whichLift };
  if (typeof module !== 'undefined') module.exports = api; else root.Say = api;
})(typeof self !== 'undefined' ? self : this);
