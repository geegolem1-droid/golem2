// Home: every agent as a planet, with what it is doing right now. The picture itself comes from galaxy-worker.js. This file puts the names on it,
// keeps them from covering each other, and says what a click does. High John is the black hole in the middle: a click calls him.
import { h, fill, icon, call, menu, clock } from './lib.js';
import { state, scope, nav, on } from './state.js';
import { PLACES, GUESTS, layout } from './galaxy.js';
import { contact } from './team.js';
import * as panel from './panel.js';
import { callJohn, live } from './john-call.js';
import { face, wide, paint, ready } from './pixel-words.js';
const HOUR = 3600e3, W0 = 1348, H0 = 786, TOP = 56, SIDE = 84, still = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const TEAMS = [['productivity', 'Productivity', 'orchestrator'], ['development', 'Development', 'titan']], WORD = { working: 'working', asks: 'needs your OK', idle: 'idle', off: 'switched off' };
state.pulse = {}; on('pulse', v => { state.pulse = v; });
// The height of the capitals, before the window's size counts, and the colours: who works is bright, who rests is softer, but everything can be read.
const CAPS = { john: 22, lead: 19, name: 14, doing: 10.5, ship: 10.5, team: 21, counts: 10.5, ask: 13 }, INK = { john: '#f2d892', lead: '#ffffff', busy: '#ffffff', rest: '#c3c5cd', asks: '#ffd45c', productivity: '#e6c67c', development: '#cfd2da', ship: '#ecd59a', team: '#e4e5ea', counts: '#ecebe5' };

// Everybody on the team, with their place in the galaxy. Agents of the owner's own and Hermes get one of the outer places.
let seats = [];
export function cast(team, pulse) {
  const all = [{ id: 'golem', name: 'High John', icon: 'orb' }, ...team.agents, ...team.staff || []], more = all.filter(a => !PLACES[a.id]), busy = a => ['working', 'asks'].includes(pulse[a.id]?.state);
  seats = seats.map(id => more.some(a => a.id === id) ? id : null); for (const a of more) if (!seats.includes(a.id)) { const free = seats.indexOf(null); if (free >= 0) seats[free] = a.id; else if (seats.length < GUESTS) seats.push(a.id); }
  for (const a of more) if (busy(a) && !seats.includes(a.id)) { const rest = seats.findIndex(id => !busy({ id })); if (rest >= 0) seats[rest] = a.id; } // more than fit: who works goes first
  return all.map(a => { const slot = seats.indexOf(a.id), where = PLACES[a.id] || (slot >= 0 && { team: 'guest', slot, look: ['rock', 'gas', 'land'][slot % 3], seed: 151 + slot * 13, size: 20 }); if (!where) return null; const p = pulse[a.id] || {}, st = a.off ? 'off' : p.state || 'idle'; return { ...a, ...where, state: st, doing: st === 'off' ? '' : p.doing || '', open: p.open || '', last: p.last, link: p.link }; }).filter(Boolean);
}

export function homeView(root) {
  const sc = scope(), sky = h('canvas.galaxy', { 'aria-hidden': 'true' }), names = h('div.stars', { role: 'group', 'aria-label': 'Your agents and what they are doing' }), counts = h('div.home-counts'), ask = h('input', { placeholder: 'Ask High John anything', 'aria-label': 'Ask High John anything', maxLength: 20000, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) go(); } });
  const go = () => { const t = ask.value.trim(); if (t) nav.chat(t); }, dial = h('button.icon.home-dial', { title: 'Call High John', 'aria-label': 'Call High John', onclick: () => callJohn() }, icon('mic', 18)), bar = h('div.home-ask', ask, dial, h('button.send', { title: 'Send', 'aria-label': 'Send', onclick: go }, icon('send', 17)));
  document.getElementById('frost').before(sky); document.getElementById('stage').classList.add('clear'); root.append(h('div.sky-home', names, counts, bar)); const worker = new Worker('js/galaxy-worker.js', { type: 'module' }), cv = sky.transferControlToOffscreen(); worker.postMessage({ canvas: cv }, [cv]); worker.onmessage = e => { if (e.data === 'ready') sky.classList.add('on'); };
  const els = new Map(), keep = new Map(), zero = Date.now() - 1e5; let view = null, agents = [], spot = null, gone = false, timer = null, drawn = '', lettered = false; // nothing is measured before the letters are there

  // One name: a button with what the agent does. Under it nothing but the picture.
  const put = (key, tag, cls) => { let el = els.get(key); if (!el) { el = h(tag + cls, h('canvas', { 'aria-hidden': 'true' })); els.set(key, el); names.append(el); } return el; };
  const words = (el, lines) => { const now = JSON.stringify([lines.map(l => [l.text, l.face.caps, l.color]), view.dpr]); if (el.dataset.drawn === now) return; el.dataset.drawn = now; el.size = paint(el.querySelector('canvas'), lines, view.dpr); };
  const label = a => {
    const fresh = !els.has(a.id), el = put(a.id, 'button', '.world'); if (fresh) { el.onclick = () => pick(a.id); el.onmouseenter = () => el.classList.add('near'); el.onmouseleave = () => el.classList.remove('near'); }
    const text = JSON.stringify([a.name, a.doing, a.state, live.on]); if (el.dataset.now !== text) { el.dataset.now = text; el.dataset.name = a.name; el.className = `world ${a.team} ${a.state}${a.lead || a.team === 'john' ? ' big' : ''}`; el.setAttribute('aria-label', a.team === 'john' ? `High John. ${live.on ? a.doing : 'Call him'}` : `${a.name}, ${a.state === 'idle' || a.state === 'off' ? WORD[a.state] : a.doing}`); } el.title = view.small && a.state === 'working' ? a.doing : ''; el.dataset.says = a.words.slice(1).map(l => l.text).join(' '); words(el, a.words); return el;
  };
  const shipName = (id, l) => { const el = put(id + ' ship', 'span', '.ship-name'); el.dataset.name = l.to; el.setAttribute('aria-hidden', 'true'); words(el, l.words); return el; };
  const title = (key, text) => { const el = put(key, 'div', '.team-name'); el.setAttribute('aria-label', text); words(el, [{ text, face: caps('team'), color: INK.team }]); return el; };
  // As many dots of the screen as this kind of word gets, in this window and with the text size that was chosen.
  const caps = kind => face(CAPS[kind] * view.u * view.dpr * (state.prefs?.textSize || 1));

  // The size of the window decides how large everything is. The picture keeps whole pixels of the screen, so it stays sharp.
  function measure() {
    const w = innerWidth, hh = innerHeight, dpr = devicePixelRatio || 1, cf = face(CAPS.counts * dpr * (state.prefs?.textSize || 1)), taken = 98 + (wide('18 working18 need your OK18 idle', cf) + 80) / dpr, narrow = w <= 1000 || taken > (w + 80 - Math.min(520, w - 420)) / 2, FOOT = narrow ? 104 : 78, s = Math.max(0.45, Math.min((w - 92) / W0, (hh - TOP - FOOT) / H0)), dots = Math.max(1, Math.round(4 * s * dpr)), W = w / s, H = hh / s; if (!w || !hh) return;
    const room = H - (TOP + FOOT) / s; view = { s, W, H, P: dots / (s * dpr), cx: (SIDE / s + W) / 2, cy: TOP / s + room * 0.4835, top: (TOP + 52) / s, bottom: H - FOOT / s, left: SIDE / s, small: s < 0.74, dpr, u: Math.min(1.35, Math.max(s, 0.86)) };
    sky.style.width = Math.ceil(W / view.P) * dots / dpr + 'px'; sky.style.height = Math.ceil(H / view.P) * dots / dpr + 'px'; keep.clear();
    const snap = v => Math.round(v * dpr) / dpr, long = narrow ? w - 130 : Math.min(520, w - 420), f = caps('ask'); bar.style.width = snap(long) + 'px'; bar.style.left = snap((w + 80 - long) / 2) + 'px'; bar.style.bottom = snap(14) + 'px'; ask.style.font = `400 ${f.size / dpr}px ${f.family}, "Inter", sans-serif`; ask.style.letterSpacing = f.gap / dpr + 'px';
    counts.style.left = snap(narrow ? 94 : 98) + 'px'; counts.style.bottom = snap(narrow ? 70 : 27) + 'px'; counts.style.setProperty('--dot', 1 / dpr + 'px');
  }
  // How wide each name will be. On a small window only the names stay, and what somebody does shows when you point at it.
  function sizes(list) {
    const px = view.dpr * view.s, small = caps('doing'); for (const a of list) {
      const john = a.team === 'john', top = caps(john ? 'john' : a.lead ? 'lead' : 'name'), most = 165 * px * Math.max(1, view.u / view.s), say = john && !a.doing ? 'Click to talk' : a.state === 'working' && view.small && !john ? '' : ['working', 'asks'].includes(a.state) ? a.doing : '', lines = []; let cut = false;
      for (const q of say.split(' ').filter(Boolean)) { const t = lines.length ? lines.at(-1) + ' ' + q : q; if (lines.length && wide(t, small) <= most) lines[lines.length - 1] = t; else if (lines.length === 2) { cut = true; break; } else lines.push(q); } if (cut) lines[1] += '…';
      const asks = a.state === 'asks', busy = a.state === 'working'; a.words = [{ text: a.name, face: top, color: john ? INK.john : asks ? INK.asks : a.lead ? INK.lead : busy ? INK.busy : INK.rest }, ...lines.map(text => ({ text, face: small, color: asks ? INK.asks : INK[a.team] || INK.productivity }))];
      a.bw = (Math.max(...a.words.map(l => wide(l.text, l.face))) / 2 + 5 * view.dpr) / px; a.bh = (a.words.reduce((n, l) => n + l.face.caps * 1.75, 0) / 2 + view.dpr) / px; if (a.link) { a.link.words = [{ text: a.link.to, face: caps('ship'), color: INK.ship }]; a.link.nh = (a.link.words[0].face.caps * 0.65 + 2) / px; a.link.bw = Math.max(30, (wide(a.link.to, a.link.words[0].face) / 2 + 4 * view.dpr) / px); }
    } return list;
  }
  // Words stand on whole dots of the screen, or they would blur. They creep on dot by dot, and glide only when they change sides.
  const move = (el, x, y) => { const { dpr } = view, X = Math.round(x * view.s * dpr - el.size.w / 2), Y = Math.round(y * view.s * dpr - el.size.h / 2), far = el.at && Math.hypot(X - el.at[0], Y - el.at[1]) > 6 * dpr; el.classList.toggle('glide', !!far); el.at = [X, Y]; el.style.transform = `translate(${X / dpr}px,${Y / dpr}px)`; };
  function update(fresh = false) {
    if (gone || !lettered) return; if (fresh || !view) measure(); if (!view) return; const now = Date.now(), turn = now % HOUR / HOUR, over = l => l.until && now > l.until + 3500; agents = sizes(cast(state.team, state.pulse)); for (const a of agents) if (a.link && over(a.link)) delete a.link;
    const found = layout(view.W, view.H, { agents, turn, cx: view.cx, cy: view.cy, keep, top: view.top, bottom: view.bottom, left: view.left }), used = new Set(), by = Object.fromEntries(agents.map(a => [a.id, a])); spot = found.names; root.dataset.touch = found.touch.toFixed(1);
    for (const n of found.names) { move(label(by[n.id]), n.X, n.Y); used.add(n.id); }
    for (const n of found.ships) { const l = by[n.id].link, el = shipName(n.id, l); move(el, n.X, n.Y); el.classList.toggle('on', now > l.from + 2800 && !(l.until && now > l.until)); used.add(n.id + ' ship'); if (now < l.from + 2800) setTimeout(() => !gone && el.classList.add('on'), l.from + 2800 - now); }
    // The names of the teams stay at the top, each over its own sun, and fade while the two pass each other.
    const sun = Object.fromEntries(spot.map(n => [n.id, n])), both = TEAMS.map(([key, text]) => title('team-' + key, text)), room = Math.abs(sun.titan.x - sun.orchestrator.x) * view.s * view.dpr - (both[0].size.w + both[1].size.w) / 2, apart = Math.max(0, Math.min(1, (room / view.dpr - 14) / 50)); for (const [key, text, lead] of TEAMS) { const el = title('team-' + key, text); move(el, sun[lead].x, (TOP + 30) / view.s); el.style.opacity = apart; used.add('team-' + key); }
    for (const [k, el] of els) if (!used.has(k)) { el.remove(); els.delete(k); }
    const n = { working: 0, asks: 0, idle: 0 }; for (const a of agents) if (a.state in n) n[a.state]++; const say = JSON.stringify(n); if (say + view.dpr + caps('counts').caps !== drawn) { drawn = say + view.dpr + caps('counts').caps; fill(counts, ['working', 'asks', 'idle'].filter(k => n[k] || k !== 'asks').map(k => h(k === 'asks' ? 'button' : 'span', { class: k, ...(k === 'asks' ? { onclick: () => panel.toggle(true, 'approvals') } : {}) }, (text => { const c = h('canvas', { 'aria-hidden': 'true' }); paint(c, [{ text, face: caps('counts'), color: k === 'asks' ? INK.asks : INK.counts }], view.dpr); return [h('i'), c, h('span.sr', text)]; })(`${n[k]} ${k === 'asks' && n[k] > 1 ? 'need your OK' : WORD[k]}`)))); }
    worker.postMessage({ set: { W: view.W, H: view.H, P: view.P, cx: view.cx, cy: view.cy, zero, still: still(), agents: agents.map(({ id, team, lead, look, seed, size, ring, orbit, at, slot, state: st }) => ({ id, team, lead, look, seed, size, ring, orbit, at, slot, state: st })), ships: found.ships.map(({ id, x, y }) => ({ id, x, y, seed: by[id].seed || 7, from: by[id].link.from, until: by[id].link.until })), leads: found.names.map(x => x.lead).filter(Boolean) }, fps: pace() });
  }
  // Out of sight it stands still, behind another window it is slow, and with Less movement it only changes when something happens.
  const pace = () => document.hidden || still() ? 0 : document.hasFocus() ? 8 : 2, beat = () => { clearTimeout(timer); if (gone) return; if (!document.hidden) update(); timer = setTimeout(beat, still() ? 30000 : document.hasFocus() ? 1000 : 4000); };

  // ---- what a click does ----
  const hit = e => { const x = e.clientX / view.s, y = e.clientY / view.s; let best = null, near = 1e9; for (const n of spot || []) { const d = Math.hypot((x - n.x) / (n.id === 'golem' ? 1.6 : 1), y - n.y); if (d < n.R + 7 && d < near) { near = d; best = n.id; } } return best; };
  function pick(id) {
    const a = agents.find(x => x.id === id); if (!a) return; if (id === 'golem') { callJohn(); return; } const el = els.get(id), scripts = a.runs === 'scripts';
    menu(el, [a.state === 'asks' && { label: 'See what needs your OK', icon: 'shield', run: () => panel.toggle(true, 'approvals') }, a.open && { label: a.open.startsWith('projects/') ? 'Open the project' : 'Open the chat', icon: 'projects', run: () => nav.go(a.open) }, scripts ? { label: 'Write in the Group Chat', icon: 'team', run: () => nav.go('group') } : { label: `Message ${a.name}`, icon: 'chats', run: () => contact(id) }, { label: a.off ? 'Switch on in the locker' : 'Open the locker', icon: 'lock', run: () => nav.go('group/agents/' + id) }, a.last && { label: `Last: ${a.last.what}, ${clock(a.last.t)}`, icon: 'clock', run: () => nav.go('settings/activity') }]);
  }
  names.addEventListener('click', e => { if (e.target !== names) return; const id = hit(e); if (id) pick(id); }); names.addEventListener('mousemove', e => { const id = e.target === names ? hit(e) : ''; names.classList.toggle('over', !!id); for (const [k, el] of els) el.classList.toggle('near', k === id || el.matches(':hover')); });

  let soon = 0; const later = () => { soon ||= requestAnimationFrame(() => { soon = 0; update(); }); }, size = () => update(true), look = () => { worker.postMessage({ fps: pace() }); beat(); };
  sc.on('pulse', later); sc.on('team', later); sc.on('lockers', later); sc.on('prefs', later); sc.on('john-call', () => { worker.postMessage({ loud: live.loud }); later(); }); sc.on('john-loud', v => worker.postMessage({ loud: v }));
  addEventListener('resize', size); document.addEventListener('visibilitychange', look); addEventListener('focus', look); addEventListener('blur', look);
  call('pulse:get').then(v => { state.pulse = v; later(); }).catch(() => {}); ready().then(() => { if (gone) return; lettered = true; keep.clear(); update(true); beat(); });
  return () => { gone = true; clearTimeout(timer); cancelAnimationFrame(soon); worker.terminate(); sky.remove(); removeEventListener('resize', size); document.removeEventListener('visibilitychange', look); removeEventListener('focus', look); removeEventListener('blur', look); sc.end(); };
}
export function installHome(addView) { addView('home', homeView); }
