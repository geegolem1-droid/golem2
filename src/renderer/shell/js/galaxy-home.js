// Home: every agent as a planet, with what it is doing right now. The picture itself comes from galaxy-worker.js. This file puts the names on it,
// keeps them from covering each other, and says what a click does. High John is the black hole in the middle: a click calls him.
import { h, fill, icon, call, menu, clock, toast } from './lib.js';
import { state, scope, nav, on } from './state.js';
import { PLACES, GUESTS, layout, eyes, bodies, order } from './galaxy.js';
import { steer, moved } from './galaxy-view.js';
import { frozen } from './freeze.js';
import { contact } from './team.js';
import { askVideo } from './texts.js';
import * as panel from './panel.js';
import { callJohn, live } from './john-call.js';
import { face, wide, paint, ready } from './pixel-words.js';
const HOUR = 3600e3, clamp = v => Math.max(0, Math.min(1, v)), W0 = 1348, H0 = 786, TOP = 56, SIDE = 84, still = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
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
  const go = () => { const t = ask.value.trim(); if (t) nav.chat(t); }, dial = h('button.icon.home-dial', { title: 'Call High John', 'aria-label': 'Call High John', onclick: () => callJohn() }, icon('mic', 18)), tools = h('div.home-view', { role: 'group', 'aria-label': 'Point of view' }, [['centre', 'Back to how it was (0)', () => hand.reset()], ['less', 'Farther away (-)', () => hand.near(1 / 1.25)], ['plus', 'Closer (+)', () => hand.near(1.25)]].map(([ic, title, fn]) => h('button.icon', { title, 'aria-label': title, onclick: fn }, icon(ic, 17)))), hint = state.prefs.galaxyHint !== false && h('p.home-hint', 'Drag to turn it. Scroll to come closer.'), bar = h('div.home-ask', ask, dial, h('button.send', { title: 'Send', 'aria-label': 'Send', onclick: go }, icon('send', 17)));
  document.getElementById('frost').before(sky); document.getElementById('stage').classList.add('clear'); root.append(h('div.sky-home', names, counts, hint, tools, bar)); const worker = new Worker('js/galaxy-worker.js', { type: 'module' }), cv = sky.transferControlToOffscreen(); worker.postMessage({ canvas: cv }, [cv]); worker.onmessage = e => { if (e.data === 'ready') sky.classList.add('on'); };
  const els = new Map(), keep = new Map(), zero = Date.now() - 1e5; const has = new Map(), want = new Map(); let view = null, agents = [], fades = new Set(), solved = 0, before = null, gone = false, timer = null, drawn = '', lettered = false; // nothing is measured before the letters are there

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
    const w = innerWidth, hh = innerHeight, dpr = devicePixelRatio || 1, cf = face(CAPS.counts * dpr * (state.prefs?.textSize || 1)), taken = 98 + (wide('18 working18 need your OK18 idle', cf) + 80) / dpr, narrow = w <= 1000 || taken > (w + 80 - Math.min(520, w - 420)) / 2, FOOT = narrow ? 104 : 78, s = Math.max(0.45, Math.min((w - 92) / W0, (hh - TOP - FOOT) / H0)), dots = Math.max(1, Math.round(3.2 * s * dpr)), W = w / s, H = hh / s; if (!w || !hh) return;
    const room = H - (TOP + FOOT) / s; view = { s, W, H, P: dots / (s * dpr), cx: (SIDE / s + W) / 2, cy: TOP / s + room * 0.4835, top: (TOP + 52) / s, bottom: H - FOOT / s, left: SIDE / s, small: s < 0.74, dpr, q: s * dpr, dots, u: Math.min(1.35, Math.max(s, 0.86)) };
    sky.style.width = Math.round(W * view.q) / dpr + 'px'; sky.style.height = Math.round(H * view.q) / dpr + 'px'; keep.clear(); has.clear(); tools.style.bottom = (narrow ? 70 : 20) + 'px'; if (hint) hint.style.bottom = (narrow ? 112 : 62) + 'px';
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
  // Words stand on whole dots of the screen, or they would blur.
  const move = (el, x, y) => { const { dpr } = view, X = Math.round(x * view.q - el.size.w / 2), Y = Math.round(y * view.q - el.size.h / 2), t = `translate(${X / dpr}px,${Y / dpr}px)`; if (el.at !== t) el.style.transform = el.at = t; };
  const angle = () => Date.now() % HOUR / HOUR, look = () => bodies(agents, angle(), eyes(hand.view, view.cx, view.cy));
  // Who is there, what they do, and which side of its planet each name takes. While you turn the galaxy this happens a few times a second.
  function solve() {
    const now = Date.now(), over = l => l.until && now > l.until + 3500; solved = performance.now(); agents = sizes(cast(state.team, state.pulse)); for (const a of agents) if (a.link && over(a.link)) delete a.link;
    const suns = look().filter(b => b.a.lead), wide = Math.abs(suns[0].p.x - suns[1].p.x) * view.s > 140; // the names of the teams are there, so everybody else stays below them
    const found = layout(view.W, view.H, { agents, turn: angle(), cx: view.cx, cy: view.cy, view: hand.view, keep, top: wide ? view.top : (TOP + 8) / view.s, bottom: view.bottom, left: view.left }), used = new Set(), by = Object.fromEntries(agents.map(a => [a.id, a])), at = Object.fromEntries(found.names.map(n => [n.id, n])); root.dataset.touch = found.touch.toFixed(1); fades = new Set([...found.hidden, ...found.away]); root.dataset.hidden = found.hidden.join(' ');
    for (const a of agents) { const n = at[a.id], el = label(a); if (n) want.set(a.id, { x: n.X - n.x, y: n.Y - n.y }); el.classList.toggle('faded', fades.has(a.id)); used.add(a.id); }
    for (const n of found.ships) { const l = by[n.id].link, id = n.id + ' ship', el = shipName(n.id, l), p = at[n.id]; want.set(id, { x: n.X - p.x, y: n.Y - p.y }); el.classList.toggle('on', !fades.has(id) && now > l.from + 2800 && !(l.until && now > l.until)); used.add(id); if (now < l.from + 2800) setTimeout(later, l.from + 2850 - now); }
    for (const [key, text] of TEAMS) { title('team-' + key, text); used.add('team-' + key); }
    for (const [k, el] of els) if (!used.has(k)) { el.remove(); els.delete(k); want.delete(k); has.delete(k); }
    const n = { working: 0, asks: 0, idle: 0 }; for (const a of agents) if (a.state in n) n[a.state]++; const say = JSON.stringify(n); if (say + view.dpr + caps('counts').caps !== drawn) { drawn = say + view.dpr + caps('counts').caps; fill(counts, ['working', 'asks', 'idle'].filter(k => n[k] || k !== 'asks').map(k => h(k === 'asks' ? 'button' : 'span', { class: k, ...(k === 'asks' ? { onclick: () => panel.toggle(true, 'approvals') } : {}) }, (text => { const c = h('canvas', { 'aria-hidden': 'true' }); paint(c, [{ text, face: caps('counts'), color: k === 'asks' ? INK.asks : INK.counts }], view.dpr); return [h('i'), c, h('span.sr', text)]; })(`${n[k]} ${k === 'asks' && n[k] > 1 ? 'need your OK' : WORD[k]}`)))); }
    worker.postMessage({ set: { W: view.W, H: view.H, P: view.P, q: view.q, dots: view.dots, cx: view.cx, cy: view.cy, zero, still: still(), agents: agents.map(({ id, team, lead, look, seed, size, ring, orbit, up, roll, at, slot, state: st }) => ({ id, team, lead, look, seed, size, ring, orbit, up, roll, at, slot, state: st })), ships: found.ships.map(({ id, x, y }) => ({ id, x, y, seed: by[id].seed || 7, from: by[id].link.from, until: by[id].link.until })), leads: found.names.filter(x => !fades.has(x.id)).map(x => x.lead).filter(Boolean) }, fps: pace() });
  }
  // Every name goes along with its planet, and slides softly when it changes sides. list: the planets as the picture shows them right now.
  function follow(list, dt) {
    let busy = false; const k = still() ? 1 : 1 - Math.exp(-dt / 130), by = {}; for (const b of list) by[b.a.id] = b;
    for (const [id, to] of want) { const el = els.get(id), p = by[id.replace(/ ship$/, '')]?.p; if (!el || !p) continue; let o = has.get(id); if (!o) has.set(id, o = { ...to }); o.x += (to.x - o.x) * k; o.y += (to.y - o.y) * k; if (Math.abs(to.x - o.x) + Math.abs(to.y - o.y) > 0.4) busy = true; else Object.assign(o, to); move(el, p.x + o.x, p.y + o.y); }
    // The names of the teams stay at the top, each over its own sun, and fade while the two pass each other or a sun is out of sight.
    const both = TEAMS.map(([key, , lead]) => ({ el: els.get('team-' + key), x: by[lead].p.x, y: by[lead].p.y })), wide = both.map(b => b.el.size.w / view.q / 2), room = (Math.abs(both[0].x - both[1].x) - wide[0] - wide[1]) * view.s, apart = clamp((room - 14) / 50); both.forEach(({ el, x, y }, i) => { const X = Math.max(view.left + wide[i] + 8, Math.min(view.W - wide[i] - 8, x)); move(el, X, (TOP + 30) / view.s); el.style.opacity = apart * clamp(1 - (Math.abs(x - X) - 30) / 60) * clamp((view.H - y) / 60); }); return busy;
  }
  let glide = 0, then = 0; const slide = () => { if (glide || gone) return; then = performance.now(); glide = requestAnimationFrame(function go(t) { glide = 0; if (gone || !view || hand.turning()) return; const busy = follow(look(), Math.max(4, Math.min(60, t - then))); then = t; if (busy) glide = requestAnimationFrame(go); }); };
  // What the owner turns. The names wait one picture, because the galaxy itself is drawn beside the window and comes that much later.
  function paintView(v, dt, turning) { if (gone || !view || !lettered) return; worker.postMessage({ view: { ...v } }); tools.classList.toggle('moved', moved()); if (performance.now() - solved > (turning ? 150 : 0)) solve(); const list = look(); follow(turning ? before || list : list, dt); before = turning ? list : null; if (!turning) { root.dataset.view = [v.yaw % 360, v.pitch, v.zoom, v.x, v.y].map(n => +n.toFixed(2)).join(' '); slide(); } }
  const hand = steer(names, { box: () => view || { s: 1, W: innerWidth, H: innerHeight, cx: 0, cy: 0 }, calm: still, off: frozen, paint: paintView, home: () => keep.clear(), used: () => { if (hint && !hint.classList.contains('gone')) { hint.classList.add('gone'); state.prefs.galaxyHint = false; call('prefs:set', { galaxyHint: false }).catch(() => {}); } } });
  function update(fresh = false) { if (gone || !lettered) return; if (fresh || !view) { measure(); if (view) { worker.postMessage({ view: { ...hand.view } }); tools.classList.toggle('moved', moved()); } } if (!view) return; solve(); if (!hand.turning()) { if (fresh) follow(look(), 60); slide(); } }
  // Out of sight it stands still, behind another window it is slow, and with Less movement it only changes when something happens.
  const pace = () => document.hidden || still() ? 0 : document.hasFocus() ? 12 : 3, beat = () => { clearTimeout(timer); if (gone) return; if (!document.hidden) update(); timer = setTimeout(beat, still() ? 30000 : document.hasFocus() ? 1000 : 4000); };

  // ---- what a click does ----
  // The planet under the pointer: the one in front when two cover each other.
  const hit = e => { if (!view || !agents.length) return null; const x = e.clientX / view.s, y = e.clientY / view.s; let best = null; for (const b of order(look(), eyes(hand.view, view.cx, view.cy))) { const john = b.a.id === 'golem', d = Math.hypot((x - b.p.x) / (john ? 1.6 : 1), y - b.p.y), R = john ? 60 * hand.view.zoom : b.R; if (d < R + 7) best = b.a.id; } return best; };
  function pick(id) {
    const a = agents.find(x => x.id === id); if (!a) return; if (id === 'golem') { callJohn(); return; } const el = els.get(id), scripts = a.runs === 'scripts';
    menu(el, [a.state === 'asks' && { label: 'See what needs your OK', icon: 'shield', run: () => panel.toggle(true, 'approvals') }, a.open && { label: a.open.startsWith('projects/') ? 'Open the project' : 'Open the chat', icon: 'projects', run: () => nav.go(a.open) }, scripts ? { label: 'Write in the Group Chat', icon: 'team', run: () => nav.go('group') } : { label: `Message ${a.name}`, icon: 'chats', run: () => contact(id) }, id === 'chronos' && !a.off && { label: 'Video call', icon: 'video', run: () => askVideo(el, id).catch(e => toast(e.message, { bad: true })) }, { label: a.off ? 'Switch on in the locker' : 'Open the locker', icon: 'lock', run: () => nav.go('group/agents/' + id) }, a.last && { label: `Last: ${a.last.what}, ${clock(a.last.t)}`, icon: 'clock', run: () => nav.go('settings/activity') }]);
  }
  names.addEventListener('click', e => { if (e.target !== names) return; const id = hit(e); if (id) pick(id); }); names.addEventListener('dblclick', e => { if (e.target === names && !hit(e)) hand.reset(); }); names.addEventListener('mousemove', e => { if (hand.turning()) return; const id = e.target === names ? hit(e) : ''; names.classList.toggle('over', !!id); for (const [k, el] of els) el.classList.toggle('near', k === id || el.matches(':hover')); });

  let soon = 0; const later = () => { soon ||= requestAnimationFrame(() => { soon = 0; update(); }); }, size = () => update(true), seen = () => { worker.postMessage({ fps: pace() }); beat(); };
  sc.on('pulse', later); sc.on('team', later); sc.on('lockers', later); sc.on('prefs', later); sc.on('john-call', () => { worker.postMessage({ loud: live.loud }); later(); }); sc.on('john-loud', v => worker.postMessage({ loud: v }));
  addEventListener('resize', size); document.addEventListener('visibilitychange', seen); addEventListener('focus', seen); addEventListener('blur', seen);
  call('pulse:get').then(v => { state.pulse = v; later(); }).catch(() => {}); ready().then(() => { if (gone) return; lettered = true; keep.clear(); update(true); beat(); });
  return () => { gone = true; clearTimeout(timer); cancelAnimationFrame(soon); cancelAnimationFrame(glide); hand.stop(); worker.terminate(); sky.remove(); removeEventListener('resize', size); document.removeEventListener('visibilitychange', seen); removeEventListener('focus', seen); removeEventListener('blur', seen); sc.end(); };
}
export function installHome(addView) { addView('home', homeView); }
