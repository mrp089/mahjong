/* The three bots. Each is given only MJ.view(): its own tiles and what lies face up.
 *
 *   sparrow  a beginner: throws lone tiles, grabs sets on impulse, forgets the rules about winning hands
 *   rooster  counts how many tiles it is from a legal win and always moves closer
 *   dragon   also counts which tiles are still out there, who can give them to it, and when to play safe
 *
 * away(ids, melds) is the heart of it: the fewest tiles still needed for a LEGAL win at this table
 * (door, three suits, a 1/9/wind/dragon, no pair of 2s or 8s). 1 means one tile from winning.
 */
(function (root) {
  'use strict';
  const MJ = root.MJ || require('./engine.js');
  const BIG = 99;

  /* A plan for one suit is packed as  sets*24 + pair*8 + edge*4 + allPungs*2 + door
   *   pair: 0 none, 1 fine, 2 a pair of 2s or 8s     door: its pung is the one that opens the door
   * plans(suit counts) lists [plan, tiles missing], keeping the cheapest of each kind. */
  const memo = new Map();
  function plans(c, honours) {
    let key = honours ? 25 : 0;                                   // keeps honour keys clear of suit keys
    for (const n of c) key = key * 5 + n;
    let hit = memo.get(key);
    if (hit) return hit;
    let now = new Map([[2, 0]]);                                   // no sets yet, "all pungs" still true
    const put = (m, k, v) => { const o = m.get(k); if (o === undefined || o > v) m.set(k, v); };
    if (honours) {
      for (const have of c) {
        const nx = new Map(now);
        for (const [p, v] of now) {
          const sets = (p / 24) | 0, pair = (p >> 3) % 3, door = p & 1;
          if (sets < 4) {
            put(nx, (p | 4) + 24, v + Math.max(0, 3 - have));
            if (!door) put(nx, (p | 5) + 24, v + Math.max(1, 3 - have));
          }
          if (!pair) put(nx, (p | 4) + 8, v + Math.max(0, 2 - have));
        }
        now = nx;
      }
    } else {
      // walk 1 to 9; carry how many series began one and two places back
      let st = new Map([[2, 0]]);                                  // plan + 200*(r1 + 5*r2)
      for (let i = 0; i < 9; i++) {
        const nx = new Map(), have = c[i], end = i === 0 || i === 8;
        for (const [key2, v] of st) {
          const p = key2 % 200, r = (key2 / 200) | 0, r1 = r % 5, r2 = (r / 5) | 0;
          const sets = (p / 24) | 0, pair = (p >> 3) % 3;
          for (let run = 0; run <= (i < 7 ? 4 - sets : 0); run++) {
            for (let trip = 0; trip < 3; trip++) {                 // 0 none, 1 pung, 2 the door pung
              if (trip && sets + run > 3) break;
              if (trip === 2 && (p & 1)) break;
              for (let two = 0; two < (pair ? 1 : 2); two++) {
                const used = run + r1 + r2 + (trip ? 3 : 0) + two * 2;
                if (used > 4) continue;
                let q = p + 24 * (run + (trip ? 1 : 0));
                if (run) { q &= ~2; if (i === 0 || i === 6) q |= 4; }
                if (trip) { if (end) q |= 4; if (trip === 2) q |= 1; }
                if (two) { q += i === 1 || i === 7 ? 16 : 8; if (end) q |= 4; }
                put(nx, q + 200 * (run + 5 * r1), v + (trip === 2 ? Math.max(1, used - have) : Math.max(0, used - have)));
              }
            }
          }
        }
        st = nx;
      }
      now = new Map();
      for (const [key2, v] of st) put(now, key2 % 200, v);
    }
    hit = [...now].filter(e => e[1] < 12);
    if (memo.size > 60000) memo.clear();
    memo.set(key, hit);
    return hit;
  }

  const usesSuit = p => p >= 24 || (p >> 3) % 3 > 0;
  function join(A, B, need) {
    const out = new Array(144).fill(BIG);
    for (const [a, va] of A) for (const [b, vb] of B) {
      const sets = ((a / 24) | 0) + ((b / 24) | 0);
      if (sets > need) continue;
      const pa = (a >> 3) % 3, pb = (b >> 3) % 3;
      if (pa && pb) continue;
      if (a & b & 1) continue;
      const q = sets * 24 + (pa + pb) * 8 + ((a | b) & 4) + (a & b & 2) + ((a | b) & 1), v = va + vb;
      if (v < out[q]) out[q] = v;
    }
    const L = [];
    for (let q = 0; q < 144; q++) if (out[q] < BIG) L.push([q, out[q]]);
    return L;
  }

  function parts(c, melds) {
    const has = [0, 1, 2].map(s => melds.some(m => MJ.SUIT(m.i[0] >> 2) === s));
    return [0, 1, 2, 3].map(s => {
      const list = s < 3 ? plans(c.slice(s * 9, s * 9 + 9), false) : plans(c.slice(27), true);
      return s < 3 && !has[s] ? list.filter(e => usesSuit(e[0])) : list;
    });
  }
  function facts(melds) {
    return {
      need: 4 - melds.length, open: MJ.doorOpen(melds), pungs: melds.every(m => m.t !== 'chow'),
      edge: melds.some(m => m.i.some(i => MJ.isEdge(i >> 2)))
    };
  }
  function best(A, B, f) {
    let d = BIG;
    for (const [a, va] of A) {
      if (va >= d) continue;
      for (const [b, vb] of B) {
        const v = va + vb;
        if (v >= d) continue;
        if (((a / 24) | 0) + ((b / 24) | 0) !== f.need) continue;
        const pair = (a >> 3) % 3 + (b >> 3) % 3, pa = (a >> 3) % 3, pb = (b >> 3) % 3;
        if (!pair || (pa && pb)) continue;
        if (pair === 2 && !(a & b & 2 && f.pungs)) continue;
        if (!f.edge && !((a | b) & 4)) continue;
        if (f.open ? (a | b) & 1 : (a & b & 1) || !((a | b) & 1)) continue;
        d = v;
      }
    }
    return d;
  }
  function awayC(c, melds) {
    const f = facts(melds), P = parts(c, melds);
    return best(join(P[0], P[1], f.need), join(P[2], P[3], f.need), f);
  }
  const away = (ids, melds) => awayC(MJ.counts(ids), melds);

  /* ---------- choosing a throw ---------- */
  const kindsIn = c => c.map((n, k) => (n ? k : -1)).filter(k => k >= 0);

  function seen(v) {
    const c = MJ.counts(v.hand);
    for (const i of v.pool) c[i >> 2]++;
    for (const ms of v.melds) for (const m of ms) for (const i of m.i) c[i >> 2]++;
    return c;
  }

  // how many useful tiles are still out, weighted by who could hand them over
  function promise(c, melds, d, gone, v) {
    const f = facts(melds), P = parts(c, melds);
    let sum = 0;
    for (let g = 0; g < 4; g++) {
      const o = [0, 1, 2, 3].filter(x => x !== g), rest = join(join(P[o[0]], P[o[1]], f.need), P[o[2]], f.need);
      const from = g * 9, to = g === 3 ? 34 : from + 9, touched = g < 3 && !melds.some(m => MJ.SUIT(m.i[0] >> 2) === g);
      for (let k = from; k < to; k++) {
        const out = 4 - gone[k];
        if (out <= 0 || c[k] > 3) continue;
        c[k]++;
        let list = plans(c.slice(from, to), g === 3);
        c[k]--;
        if (touched) list = list.filter(e => usesSuit(e[0]));
        let w = 0;
        if (best(rest, list, f) < d) w = d === 1 ? 3.1 : f.open && k < 27 ? 1.5 : 1;
        if (c[k] >= 2 && !(d === 1 && f.open)) {                   // a pung can come from any of the three others
          c[k] -= 2;
          if (awayC(c, melds.concat({ t: 'pung', i: [k * 4, k * 4 + 1, k * 4 + 2] })) < d) w += 2.1;
          c[k] += 2;
        }
        sum += out * w;
      }
    }
    return sum;
  }

  function throws(v, melds) {                                      // every kind it could throw, with how far off it leaves us
    const c = MJ.counts(v.hand);
    return kindsIn(c).map(k => { c[k]--; const d = awayC(c, melds); c[k]++; return { k, d }; });
  }
  const danger = (k, gone, v) => {                                 // rough chance that a throw helps someone
    const out = 4 - gone[k];
    if (k >= 27) return out * 0.8;
    let near = 0;
    for (const n of [-2, -1, 1, 2]) if (k + n >= 0 && k + n < 27 && MJ.SUIT(k + n) === MJ.SUIT(k)) near += (4 - gone[k + n]) * 0.25;
    return out * 0.7 + near;
  };

  function chooseThrow(v, level, R) {
    const melds = v.melds[v.seat], c = MJ.counts(v.hand);
    if (level === 'sparrow') {
      const score = k => {
        if (R() < 0.22) return R() * 6;
        let s = (c[k] - 1) * 3;
        if (k < 27) for (const n of [-2, -1, 1, 2]) if (k + n >= 0 && k + n < 27 && MJ.SUIT(k + n) === MJ.SUIT(k) && c[k + n]) s += Math.abs(n) === 1 ? 2 : 1;
        return s + R();
      };
      return kindsIn(c).map(k => ({ k, s: score(k) })).sort((a, b) => a.s - b.s)[0].k;
    }
    const all = throws(v, melds), d = Math.min(...all.map(t => t.d)), tied = all.filter(t => t.d === d);
    if (level === 'rooster') {
      const lone = k => (c[k] > 1 ? 2 : 0) + (k < 27 ? [-2, -1, 1, 2].filter(n => k + n >= 0 && k + n < 27 && MJ.SUIT(k + n) === MJ.SUIT(k) && c[k + n]).length : 0);
      return tied.map(t => ({ k: t.k, s: lone(t.k) + R() * 1.5 })).sort((a, b) => a.s - b.s)[0].k;
    }
    const gone = seen(v), threat = Math.max(...v.melds.map((m, s) => (s === v.seat ? 0 : m.length)));
    if (d >= 4 && (threat >= 3 || v.left < 14)) {                  // too far behind: give nothing away
      return all.map(t => ({ k: t.k, s: danger(t.k, gone, v) + (t.d - d) * 0.4 })).sort((a, b) => a.s - b.s)[0].k;
    }
    const care = threat >= 3 || v.left < 24 ? 0.5 : 0.08;
    return tied.map(t => {
      c[t.k]--;
      const s = promise(c, melds, d, gone, v) - care * danger(t.k, gone, v);
      c[t.k]++;
      return { k: t.k, s };
    }).sort((a, b) => b.s - a.s)[0].k;
  }

  // where a hand of 14 stands after its best throw
  const bestAfter = (ids, melds) => Math.min(...throws({ hand: ids }, melds).map(t => t.d));
  const without = (ids, kinds) => { ids = ids.slice(); for (const k of kinds) ids.splice(ids.findIndex(i => i >> 2 === k), 1); return ids; };

  function decide(v, level, R) {
    const o = v.options, melds = v.melds[v.seat];
    if (o.win) return { a: 'w' };
    if (v.claim) {
      const id = v.claim.id, k = id >> 2;
      if (level === 'sparrow') {
        if (o.kong != null && R() < 0.7) return { a: 'k', k };
        if (o.pung && R() < 0.72) return { a: 'p' };
        if (o.chow && R() < 0.6) return { a: 'c', i: o.chow[Math.floor(R() * o.chow.length)] };
        return { a: 'x' };
      }
      const now = away(v.hand, melds), picks = [];
      if (o.pung) picks.push({ m: { a: 'p' }, d: bestAfter(without(v.hand, [k, k]), melds.concat({ t: 'pung', i: [id, id, id] })), w: 0.1 });
      if (o.kong != null) picks.push({ m: { a: 'k', k }, d: away(without(v.hand, [k, k, k]), melds.concat({ t: 'kong', i: [id, id, id, id] })), w: 0 });
      for (const r of o.chow || []) picks.push({ m: { a: 'c', i: r }, d: bestAfter(without(v.hand, r.map(i => i >> 2)), melds.concat({ t: 'chow', i: [...r, id].sort((a, b) => a - b) })), w: 0.3 });
      picks.sort((a, b) => a.d + a.w - b.d - b.w);
      return picks.length && picks[0].d < now ? picks[0].m : { a: 'x' };
    }
    if (o.kongs) {
      const c = MJ.counts(v.hand);
      for (const k of o.kongs) {
        if (level === 'sparrow') { if (R() < 0.8) return { a: 'k', k }; continue; }
        const hidden = c[k] === 4, after = hidden ? melds.concat({ t: 'hidden', i: [k * 4, k * 4, k * 4, k * 4] }) : melds;
        if (away(without(v.hand, hidden ? [k, k, k, k] : [k]), after) <= bestAfter(v.hand, melds)) return { a: 'k', k };
      }
    }
    const k = chooseThrow(v, level, R);
    // throw the freshly drawn copy if there is a choice; it makes no difference to play
    return { a: 'd', i: v.drawn != null && v.drawn >> 2 === k ? v.drawn : v.hand.find(i => i >> 2 === k) };
  }

  const LEVELS = {
    sparrow: { name: 'Sparrow', skill: 'beginner' },
    rooster: { name: 'Rooster', skill: 'steady' },
    dragon: { name: 'Dragon', skill: 'strong' }
  };
  root.BOTS = { decide, away, LEVELS, throws, _plans: plans };
  if (typeof module === 'object' && module.exports) module.exports = root.BOTS;
})(typeof globalThis === 'object' ? globalThis : this);
