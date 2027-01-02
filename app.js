/* The page: start screen, table, practice, friends, learning page.
 * Rules live in engine.js, bots in bots.js, names in names.js, shared games in net.js. */
(function () {
  'use strict';
  const CLAUDE = !!(window.claude && window.claude.use);           // on claude.ai, or on an ordinary website?
  const PAGE = CLAUDE ? 'https://claude.ai/artifact/VGGkY924ffB8ht2qQEahcH' : location.origin + location.pathname.replace(/index\.html$/, '');     // where friends find this page
  const HOUR = 3600e3, CLAIM_WAIT = HOUR, TURN_WAIT = 6 * HOUR;    // after this, others may play for someone away

  const PEOPLE = ['Martin', 'Eileen', 'Eddy', 'Peter', 'Linda'];   // who usually plays
  const FOUR = ['Martin', 'Eddy', 'Eileen', 'Peter'];              // seats 0 to 3: from seat 0, Peter sits left, Eileen across, Eddy right

  const $ = id => document.getElementById(id);
  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const k in props || {}) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'on') n.addEventListener('click', v);
      else if (k === 'cls') n.className = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.flat().filter(k => k != null && k !== false));
    return n;
  };
  const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; };
  const TICK = 'M4 13l5 5L20 6', DASH = 'M5 12h14', EAR = 'M4 9.5v5h3.5L12 19V5L7.5 9.5H4zM16 9a4 4 0 010 6M18.6 6.2a8 8 0 010 11.6';
  const store = {
    get(k, d) { try { const v = localStorage.getItem('mj.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('mj.' + k, JSON.stringify(v)); } catch { /* private window */ } },
    del(k) { try { localStorage.removeItem('mj.' + k); } catch { /* fine */ } }
  };
  const list = (a, w = 'and') => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' ' + w + ' ' + a.at(-1));
  let toastT;
  function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { $('toast').hidden = true; }, 2600); }

  /* ---------- settings ---------- */
  // Help at the table is set apart for practice and for games with friends, where labels and tips stay off until someone
  // wants them. A tapped tile tells and says its name in both.
  const set = Object.assign({ labels: true, check: true, voice: true, labels2: false, check2: false, voice2: true }, store.get('settings', {}));
  const which = k => (view === 'game' ? k + '2' : k), helps = k => set[which(k)];
  function showSettings() {
    document.body.classList.toggle('labels', helps('labels'));
    const sw = { labels: helps('labels'), setLabels: set.labels, setCheck: set.check, setVoice: set.voice, setLabels2: set.labels2, setCheck2: set.check2, setVoice2: set.voice2 };
    for (const id in sw) if ($(id)) $(id).setAttribute('aria-checked', sw[id]);
  }
  function applySettings() { showSettings(); store.set('settings', set); if (T) render(); }
  const flip = k => () => { set[k] = !set[k]; applySettings(); };

  /* ---------- tiles ---------- */
  // Pictures and recordings are fetched once, early, and kept. One that is only asked for later
  // (when labels are switched off, say) may no longer be reachable, and the tiles would vanish.
  async function kept(file) {
    for (let n = 0; n < 4; n++) {
      try { const r = await fetch(file); if (r.ok) return URL.createObjectURL(await r.blob()); } catch { /* try again */ }
      await new Promise(r => setTimeout(r, 500 * (n + 1)));
    }
    return null;
  }
  Promise.all([kept('tiles.webp?v=10'), kept('tiles-labels.webp?v=10')]).then(([plain, marked]) => {
    const css = [];                                                // if one of the two can't be had, the other stands in for it
    const dim = u => `.t.old{background-image:linear-gradient(rgba(18,15,18,.4),rgba(18,15,18,.4)),url(${u})}`;
    if (plain) css.push(`.t{background-image:url(${plain})}` + dim(plain)); else if (marked) css.push(`.t{background-image:url(${marked});aspect-ratio:94/146}` + dim(marked));
    if (marked) css.push(`.labels .t.big{background-image:url(${marked})}`); else if (plain) css.push(`.labels .t.big{background-image:url(${plain});aspect-ratio:94/138}`);
    document.head.append(el('style', null, css.join('')));
  });
  const BACK = 34;
  const at = k => { const c = k < 27 ? k % 9 : k === BACK ? 7 : k - 27, r = k < 9 ? 0 : k < 18 ? 1 : k < 27 ? 3 : 2; return `--x:${c * 12.5}%;--y:${(r * 100 / 3).toFixed(4)}%`; };
  const tile = (k, cls, more) => el('span', Object.assign({ cls: 't ' + (cls || ''), style: at(k), role: 'img', 'aria-label': k === BACK ? 'face-down tile' : MJ.name(k), 'data-k': k === BACK ? null : k }, more));
  const mineTile = (i, cls, up) => el('button', { cls: 't big ' + cls, style: at(i >> 2), type: 'button', 'aria-label': MJ.name(i >> 2), 'aria-pressed': String(up), 'data-i': i });
  const setOf = (m, stack) => el('span', { cls: 'set' + (stack && m.t !== 'chow' ? ' pile' : '') }, m.i.map((i, n) => tile(m.t === 'hidden' && (n === 0 || (n === 3 && !stack)) ? BACK : i >> 2)));
  const byKind = ids => ids.slice().sort((a, b) => (a >> 2) - (b >> 2) || a - b);

  /* ---------- the open case on the start screen ---------- */
  // Packed like the real one: a top row lying on its side with the dice, then rows with a few tiles face down.
  const code = c => (c === '--' ? BACK : c[0] === 'c' ? +c[1] - 1 : c[0] === 's' ? +c[1] + 8 : c[0] === 'm' ? +c[1] + 17 : 27 + ['we', 'ws', 'ww', 'wn', 'dr', 'dg', 'dw'].indexOf(c));
  const rows = t => t.split('/').map(r => r.trim().split(/\s+/).map(code));
  const SIDE = rows('m5 m5 dw dg c7 c9 -- -- c6 m7')[0];
  const WIDE = rows(`-- -- -- -- c9 m6 s5 dw ws ww dg ww / -- c8 s5 s4 -- wn dg ws dw s2 ww -- / c4 c5 s7 -- dr m2 s2 c1 m3 c5 dg we / m9 s8 m6 m4 m5 s7 c7 s1 c3 ww -- dr / we s8 we s2 c7 c2 -- -- c3 c8 s5 c3 / s3 m8 -- c6 s6 m1 s1 dr c1 m7 s9 m2`);
  const SLIM = rows(`c9 -- m6 s5 dw ws ww / c8 s4 wn c1 -- s2 dg / m9 s8 -- s1 m5 s7 c3 / dr m2 c7 -- m3 c5 we / -- c2 we s9 m4 -- dr / c4 m7 s3 dg -- c6 m8 / s6 -- c1 ws m1 s1 --`);
  function packCase() {
    const box = $('tray'), room = box.parentElement, W = room.clientWidth, H = room.clientHeight;
    if (!W || $('home').hidden) return;
    // tiles about 48 wide, and as many whole rows as fit with little leather left over
    let fit = null;
    for (let n = Math.max(5, Math.floor(W / 62)); n <= Math.min(12, Math.max(5, Math.floor(W / 44))); n++) {
      const w = (W - 12) / n, r = Math.min(WIDE.length, Math.floor((H - 12 - w * 1.13) / (w * 1.3))); if (r < 1) continue;
      const left = H - 12 - w * (1.13 + 1.3 * r) + Math.abs(w - 48) * 1.5; if (!fit || left < fit.left) fit = { n, w, r, left };
    }
    fit = fit || { n: 7, w: (W - 12) / 7, r: 1 };
    const { n, w, r } = fit, flat = (k, turn) => el('i', { cls: 'lay ' + turn }, el('i', { cls: 't', style: at(k) })), many = Math.floor((n - 1.7) / 1.275);
    box.style.setProperty('--w', w.toFixed(2) + 'px');
    box.replaceChildren(
      el('div', { cls: 'row side' }, SIDE.slice(0, many).map((k, i) => flat(k, i % 2 ? 'r' : 'l')), el('img', { src: 'dice.svg', alt: '' })),
      ...(n > 7 ? WIDE : SLIM).slice(0, r).map(R => el('div', { cls: 'row' }, R.slice(0, n).map(k => el('i', { cls: 't', style: at(k) })))));
  }
  new ResizeObserver(packCase).observe(document.querySelector('.well'));

  /* ---------- the table ---------- */
  let T = null;            // what is on the table: {mode, g, me, names, bots, hand, wins, desk, watch, game}
  let pick = null, tip = null, advice = '', best = null, lastSeen = null, setsSeen = '';

  const who = s => (s === T.me && !T.watch ? 'You' : T.names[s]);
  const whom = s => (s === T.me && !T.watch ? 'you' : T.names[s]);
  function tell(e) {                                               // for the list of moves in the menu
    const n = e.i == null ? '' : MJ.name(e.i >> 2), W = who(e.s) + (e.away ? ' (played by a bot)' : '');
    switch (e.e) {
      case 'throw': return `${W} threw ${n}`;
      case 'pung': return `${W} took ${n} from ${whom(e.f)} for a pung`;
      case 'kong': return `${W} took ${n} from ${whom(e.f)} for a kong`;
      case 'chow': return `${W} took ${n} from ${whom(e.f)} for a series`;
      case 'hidden': return `${W} laid a kong of ${n}`;
      case 'add': return `${W} made a kong of ${n}`;
      case 'win': return e.how === 'draw' ? `${W} drew ${n} and won` : `${W} won with ${n} from ${whom(e.f)}`;
      default: return 'The tiles ran out';
    }
  }

  function render() {
    if (!T || $('table').hidden) return;
    const { g, me } = T, w = MJ.waiting(g), opts = T.watch ? null : MJ.options(g, me);
    if (pick != null && !g.hands[me].includes(pick)) pick = null;
    $('where').textContent = T.mode === 'practice' ? 'Practice' : T.watch ? 'Watching' : cur && cur.saving ? 'Saving' : 'With friends';
    $('left').textContent = MJ.left(g) + ' left';

    // The three others: on the left who plays before you, on the right who plays after you.
    // A honey frame is whose turn it is, a white one who threw the tile on offer.
    const now = g.melds.map(m => m.map(x => x.i.length).join('')).join('|'), was = setsSeen.split('|');
    $('foes').replaceChildren(...[3, 2, 1].map(d => {
      const s = MJ.next(me, d), n = g.hands[s].length, grew = setsSeen && was[s] !== now.split('|')[s];
      return el('div', { cls: 'foe' + (g.phase === 'over' ? '' : g.phase === 'claim' && g.claim.from === s ? ' from' : w.includes(s) ? ' on' : '') },
        el('b', null, el('span', null, T.names[s]), T.mode === 'friends' && T.bots[s] ? el('small', null, 'bot') : null), s === g.dealer ? el('em', null, 'Dealer') : null,
        el('div', { cls: 'backs', role: 'img', 'aria-label': n + ' tiles in hand' }, Array.from({ length: n }, () => el('i'))),
        el('div', { cls: 'sets' + (grew ? ' grew' : '') }, g.melds[s].map(m => setOf(m, true))));
    }));
    setsSeen = now;

    // tiles thrown before your own last throw step back a little, so what's new stands out
    let since = 0, taken = 0;                                     // a taken tile is the one thrown just before
    for (let n = g.log.length - 1; n >= 0 && !(g.log[n].e === 'throw' && g.log[n].s === me); n--) {
      if (g.log[n].e !== 'throw') taken += ['pung', 'chow', 'kong'].includes(g.log[n].e) || g.log[n].how === 'throw'; else if (taken) taken--; else since++;
    }
    const newest = g.pool.at(-1), fresh = newest !== lastSeen, old = T.watch ? 0 : g.pool.length - since;
    $('pool').replaceChildren(...g.pool.map((i, n) => tile(i >> 2, (n < old ? 'old' : '') + (n === g.pool.length - 1 ? ' last' + (fresh ? ' pop' : '') : ''))));
    lastSeen = newest;

    const sets = g.melds[me];
    $('mine').replaceChildren(...sets.map(m => setOf(m)));
    $('mine').style.setProperty('--w', (sets.length > 3 ? 25 : 29) + 'px');
    $('ask').replaceChildren(...ask(g, me, opts, w), me === g.dealer && !T.watch ? el('em', null, 'Dealer') : '');

    if (drag) { drag.late = true; return fit(); }                  // never pull a tile out from under a finger
    const drew = g.turn === me ? g.drawn : null, act = opts && opts.discard, spots = whereTilesAre();
    $('hand').classList.toggle('off', !act);
    $('hand').replaceChildren(...(T.watch ? g.hands[me].map(() => tile(BACK)) : inOrder(g, me).map(i => mineTile(i, (i === pick ? ' up' : '') + (i === drew ? ' new' : '') + (i === tip ? ' tip' : ''), i === pick))));
    fit(); glide(spots);
  }

  /* ---------- keeping your tiles in order ---------- */
  // They sort themselves, with a fresh tile at the end, until you move one. From then on they stay where you
  // put them, and Sort puts everything back in order, fresh tile included.
  function inOrder(g, me) {
    const ids = g.hands[me], d = T.desk, drew = g.turn === me ? g.drawn : null;
    if (d.own) return d.order = d.order.filter(i => ids.includes(i)).concat(byKind(ids.filter(i => !d.order.includes(i))));
    const o = byKind(ids), n = drew == null || drew === d.tucked ? -1 : o.indexOf(drew);
    if (n >= 0) o.push(o.splice(n, 1)[0]);
    return o;
  }
  function saveDesk() { if (T.mode === 'practice') savePractice(); else store.set('desk.' + T.game.code, Object.assign({ hand: T.hand }, T.desk)); }
  function sort() { T.desk.own = false; T.desk.order = []; T.desk.tucked = T.g.turn === T.me ? T.g.drawn : null; saveDesk(); render(); }

  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const whereTilesAre = () => new Map([...$('hand').children].map(n => [n.dataset.i, [n.offsetLeft, n.offsetTop]]));
  function glide(spots) {                                          // let tiles slide to their new places
    if (still.matches) return;
    for (const n of $('hand').children) {
      const p = spots.get(n.dataset.i); if (!p || (drag && drag.t === n)) continue;
      const x = p[0] - n.offsetLeft, y = p[1] - n.offsetTop;
      if ((x || y) && n.animate) n.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 170, easing: 'ease-out' });
    }
  }

  let drag = null, dropped = false;
  $('hand').addEventListener('pointerdown', e => {
    const t = e.target.closest('button.t'); if (!t || !T || T.watch || e.button || drag) return;
    drag = { t, id: e.pointerId, x: e.clientX, y: e.clientY, on: false, late: false };
  });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const t = drag.t, box = $('hand').getBoundingClientRect();
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return;
      drag.on = true; drag.gx = drag.x - box.left - t.offsetLeft; drag.gy = drag.y - box.top - t.offsetTop; t.classList.add('held');
    }
    // the tile under your finger makes room; the held one stays in the page so the browser keeps following it
    const x = e.clientX - box.left, y = e.clientY - box.top, all = [...$('hand').children], from = all.indexOf(t);
    const to = all.findIndex(n => n !== t && x >= n.offsetLeft - 2 && x <= n.offsetLeft + n.offsetWidth + 2 && y >= n.offsetTop - 2 && y <= n.offsetTop + n.offsetHeight + 2);
    if (to >= 0) {
      const spots = whereTilesAre();
      if (to > from) for (let n = from + 1; n <= to; n++) t.before(all[n]); else for (let n = from - 1; n >= to; n--) t.after(all[n]);
      glide(spots);
    }
    t.style.translate = `${x - drag.gx - t.offsetLeft}px ${y - drag.gy - t.offsetTop}px`;
  });
  function drop(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (d.on) {
      T.desk.order = [...$('hand').children].map(n => +n.dataset.i); T.desk.own = true; saveDesk();
      d.t.classList.remove('held'); d.t.style.translate = '';
      dropped = true; setTimeout(() => { dropped = false; }, 60);  // the click that ends a drag is not a tap
    }
    if (d.on || d.late) setTimeout(render, 0);
  }
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  $('hand').addEventListener('click', e => {
    const t = e.target.closest('button.t'); if (!t || dropped || !T) return;
    const i = +t.dataset.i, o = MJ.options(T.g, T.me);
    if (o && o.discard) tap(i); else sayName(i >> 2);
  });

  function waitsFor(ids, melds) {
    const c = MJ.counts(ids), out = [];
    for (let k = 0; k < 34; k++) {
      if (c[k] > 3) continue;
      if (MJ.check(ids.concat(k * 4), melds).ok) out.push(k);
      else if (c[k] >= 2 && !MJ.doorOpen(melds)) {
        let n = 2; const rest = ids.filter(i => i >> 2 !== k || n-- <= 0);
        if (MJ.check(rest, melds.concat({ t: 'pung', i: [k * 4, k * 4, k * 4] })).ok) out.push(k);
      }
    }
    return out;
  }
  let known = { key: '' };                                         // the last hand judged, so a tap needn't redo the sums
  const either = ks => list([0, 1, 2].flatMap(s => {              // "4 or 7 circles" rather than "4 circles or 7 circles"
    const r = ks.filter(k => k < 27 && Math.floor(k / 9) === s);
    return r.length > 1 ? [list(r.map(k => String(k % 9 + 1)), 'or') + ' ' + MJ.SUITS[s]] : r.map(MJ.name);
  }).concat(ks.filter(k => k > 26).map(MJ.name)), 'or');
  function needs(g, me) {
    if (!helps('check') || T.watch || g.phase === 'over') return null;
    const ids = g.hands[me], ms = g.melds[me], key = ids.join() + '|' + ms.length + MJ.doorOpen(ms);
    if (known.key !== key) known = { key, node: judge(ids, ms) };
    return known.node;
  }
  function judge(ids, ms) {
    const c = MJ.check(ids, ms), full = ids.length % 3 === 2;
    const item = (ok, text) => el('span', { cls: ok ? 'y' : '' }, svg(ok ? TICK : DASH), text);
    const missing = [0, 1, 2].filter(s => !c.suits.includes(s)).map(s => MJ.SUITS[s]);
    const d = full ? (c.ok ? 0 : Math.min(...BOTS.throws({ hand: ids }, ms).map(t => t.d))) : BOTS.away(ids, ms);
    let far = d === 0 ? 'Complete' : d + ' to go';
    if (d === 1 && !full) { const k = waitsFor(ids, ms); if (k.length) far = 'Waiting for ' + either(k); }
    return el('div', { cls: 'need' }, item(c.door, 'Door'), item(!missing.length, missing.length ? 'No ' + list(missing, 'or') : '3 suits'), item(c.edge, '1, 9 or honor'), item(d <= 1, far));
  }

  /* the bar above your tiles: what you can do now */
  const chinese = k => { const n = NAMES.of(k); return el('p', { cls: 'was' }, el('span', { cls: 'han', lang: 'zh' }, n.h), ' ' + n.p); };
  const big = t => t[0].toUpperCase() + t.slice(1);
  function ask(g, me, o, w) {
    const p = (cls, t) => el('p', { cls }, t), b = (t, on, cls) => el('button', { cls: 'btn s ' + (cls || ''), type: 'button', on }, t);
    const words = (...x) => el('div', { cls: 'words' }, x), acts = [], row = () => el('div', { cls: 'acts' }, acts), good = a => (best === a ? ' tip' : '');
    if (g.phase === 'over') {
      acts.push(b('Result', () => showResult(), 'honey'));
      return [words(p('now', g.result.draw ? 'Nobody wins' : g.result.winner === me && !T.watch ? 'You win!' : T.names[g.result.winner] + ' wins')), row()];
    }
    if (o && g.phase === 'claim') {
      const id = g.claim.id, k = id >> 2;
      if (o.win) acts.push(b('Win', () => play({ a: 'w' }), 'red' + good('w')));
      if (o.kong != null) acts.push(b('Kong', () => play({ a: 'k', k }), 'honey' + good('k')));
      if (o.pung) acts.push(b('Pung', () => play({ a: 'p' }), 'honey' + good('p')));
      for (const r of o.chow || []) {
        const three = byKind(r.concat(id)), name = three.map(i => MJ.RANK(i >> 2)).join(' ');
        acts.push(el('button', { cls: 'btn s honey run' + good('c' + name), type: 'button', 'aria-label': 'Series ' + name, on: () => play({ a: 'c', i: r }) }, 'Series', el('span', { cls: 'set' }, three.map(i => tile(i >> 2)))));
      }
      acts.push(b('Pass', () => play({ a: 'x' }), good('x')));
      if (T.mode === 'practice') acts.push(b('Hint', hint, 'ghost'));
      return [tile(k, 'big thrown'), el('div', { cls: 'words offer' }, p('now', o.win ? 'You can win!' : big(MJ.name(k))), helps('labels') ? chinese(k) : null, row())];
    }
    if (o) {
      if (o.win) acts.push(b('Win', () => play({ a: 'w' }), 'red' + good('w')));
      for (const k of o.kongs || []) acts.push(b('Kong of ' + MJ.name(k), () => play({ a: 'k', k }), 'honey' + good('k')));
      acts.push(b('Sort', sort));
      if (pick != null) {
        acts.push(b('Throw', () => play({ a: 'd', i: pick }), o.win ? '' : 'honey'));
        return [words(p('now', big(MJ.name(pick >> 2))), chinese(pick >> 2)), row()];
      }
      if (T.mode === 'practice') acts.push(b('Hint', hint));
      const c = helps('check') && !o.win && g.drawn != null && MJ.check(g.hands[me], g.melds[me]);
      const stuck = c && c.shape ? (!c.door ? 'Complete, but the door is closed' : c.suits.length < 3 ? 'Complete, but a suit is missing' : !c.edge ? 'Complete, but no 1, 9 or honor' : 'Complete, but the pair is 2s or 8s') : '';
      return [words(p('now', o.win ? 'You can win!' : advice || stuck || 'Your turn'), needs(g, me)), row()];
    }
    // nothing for you to do
    const people = w.filter(s => !T.bots[s]);
    if (people.length) acts.push(b('Remind', () => remind(people), 'honey'));
    if (people.length && !T.watch && Date.now() - (g.last || T.game.t) > (g.phase === 'claim' ? CLAIM_WAIT : TURN_WAIT)) for (const s of people) acts.push(b('Play for ' + T.names[s], () => standIn(s)));
    if (!T.watch) acts.unshift(b('Sort', sort));
    else if (T.bots.some(Boolean) && Net.mayWrite !== false) acts.unshift(b('Join', askWho, 'honey'));
    return [words(people.length ? p('now', 'Waiting for ' + list(people.map(s => T.names[s]))) : null, needs(g, me)), row()];
  }

  function tap(i) { tip = best = null; advice = ''; if (pick === i) return play({ a: 'd', i }); pick = i; hear(i >> 2); render(); }
  function sayName(k) { const n = NAMES.of(k); toast(`${n.h} ${n.p}: ${MJ.name(k)}`); hear(k); }
  function hear(k) {                                               // a tapped tile says its name
    if (!T || !helps('voice')) return;
    if (lit) { lit.classList.remove('on'); lit = null; }
    const c = NAMES.of(k).clip; sound.src = voice[c] || 'audio/' + c + '.mp3'; sound.play().catch(() => { /* the name is on the screen too */ });
  }
  // any face-up tile tells you its name
  $('table').addEventListener('click', e => { const k = e.target.dataset && e.target.dataset.k; if (k != null) sayName(+k); });
  $('resultBody').addEventListener('click', e => { const k = e.target.dataset && e.target.dataset.k; if (k != null) hear(+k); });
  function hint() {                                                // what the strongest bot would do, shown on the tile or button itself
    const v = MJ.view(T.g, T.me), m = BOTS.decide(v, 'dragon', MJ.rng(v.seed + v.step));
    if (m.a === 'd') { tip = m.i; advice = 'Throw ' + MJ.name(m.i >> 2); }
    else best = m.a === 'c' ? 'c' + byKind(m.i.concat(T.g.claim.id)).map(i => MJ.RANK(i >> 2)).join(' ') : m.a;
    render();
  }

  // size the tiles so the hand fits in one or two rows and every thrown tile stays visible
  function fit() {
    if (!T || $('table').hidden) return;
    const W = $('hand').clientWidth, per = W > 690 ? 14 : 7, r = $('table').style;
    r.setProperty('--hw', Math.min(innerHeight < 480 ? 42 : 62, (W - 3 * (per - 1)) / per - 0.05).toFixed(2) + 'px');
    const box = $('poolbox'), n = Math.max(24, Math.ceil(T.g.pool.length / 6) * 6);
    let pw = 46;
    while (pw > 16 && Math.floor((box.clientWidth - 5) / (pw + 3)) * Math.floor((box.clientHeight - 5) / (pw * 138 / 94 + 3)) < n) pw -= 0.5;   // 8 px of edge, 3 between
    r.setProperty('--pw', pw + 'px');
    box.scrollTop = $('pool').offsetHeight - box.clientHeight;      // on a tiny screen, keep the newest in sight
  }
  new ResizeObserver(fit).observe($('table'));

  function play(m) {
    pick = tip = best = null; advice = '';
    if (T.mode === 'practice') { const e = MJ.act(T.g, 0, m); if (e) return toast(e); return drive(); }
    sendMove(T.me, m);
  }

  /* ---------- the end of a hand ---------- */
  function resultView(r, names, me, wins, then) {
    const won = !r.draw, mine = r.winner === me, W = mine ? 'You' : names[r.winner];
    const body = [el('h2', null, r.draw ? 'Nobody wins' : mine ? 'You win!' : W + ' wins')];
    body.push(el('p', null, r.draw ? 'The tiles ran out' : big(MJ.name(r.i >> 2)) + (r.how === 'draw' ? ', drawn from the wall' : r.how === 'rob' ? ', taken from ' + (r.from === me ? 'your' : names[r.from] + '’s') + ' kong' : ', thrown by ' + (r.from === me ? 'you' : names[r.from]))));
    if (won) body.push(el('div', { cls: 'win' }, r.sets.map(s => el('span', { cls: 'set' }, s.map(i => tile(i >> 2, i === r.i ? 'hit' : '')))), grouped(r.ids).map(s => el('span', { cls: 'set' }, s.map(i => tile(i >> 2, i === r.i ? 'hit' : ''))))));
    body.push(el('div', { cls: 'tally', 'aria-label': 'Hands won' }, [0, 1, 2, 3].map(n => MJ.next(Math.max(me, 0), n)).map(s => el('div', null, el('b', null, String((wins[s] || 0) + (won && r.winner === s ? 1 : 0))), el('span', null, names[s])))));
    if (r.all) body.push(el('details', null, el('summary', null, 'See everyone’s tiles'), el('div', { cls: 'reveal' }, r.all.map((h, s) => s === r.winner ? null : el('div', null, el('small', null, names[s]), el('div', { cls: 'win' }, h.sets.map(x => el('span', { cls: 'set' }, x.map(i => tile(i >> 2)))), el('span', { cls: 'set' }, byKind(h.ids).map(i => tile(i >> 2)))))))));
    body.push(...then);
    $('resultBody').replaceChildren(...body);
    if (!$('result').open) $('result').showModal();
  }
  // lay the hidden tiles out as the sets and pair they form
  function grouped(ids) {
    const left = byKind(ids);
    const pull = ks => { const c = left.slice(), out = []; for (const k of ks) { const n = c.findIndex(i => i >> 2 === k); if (n < 0) return null; out.push(c.splice(n, 1)[0]); } return [c, out]; };
    const go = (L, pair) => {
      if (!L.length) return [];
      const k = L[0] >> 2, tries = [[k, k, k]]; if (k < 27 && k % 9 < 7) tries.push([k, k + 1, k + 2]); if (!pair) tries.push([k, k]);
      for (const t of tries) { left.length = 0; left.push(...L); const r = pull(t); if (!r) continue; const rest = go(r[0], pair || t.length === 2); if (rest) return [r[1], ...rest]; }
      return null;
    };
    const L = left.slice(); return go(L, false) || [L];
  }
  const everyone = g => g.hands.map((ids, s) => ({ ids, sets: g.melds[s].map(m => m.i) }));

  function showResult() {
    const g = T.g, r = g.result, res = Object.assign({}, r, r.draw ? {} : { ids: g.hands[r.winner], sets: g.melds[r.winner].map(m => m.i) });
    if (T.mode === 'practice') {
      res.all = everyone(g);
      return resultView(res, T.names, 0, T.wins, [el('button', { cls: 'btn honey', type: 'button', on: () => { $('result').close(); nextPractice(); } }, 'Deal the next hand'), el('button', { cls: 'btn', type: 'button', on: () => { $('result').close(); location.hash = 'home'; } }, 'Stop here')]);
    }
    store.set('seen.' + T.game.code, T.game.hand);
    const code = T.game.code, hand = T.game.hand;
    resultView(res, T.names, T.watch ? -1 : T.me, T.wins, [
      T.watch ? null : el('button', { cls: 'btn honey', type: 'button', on: () => { $('result').close(); if (cur && cur.game.code === code && cur.game.hand === hand) Net.nextHand(cur.game, cur.h).catch(oops); } }, 'Deal the next hand'),
      el('button', { cls: 'btn', type: 'button', on: () => $('result').close() }, 'Look at the table')].filter(Boolean));
  }

  /* ---------- practice ---------- */
  let clock = null;
  const LV = BOTS.LEVELS;
  const myName = () => store.get('name', '') || FOUR[0];
  function seatNames() {                                           // you first, then right, across, left; no name twice
    const out = [myName()], own = store.get('names', {});
    for (const s of [1, 2, 3]) { const n = own[s] || FOUR[s]; out[s] = out.includes(n) ? null : n; }
    for (const s of [1, 2, 3]) if (!out[s]) out[s] = PEOPLE.find(n => !out.includes(n)) || 'Player ' + (s + 1);
    return out;
  }
  function toTable(p) { T = { mode: 'practice', g: p.g, me: 0, names: p.names || seatNames(), bots: [null, ...p.levels.slice(1)], levels: p.levels, hand: p.hand, wins: p.wins, desk: p.desk || { own: false, order: [] } }; setsSeen = ''; }
  const savePractice = () => store.set('practice', { v: 1, g: T.g, names: T.names, levels: T.levels, hand: T.hand, wins: T.wins, desk: T.desk });
  function newPractice(levels) {
    const seed = Math.random().toString(36).slice(2) + Date.now().toString(36);
    toTable({ g: MJ.deal(seed, Math.floor(Math.random() * 4)), names: seatNames(), levels, hand: 0, wins: [0, 0, 0, 0] });
    savePractice(); location.hash = 'practice'; if (view === 'practice') show('practice');
  }
  function nextPractice() {
    const g = T.g; if (!g.result) return;
    if (!g.result.draw) T.wins[g.result.winner]++;
    T.hand++; T.g = MJ.deal(g.seed.split('/')[0] + '/' + T.hand, MJ.nextDealer(g));
    T.desk = { own: false, order: [] }; lastSeen = null; setsSeen = ''; drive();
  }
  function drive() {
    clearTimeout(clock);
    if (!T || T.mode !== 'practice') return;
    savePractice(); render();
    if (view !== 'practice') return;
    const g = T.g, w = MJ.waiting(g).filter(s => s !== 0);
    if (g.phase === 'over') { clock = setTimeout(showResult, 1100); return; }
    if (!w.length) return;                                         // your move
    clock = setTimeout(() => {
      for (const s of w) if (MJ.options(g, s)) {                   // an earlier answer may have settled it
        const e = MJ.act(g, s, BOTS.decide(MJ.view(g, s), T.levels[s], MJ.rng(g.seed + ':' + g.step + ':' + s)));
        if (e) throw new Error(e);
        if (g.phase !== 'claim') break;
      }
      drive();
    }, g.phase === 'claim' ? 420 : 820);
  }
  const SKILL = l => big(LV[l].skill);
  function chooseBots() {
    const old = store.get('levels', ['sparrow', 'rooster', 'dragon']), names = seatNames();       // left, across, right
    const who = (s, where) => el('label', { cls: 'nm', for: 'nm' + s }, Object.assign(el('input', { id: 'nm' + s, maxlength: 16, autocomplete: 'off' }), { value: names[s] }), el('small', null, where));
    $('seats').replaceChildren(...[3, 2, 1].map((s, n) => el('fieldset', { cls: 'pick' }, who(s, ['on your left', 'across', 'on your right'][n]),
      el('div', null, Object.keys(LV).map(l => el('label', null, Object.assign(el('input', { type: 'radio', name: 'bot' + n, value: l, id: `bot${n}-${l}` }), { checked: old[n] === l }), SKILL(l)))))), who(0, 'you'));
    $('setup').showModal();
  }
  $('deal').setAttribute('autofocus', '');                         // opening the sheet must not open the keyboard
  $('deal').addEventListener('click', () => {
    $('setup').close();
    const v = [0, 1, 2].map(n => $('seats').querySelector(`[name=bot${n}]:checked`).value), names = {};
    for (const s of [1, 2, 3]) names[s] = Net.clean($('nm' + s).value);
    store.set('name', Net.clean($('nm0').value)); store.set('names', names); store.set('levels', v); newPractice([null, v[2], v[1], v[0]]);
  });

  /* ---------- friends ---------- */
  let games = null, joined = false, trouble = '', cur = null, stopHand = null;
  const oops = e => toast(CLAUDE && e && (e.code === 'invalid_argument' || e.code === 'not_granted') ? 'This page can’t save that for you yet. You need an Editor invitation.' : e && e.code === 'refused' ? 'The database refused that. Its rules may need another look.' : 'That didn’t save. Check your connection and try again.');
  const nameOf = (g, s) => (g.seats[s] ? g.seats[s].n + (g.seats[s].b ? ' (bot)' : '') : 'Free seat');
  const same = (a, b) => a.toLowerCase() === b.toLowerCase(), ALL = [0, 1, 2, 3];
  const real = g => ALL.filter(s => g.seats[s] && !g.seats[s].b);                                    // chairs with a person on them
  // the chair for a name: a bot's by that name, the usual one, or whichever is to be had
  function chairFor(g, n) {
    const can = ALL.filter(s => !g.seats[s] || g.seats[s].b), pick = [can.find(s => g.seats[s] && same(g.seats[s].n, n)), can.find(s => same(FOUR[s], n)), can.at(-1)];
    return pick.find(s => s != null) ?? -1;
  }
  // bots borrow the names of people who aren't here
  function botName(seats, s) {
    const off = PEOPLE.filter(n => !ALL.some(x => seats[x] && same(seats[x].n, n)));
    return off.find(n => n === FOUR[s]) || off.find(n => !FOUR.some((f, x) => f === n && !seats[x])) || off[0] || 'Player ' + (s + 1);
  }
  const party = (g, me) => list([0, 1, 2, 3].filter(s => s !== me && g.seats[s]).map(s => nameOf(g, s)));
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };

  async function connect() {
    if (joined) return; joined = true;
    const ok = await Net.start();
    if (!ok) { trouble = 'none'; return drawLobby(); }
    Net.watchGames((g, cached) => { games = g.sort((a, b) => b.t - a.t); trouble = ''; drawLobby(); if (view === 'home') drawResume(); openGame(); if (!cached) lookAfter(); }, () => { trouble = 'lost'; drawLobby(); });
    setTimeout(() => { if (!games) { trouble = 'slow'; drawLobby(); } }, 10000);
  }

  function needName(id) { const n = Net.clean($(id).value); if (!n) { $(id).focus(); toast('Type your name first'); } return n; }

  // Put new content in, but leave a field someone is typing in exactly where it is.
  function fill(box, kids) {
    const f = document.activeElement, keep = f && box.contains(f) && f.closest('label');
    const i = keep && keep.parentNode === box ? kids.findIndex(k => k.tagName === 'LABEL' && k.htmlFor === keep.htmlFor) : -1;
    if (i < 0) return box.replaceChildren(...kids);
    for (const n of [...box.childNodes]) if (n !== keep) n.remove();
    keep.before(...kids.slice(0, i)); keep.after(...kids.slice(i + 1));
  }

  function drawLobby() {
    if (view !== 'friends' && view !== 'game') return;
    const box = $('lobby'), p = t => el('p', null, t), note = (...k) => el('div', { cls: 'note' }, k);
    if (!games) return fill(box, [note(p(trouble === 'none' && !CLAUDE ? 'Playing together isn’t switched on for this page yet. Practicing and the tile names work.' : trouble === 'none' ? 'Games with friends need everyone to be signed in to Claude, and this page can’t tell who you are right now. Sign in and open the page again, or practice with the bots meanwhile.' : trouble ? 'The shared games can’t be reached right now. This page keeps trying.' : 'Looking for games'))]);
    const code = view === 'game' ? gameCode : null, g = code && games.find(x => x.code === code);
    if (code && !g && Net.looking(code)) return fill(box, [note(p('Looking for this game'))]);
    if (code && !g) return fill(box, [note(p('That game isn’t here. It may have been removed.'), el('a', { cls: 'btn', href: '#friends' }, 'See all games'))]);
    const look = Net.mayWrite === false ? [note(p('You can look at games here, but not play yet. Ask the person who shared this page to invite you as an Editor.'))] : [];
    if (g) return fill(box, look.concat(room(g)));
    const mine = games.filter(x => Net.seatOf(x) >= 0), open = games.filter(x => Net.seatOf(x) < 0 && real(x).length < 4);
    const row = x => {
      const me = Net.seatOf(x), n = [0, 1, 2, 3].filter(s => x.seats[s]).length, turn = x.state === 'playing' && me >= 0 && x.wait && x.wait[me];
      const on = list([0, 1, 2, 3].filter(s => x.wait && x.wait[s]).map(s => nameOf(x, s))) || 'the next hand';
      return el('a', { cls: 'game', href: '#g-' + x.code }, el('strong', null, party(x, me) ? 'With ' + party(x, me) : me < 0 ? 'Empty table' : 'New game'), el('span', null, me < 0 && x.state === 'playing' ? 'Started, with room for you' : x.state === 'open' ? `${n} of 4 seats taken` : turn ? 'Last move ' + ago(x.t) : `Waiting for ${on}, ${ago(x.t)}`), el('em', { cls: turn ? 'me' : '' }, me < 0 ? 'Join' : x.state === 'open' ? 'Open' : turn ? 'Your turn' : 'Look'));
    };
    fill(box, look.concat([
      mine.length ? el('section', null, el('h2', null, 'Your games'), mine.map(row)) : null,
      open.length ? el('section', null, el('h2', null, 'Games you can join'), open.map(row)) : null,
      el('button', { cls: 'btn honey', type: 'button', id: 'newGame', on: once(async () => { location.hash = 'g-' + await Net.create(); }) }, 'Start a new game'),
      ...(CLAUDE ? [] : [codeField(), el('button', { cls: 'btn', type: 'button', id: 'openCode', on: openCode }, 'Open this game')]),
      el('small', null, 'Everyone plays whenever they have a moment, and the game waits. If someone is gone for hours, you can let a bot play their move.')].filter(Boolean)));
  }

  // without a list of everyone's games, a link or its code is the way in
  const codeField = () => el('label', { cls: 'field', for: 'code' }, 'Got a link or a game code?', el('input', { id: 'code', maxlength: 200, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'go' }));
  function openCode() {
    const m = /(?:#g-|^)([a-z0-9]{8,12})$/.exec($('code').value.trim().toLowerCase());
    if (m) location.hash = 'g-' + m[1]; else { $('code').focus(); toast('Paste the link you were sent'); }
  }

  // while something is being saved, its button can't be pressed again
  const once = job => async e => { const t = e.currentTarget; t.disabled = true; try { await job(); } catch (x) { oops(x); } t.disabled = false; };

  // Anyone without a chair is asked for a name, before the game starts and also later, while a bot can still make room.
  const asks = g => Net.seatOf(g) < 0 && Net.mayWrite !== false && !store.get('onlook.' + g.code) && (!CLAUDE || real(g).length < 4);
  let typing = false;
  function whoAreYou(g) {
    const small = t => el('small', null, t), here = real(g), on = g.state === 'playing', room = here.length < 4, own = ALL.some(s => g.seats[s] && g.seats[s].u === Net.uid), names = PEOPLE.concat(here.map(s => g.seats[s].n).filter(n => !PEOPLE.some(p => same(p, n))));
    const sit = async n => { if (!await Net.join(g.code, n, chairFor)) return toast('Someone was faster. Try another name.'); store.set('name', n); store.set('seen.' + g.code, g.hand - 1); typing = false; openGame(); };
    const typed = async () => { const n = needName('joinName'); if (!n) return; const s = here.find(x => same(g.seats[x].n, n)); if (s != null) return toast(g.seats[s].n + ' is already here. Tap that name if it’s you.'); await sit(n); };
    return [
      el('h2', null, 'Who are you?'),
      on ? el('p', null, own ? 'Pick the right name. You keep your seat and your tiles.' : room ? 'The game has started, but you can still join. A bot makes room and leaves you its tiles.' : 'All four seats are taken.') : null,
      el('div', { cls: 'chairs' }, names.map(n => {
        const s = here.find(x => same(g.seats[x].n, n));
        if (s != null) return CLAUDE ? el('div', { cls: 'chair' }, g.seats[s].n, small('Here')) : el('button', { cls: 'chair here', type: 'button', on: () => { Net.claimSeat(g.code, s); openGame(); } }, g.seats[s].n, small('Here. Is this you?'));
        return room || own ? el('button', { cls: 'chair', type: 'button', on: once(() => sit(n)) }, n, small('Tap to sit down')) : null;
      }), room || own ? el('button', { cls: 'chair', type: 'button', id: 'otherName', on: () => { typing = true; drawLobby(); $('joinName').focus(); } }, 'Another name', small('Tap to type it')) : null),
      ...(typing && (room || own) ? [el('label', { cls: 'field', for: 'joinName' }, 'Your name', el('input', { id: 'joinName', maxlength: 16, autocomplete: 'nickname', enterkeyhint: 'go' })), el('button', { cls: 'btn honey', type: 'button', id: 'joinOther', on: once(typed) }, 'Sit down')] : []),
      on ? el('button', { cls: 'link', type: 'button', id: 'watch', on: () => { store.set('onlook.' + g.code, 1); openGame(); } }, 'Just watch') : null].filter(Boolean);
  }

  // the waiting room, before all four seats are taken
  function room(g) {
    const me = Net.seatOf(g), out = [], small = t => el('small', null, t);
    if (me < 0) return whoAreYou(g);
    const here = real(g), free = 4 - here.length;
    out.push(el('h2', null, `Waiting for ${['', 'one', 'two', 'three'][free]} more`));
    out.push(el('div', { cls: 'chairs' }, here.map(s => el('div', { cls: 'chair' }, g.seats[s].n, small(s === me ? 'You' : 'Here'))), Array.from({ length: free }, () => el('div', { cls: 'chair free' }, 'Free seat'))));
    const invite = () => send(`Join our mahjong game: `, g.code, 'Link copied'), link = el('button', { cls: 'btn honey', type: 'button', on: invite }, canShare ? 'Send the link' : 'Copy the link');
    if (CLAUDE) {
      const share = document.createElement('claude-share'); share.hidden = true;      // opens Claude's own sharing sheet
      share.append(el('button', { cls: 'btn', type: 'button' }, 'Open sharing'));
      out.push(el('section', null, el('h2', null, 'Bring your friends'),
        el('ol', { cls: 'steps' },
          el('li', null, el('p', null, el('b', null, 'Give them access, once. '), 'In Share, add each friend’s email address and choose Editor. They sign in to Claude to play. A free account is enough.'), share),
          el('li', null, el('p', null, el('b', null, 'Send them this game. '), 'They open the link and tap their name.'), link))));
    } else out.push(el('section', null, el('h2', null, 'Bring your friends'), el('p', null, 'Send them this game. They open the link and tap their name, no account needed.'), link, el('small', null, 'Game code: ' + g.code)));
    out.push(
      el('section', null, el('h2', null, 'Don’t want to wait?'), el('p', null, 'Bots can play until the others are here. They make room for anyone who opens the link later.'), el('button', { cls: 'btn', type: 'button', id: 'startBots', on: () => startWithBots(g, free) }, 'Start with bots')),
      el('div', { cls: 'links' }, el('button', { cls: 'link', type: 'button', id: 'stand', on: once(async () => { await Net.stand(g); drawLobby(); }) }, `Not ${g.seats[me].n}?`), el('button', { cls: 'link', type: 'button', on: () => dropGame(g) }, 'Remove this game')));
    return out;
  }
  function sheet(title, close, ...body) {
    $('moreTitle').textContent = title; $('moreClose').textContent = close; $('moreBody').replaceChildren(...body);
    if (!$('more').open) $('more').showModal();
  }
  function startWithBots(g, free) {
    sheet('Start with bots?', 'Keep waiting', el('p', null, `The game starts now, with ${free === 1 ? 'a bot in the free seat' : 'bots in the ' + ['', '', 'two', 'three'][free] + ' free seats'}. How good should ${free === 1 ? 'it' : 'they'} be?`),
      el('div', { cls: 'acts start-with', style: 'margin-top:14px' }, Object.keys(LV).map(l => el('button', { cls: 'btn s', type: 'button', on: once(async () => { await Net.begin(g.code, l, botName); $('more').close(); }) }, SKILL(l)))));
  }
  function dropGame(g) {
    sheet('Remove this game?', 'Keep the game', el('p', null, 'It disappears for everyone and can’t be brought back.'),
      el('button', { cls: 'btn red', type: 'button', style: 'margin-top:14px', on: () => { $('more').close(); Net.remove(g).then(() => { toast('Game removed'); location.hash = 'friends'; }).catch(oops); } }, 'Remove it'));
  }

  /* open the game named in the address: waiting room or table */
  function openGame() {
    if (view !== 'game' || !games) return;
    const g = games.find(x => x.code === gameCode);
    if (!g || g.state !== 'playing' || asks(g)) { leaveHand(); clearTable(); $('friends').hidden = false; $('table').hidden = true; return drawLobby(); }
    $('friends').hidden = true; $('table').hidden = false;
    if (cur && cur.game.code === g.code && cur.game.hand === g.hand) { cur.game = g; if (cur.h) follow(); return; }
    if (!cur || cur.game.code !== g.code) clearTable();              // the next hand of the same game may take over smoothly
    leaveHand();
    const kept = store.get('desk.' + g.code), here = cur = { game: g, moves: {}, mine: {}, h: null, sure: false, desk: kept && kept.hand === g.hand ? kept : { own: false, order: [] } }; lastSeen = null; setsSeen = ''; pick = tip = best = null; advice = '';
    const last = g.last, seen = store.get('seen.' + g.code, -1);
    if (last && last.hand === g.hand - 1 && seen < last.hand) lastHand(g, last);
    stopHand = Net.watchHand(g.code, g.hand, (m, cached) => { if (cur === here) { cur.moves = m; cur.sure = !cached; follow(); } }, () => toast('Lost the connection to this game'));
  }
  // nobody else's tiles may stay in sight while the next table loads
  function clearTable() { for (const id of ['foes', 'pool', 'mine', 'ask', 'hand']) $(id).replaceChildren(); $('where').textContent = $('left').textContent = ''; }
  function leaveHand() { if (stopHand) stopHand(); stopHand = null; cur = null; clearTimeout(tidyT); if (T && T.mode === 'friends') T = null; }
  function lastHand(g, last) {                                     // you were away when the last hand ended
    store.set('seen.' + g.code, last.hand);
    const me = Net.seatOf(g), wins = Object.assign({}, g.wins); if (!last.draw) wins[last.winner]--;
    resultView(Object.assign({}, last, { sets: (last.sets || []).map(s => s.split(' ').map(Number)) }), [0, 1, 2, 3].map(s => g.seats[s].n), me, wins, [el('button', { cls: 'btn honey', type: 'button', on: () => $('result').close() }, 'On to the next hand')]);
  }

  // stored moves plus the ones you just made, which may still be on their way
  function follow() {
    const g = cur.game, all = {}, me = Net.seatOf(g);
    for (let s = 0; s < 4; s++) all[s] = Object.assign({}, cur.mine[s], cur.moves[s]);
    const h = cur.h = Net.replay(g, all), first = !T || T.mode !== 'friends' || T.game.code !== g.code || T.hand !== g.hand, was = first ? '' : T.g.phase;
    T = { mode: 'friends', g: h, me: Math.max(me, 0), watch: me < 0, names: [0, 1, 2, 3].map(s => g.seats[s].n), bots: [0, 1, 2, 3].map(s => (g.seats[s] && g.seats[s].b) || null), hand: g.hand, wins: g.wins, game: g, desk: cur.desk };
    const sig = JSON.stringify([h.step, h.phase, h.claim, g.seats, g.wins, me]);
    if (first || sig !== cur.sig) { cur.sig = sig; render(); }          // redrawing under someone’s finger would lose the tap
    if (h.phase === 'over' && cur.sure && store.get('seen.' + g.code, -1) < g.hand && !$('result').open && !cur.told) { cur.told = true; const c = cur; setTimeout(() => { if (cur === c && T && T.g.phase === 'over') showResult(); }, was === 'act' || was === 'claim' ? 900 : 0); }
    if (me >= 0 && cur.sure) tidy();
  }

  // Bots answer at once. Their choice depends only on the hand, so it's the same whoever works it out.
  function botTurns(g, h) {
    const out = {};
    for (;;) {
      const s = MJ.waiting(h).find(x => g.seats[x] && g.seats[x].b), step = h.step;
      if (s == null) return out;
      const m = BOTS.decide(MJ.view(h, s), g.seats[s].b, MJ.rng(h.seed + ':' + step + ':' + s)), e = MJ.act(h, s, m);
      if (e) throw new Error(e);
      (out[s] = out[s] || {})[step] = m;
    }
  }
  const saveBots = (g, moves) => Promise.all(Object.keys(moves).map(s => Net.move(g.code, g.hand, +s, moves[s])));

  async function sendMove(seat, m) {
    const c = cur, g = c.game, h = structuredClone(c.h), step = h.step, note = (s, k, x) => { (c.mine[s] = c.mine[s] || {})[k] = x; };
    const e = MJ.act(h, seat, m); if (e) return toast(e);
    const bots = botTurns(g, h);
    note(seat, step, m); for (const s in bots) for (const k in bots[s]) note(s, k, bots[s][k]);
    c.saving = (c.saving || 0) + 1; follow();                      // show it now, save it meanwhile
    try {
      await Net.move(g.code, g.hand, seat, { [step]: m }, true);
      await saveBots(g, bots);
      await Net.mark(g.code, h, true);
      c.saving--; if (cur === c && T) render();
    } catch (x) {
      c.saving--; c.mine = {}; c.sig = ''; if (cur === c) follow();
      if (x && x.code === 'done') toast('That move had already been made'); else oops(x);
    }
  }
  const standIn = s => sendMove(s, Object.assign(BOTS.decide(MJ.view(cur.h, s), 'rooster', MJ.rng('away' + cur.h.step)), { away: 1 }));

  // Someone may have closed the page before the bots had moved or before the list was brought up to date.
  // Any page that notices puts it right, once.
  let tidyT = null; const tidied = new Set();
  function tidy() {
    clearTimeout(tidyT);
    const c = cur, h = structuredClone(c.h), bots = botTurns(c.game, h);
    if (!Object.keys(bots).length && Net.isMarked(c.game, h)) return;
    tidyT = setTimeout(() => { if (cur === c && !Object.keys(c.mine).some(s => Object.keys(c.mine[s]).some(k => !(c.moves[s] && c.moves[s][k])))) putRight(c.game, h, bots); }, 900 + Math.random() * 1200);
  }
  async function putRight(g, h, bots) {
    const key = [g.code, g.hand, h.step, MJ.waiting(h).join('')].join(':');
    if (tidied.has(key)) return; tidied.add(key);
    try { await saveBots(g, bots); await Net.mark(g.code, h, Object.keys(bots).length > 0); } catch { tidied.delete(key); }
  }
  const lookedAt = new Set();
  async function lookAfter() {                                     // the games that aren't open right now
    for (const g of games) {
      const key = g.code + ':' + g.hand;
      if (g.state !== 'playing' || Net.seatOf(g) < 0 || lookedAt.has(key) || (cur && cur.game.code === g.code)) continue;
      lookedAt.add(key);
      try { const h = Net.replay(g, await Net.readHand(g)), bots = botTurns(g, h); if (Object.keys(bots).length || !Net.isMarked(g, h)) await putRight(g, h, bots); } catch { /* next visit */ }
    }
  }
  // an ordinary website can open the phone's own share sheet, straight to the group chat; claude.ai can only copy
  const canShare = !CLAUDE && !!navigator.share;
  function send(text, code, done) {
    const url = PAGE + '#g-' + code;
    if (canShare) navigator.share({ text: text + url }).catch(e => { if (e.name !== 'AbortError') copy(text + url, done); });
    else copy(text + url, done);
  }
  const remind = people => send(`Your turn in our mahjong game, ${list(people.map(s => T.names[s]))}: `, T.game.code, 'Copied. Paste it into your group chat.');
  function copy(text, done) {
    const byHand = () => { const a = el('textarea', { rows: 4, readonly: true, id: 'copyText' }); a.value = text; sheet('Copy this', 'Done', a); a.select(); };
    try { navigator.clipboard.writeText(text).then(() => toast(done), byHand); } catch { byHand(); }
  }

  const askWho = () => { $('more').close(); store.set('onlook.' + T.game.code, 0); openGame(); };        // back to "Who are you?"
  const iAm = s => { Net.claimSeat(T.game.code, s); follow(); };
  function tableMenu() {
    const g = T.g, body = [];
    body.push(el('ol', { cls: 'log' }, g.log.length ? g.log.slice().reverse().map(e => el('li', null, tell(e))) : el('li', null, 'No moves yet')));
    const acts = [el('a', { cls: 'btn s', href: '#rules', on: () => $('more').close() }, 'Rules'), el('a', { cls: 'btn s', href: '#strategy', on: () => $('more').close() }, 'Strategy'), el('button', { cls: 'btn s', type: 'button', on: () => { $('more').close(); $('settings').showModal(); } }, 'Settings')];
    if (T.mode === 'practice') acts.push(el('button', { cls: 'btn s', type: 'button', on: () => { $('more').close(); chooseBots(); } }, 'New game'));
    else {
      acts.push(el('button', { cls: 'btn s', type: 'button', on: () => send('Our mahjong game: ', T.game.code, 'Link copied') }, canShare ? 'Send the link' : 'Copy the link'));
      if (T.watch && CLAUDE) for (const s of ALL) if (!T.bots[s]) acts.push(el('button', { cls: 'btn s', type: 'button', on: () => { $('more').close(); iAm(s); } }, 'I’m ' + T.names[s]));
      if (T.watch && (!CLAUDE || T.bots.some(Boolean)) && Net.mayWrite !== false) acts.push(el('button', { cls: 'btn s', type: 'button', on: askWho }, 'I’m playing too'));
      if (!T.watch && !(CLAUDE && T.game.seats[T.me].u === Net.uid)) acts.push(el('button', { cls: 'btn s', type: 'button', on: () => Net.stand(T.game).then(askWho) }, 'I’m not ' + T.names[T.me]));
      if (!T.watch) acts.push(el('button', { cls: 'btn s', type: 'button', on: () => dropGame(T.game) }, 'Remove game'));
    }
    body.push(el('div', { cls: 'acts', style: 'margin-top:14px' }, acts));
    sheet('This hand', 'Back to the table', ...body);
  }

  /* ---------- learning the names ---------- */
  const sound = new Audio(), voice = {}; let lit = null;
  async function keepVoices(clips) {                               // fetched while you read, then kept like the tiles
    const todo = [...new Set(clips)].filter(c => !voice[c]), next = async () => { for (let c; (c = todo.shift());) voice[c] = await kept('audio/' + c + '.mp3'); };
    await Promise.all([next(), next(), next(), next()]);
  }
  sound.addEventListener('ended', () => { if (lit) lit.classList.remove('on'); });
  function speak(clip, node) {
    if (lit) lit.classList.remove('on');
    lit = node; node.classList.add('on');
    sound.src = voice[clip] || 'audio/' + clip + '.mp3';
    sound.play().catch(e => { node.classList.remove('on'); if (e.name !== 'AbortError') toast('The recording can’t play here'); });
  }
  function drawLesson() {
    if ($('lesson').childElementCount) return;
    const clips = [], N = NAMES, say = (o, ...kids) => { clips.push(o.clip); const b = el('button', { cls: 'say', type: 'button', on: () => speak(o.clip, b) }, svg(EAR), ...kids); return b; };
    const card = (k, o, cls) => { clips.push(o.clip); const b = el('button', { cls: 'card ' + (cls || ''), type: 'button', on: () => { b.classList.add('seen'); speak(o.clip, b); } }, k == null ? null : tile(k), el('span', { cls: 'han w', lang: 'zh' }, o.h), el('span', { cls: 'p w' }, o.p), el('span', { cls: 's w' }, o.s), o.en ? el('span', { cls: 'en w' }, o.en) : null); return b; };
    const head = (title, ...kids) => el('div', { cls: 'head' }, el('h2', null, title), ...kids);
    const small = o => [el('span', { cls: 'han', lang: 'zh' }, o.h), el('span', null, o.p)];
    const suit = (n, lead) => { const s = N.SUITS[n]; return el('section', null, head(s.title, say(s, ...small(s))), el('p', null, lead), el('div', { cls: 'cards' }, Array.from({ length: 9 }, (_, i) => { const k = n * 9 + i, o = N.of(k); return card(k, k === 9 ? o : { h: o.h, p: o.p, s: o.s, clip: o.clip }); }))); };
    $('lesson').replaceChildren(
      el('section', null, el('p', null, 'Tap anything to hear it. Mandarin has four tones, and the mark over the vowel shows which one:'), el('div', { cls: 'tones' }, N.TONES.map(t => say(t, el('b', null, t.p), el('span', null, t.en))))),
      el('section', null, head('Numbers'), el('p', null, 'Learn these nine and you can name the circles, sticks and ten thousands. At a table, people often add the suit: 3 sticks is sān tiáo.'), el('div', { cls: 'cards' }, N.NUMBERS.slice(1).map((o, i) => card(null, Object.assign({ clip: 'n' + (i + 1), en: String(i + 1) }, o), 'num')))),
      suit(2, 'The red symbol under each number is 萬, ten thousand. Mainland China now writes it 万. The five on these tiles is 伍, the formal way to write 五.'),
      suit(0, 'Bǐng means a flat round cake.'),
      suit(1, 'Tiáo means a strip. The first one is a bird, so it goes by jī, chicken. It still counts as a one.'),
      el('section', null, head('Winds'), el('p', null, 'Laid out like a compass. In Chinese, people name them clockwise from the east: dōng, nán, xī, běi.'), el('div', { cls: 'compass' }, [27, 28, 29, 30].map(k => card(k, N.of(k)))), el('small', null, 'Mainland China now writes 東 as 东.')),
      el('section', null, head('Dragons'), el('p', null, 'Nobody says “dragon” in Chinese. Two go by the character on them, and the blank one is white. Mainland China now writes 發 as 发.'), el('div', { cls: 'cards' }, [31, 32, 33].map(k => card(k, N.of(k))))),
      el('section', null, head('What people call out'), el('div', { cls: 'calls' }, N.CALLS.map(o => say(o, el('span', { cls: 'han', lang: 'zh' }, o.h), el('span', null, el('b', { cls: 'p' }, o.p), ' (' + o.s + ')', el('br'), el('small', null, o.en)))))),
      el('section', { cls: 'note' }, el('small', null, 'Recordings: ', el('a', { href: 'https://github.com/hugolpz/audio-cmn/' }, 'Audio-CMN'), ' (CC BY-SA 4.0, 2015), Chen Wang, Hugo Pierre Lopez. Trimmed and joined for this page, under the same license.')));
    keepVoices(clips);
  }
  $('quiz').addEventListener('click', () => { const on = $('quiz').getAttribute('aria-checked') !== 'true'; $('quiz').setAttribute('aria-checked', on); $('lesson').classList.toggle('quiz', on); for (const c of $('lesson').querySelectorAll('.seen')) c.classList.remove('seen'); });

  /* ---------- strategy ---------- */
  // What won most in simulated hands with the rules at this table. cost: wins lost per 100 hands by someone who ignores the
  // rule but otherwise plays as well as the best player found, against three beginners, steady, strong or expert players.
  const AGAINST = [
    { who: 'Beginners', say: 'Good play wins about 75 of 100 hands here. Hands last longer, so you have time to build yours.', sets: 'They need just one more tile only 13 times in 100. Carry on with your hand.', block: 16, order: [1, 2, 0, 3, 4, 5] },
    { who: 'Steady', say: 'Good play wins about 34 of 100 hands here. An even share is 25.', sets: 'They need just one more tile about 3 times in 4. Hurry: take whatever helps you.', block: 3 },
    { who: 'Strong', say: 'Even the best play only wins an even share here, 25 of 100 hands. Speed decides.', sets: 'They need just one more tile about 3 times in 4. Hurry: take whatever helps you.', block: 1 },
    { who: 'Experts', say: 'Everyone wins an even share here, 25 of 100 hands. The same rules count as against strong players.', sets: 'They need just one more tile about 4 times in 5. Hurry: take whatever helps you.', block: 2 }];
  const TACTICS = [
    { b: 'Open with the first pung you can get.', p: 'Don’t wait until your hand is nearly finished.', cost: [19, 15, 12, 12] },
    { b: 'Throw the least useful tile first.', rows: [['ws dg', 'single winds and dragons, first any already on the table'], ['c1 s9 m2', 'lone 1s, 2s, 8s and 9s'], ['m5', 'lone middle tiles'], ['s4 s6', 'two tiles that only one tile completes']], cost: [24, 14, 11, 12] },
    { b: 'Plan for all three suits from the start.', p: 'You also need a 1, 9, wind or dragon, and a pair that isn’t 2s or 8s.', cost: [24, 11, 8, 9] },
    { b: 'Keep your pairs.', p: 'While your door is closed, they are what opens it.', cost: [13, 9, 6, 6] },
    { b: 'Once open, take what brings you closer.', p: 'Leave everything else.', cost: [13, 8, 6, 7] },
    { b: 'Wait on two tiles, not one.', rows: [['s4 s5', 'wins with 3 or 6'], ['s4 s6', 'wins only with 5']], cost: [4, 3, 3, 3] }];
  function drawTactics() {
    if ($('tactics').childElementCount) return;
    const rows = r => el('ul', { cls: 'order' }, r.map(([t, x]) => el('li', null, el('span', { cls: 'ex', 'aria-hidden': 'true' }, t.split(' ').map(c => el('i', { cls: 't', style: at(code(c)) }))), el('span', null, x))));
    const card = (title, text, r, cost) => el('li', null, el('b', null, title), cost == null ? null : el('em', null, '\u2212' + cost), text ? el('p', null, text) : null, r ? rows(r) : null);
    const lead = el('p', { 'aria-live': 'polite' }), rank = el('ol', { cls: 'rank' }), acts = el('ul', { cls: 'ifs' });
    const against = n => {
      const A = AGAINST[n]; lead.textContent = A.say;
      // costs a point apart are as good as equal, so the order only changes where the gap is clear: against beginners
      rank.replaceChildren(...(A.order || [0, 1, 2, 3, 4, 5]).map(i => TACTICS[i]).map(o => card(o.b, o.p, o.rows, o.cost[n])));
      acts.replaceChildren(
        card('Someone throws a tile you have a pair of.', 'Door closed: take it. Door open: take it only if it brings you closer. The same goes for a series.'),
        card('Someone shows three sets.', A.sets),
        card('You’d rather block them.', 'Don’t. Throwing only safe tiles loses you ' + A.block + (A.block > 1 ? ' wins' : ' win') + ' in 100, and the others win more, not less.'));
    };
    $('tactics').replaceChildren(el('div', { cls: 'tactics' },
      el('fieldset', { cls: 'pick four' }, el('legend', null, 'Who are you playing?'), el('div', null, AGAINST.map((a, n) => el('label', null, Object.assign(el('input', { type: 'radio', name: 'against', value: n, on: () => against(n) }), { checked: n === 1 }), a.who)))),
      lead, el('h2', null, 'Most important first'), el('p', { cls: 'soft' }, 'The number is how many wins you lose in 100 hands if you don’t.'), rank,
      el('p', { cls: 'note' }, 'New to the game? Learn what to throw first. That alone takes a beginner from 3 wins in 100 hands to 19 against steady players.'),
      el('h2', null, 'When others act'), acts,
      el('small', null, 'From several hundred thousand simulated hands with the rules at this table, played by the computer. People may play differently.')));
    against(1);
  }

  /* ---------- moving between screens ---------- */
  let view = '', gameCode = '';
  function drawResume() {
    const out = [], p = store.get('practice'), turns = (games || []).filter(g => { const s = Net.seatOf(g); return g.state === 'playing' && s >= 0 && g.wait && g.wait[s]; });
    for (const g of turns.slice(0, 3)) out.push(el('a', { cls: 'btn honey', href: '#g-' + g.code }, 'Your turn with ' + party(g, Net.seatOf(g))));
    if (p && p.v === 1) out.push(el('a', { cls: 'btn' + (turns.length ? '' : ' honey'), href: '#practice' }, 'Continue your practice hand'));
    $('resume').replaceChildren(...out);
    $('goPractice').textContent = p && p.v === 1 ? 'New practice game' : 'Practice with bots';
    $('goPractice').classList.toggle('honey', !out.length);
  }
  function show(v) {
    view = v; showSettings();
    clearTimeout(clock);
    if (v !== 'game') { leaveHand(); clearTable(); }
    if (v === 'practice') {
      if (!T || T.mode !== 'practice') { const p = store.get('practice'); if (!p || p.v !== 1) { location.replace('#home'); return; } toTable(p); lastSeen = p.g.pool.at(-1); }
    } else if (T && T.mode === 'practice') T = null;
    for (const id of ['home', 'table', 'friends', 'learn', 'strategy', 'rules']) $(id).hidden = id !== (v === 'practice' ? 'table' : v === 'game' ? 'friends' : v);
    $('leave').href = v === 'game' ? '#friends' : '#home';
    if (v !== 'practice' && v !== 'game') scrollTo(0, 0);
    if (v === 'home') drawResume();
    if (v === 'learn') drawLesson();
    if (v === 'strategy') drawTactics();
    if (v === 'practice') drive();
    if (v === 'practice' || v === 'game') keepVoices(Array.from({ length: 34 }, (_, k) => NAMES.of(k).clip));
    if (v === 'friends' || v === 'game') { connect(); drawLobby(); if (v === 'game') openGame(); }
  }
  let from = '';
  function route() {
    typing = false;
    const h = location.hash.slice(1), m = /^g-([a-z0-9]{4,12})$/.exec(h);
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
    // "back" from the rules or the strategy returns to wherever you were
    if (h === 'rules' || h === 'strategy') $(h).querySelector('.ib').href = from && from !== h ? '#' + from : '#home';
    from = h;
    if (m) { gameCode = m[1]; Net.know(gameCode); return show('game'); }
    show(['practice', 'friends', 'learn', 'strategy', 'rules'].includes(h) ? h : 'home');
  }

  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => b.closest('dialog').close());
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => {      // tapping outside closes it
    const r = d.getBoundingClientRect();
    if (e.target === d && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right)) d.close();
  });
  $('goPractice').addEventListener('click', chooseBots);
  $('labels').addEventListener('click', () => flip(which('labels'))());                              // the one for this table
  for (const [id, k] of [['setLabels', 'labels'], ['setCheck', 'check'], ['setVoice', 'voice'], ['setLabels2', 'labels2'], ['setCheck2', 'check2'], ['setVoice2', 'voice2']]) if ($(id)) $(id).addEventListener('click', flip(k));
  $('menu').addEventListener('click', tableMenu);
  for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => $(b.dataset.open).showModal());
  addEventListener('hashchange', route);
  setInterval(() => { if (T && T.mode === 'friends' && !document.hidden) render(); }, 60000);

  applySettings();
  // a new version of the page reloads it; come back to the same screen
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ hash: location.hash }));
  const boot = d => { if (d && d.hash && !location.hash) location.hash = d.hash; route(); connect(); };
  if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
})();
