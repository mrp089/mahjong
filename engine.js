/* Mahjong rules engine: pure logic, no page code.
 *
 * Tiles are ids 0-135; id >> 2 is the kind:
 *   0-8 circles 1-9, 9-17 sticks 1-9, 18-26 ten thousands 1-9,
 *   27-30 East South West North, 31-33 red green white.
 * Seats are 0-3 in turn order, so (seat + 1) % 4 plays next.
 *
 * A hand is plain JSON. deal() starts one; options() says what a seat may do now;
 * act() plays one move and returns an error string or null.
 *
 * Moves: {a:'d', i:id} throw a tile      {a:'w'} win
 *        {a:'p'} pung                    {a:'c', i:[id,id]} series with these two
 *        {a:'k', k:kind} kong            {a:'x'} pass
 */
(function (root) {
  'use strict';

  const SUIT = k => (k < 27 ? (k / 9) | 0 : 3);
  const RANK = k => (k < 27 ? (k % 9) + 1 : 0);
  const isEdge = k => k >= 27 || k % 9 === 0 || k % 9 === 8;       // a 1, 9, wind or dragon
  const isTwoEight = k => k < 27 && (k % 9 === 1 || k % 9 === 7);
  const next = (s, n = 1) => (s + n) % 4;

  /* ---------- repeatable shuffling ---------- */
  function rng(seed) {
    let h = 1779033703 ^ String(seed).length;
    for (const c of String(seed)) { h = Math.imul(h ^ c.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
    return function () {
      h = (h + 0x6d2b79f5) | 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- a new hand ---------- */
  function deal(seed, dealer) {
    const r = rng(seed), wall = Array.from({ length: 136 }, (_, i) => i);
    for (let i = 135; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [wall[i], wall[j]] = [wall[j], wall[i]]; }
    const g = {
      seed: String(seed), dealer, wall, head: 0, tail: 136,
      hands: [[], [], [], []], melds: [[], [], [], []], pool: [],
      turn: dealer, phase: 'act', drawn: null, claim: null, step: 0, log: [], result: null
    };
    for (let i = 0; i < 13; i++) for (let p = 0; p < 4; p++) g.hands[next(dealer, p)].push(wall[g.head++]);
    draw(g, dealer);
    return g;
  }

  const left = g => g.tail - g.head;
  function draw(g, seat, fromBack) {
    const id = fromBack ? g.wall[--g.tail] : g.wall[g.head++];
    g.hands[seat].push(id);
    g.drawn = id;
  }
  function note(g, seat, e, id, x) { g.log.push(Object.assign({ s: seat, e }, id == null ? {} : { i: id }, x)); }

  /* ---------- reading a hand ---------- */
  function counts(ids) { const c = new Array(34).fill(0); for (const i of ids) c[i >> 2]++; return c; }
  const isPungLike = m => m.t !== 'chow';
  // the door: a face-up pung or kong taken from someone's discard (a hidden kong does not count)
  const doorOpen = ms => ms.some(m => m.t === 'pung' || m.t === 'kong');

  // every way to read the hidden tiles as `need` sets plus one pair, as {pair, runs}
  function shapes(c, need) {
    const out = [];
    for (let p = 0; p < 34; p++) {
      if (c[p] < 2) continue;
      c[p] -= 2;
      const r = splits(c, need);
      if (r) for (const runs of r) out.push({ pair: p, runs });
      c[p] += 2;
    }
    return out;
  }
  // numbers of series possible when the tiles split exactly into sets, or null
  function splits(c, need) {
    const found = new Set();
    (function go(k, sets, runs) {
      while (k < 34 && !c[k]) k++;
      if (k === 34) { if (sets === need) found.add(runs); return; }
      if (sets >= need) return;
      if (c[k] >= 3) { c[k] -= 3; go(k, sets + 1, runs); c[k] += 3; }
      if (k < 27 && k % 9 < 7 && c[k + 1] && c[k + 2]) {
        c[k]--; c[k + 1]--; c[k + 2]--; go(k, sets + 1, runs + 1); c[k]++; c[k + 1]++; c[k + 2]++;
      }
    })(0, 0, 0);
    return found.size ? [...found] : null;
  }

  /* What stands between this hand and a win.
   * ids: hidden tiles including the winning one. Returns {ok, shape, door, suits:[..], edge, pair} */
  function check(ids, melds) {
    const c = counts(ids), need = 4 - melds.length;
    const suits = [0, 1, 2].filter(s => ids.some(i => SUIT(i >> 2) === s) || melds.some(m => SUIT(m.i[0] >> 2) === s));
    const r = {
      door: doorOpen(melds), suits,
      edge: ids.some(i => isEdge(i >> 2)) || melds.some(m => m.i.some(i => isEdge(i >> 2))),
      shape: false, pair: false, ok: false
    };
    if (ids.length === need * 3 + 2) {
      const all = shapes(c, need), meldsPung = melds.every(isPungLike);
      r.shape = all.length > 0;
      r.pair = all.some(h => !isTwoEight(h.pair) || (h.runs === 0 && meldsPung));
    }
    r.ok = r.shape && r.pair && r.door && suits.length === 3 && r.edge;
    return r;
  }

  /* ---------- what a seat may do ---------- */
  // with four tiles left in hand you may only keep calling towards an all-pung hand
  function mayCall(g, seat, type) {
    if (g.hands[seat].length > 4) return true;
    return type !== 'chow' && g.melds[seat].every(isPungLike);
  }

  // the winning tile may itself be the pung that opens the door
  function opensAndWins(g, seat, id) {
    if (doorOpen(g.melds[seat])) return false;
    const two = g.hands[seat].filter(i => i >> 2 === id >> 2).slice(0, 2);
    if (two.length < 2) return false;
    return check(g.hands[seat].filter(i => !two.includes(i)), g.melds[seat].concat({ t: 'pung', i: two.concat(id) })).ok;
  }

  function claimsOn(g, seat, id, from) {
    const k = id >> 2, hand = g.hands[seat], c = counts(hand), o = {};
    if (check(hand.concat(id), g.melds[seat]).ok || opensAndWins(g, seat, id)) o.win = true;
    if (c[k] >= 2 && mayCall(g, seat, 'pung')) o.pung = true;
    if (c[k] === 3 && left(g) > 0 && mayCall(g, seat, 'kong')) o.kong = k;
    if (seat === next(from) && k < 27 && doorOpen(g.melds[seat]) && mayCall(g, seat, 'chow')) {
      const n = k % 9, runs = [];
      for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]]) {
        if (n + a < 0 || n + b > 8 || n + a > 8) continue;
        if (c[k + a] && c[k + b]) runs.push([hand.find(i => i >> 2 === k + a), hand.find(i => i >> 2 === k + b)]);
      }
      if (runs.length) o.chow = runs;
    }
    return Object.keys(o).length ? o : null;
  }

  function options(g, seat) {
    if (g.phase === 'claim') {
      const o = g.claim.opts[seat];
      return o && !g.claim.ans[seat] ? Object.assign({ pass: true }, o) : null;
    }
    if (g.phase !== 'act' || g.turn !== seat) return null;
    const o = { discard: g.hands[seat].slice() };
    if (g.drawn != null) {
      if (check(g.hands[seat], g.melds[seat]).ok) o.win = true;
      if (left(g) > 0) {
        const c = counts(g.hands[seat]), ks = [];
        const roomy = g.hands[seat].length > 5 || g.melds[seat].every(isPungLike);   // the four-tile limit again
        for (let k = 0; k < 34; k++) if (c[k] === 4 && roomy) ks.push(k);
        for (const m of g.melds[seat]) if (m.t === 'pung' && c[m.i[0] >> 2]) ks.push(m.i[0] >> 2);
        if (ks.length) o.kongs = ks;
      }
    }
    return o;
  }

  // the seats the hand is waiting for
  function waiting(g) {
    if (g.phase === 'act') return [g.turn];
    if (g.phase === 'claim') return [0, 1, 2, 3].filter(s => g.claim.opts[s] && !g.claim.ans[s]);
    return [];
  }

  /* ---------- playing ---------- */
  function take(g, seat, kind, n) {
    const got = [], h = g.hands[seat];
    for (let i = h.length - 1; i >= 0 && got.length < n; i--) if (h[i] >> 2 === kind) got.push(h.splice(i, 1)[0]);
    return got;
  }

  function act(g, seat, m) {
    const o = options(g, seat);
    if (!o) return 'not your move';
    if (g.phase === 'claim') {
      const okay = m.a === 'x' || (m.a === 'w' && o.win) || (m.a === 'p' && o.pung) || (m.a === 'k' && o.kong != null) ||
        (m.a === 'c' && o.chow && o.chow.some(r => r[0] >> 2 === m.i[0] >> 2 && r[1] >> 2 === m.i[1] >> 2));
      if (!okay) return 'you cannot take that';
      g.claim.ans[seat] = m;
      settle(g);
      return null;
    }
    if (m.a === 'w') {
      if (!o.win) return 'not a winning hand yet';
      finish(g, seat, 'draw', null, g.drawn);
      return null;
    }
    if (m.a === 'k') {
      if (!o.kongs || !o.kongs.includes(m.k)) return 'no kong there';
      const pung = g.melds[seat].find(x => x.t === 'pung' && x.i[0] >> 2 === m.k);
      if (!pung) {
        g.melds[seat].push({ t: 'hidden', i: take(g, seat, m.k, 4) });
        note(g, seat, 'hidden', g.melds[seat].at(-1).i[0]);
        draw(g, seat, true);
        g.step++;
        return null;
      }
      const id = take(g, seat, m.k, 1)[0];
      note(g, seat, 'add', id);
      // someone waiting on this very tile may win with it
      g.claim = { id, from: seat, rob: true, opts: {}, ans: {} };
      for (let n = 1; n < 4; n++) {
        const s = next(seat, n);
        if (check(g.hands[s].concat(id), g.melds[s]).ok) g.claim.opts[s] = { win: true };
      }
      g.phase = 'claim'; g.step++;
      settle(g, true);
      return null;
    }
    if (m.a !== 'd') return 'unknown move';
    const at = g.hands[seat].indexOf(m.i);
    if (at < 0) return 'you do not hold that tile';
    const id = g.hands[seat].splice(at, 1)[0];
    g.drawn = null;
    g.pool.push(id);
    note(g, seat, 'throw', id);
    g.claim = { id, from: seat, opts: {}, ans: {} };
    for (let n = 1; n < 4; n++) {
      const s = next(seat, n), c = claimsOn(g, s, id, seat);
      if (c) g.claim.opts[s] = c;
    }
    g.phase = 'claim'; g.step++;
    settle(g, true);
    return null;
  }

  /* Win beats pung and kong, which beat a series; between two winners the next in turn has it.
   * Stops as soon as someone whose answer still matters has not answered. */
  function settle(g, fresh) {
    const { id, from, opts, ans, rob } = g.claim, order = [1, 2, 3].map(n => next(from, n));
    for (const s of order) if (opts[s] && opts[s].win) {
      if (!ans[s]) return;
      if (ans[s].a === 'w') {
        const opening = !rob && opensAndWins(g, s, id);
        if (!rob) g.pool.pop();
        if (opening) g.melds[s].push({ t: 'pung', i: take(g, s, id >> 2, 2).concat(id), from });
        else g.hands[s].push(id);
        return finish(g, s, rob ? 'rob' : 'throw', from, id);
      }
    }
    if (rob) {                                   // nobody robbed it: the kong stands
      const pung = g.melds[from].find(x => x.t === 'pung' && x.i[0] >> 2 === id >> 2);
      pung.t = 'kong'; pung.i.push(id);
      g.claim = null; g.phase = 'act'; g.turn = from;
      draw(g, from, true);
      if (!fresh) g.step++;
      return;
    }
    for (const s of order) if (opts[s] && (opts[s].pung || opts[s].kong != null)) {
      if (!ans[s]) return;
      const a = ans[s].a;
      if (a === 'p' || a === 'k') {
        g.pool.pop();
        g.melds[s].push({ t: a === 'p' ? 'pung' : 'kong', i: take(g, s, id >> 2, a === 'p' ? 2 : 3).concat(id), from });
        note(g, s, a === 'p' ? 'pung' : 'kong', id, { f: from });
        return seated(g, s, a === 'k', fresh);
      }
    }
    const n = order[0];
    if (opts[n] && opts[n].chow) {
      if (!ans[n]) return;
      if (ans[n].a === 'c') {
        const two = ans[n].i.map(x => take(g, n, x >> 2, 1)[0]);
        g.pool.pop();
        g.melds[n].push({ t: 'chow', i: two.concat(id).sort((a, b) => a - b), from, got: id });
        note(g, n, 'chow', id, { f: from });
        return seated(g, n, false, fresh);
      }
    }
    // nobody took it: the next player draws, if there is anything left
    g.claim = null;
    if (!left(g)) { g.phase = 'over'; g.drawn = null; g.result = { draw: true }; note(g, from, 'dry'); return; }
    g.phase = 'act'; g.turn = n;
    draw(g, n);
    if (!fresh) g.step++;
  }
  function seated(g, s, extra, fresh) {
    g.claim = null; g.phase = 'act'; g.turn = s; g.drawn = null;
    if (extra) draw(g, s, true);
    if (!fresh) g.step++;
  }
  function finish(g, seat, how, from, id) {
    g.phase = 'over'; g.claim = null; g.turn = seat;
    g.result = { winner: seat, how, from, i: id };
    note(g, seat, 'win', id, { how, f: from });
  }

  // the dealer keeps the deal after winning or when nobody wins
  const nextDealer = g => (g.result.draw || g.result.winner === g.dealer ? g.dealer : next(g.dealer));

  /* What one player can see: everything the bots are given. */
  function view(g, seat) {
    return {
      seat, hand: g.hands[seat].slice(), melds: g.melds, pool: g.pool, left: left(g),
      sizes: g.hands.map(h => h.length), phase: g.phase, turn: g.turn, drawn: g.turn === seat ? g.drawn : null,
      claim: g.claim && { id: g.claim.id, from: g.claim.from }, options: options(g, seat), step: g.step, seed: g.seed
    };
  }

  const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const HON = ['East', 'South', 'West', 'North', 'Red', 'Green', 'White'];
  const SUITS = ['circles', 'sticks', 'ten thousands'];
  function name(k) {
    if (k >= 27) return HON[k - 27];
    if (k === 9) return 'the chicken';
    const n = RANK(k);
    return n + ' ' + (n === 1 ? ['circle', 'stick', 'ten thousand'][SUIT(k)] : SUITS[SUIT(k)]);
  }
  const label = k => (k >= 27 ? HON[k - 27] : String(RANK(k)));

  root.MJ = { SUIT, RANK, isEdge, isTwoEight, next, rng, deal, left, counts, doorOpen, shapes, check, mayCall, options, waiting, act, nextDealer, view, name, label, NUM, HON, SUITS };
  if (typeof module === 'object' && module.exports) module.exports = root.MJ;
})(typeof globalThis === 'object' ? globalThis : this);
