// The Round Table page: everybody who is active right now, with the screen of their own browser, around one table, and everybody else below.
// Pressing an agent opens its browser, and whoever only reads pages in a chat gets one for as long as the owner watches.
// While a job runs, the table belongs to those who work on it: its rim counts the AI requests, one notch for each, and what is handed over runs
// across the top. Whoever is active for something else then stands next to it.
import { h, fill, icon, call, run, toast, dialog, badge, markdown, ago, plural, still, menu, confirmBox } from './lib.js';
import { state, emit, nav, scope } from './state.js';
import { tint, groupOf, loadGroups, groupRooms } from './groupchat.js';
import { approvalCard } from './chat.js';
import { stateBadge } from './team.js';
import { loader } from './loaders.js';
import { needAI } from './need.js';
import { madeLinks } from './made.js';

const NS = 'http://www.w3.org/2000/svg', s = (tag, set = {}, ...kids) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(set)) el.setAttribute(k, v); el.append(...kids); return el; };
const agent = id => state.team.agents.find(a => a.id === id) || (state.team.staff || []).find(a => a.id === id), name = id => ({ you: 'you', table: 'the table', golem: 'High John' }[id] || agent(id)?.name || 'Somebody'), sign = id => agent(id)?.icon || { golem: 'orb' }[id] || 'user';
const since = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? '' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h`; }, past = t => ago(new Date(t).toISOString());
let asked = null; // the chat in which Chronos got a job from this page: { room, t }
// What happened last, in words.
const words = m => ({ hand: () => `${name(m.from)} handed "${m.text}" to ${name(m.to)}`, look: () => `${name(m.from)} looked at what ${name(m.to)} has open` }[m.kind]?.() || m.text || '');

// Everybody at the table once, with their tasks in order.
const seatsOf = p => { const out = []; for (const t of p.tasks) { const x = out.find(y => y.agent === t.agent); if (x) x.tasks.push(t); else out.push({ agent: t.agent, tasks: [t] }); } return out.map(x => ({ ...x, now: x.tasks.find(t => ['working', 'waiting'].includes(t.status)) || x.tasks.find(t => t.status === 'failed') || x.tasks.find(t => t.status === 'todo') || x.tasks.at(-1) })); };

function tableView(root, where) {
  const sc = scope(), draws = s('svg', { class: 'rt-draw', 'aria-hidden': 'true' }), moving = s('g'), top = h('div.rt-row'), bottom = h('div.rt-row'), also = h('section.rt-also'), mid = h('div.rt-mid', { role: 'status' }), asks = h('div.rt-asks'), board = h('div.rt-board', draws, top, mid, bottom), after = h('div.rt-after'), box = h('div.rt', asks, board, also, after);
  let v = null, shots = {}, job = null, cards = new Map(), seen = null, closer = null, over = false, text = '', shape = '', peeks = null; const who = agent(where) || where === 'golem' ? where : '', others = new Map(); if (who) where = '';
  const pick = () => state.team.projects.find(p => p.table && p.id === (where || v?.now)) || null, live = () => job && v?.now === job.id;

  // ---- what somebody has in front of them ----
  const at = id => v?.people?.[id] || {}, busy = p => ['open', 'reading', 'just'].includes(p.now), shut = p => p.kind === 'canvas' || p.secret, present = () => Object.keys(v?.people || {}).filter(id => busy(v.people[id]) || v.people[id].active);
  const site = p => p.kind === 'canvas' ? 'Canvas' : p.site || (p.loading ? 'Opening' : p.title || 'Web'), page = (id, p) => { const pic = shots[id]; return !busy(p) ? [h('div.rt-bar', h('span', 'No page open')), h('div.rt-read', loader(id, { size: 26 }))] : p.kind === 'reading' || p.kind === 'beside' ? [h('div.rt-bar', icon('eye', 11), h('span', p.kind === 'beside' ? 'The page you have open' : 'Reading, no browser')), h('div.rt-read', loader(id, { size: 22 }), h('span', p.site || p.title))] : [h('div.rt-bar', shut(p) && icon('lock', 11), h('span', site(p)), p.loading && h('span.spin')), pic ? h('img', { src: pic, alt: `What ${name(id)} has open: ${p.title}` }) : h('div.rt-blank', loader(id, { size: 26 }))]; };
  const CALL = 'On a voice call with you', step = p => p.active && (p.active.what !== p.active.place?.label ? p.active.what : 'Listens'), purpose = p => [step(p) || p.doing || (p.now === 'just' ? 'Closed just now' : ''), since(p.active?.since || p.since), !p.active && p.place?.label].filter(Boolean).join(' · '), subject = p => p.active?.place?.label || p.about || p.title || site(p);
  // Somebody who is active without a seat in the job on the table.
  const guest = id => { const c = { pic: h('div.rt-screen'), doing: h('span.rt-doing'), task: h('span.rt-task') }; c.el = tint(h('button.rt-seat', { data: { who: id }, onclick: () => look(id) }, c.pic, h('span.rt-name', icon(sign(id), 14), name(id)), c.task, c.doing), id); return c; };
  const drawGuest = (id, c) => { const p = at(id); fill(c.pic, page(id, p)); c.task.textContent = subject(p); c.doing.textContent = purpose(p) || 'Just started'; c.el.dataset.state = p.now === 'just' && !p.active ? 'done' : 'working'; c.el.setAttribute('aria-label', `${name(id)} is active: ${purpose(p)}. Open its browser`); };

  // Next to the table of a job: who else is active.
  const drawOthers = ids => {
    for (const id of others.keys()) if (!ids.includes(id)) others.delete(id); for (const id of ids) { if (!others.has(id)) others.set(id, guest(id)); drawGuest(id, others.get(id)); }
    const have = ids.join(); if ((also.dataset.have || '') !== have) { also.dataset.have = have; fill(also, ids.length > 0 && [h('h2', 'Also active'), h('div.rt-row', [...others.values()].map(c => c.el))]); } also.hidden = !ids.length;
  };

  // ---- one seat ----
  const stateOf = t => {
    if (t.status === 'waiting') return ['Needs your OK', 'warn']; if (t.status === 'failed') return ['Stuck', 'bad']; if (t.status === 'done') return ['Done', 'ok']; if (t.status === 'working') { const slow = v.slow[t.id]; return [slow ? `The AI is busy, goes on in ${Math.max(1, Math.round((slow - Date.now()) / 1000))} s` : v.steps[t.id] || 'Starting', 'accent']; }
    const wait = (t.needs || []).map(n => job.tasks.find(x => x.id === n)).filter(x => x && x.status !== 'done'); return [wait.length ? `After ${new Intl.ListFormat('en').format(new Set(wait.map(x => name(x.agent))))}` : job.active ? 'Next' : t.chatId ? 'Stopped' : 'Not started', ''];
  };
  // What an agent has open for something else does not belong on its seat.
  const own = seat => { const p = at(seat.agent); return p.chat && seat.tasks.some(t => t.chatId === p.chat) ? p : {}; };
  const screen = seat => {
    const p = own(seat), t = seat.now; if (p.now === 'reading' || p.kind && p.kind !== 'reading' && (shots[seat.agent] || p.loading)) return page(seat.agent, p);
    if (t.status === 'done') return h('p.rt-words', t.result.replace(/[#*`_>|]/g, '').replace(/\s+/g, ' ').slice(0, 260)); return h('div.rt-blank', ['working', 'waiting'].includes(t.status) ? loader(seat.agent, { size: 30 }) : icon(agent(seat.agent)?.icon || 'user', 26));
  };
  const seatCard = seat => {
    const c = { pic: h('div.rt-screen'), doing: h('span.rt-doing'), task: h('span.rt-task') }; c.el = tint(h('button.rt-seat', { data: { who: seat.agent }, onclick: () => look(seat.agent) }, c.pic, h('span.rt-name', icon(sign(seat.agent), 14), name(seat.agent)), c.task, c.doing), seat.agent); return c;
  };
  const drawSeat = seat => {
    const c = cards.get(seat.agent), [doing, kind] = stateOf(seat.now), n = seat.tasks.findIndex(t => t === seat.now) + 1; fill(c.pic, screen(seat)); c.task.textContent = (seat.tasks.length > 1 ? `${n} of ${seat.tasks.length}: ` : '') + seat.now.title; c.doing.textContent = doing; c.doing.className = 'rt-doing ' + kind; c.el.dataset.state = seat.now.status;
    c.el.setAttribute('aria-label', `${name(seat.agent)}: ${seat.now.title}. ${doing}. Look closer`);
  };

  // ---- the table itself ----
  const geometry = () => {
    const b = board.getBoundingClientRect(), m = mid.getBoundingClientRect(), W = b.width, cx = m.left - b.left + m.width / 2, cy = m.top - b.top + m.height / 2, rx = Math.min(m.width / 2 - 14, 470), ry = m.height / 2 - 12, places = new Map();
    for (const [id, c] of cards) { const r = c.el.getBoundingClientRect(), x0 = r.left - b.left + r.width / 2, up = r.top < m.top, x = cx + Math.max(-rx * 0.8, Math.min(rx * 0.8, (x0 - cx) * 0.86)), y = cy + (up ? -1 : 1) * ry * Math.sqrt(1 - ((x - cx) / rx) ** 2); places.set(id, { x: cx + (x - cx) * 0.86, y: cy + (y - cy) * 0.8, rimX: x, rimY: y, cardX: Math.max(r.left - b.left + 20, Math.min(r.right - b.left - 20, x)), cardY: up ? r.bottom - b.top : r.top - b.top }); }
    return { W, H: b.height, cx, cy, rx, ry, places };
  };
  const between = (a, b, g) => { const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${(mx + (g.cx - mx) * 0.55).toFixed(1)} ${(my + (g.cy - my) * 0.75).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`; };
  const drawTable = () => {
    if (!board.isConnected || !board.clientWidth) return; const g = geometry(), n = job ? job.limit : v?.limit || 30, used = job ? job.used : 0, kids = [s('defs', {}, s('radialGradient', { id: 'rt-calm' }, ...[[0, 1], [0.62, 0.97], [1, 0]].map(([o, a]) => s('stop', { offset: o, 'stop-color': '#0f1013', 'stop-opacity': a }))))]; draws.setAttribute('viewBox', `0 0 ${g.W} ${g.H}`); draws.setAttribute('width', g.W); draws.setAttribute('height', g.H);
    for (const [id, p] of g.places) kids.push(tint(s('path', { class: 'rt-stem', d: `M${p.cardX} ${p.cardY}L${p.rimX} ${p.rimY}` }), id));
    kids.push(s('ellipse', { class: 'rt-top', cx: g.cx, cy: g.cy, rx: g.rx, ry: g.ry }), s('ellipse', { class: 'rt-ring', cx: g.cx, cy: g.cy, rx: g.rx * 0.7, ry: g.ry * 0.6 }));
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i + 0.5) / n * Math.PI * 2, c = Math.cos(a), d = Math.sin(a); kids.push(s('path', { class: 'rt-notch' + (i < used ? ' on' : ''), d: `M${(g.cx + (g.rx - 9) * c).toFixed(1)} ${(g.cy + (g.ry - 9) * d).toFixed(1)}L${(g.cx + (g.rx - 3) * c).toFixed(1)} ${(g.cy + (g.ry - 3) * d).toFixed(1)}` })); }
    if (job) for (const t of job.tasks) for (const x of t.needs || []) { const f = job.tasks.find(y => y.id === x), a = f && g.places.get(f.agent), b = g.places.get(t.agent); if (a && b && a !== b) kids.push(s('path', { class: 'rt-way' + (f.status === 'done' ? ' on' : ''), d: between(a, b, g) })); }
    // The middle lies over what runs across, so the words on it stay easy to read.
    kids.push(moving, s('ellipse', { class: 'rt-calm', cx: g.cx, cy: g.cy, rx: Math.min(g.rx * 0.62, 250), ry: g.ry * 0.86, fill: 'url(#rt-calm)' }));
    for (const [id, p] of g.places) kids.push(tint(s('circle', { class: 'rt-place', cx: p.x, cy: p.y, r: 5 }), id));
    // When nobody is active, everybody who could sit here has a place on the rim: Productivity on the left, Development on the right.
    if (!job && !g.places.size) for (const [dept, side] of [['productivity', -1], ['development', 1]]) { const l = state.team.agents.filter(a => a.dept === dept), others = side > 0 ? state.team.agents.filter(a => !a.dept && !a.outside) : []; const at = k => { const w = (0.07 + 0.86 * k / 200) * Math.PI; return [g.cx + side * Math.sin(w) * g.rx * 0.88, g.cy - Math.cos(w) * g.ry * 0.82]; }, far = [0]; for (let k = 1; k <= 200; k++) far.push(far[k - 1] + Math.hypot(at(k)[0] - at(k - 1)[0], at(k)[1] - at(k - 1)[1])); // the same distance from chair to chair along the rim
      [...l, ...others].forEach((a, i, all) => { const [x, y] = at(far.findIndex(f => f >= (i + 0.5) / all.length * far[200])); const pic = icon(a.icon || 'user', 15); pic.setAttribute('x', (x - 7.5).toFixed(1)); pic.setAttribute('y', (y - 7.5).toFixed(1)); kids.push(tint(s('g', { class: 'rt-chair' }, s('title', {}, a.name), s('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 14 }), pic), a.id)); }); }
    draws.replaceChildren(...kids);
  };
  // Something goes across the table: a result (gold) or a look at somebody's screen (silver).
  const across = m => {
    if (still() || document.hidden) return; const g = geometry(), a = g.places.get(m.from) || { x: g.cx, y: g.cy }, b = g.places.get(m.to); if (!b || a === b) return; const d = between(a, b, g), dot = s('circle', { r: m.kind === 'hand' ? 6 : 4 }, s('animateMotion', { dur: '1.1s', path: d, fill: 'freeze', calcMode: 'spline', keyTimes: '0;1', keySplines: '.4 0 .2 1', begin: 'indefinite' })), el = s('g', { class: `rt-move ${m.kind}` }, s('path', { d }), dot);
    moving.append(el); dot.firstChild.beginElement(); setTimeout(() => el.remove(), 1700);
  };
  const center = () => {
    const last = job?.moves?.at(-1), ask = !job && asked && chronos();
    const n = present().length, l = !job && v.looks.at(-1), told = l && Date.now() - l.t < 60000 && `${name(l.from)} looked at what ${name(l.to)} has open`;
    if (!job) { fill(mid, ask ? [loader('chronos', { size: 26 }), h('b', ask), asked.answered ? h('button.btn.sm', { onclick: () => { const r = asked.room; asked = null; nav.go('group/' + r); } }, 'Open the chat') : h('span.muted.small', 'Then Gid Bot checks it and starts it.')] : n ? [h('b.rt-say', n === 1 ? 'One agent is active' : `${n} agents are active`), h('span.muted.small', told || `Press ${n === 1 ? 'it' : 'one'} to open its browser.`)] : [h('b.rt-say', 'Nobody is active right now'), h('span.muted.small', 'When an agent works, it shows up here. Press it to open its browser.')]); return; }
    const say = job.active ? 'Gid Bot is watching' : { open: job.queued ? 'Waits for the table' : 'Waits for your yes', done: 'The job is done', failed: 'The job is stuck', stopped: 'Stopped', cancelled: 'Cancelled' }[job.status] || '';
    fill(mid, h('span.rt-watch', job.active ? loader('gidbot', { size: 18 }) : icon({ done: 'check', failed: 'warning' }[job.status] || 'shield', 16), say), h('b.rt-count', h('span', String(job.used)), ` of ${job.limit}`), h('span.muted.small', 'AI requests used'), last && words(last) !== say && h('span.rt-last', words(last)));
  };
  const chronos = () => { const r = groupRooms().find(x => x.id === asked.room); if (!r) { asked = null; return ''; } if (r.busy.talking || Date.now() - asked.t < 1500) return 'Chronos is writing the plan'; asked.answered = true; return 'Chronos answered in the chat'; };

  // ---- a closer look at one of them ----
  function look(who) {
    const pic = h('div.rt-big'), about = h('div.rt-about'); closer = { who, draw: () => {
      const seat = job && seatsOf(job).find(x => x.agent === who), p = at(who), screens = p.kind === 'browser' || p.kind === 'canvas', shot = screens && shots[who]; fill(pic, shot ? h('img', { src: shot, alt: p.title || '' }) : h('div.rt-blank', p.active || busy(p) || seat?.now.status === 'working' ? loader(who, { size: 40 }) : icon(sign(who), 34))); pic.classList.toggle('none', !shot);
      const seenBy = p.secret ? ['Private', 'Only you see this page. No other agent does, and it is forgotten when it closes.'] : p.kind === 'canvas' ? ['Signed in as you', 'Only the agents who may open Canvas themselves can look at this page. The others just see that it is Canvas.'] : p.kind === 'beside' ? ['Your own page', 'It is the page you have open in the Browser. The other agents do not see what is on it.'] : ['Open to all', 'Every agent can look at this page.'], from = p.kind && v.looks.filter(l => l.to === who).at(-1);
      const w = p.active, now = w && !seat?.tasks.some(t => t.chatId === w.chat) && h('div.rt-now', h('b', w.what), h('span.muted.small', [w.secret ? 'Private chat' : w.place?.label !== w.what && w.place?.label, since(w.since)].filter(Boolean).join(' · ')), !seat && w.place?.open && h('button.link.small', { onclick: () => { pic.closest('dialog')?.close(); nav.go(w.place.open); } }, w.place.open.startsWith('classroom') ? 'Open the Classroom' : 'Open the chat'));
      fill(about, now || !w && !busy(p) && h('p.muted.small', `${name(who)} is not active right now.`), w && !busy(p) && h('p.muted.small', 'No web page is open. When it goes to one, you see it here.'), p.kind && h('div.rt-what', h('b', p.title || site(p)), h('span.muted.small', [p.kind === 'canvas' ? 'Canvas' : p.site, p.kind === 'reading' && 'read without a browser, so there is no picture', busy(p) && p.now !== 'just' ? `open${since(p.since) ? ' for ' + since(p.since) : ' since just now'}` : `closed ${past(p.until)}`].filter(Boolean).join(' · ')), p.about && h('span.small', p.about), h('p.row', badge(seenBy[0], seenBy[0] === 'Open to all' ? 'ok' : 'warn'), h('span.grow.small', seenBy[1])), from && h('span.muted.small', `${name(from.from)} looked at it ${past(from.t)}.`), !seat && !w && p.place && (p.place.open ? h('button.link.small', { onclick: () => { pic.closest('dialog')?.close(); nav.go(p.place.open); } }, `For: ${p.place.label}`) : h('span.muted.small', `For: ${p.place.label}`))),
        seat?.tasks.map(t => { const [doing, kind] = stateOf(t); return h('section.rt-job', h('div.row', h('b.grow', t.title), badge(doing, kind)), h('p.muted.small', t.brief), t.error && h('p.badtext.small', t.error), t.areas?.length > 0 && h('p.muted.small', `This has something from ${t.areas.map(a => a === 'memory' ? 'your memory' : (state.permissions.scopes.find(x => x.id === a)?.label || a)).join(' and ')} in it. An agent whose locker is closed for that does not get it.`), t.result && h('details', { open: seat.tasks.length === 1 }, h('summary', 'Its result'), markdown(t.result)), madeLinks(t.made, { beside: false }), t.chatId && h('button.link.small', { onclick: () => { pic.closest('dialog')?.close(); nav.go('chat/' + t.chatId); } }, 'See every step')); }));
    } }; closer.draw(); watch(); dialog({ title: name(who), wide: true, body: [pic, about], actions: [{ label: 'Close', value: null, primary: true }] }).then(() => { closer = null; watch(); });
  }
  const watch = () => { if (over && !document.hidden) return; call('table:watch', { on: !over && !document.hidden, ...(closer ? { who: closer.who } : {}) }).then(x => { if (!over) { shots = { ...shots, ...x }; pictures(); } }).catch(() => {}); };
  const pictures = () => {
    if (!v) return; for (const [id, c] of [...cards, ...others]) if (shots[id]) { const img = c.pic.querySelector('img'); if (img) { if (img.getAttribute('src') !== shots[id]) img.src = shots[id]; } else if (busy(at(id)) && !['reading', 'beside'].includes(at(id).kind) && (!job || others.has(id))) drawGuest(id, c); else if (job && cards.has(id)) drawSeat(seatsOf(job).find(x => x.agent === id)); }
    for (const id of rows.keys()) if (at(id).kind) row(id); closer?.draw();
  };

  // ---- everybody: who is active, and what the others had open last ----
  const rows = new Map(), team = h('section.rt-team'), was = p => `${p.kind === 'beside' ? 'your page' : p.kind === 'canvas' ? 'Canvas' : site(p)}, ${past(p.until)}`;
  const says = p => p.off ? 'Off in its locker' : p.active ? p.active.place?.label === CALL && p.active.what !== CALL ? `${CALL} · ${p.active.what}` : p.active.what : busy(p) && p.now !== 'just' ? p.doing || (p.kind === 'canvas' ? 'Reads your Canvas' : `On ${site(p)}`) : p.kind ? `Not active · ${was(p)}` : 'Not active';
  const row = id => {
    let r = rows.get(id); if (!r) { r = { pic: h('span.rt-thumb'), doing: h('span') }; r.el = tint(h('button.rt-one', { data: { who: id }, onclick: () => look(id) }, r.pic, h('span.rt-text', h('b', name(id)), r.doing)), id); rows.set(id, r); }
    const p = at(id), pic = ['browser', 'canvas'].includes(p.kind) && shots[id] || '', img = r.pic.querySelector('img'); if (!pic) { if (img || !r.pic.firstChild) fill(r.pic, icon(sign(id), 16)); } else if (!img) fill(r.pic, h('img', { src: pic, alt: '' })); else if (img.getAttribute('src') !== pic) img.src = pic;
    const on = !!p.active || busy(p) && p.now !== 'just'; r.doing.textContent = says(p); r.el.classList.toggle('on', on); r.el.title = on ? 'Open its browser' : 'See what it had open last'; return r.el;
  };
  const drawTeam = () => { const all = Object.keys(v.people), now = all.join(); if ((team.dataset.now || '') !== now) { team.dataset.now = now; fill(team, h('h2', 'Everybody'), h('div.rt-list', all.map(row))); } else all.forEach(row); };

  // ---- around it ----
  const head = () => {
    if (!job) { const n = present().length; emit('top', { title: 'Round Table', icon: 'table', note: n ? `${n} active` : '' }); return; } const room = groupOf(job.id), id = job.id;
    emit('top', { title: job.title, icon: 'table', note: others.size ? `${others.size} more active` : '', tools: [stateBadge(job), job.active ? h('button.btn.sm', { onclick: run(() => call('team:stop', { id })) }, icon('stop', 15), 'Stop') : ['stopped', 'failed'].includes(job.status) && (job.used >= job.limit ? h('button.btn.sm.primary', { onclick: run(() => call('table:more', { id })) }, `Go on with ${v.extra} more requests`) : h('button.btn.sm.primary', { onclick: run(() => call('team:resume', { id })) }, 'Continue')), room && h('button.btn.sm', { onclick: () => nav.go('group/' + room.id) }, icon('chats', 15), 'Chat')],
      actions: e => menu(e.currentTarget, [where && { label: 'The table now', icon: 'table', run: () => nav.go('table') }, { label: 'Open as a project', icon: 'projects', run: () => nav.go('projects/' + id) }, !['done', 'cancelled'].includes(job.status) && { label: 'Cancel this job', icon: 'close', danger: true, run: run(async () => { if (await confirmBox('Cancel this job?', 'Nobody works on it any more. What was done and said is kept.', 'Cancel the job', true)) await call('team:cancel', { id }); }) }]) });
  };
  const field = h('textarea', { rows: 1, maxLength: 6000, 'aria-label': 'A job for the Round Table', placeholder: 'What should the table work on?', oninput: () => { text = field.value; field.style.height = 'auto'; field.style.height = Math.min(field.scrollHeight, 180) + 'px'; send.disabled = text.trim().length < 3; }, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!send.disabled) hand(); } } });
  const send = h('button.btn.primary', { disabled: true, onclick: () => hand() }, 'Give it to Chronos');
  const hand = run(async () => { if (!state.ai.ready) { needAI(); return; } send.disabled = true; const { room } = await call('table:ask', { text: text.trim() }); asked = { room, t: Date.now(), had: v.jobs[0]?.id || '' }; field.value = text = ''; field.style.height = 'auto'; await loadGroups(); setTimeout(draw, 1600); if (where) nav.go('table'); else draw(); });
  const limits = h('div.seg'), composer = h('div.rt-ask', field, h('div.row', h('span.muted.small', 'At most'), limits, h('span.muted.small.grow', 'AI requests for one job'), send)), earlier = h('section.group'), result = h('section.rt-result');
  const drawAfter = () => {
    fill(limits, v.limits.map(n => h('button', { class: n === v.limit ? 'on' : '', 'aria-pressed': String(n === v.limit), onclick: run(async () => { await call('table:limit', { limit: n }); }) }, String(n))));
    fill(result, job?.result && [h('h2', 'The result'), markdown(job.result), madeLinks(job.made, { beside: false })]); result.hidden = !job?.result; composer.hidden = !!job?.active || !!(asked && !asked.answered);
    const old = v.jobs.filter(j => j.id !== job?.id); fill(earlier, old.length > 0 && [h('h2', job?.active ? 'Other jobs' : 'Earlier jobs'), old.map(j => h('button.item', { onclick: () => nav.go('table/' + j.id) }, h('div.grow', h('b', j.title), h('div.muted.small', [plural(j.seats, 'task'), `${j.used} of ${j.limit} AI requests`, ago(j.updated)].join(' · '))), j.queued ? badge('Waits for the table') : stateBadge(state.team.projects.find(p => p.id === j.id) || j)))]); earlier.hidden = !old.length;
  }; after.append(result, composer, team, earlier);
  function draw() {
    if (over || !v) return; if (asked && v.jobs[0] && v.jobs[0].id !== asked.had) asked = null;
    job = asked && !where ? null : pick(); if (where && !job) { over = true; emit('top', {}); fill(root, h('div.page.narrow', h('div.empty', h('p', 'That job is gone.'), h('button.link', { onclick: () => nav.go('table') }, 'The Round Table')))); return; }
    const seats = job ? seatsOf(job) : [], web = present(), ids = job ? seats.map(x => x.agent) : [...[...cards.keys()].filter(id => web.includes(id)), ...web.filter(id => !cards.has(id))], now = [job?.id, ...ids].join();
    if (now !== shape) { // whoever is there already keeps card and place
      const same = shape.split(',')[0] === (job?.id || ''); shape = now; if (job) seen = null; cards = new Map(ids.map((id, i) => [id, same && cards.get(id) || (job ? seatCard(seats[i]) : guest(id))])); const half = job || ids.length > 3 ? Math.ceil(ids.length / 2) : ids.length, els = [...cards.values()].map(c => c.el); fill(top, els.slice(0, half)); fill(bottom, els.slice(half)); board.classList.toggle('empty', !ids.length); board.style.setProperty('--most', String(Math.max(1, half))); }
    const mine = job && new Set([job.chatId, job.talkId, ...job.tasks.map(t => t.chatId)].filter(Boolean)); fill(asks, job && [job.note && !job.active && job.note !== job.moves?.at(-1)?.text && h('div.callout', job.note), state.approvals.filter(a => a.ref?.project === job.id || mine.has(a.ref?.chatId)).map(a => approvalCard(a, true))]);
    if (job) seats.forEach(drawSeat); else for (const [id, c] of cards) drawGuest(id, c); drawOthers(job ? web.filter(id => { const p = at(id); return busy(p) && !mine.has(p.chat) || p.active && !mine.has(p.active.chat); }) : []);
    center(); drawTable(); head(); drawAfter(); drawTeam(); closer?.draw();
    if (peeks !== null) for (const l of v.looks.filter(x => x.id > peeks)) across({ kind: 'look', ...l }); peeks = v.looks.at(-1)?.id || 0;
    const moves = job?.moves || []; if (seen) for (const m of moves.filter(x => !seen.has(x.id) && ['hand', 'look'].includes(x.kind))) across(m); seen = new Set(moves.map(m => m.id));
  }
  root.append(box); const size = new ResizeObserver(() => drawTable()); size.observe(board); const vis = () => watch(); document.addEventListener('visibilitychange', vis);
  call('table:get').then(x => { v = x; draw(); if (who) look(who); else watch(); }).catch(e => toast(e.message, { bad: true }));
  sc.on('table', x => { v = x; draw(); }); sc.on('team', draw); sc.on('approvals', draw); sc.on('groupchat', () => { if (asked) draw(); }); sc.on('table-shot', x => { shots[x.who] = x.shot; pictures(); }); sc.every(1000, () => { if (v && Object.keys(v.slow).length) draw(); }); sc.every(30000, () => { if (v && !document.hidden) draw(); });
  return () => { over = true; size.disconnect(); document.removeEventListener('visibilitychange', vis); watch(); sc.end(); };
}
export function installTable(addView) { addView('table', tableView); }
