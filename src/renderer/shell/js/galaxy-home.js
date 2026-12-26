// Home: every agent as a planet, with what it is doing right now. The picture itself comes from galaxy-worker.js. This file puts the names on it,
// keeps them from covering each other, and says what a click does. High John is the black hole in the middle: a click calls him.
import { h, fill, icon, call, menu, clock } from './lib.js';
import { state, scope, nav, on } from './state.js';
import { PLACES, GUESTS, layout } from './galaxy.js';
import { contact } from './team.js';
import * as panel from './panel.js';
import { callJohn, live } from './john-call.js';
const HOUR = 3600e3, W0 = 1348, H0 = 786, TOP = 56, SIDE = 84, still = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const TEAMS = [['productivity', 'Productivity', 'planner', 'orchestrator'], ['development', 'Development', 'projects', 'titan']], WORD = { working: 'working', asks: 'needs your OK', idle: 'idle', off: 'switched off' };
state.pulse = {}; on('pulse', v => { state.pulse = v; });
const pen = document.createElement('canvas').getContext('2d'), wide = (text, font) => { pen.font = font; return pen.measureText(text).width; };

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
  const els = new Map(), keep = new Map(), zero = Date.now() - 1e5; let view = null, agents = [], spot = null, gone = false, timer = null, drawn = '';

  // One name: a button with what the agent does. Under it nothing but the picture.
  const label = a => {
    let el = els.get(a.id); if (!el) { el = h('button.world', { onclick: () => pick(a.id), onmouseenter: () => el.classList.add('near'), onmouseleave: () => el.classList.remove('near') }); els.set(a.id, el); names.append(el); }
    const text = JSON.stringify([a.name, a.lines, a.state, a.off, live.on]); if (el.dataset.now !== text) { el.dataset.now = text; el.className = `world ${a.team} ${a.state}${a.lead || a.team === 'john' ? ' big' : ''}`; el.setAttribute('aria-label', a.team === 'john' ? `High John. ${live.on ? a.doing : 'Call him'}` : `${a.name}, ${a.state === 'idle' || a.state === 'off' ? WORD[a.state] : a.doing}`); fill(el, h('b', !a.lead && a.team !== 'john' && icon(a.icon, 14), a.name), a.lines.map(l => h('span', l))); } return el;
  };
  const shipName = (id, to) => { const key = id + ' ship'; let el = els.get(key); if (!el) { el = h('span.ship-name', { 'aria-hidden': 'true' }); els.set(key, el); names.append(el); } if (el.textContent !== to) el.textContent = to; return el; };
  const title = (key, text, ic) => { let el = els.get(key); if (!el) { el = h('div.team-name', { class: key }, icon(ic, 19), h('span', text)); els.set(key, el); names.append(el); } return el; };

  // The size of the window decides how large everything is. The picture keeps whole pixels of the screen, so it stays sharp.
  function measure() {
    const w = innerWidth, hh = innerHeight, FOOT = w > 1000 ? 78 : 104, dpr = devicePixelRatio || 1, s = Math.max(0.45, Math.min((w - 92) / W0, (hh - TOP - FOOT) / H0)), dots = Math.max(1, Math.round(4 * s * dpr)), W = w / s, H = hh / s; if (!w || !hh) return;
    const room = H - (TOP + FOOT) / s; view = { s, W, H, P: dots / (s * dpr), cx: (SIDE / s + W) / 2, cy: TOP / s + room * 0.4835, top: (TOP + 46) / s, bottom: H - FOOT / s, left: SIDE / s, small: s < 0.74, font: Math.max(1, 0.86 / s) };
    sky.style.width = Math.ceil(W / view.P) * dots / dpr + 'px'; sky.style.height = Math.ceil(H / view.P) * dots / dpr + 'px'; names.style.setProperty('--s', Math.min(1.35, s * view.font)); keep.clear();
  }
  // How wide each name will be. On a small window only the names stay, and what somebody does shows when you point at it.
  function sizes(list) {
    const f = Math.min(1.35 / view.s, view.font); for (const a of list) {
      const john = a.team === 'john', big = john || a.lead, ns = john ? 20 : a.lead ? 18 : 14.5, ds = big ? 13.5 : 12.8, most = john ? 140 : 150, say = john && !a.doing ? 'Click to talk' : a.state === 'working' && view.small ? '' : ['working', 'asks'].includes(a.state) ? a.doing : '', lines = []; let cut = false;
      for (const q of say.split(' ').filter(Boolean)) { const t = lines.length ? lines.at(-1) + ' ' + q : q; if (lines.length && wide(t, `500 ${ds}px Inter`) <= most) lines[lines.length - 1] = t; else if (lines.length === 2) { cut = true; break; } else lines.push(q); } if (cut) lines[1] += '…';
      a.lines = lines; a.bw = (Math.max(wide(a.name, big ? `${ns}px "Source Serif 4"` : `600 ${ns}px Inter`) + (big ? 0 : 18), ...lines.map(l => wide(l, `500 ${ds}px Inter`))) / 2 + 4) * f; a.bh = (ns + lines.length * (ds + 4.5) + 5) / 2 * f; if (a.link) a.link.bw = (Math.max(wide(a.link.to, '500 11.5px Inter') / 2, 28) + 4) * f;
    } return list;
  }
  const move = (el, x, y) => { el.style.transform = `translate(${(x * view.s).toFixed(1)}px,${(y * view.s).toFixed(1)}px) translate(-50%,-50%)`; };
  function update(fresh = false) {
    if (gone) return; if (fresh || !view) measure(); if (!view) return; const now = Date.now(), turn = now % HOUR / HOUR, over = l => l.until && now > l.until + 3500; agents = sizes(cast(state.team, state.pulse)); for (const a of agents) if (a.link && over(a.link)) delete a.link;
    const found = layout(view.W, view.H, { agents, turn, cx: view.cx, cy: view.cy, keep, top: view.top, bottom: view.bottom, left: view.left }), used = new Set(), by = Object.fromEntries(agents.map(a => [a.id, a])); spot = found.names; root.dataset.touch = found.touch.toFixed(1);
    for (const n of found.names) { const el = label(by[n.id]), first = !el.style.transform; if (first) el.style.transition = 'none'; move(el, n.X, n.Y); if (first) { el.offsetWidth; el.style.transition = ''; } used.add(n.id); }
    for (const n of found.ships) { const l = by[n.id].link, el = shipName(n.id, l.to); move(el, n.X, n.Y); el.classList.toggle('on', now > l.from + 2800 && !(l.until && now > l.until)); used.add(n.id + ' ship'); if (now < l.from + 2800) setTimeout(() => !gone && el.classList.add('on'), l.from + 2800 - now); }
    // The names of the teams stay at the top, each over its own sun, and fade while the two pass each other.
    const sun = Object.fromEntries(spot.map(n => [n.id, n])), apart = Math.max(0, Math.min(1, (Math.abs(sun.titan.x - sun.orchestrator.x) - 190) / 90)); for (const [key, text, ic, lead] of TEAMS) { const el = title('team-' + key, text, ic); move(el, sun[lead].x, (TOP + 30) / view.s); el.style.opacity = apart; used.add('team-' + key); }
    for (const [k, el] of els) if (!used.has(k)) { el.remove(); els.delete(k); }
    const n = { working: 0, asks: 0, idle: 0 }; for (const a of agents) if (a.state in n) n[a.state]++; const say = JSON.stringify(n); if (say !== drawn) { drawn = say; fill(counts, ['working', 'asks', 'idle'].filter(k => n[k] || k !== 'asks').map(k => h(k === 'asks' ? 'button' : 'span', { class: k, ...(k === 'asks' ? { onclick: () => panel.toggle(true, 'approvals') } : {}) }, h('i'), `${n[k]} ${k === 'asks' && n[k] > 1 ? 'need your OK' : WORD[k]}`))); }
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
  call('pulse:get').then(v => { state.pulse = v; later(); }).catch(() => {}); document.fonts.ready.then(() => { keep.clear(); update(true); beat(); });
  return () => { gone = true; clearTimeout(timer); cancelAnimationFrame(soon); worker.terminate(); sky.remove(); removeEventListener('resize', size); document.removeEventListener('visibilitychange', look); removeEventListener('focus', look); removeEventListener('blur', look); sc.end(); };
}
export function installHome(addView) { addView('home', homeView); }
