/* Shared games for the copy of this page that lives on an ordinary website.
 *
 * net.js talks to a small document store. On claude.ai the page is given one. Anywhere else, this file offers the
 * same few calls on top of a Firebase Realtime Database, using nothing but its web addresses:
 *
 *   games/<code>             one per game
 *   moves/<code>/h<n>/<s>    the moves seat s made in hand n; the rules let each step be written once, never changed
 *   locks/<code>             held for a moment while someone sits down
 *
 * There is no list of all games: you see the ones this device started or opened by link.
 */
(function (root) {
  'use strict';
  const url = String(root.MAHJONG_DB || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//.test(url)) return;                          // not set up: practice still works

  const LISTS = ['ids', 'sets', 'i'], STREAMS = 1, CODE = /^[a-z0-9]{8,12}$/;
  // The database doesn't tell {0:…,1:…} from a list, and leaves gaps as null. Turn both back into what was saved.
  function plain(v, key) {
    if (!v || typeof v !== 'object') return v;
    if (LISTS.includes(key)) return Object.values(v);
    const o = {};
    for (const k of Object.keys(v)) if (v[k] != null) o[k] = plain(v[k], k);
    return o;
  }

  async function ask(method, path, body) {
    const stop = new AbortController(), late = setTimeout(() => stop.abort(), 15000);      // never wait forever in silence
    let r;
    try { r = await fetch(url + '/' + path + '.json' + (method === 'GET' ? '' : '?print=silent'), { method, cache: 'no-store', signal: stop.signal, body: body === undefined ? undefined : JSON.stringify(body) }); }
    catch { throw { code: 'unavailable', message: 'no connection' }; }
    finally { clearTimeout(late); }
    if (r.status === 401 || r.status === 403) throw { code: 'refused', message: 'the rules do not allow this' };
    if (!r.ok) throw { code: r.status >= 500 ? 'unavailable' : 'invalid_argument', message: 'status ' + r.status };
    return method === 'GET' ? plain(await r.json()) : null;
  }

  /* ---------- following one place in the database ---------- */
  function place(tree, keys, v) {
    if (!keys.length) return v;
    const o = tree && typeof tree === 'object' ? Object.assign({}, tree) : {}, n = place(o[keys[0]], keys.slice(1), v);
    if (n == null) delete o[keys[0]]; else o[keys[0]] = n;
    return o;
  }
  function follow(path, next) {
    let es = null, tree = null, heard = 0, pause = 1000, timer = null, nap = null, over = false;
    const change = (at, v) => { tree = place(tree, at.split('/').filter(Boolean), v); };
    const shut = () => { clearTimeout(timer); clearTimeout(nap); if (es) es.close(); es = null; };
    const open = () => {
      shut(); if (over) return;
      heard = Date.now(); const me = es = new EventSource(url + '/' + path + '.json');
      const on = (ev, job) => me.addEventListener(ev, e => { if (me !== es) return; heard = Date.now(); pause = 1000; job(e.data && JSON.parse(e.data)); });
      on('put', d => { change(d.path, d.data); next(plain(tree)); });
      on('patch', d => { if (d.data == null) change(d.path, null); else for (const k in d.data) change(d.path + '/' + k, d.data[k]); next(plain(tree)); });
      on('keep-alive', () => {});
      me.onerror = () => { if (me === es && me.readyState === 2) { clearTimeout(timer); timer = setTimeout(open, pause); pause = Math.min(pause * 2, 30000); } };
    };
    // A phone that was asleep comes back with a dead line that doesn't know it yet. And a browser allows only a few
    // lines to one place, so a tab nobody is looking at lets go of its own.
    const wake = () => { if (!over && !document.hidden && (!es || Date.now() - heard > 40000)) open(); };
    const look = () => { clearTimeout(nap); if (document.hidden) nap = setTimeout(shut, 30000); else wake(); };
    const back = () => { if (!document.hidden) open(); };
    document.addEventListener('visibilitychange', look); addEventListener('online', back);
    const pulse = setInterval(wake, 20000);
    open();
    return () => { over = true; shut(); clearInterval(pulse); document.removeEventListener('visibilitychange', look); removeEventListener('online', back); };
  }

  /* ---------- documents ---------- */
  const snap = (id, d) => ({ id, exists: d != null, data: () => (d == null ? undefined : d), metadata: { fromCache: false } });
  const all = docs => ({ docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } });
  const rows = tree => Object.keys(tree || {}).map(id => snap(id, tree[id]));
  const spot = p => { const s = p.split('/'); return s.length < 3 ? p : ['moves'].concat(s.slice(1)).join('/'); };
  // {seats: {1: x}, t: 5} becomes {'seats/1': x, t: 5}, so that only what changed is written
  function flat(d) {
    const o = {};
    for (const k in d) if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) for (const j in d[k]) o[k + '/' + j] = d[k][j]; else o[k] = d[k];
    return o;
  }
  function doc(p) {
    const s = p.split('/'), id = s.at(-1), game = s.length === 2;
    return {
      id, path: p,
      get: async () => snap(id, await ask('GET', spot(p))),
      set: d => (game ? ask('PUT', p, d) : ask('PATCH', spot(p), flat(d))),
      update: d => ask('PATCH', spot(p), flat(d)),
      delete: async () => {
        await ask('DELETE', spot(p));
        if (game) { forget(id); for (const rest of ['moves/', 'locks/']) await ask('DELETE', rest + id).catch(() => {}); }
      },
      acquire: async o => {
        const at = Date.now(), key = 'locks/' + id;
        try { await ask('PUT', key, { h: o.holder, t: { '.sv': 'timestamp' } }); }
        catch (e) { if (e.code === 'refused') return { acquired: false }; throw e; }
        // hand it on as soon as you're done, unless it has nearly run out and may be someone else's by then
        return { acquired: true, letGo: () => { if (Date.now() - at < 1200) ask('DELETE', key).catch(() => {}); } };
      }
    };
  }
  function collection(c) {
    return {
      path: c, get: async () => all(rows(await ask('GET', spot(c)))),
      onSnapshot: (next, fail) => (c === 'games' ? watchKnown(next, fail) : follow(spot(c), t => next(all(rows(t)))))
    };
  }

  /* ---------- the games this device knows ---------- */
  const read = () => { try { return JSON.parse(localStorage.getItem('mj.known') || '[]').filter(c => CODE.test(c)); } catch { return []; } };
  const save = l => { try { localStorage.setItem('mj.known', JSON.stringify(l.slice(0, 12))); } catch { /* private window */ } known = l.slice(0, 12); };
  let known = read(), tell = null;
  const games = {}, stops = {}, looking = new Set();
  const report = () => { if (tell && !looking.size) tell(all(known.filter(c => games[c]).map(c => snap(c, games[c])))); };
  function forget(c) { if (stops[c]) stops[c](); delete stops[c]; delete games[c]; save(known.filter(x => x !== c)); report(); }
  function got(c, g) {
    looking.delete(c);
    if (g) { games[c] = g; report(); } else if (games[c] || known.includes(c)) forget(c); else report();
  }
  // the game opened last is followed live, older ones are read now and then
  function attend(c) {
    if (stops[c]) return;
    looking.add(c);
    if (known.indexOf(c) < STREAMS) stops[c] = follow('games/' + c, g => got(c, g));
    else ask('GET', 'games/' + c).then(g => got(c, g), () => { looking.delete(c); report(); });
  }
  const refresh = () => { if (tell && !document.hidden) for (const c of known) if (!stops[c]) ask('GET', 'games/' + c).then(g => got(c, g), () => {}); };
  function watchKnown(next) {
    tell = next; known.forEach(attend); report();
    const again = setInterval(refresh, 60000); document.addEventListener('visibilitychange', refresh);
    return () => { tell = null; clearInterval(again); document.removeEventListener('visibilitychange', refresh); for (const c in stops) { stops[c](); delete stops[c]; } };
  }
  function know(c) {
    if (!CODE.test(c)) return;
    if (known[0] !== c) save([c].concat(known.filter(x => x !== c)));
    for (const x of known.slice(STREAMS)) if (stops[x]) { stops[x](); delete stops[x]; }
    if (tell) attend(c);
  }

  root.Cloud = { use: async n => (n === 'db' ? { doc, collection } : null), know, looking: c => looking.has(c), letters: 8 };
})(window);
