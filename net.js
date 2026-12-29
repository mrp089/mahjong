/* Games with friends, kept in the page's shared storage so nobody has to be online together.
 *
 *   games/<code>            one document per game: seats and names, seed, dealer, which hand, tally
 *   games/<code>/h<n>/<s>   the moves seat s made in hand n, as {m: {<step>: move}}
 *
 * The deal comes from the seed and every page replays the same moves, so the moves are all that is stored.
 * Each seat writes only its own document, which is what lets several people answer at once.
 *
 * On claude.ai the page is given its storage. On an ordinary website cloud.js provides the same calls.
 */
(function (root) {
  'use strict';
  const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window: fine */ } };
  const drop = k => { try { localStorage.removeItem(k); } catch { /* the same */ } };
  const rand = (n, set) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => set[b % set.length]).join('');

  const host = root.claude && root.claude.use ? root.claude : root.Cloud || null;
  let db = null, uid = null, may = null, ready = null;
  const line = {};

  function start() {
    return ready || (ready = (async () => {
      if (!host) return false;
      const user = await host.use('user').catch(() => null);
      db = await host.use('db').catch(() => null);
      if (!db) return false;
      uid = (user && await user.id()) || read('mj.uid');
      if (!uid) { uid = 'x' + rand(12, 'abcdefghijkmnpqrstuvwxyz23456789'); keep('mj.uid', uid); }
      may = user ? await user.can('data.write') : null;            // false: may look but not save
      return true;
    })());
  }

  // one write at a time per document, and one second try when the service hiccups
  function write(path, job) {
    const go = async () => {
      try { return await job(db.doc(path)); }
      catch (e) {
        if (!e || e.code !== 'unavailable') throw e;
        await new Promise(r => setTimeout(r, 500 + Math.random() * 700));
        return job(db.doc(path));
      }
    };
    return (line[path] = (line[path] || Promise.resolve()).then(go, go));
  }

  const claimSeat = (code, seat) => keep('mj.seat.' + code, seat);
  const clean = n => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 16);
  const seatOf = g => {
    const mine = read('mj.seat.' + g.code);                       // chosen by hand on this device, -1 for nobody
    if (mine != null && (+mine < 0 || g.seats[mine])) return +mine;
    for (let s = 0; s < 4; s++) if (g.seats[s] && g.seats[s].u === uid) return s;
    return -1;
  };

  function watchGames(next, fail) {
    return db.collection('games').onSnapshot(q => {
      const all = q.docs.map(d => Object.assign({ code: d.id, seats: {} }, d.data())).filter(g => g.v === 1);
      for (const g of all) if (g.state === 'playing') for (let s = 0; s < 4; s++) if (!g.seats[s]) g.seats[s] = { n: 'Player ' + (s + 1), b: 'rooster' };
      next(all, q.metadata.fromCache);
    }, fail);
  }

  async function create() {
    const code = rand(host.letters || 5, 'abcdefghjkmnpqrstuvwxyz23456789'), now = Date.now();
    await write('games/' + code, d => d.set({
      v: 1, at: now, t: now, state: 'open', seed: rand(14, 'abcdefghijklmnopqrstuvwxyz0123456789'),
      seats: {}, hand: 0, dealer: 0, wins: { 0: 0, 1: 0, 2: 0, 3: 0 }, wait: {}
    }));
    return code;
  }

  // Two people may tap at the same moment, so take a short lock and look again before changing a game.
  function locked(code, job) {
    return write('games/' + code, async d => {
      let got;
      for (let n = 0; !(got = await d.acquire({ holder: uid + ':' + rand(5, 'abcdefgh'), ttlMs: 1500 })).acquired; n++) {
        if (n > 7) throw { code: 'busy' };
        await new Promise(r => setTimeout(r, 450 + Math.random() * 300));
      }
      try {
        const s = await d.get(), change = s.exists && job(Object.assign({ seats: {} }, s.data()));
        for (const c of change ? [].concat(change) : []) await d.update(Object.assign({ t: Date.now() }, c));
        return !!change;
      } catch (e) { if (e && e.code === 'refused') return false; throw e; }                        // someone was a moment faster
      finally { if (got.letGo) got.letGo(); }
    });
  }
  // Sit down: on a free chair or, once the game is running, on a bot's, which leaves you its tiles. If you have a
  // chair already, only the name on it changes. A chair with somebody on it can't be rewritten, only emptied first.
  async function join(code, name, chairFor) {
    const n = clean(name), ok = await locked(code, g => {
      const own = [0, 1, 2, 3].find(s => g.seats[s] && g.seats[s].u === uid), at = own == null ? chairFor(g, n) : own;
      if (at < 0 || [0, 1, 2, 3].some(s => s !== own && g.seats[s] && !g.seats[s].b && g.seats[s].n.toLowerCase() === n.toLowerCase())) return null;
      const full = g.state === 'open' && [0, 1, 2, 3].every(s => s === at || g.seats[s]);
      const down = Object.assign({ seats: { [at]: { n, u: uid } } }, full ? opening(g) : {});
      return g.seats[at] ? [{ seats: { [at]: null } }, down] : down;
    });
    if (ok) drop('mj.seat.' + code);                              // from here on you are known by the seat itself
    return ok;
  }
  // The wrong name? Before the game starts your chair is free again, later on you only pick another name on this device.
  async function stand(g) {
    const s = seatOf(g), mine = x => x.state === 'open' && x.seats[s] && x.seats[s].u === uid;
    if (mine(g)) await locked(g.code, x => (mine(x) ? { seats: { [s]: null } } : null));
    claimSeat(g.code, -1);
  }
  function opening(g) {
    const dealer = Math.floor(root.MJ.rng(g.seed + '/first')() * 4);
    return { state: 'playing', hand: 0, dealer, wait: { 0: 0, 1: 0, 2: 0, 3: 0, [dealer]: 1 } };
  }
  // bots keep the chairs of those who aren't here yet
  const begin = (code, level, nameFor) => locked(code, g => {
    if (g.state !== 'open') return null;
    const seats = {}, all = Object.assign({}, g.seats);
    for (let s = 0; s < 4; s++) if (!all[s]) all[s] = seats[s] = { n: nameFor(all, s), b: level };
    return Object.assign({ seats }, opening(g));
  });

  function watchHand(code, hand, next, fail) {
    return db.collection('games/' + code + '/h' + hand).onSnapshot(q => {
      const moves = {};
      q.docs.forEach(d => { moves[d.id] = (d.data() || {}).m || {}; });
      next(moves, q.metadata.fromCache);
    }, fail);
  }

  // the same, read once: used to look after games that aren't open on this screen
  async function readHand(g) {
    const moves = {}, q = await db.collection('games/' + g.code + '/h' + g.hand).get();
    q.docs.forEach(d => { moves[d.id] = (d.data() || {}).m || {}; });
    return moves;
  }

  // `moves` is {<step>: move}. A step already played stays as it is, so an old tab can't rewrite history.
  function move(code, hand, seat, moves, own) {
    return write('games/' + code + '/h' + hand + '/' + seat, async d => {
      const now = await d.get(), had = (now.exists && now.data().m) || {}, m = {};
      if (!now.exists && now.metadata && now.metadata.fromCache) throw { code: 'unavailable' };
      for (const k in moves) if (!had[k]) m[k] = Object.assign({ t: Date.now() }, moves[k]);
      if (!Object.keys(m).length) { if (own) throw { code: 'done' }; return; }
      try { if (now.exists) await d.update({ m }); else await d.set({ m }); }
      catch (e) { if (!e || e.code !== 'refused') throw e; if (own) throw { code: 'done' }; }      // someone was a moment faster
    });
  }

  // play the stored moves back on a fresh deal; `last` is when the newest one was made
  function replay(g, moves) {
    const h = root.MJ.deal(g.seed + '/' + g.hand, g.dealer);
    h.last = 0;
    for (let more = true; more;) {
      more = false;
      for (const s of root.MJ.waiting(h)) {
        const m = moves[s] && moves[s][h.step];
        if (!m) continue;
        const n = h.log.length;
        if (root.MJ.act(h, s, m)) continue;                        // doesn't fit this hand: ignore it
        if (m.away) for (const e of h.log.slice(n)) if (e.s === s) e.away = true;
        h.last = Math.max(h.last, m.t || 0); more = true; break;
      }
    }
    return h;
  }

  // whose turn it is, for the list of games
  const waits = h => { const w = root.MJ.waiting(h), out = {}; for (let s = 0; s < 4; s++) out[s] = w.includes(s) ? 1 : 0; return out; };
  const isMarked = (g, h) => { const w = waits(h); return [0, 1, 2, 3].every(s => !!w[s] === !!(g.wait && g.wait[s])); };
  function mark(code, h, moved) { return write('games/' + code, d => d.update(moved ? { wait: waits(h), t: Date.now() } : { wait: waits(h) })); }

  function nextHand(g, h) {
    const r = h.result, wins = Object.assign({}, g.wins);
    if (!r.draw) wins[r.winner] = (wins[r.winner] || 0) + 1;
    const dealer = root.MJ.nextDealer(h), wait = { 0: 0, 1: 0, 2: 0, 3: 0, [dealer]: 1 };
    // every field is always written, because an update merges into what was there before
    const last = r.draw ? { hand: g.hand, draw: true, winner: null, how: null, from: null, i: null, ids: [], sets: [] }
      : { hand: g.hand, draw: false, winner: r.winner, how: r.how, from: r.from, i: r.i, ids: h.hands[r.winner], sets: h.melds[r.winner].map(m => m.i.join(' ')) };
    if (g.hand > 0) for (let s = 0; s < 4; s++) write('games/' + g.code + '/h' + (g.hand - 1) + '/' + s, d => d.delete()).catch(() => {});
    return locked(g.code, now => (now.hand === g.hand ? { hand: g.hand + 1, dealer, wins, wait, last } : null));
  }

  async function remove(g) {
    for (const h of [g.hand - 1, g.hand]) if (h >= 0) for (let s = 0; s < 4; s++) await write('games/' + g.code + '/h' + h + '/' + s, d => d.delete()).catch(() => {});
    return write('games/' + g.code, d => d.delete());
  }

  root.Net = {
    start, watchGames, watchHand, readHand, create, join, stand, begin, move, replay, mark, isMarked, nextHand, remove, seatOf, clean,
    claimSeat,
    know: code => host && host.know && host.know(code), looking: code => !!(host && host.looking && host.looking(code)),
    get uid() { return uid; }, get mayWrite() { return may; }, get on() { return !!db; }
  };
})(typeof globalThis === 'object' ? globalThis : this);
