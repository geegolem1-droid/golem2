const H = window.anansi;
const $ = (id) => document.getElementById(id);
let hideTimer;
H.on('open', (on) => $('edge').classList.toggle('open', on));
H.on('cursor', ({ x, y, clicked }) => {
  const p = $('ptr');
  p.style.transform = `translate(${x}px, ${y}px)`;
  p.classList.add('on');
  if (clicked) { p.classList.remove('click'); void p.offsetWidth; p.classList.add('click'); }
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => p.classList.remove('on'), 6000);
});
H.on('cursor-hide', () => $('ptr').classList.remove('on'));

// The gold loop around what the person circled with the mouse while talking.
H.on('trail', (points) => {
  const g = svg('g', { class: 'trail' });
  for (const c of ['halo', 'ink']) g.append(svg('polygon', { class: c, points: points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') }));
  $('ink').append(g);
  setTimeout(() => g.classList.add('fade'), 1600);
  setTimeout(() => g.remove(), 2200);
});

// ---------- Drawings ----------
// Each drawing is a group of shapes with one X: { g: shapes in the svg, extra: labels and the X, box: area it covers }.
const groups = new Map();
const MAX_GROUPS = 40;
const THICK = { small: 4, medium: 6, large: 10 };
const color = (c) => (c && CSS.supports('color', c) ? c : 'var(--gold)');
const svg = (name, attrs = {}) => { const e = document.createElementNS('http://www.w3.org/2000/svg', name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
const el = (cls, text = '') => { const e = document.createElement('div'); e.className = cls; e.textContent = text; return e; };
const place = (e, x, y) => Object.assign(e.style, { left: x + 'px', top: y + 'px' });
const hit = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

let holding = false; // While a note is dragged the whole screen catches the mouse, so a quick move cannot lose it.
function report() {
  const rects = holding ? [{ x: 0, y: 0, width: innerWidth, height: innerHeight }]
    : [...document.querySelectorAll('.x, .note')].map((e) => { const r = e.getBoundingClientRect(); return { x: r.x - 3, y: r.y - 3, width: r.width + 6, height: r.height + 6 }; });
  H.call('drawing-rects', rects);
}
function erase(id) {
  const group = groups.get(id);
  if (!group) return;
  group.g.remove();
  for (const e of group.extra) e.remove();
  groups.delete(id);
}
function begin(id) {
  const old = groups.has(id);
  erase(id);
  const group = { g: svg('g'), extra: [], box: null };
  if (!old) {
    group.g.setAttribute('class', 'new');
    setTimeout(() => group.g.removeAttribute('class'), 600);
  }
  groups.set(id, group);
  $('ink').append(group.g);
  while (groups.size > MAX_GROUPS) erase(groups.keys().next().value);
  return group;
}
const put = (group, e) => { group.extra.push(e); $('marks').append(e); return e; };
const grow = (group, r) => {
  const b = group.box || r;
  const x = Math.min(b.x, r.x), y = Math.min(b.y, r.y);
  group.box = { x, y, width: Math.max(b.x + b.width, r.x + r.width) - x, height: Math.max(b.y + b.height, r.y + r.height) - y };
};
function finish(id, group, corner) {
  const x = document.createElement('button');
  x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'Remove drawing');
  x.onclick = () => { erase(id); report(); H.call('drawing-removed', id); };
  const at = corner || group.box;
  put(group, x);
  place(x, Math.min(innerWidth - 26, Math.max(2, at.x - 12)), Math.min(innerHeight - 26, Math.max(2, at.y - 12)));
  report();
}
// A white edge under every line keeps it visible on any background.
function stroke(group, make, c, thick) {
  for (const [cls, extra] of [['halo', 4], ['ink', 0]]) {
    const e = make();
    e.setAttribute('class', cls);
    e.setAttribute('pathLength', 1);
    e.style.setProperty('--c', c);
    e.style.strokeWidth = thick + extra;
    group.g.append(e);
  }
}
function arrow(group, from, to, c, thick) {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const head = Math.min(12 + thick * 2.4, Math.hypot(to.x - from.x, to.y - from.y) * 0.7);
  const wing = (turn) => `${to.x - head * Math.cos(angle + turn)} ${to.y - head * Math.sin(angle + turn)}`;
  stroke(group, () => svg('path', { d: `M${from.x} ${from.y}L${to.x} ${to.y}M${wing(0.55)}L${to.x} ${to.y}L${wing(-0.55)}` }), c, thick);
}
// A smooth curve through the points.
function curve(p) {
  if (p.length === 2) return `M${p[0].x} ${p[0].y}L${p[1].x} ${p[1].y}`;
  let d = `M${p[0].x} ${p[0].y}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
    d += `C${b.x + (c.x - a.x) / 6} ${b.y + (c.y - a.y) / 6} ${c.x - (e.x - b.x) / 6} ${c.y - (e.y - b.y) / 6} ${c.x} ${c.y}`;
  }
  return d;
}
function label(group, text, c, near) {
  const e = put(group, el('label', text));
  e.style.setProperty('--c', c);
  const x = Math.min(innerWidth - e.offsetWidth - 16, Math.max(8, near.x));
  const y = near.y + near.height + 8 + e.offsetHeight > innerHeight - 8 ? Math.max(16, near.y - e.offsetHeight - 10) : near.y + near.height + 8;
  place(e, x, y);
  return { x, y, width: e.offsetWidth, height: e.offsetHeight };
}

const SHAPE = {
  area(group, s, c, thick) {
    const width = s.width ? Math.max(16, s.width) : 90, height = s.height ? Math.max(12, s.height) : 90;
    // Without a size the shape goes around the point. With a size it starts there.
    const x = s.width ? s.x : s.x - 45, y = s.height ? s.y : s.y - 45;
    const make = (cls) => () => { const e = s.shape === 'circle' ? svg('ellipse', { cx: x + width / 2, cy: y + height / 2, rx: width / 2, ry: height / 2 }) : svg('rect', { x, y, width, height, rx: 8 }); if (cls) e.setAttribute('class', cls); return e; };
    if (s.shape === 'highlight') { const e = make('wash')(); e.style.setProperty('--c', c); group.g.append(e); } else {
      if (s.fill) group.g.append(make('solid')());
      stroke(group, make(), c, thick);
    }
    const box = { x, y, width, height };
    if (s.fill && s.text) { const e = put(group, el('inside ' + s.size, s.text)); place(e, x, y); Object.assign(e.style, { width: width + 'px', height: height + 'px' }); s.text = ''; }
    return box;
  },
  arrow(group, s, c, thick) {
    const to = { x: s.x, y: s.y };
    // Without a tail, it comes from the side with more room.
    const from = s.x2 !== undefined ? { x: s.x2, y: s.y2 } : { x: s.x + (s.x > innerWidth - 160 ? -75 : 75), y: s.y + (s.y > innerHeight - 160 ? -75 : 75) };
    arrow(group, from, to, c, thick);
    // The label sits at the tail.
    return { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(to.x - from.x), height: Math.abs(to.y - from.y), near: { x: from.x - 20, y: from.y - (from.y < to.y ? 50 : 0), width: 0, height: 0 } };
  },
  line(group, s, c, thick) {
    stroke(group, () => svg('path', { d: `M${s.x} ${s.y}L${s.x2} ${s.y2}` }), c, thick);
    return { x: Math.min(s.x, s.x2), y: Math.min(s.y, s.y2), width: Math.abs(s.x2 - s.x), height: Math.abs(s.y2 - s.y) };
  },
  pen(group, s, c, thick) {
    stroke(group, () => svg('path', { d: curve(s.points) }), c, thick);
    const xs = s.points.map((p) => p.x), ys = s.points.map((p) => p.y);
    return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
  },
  text(group, s, c) {
    const e = put(group, el('words ' + s.size, s.text));
    e.style.setProperty('--c', c);
    const x = Math.min(innerWidth - e.offsetWidth - 8, Math.max(8, s.x)), y = Math.min(innerHeight - e.offsetHeight - 8, Math.max(8, s.y));
    place(e, x, y);
    s.text = '';
    return { x, y, width: e.offsetWidth, height: e.offsetHeight };
  },
  mark(group, s, c, thick) {
    const r = { small: 12, medium: 20, large: 34 }[s.size];
    const d = s.shape === 'check' ? `M${s.x - r} ${s.y}L${s.x - r / 3} ${s.y + r * 0.7}L${s.x + r} ${s.y - r * 0.8}` : `M${s.x - r} ${s.y - r}L${s.x + r} ${s.y + r}M${s.x + r} ${s.y - r}L${s.x - r} ${s.y + r}`;
    stroke(group, () => svg('path', { d }), c, thick);
    return { x: s.x - r, y: s.y - r, width: r * 2, height: r * 2 };
  },
};
const HOW = { circle: 'area', box: 'area', highlight: 'area', check: 'mark', cross: 'mark' };

H.on('clear', () => { for (const id of [...groups.keys()]) erase(id); report(); });
H.on('undraw', (id) => { if (groups.has(id)) { erase(id); report(); } });
H.on('draw', ({ id, shapes }) => {
  const group = begin(id);
  let only = null, first = null;
  for (const s of shapes) {
    const c = color(s.color);
    const box = SHAPE[HOW[s.shape] || s.shape](group, s, c, THICK[s.size]);
    grow(group, box);
    first ||= box;
    if (s.text) { const l = label(group, s.text, c, box.near || box); grow(group, l); only = shapes.length === 1 ? l : null; }
  }
  finish(id, group, only || first);
});

// A ring on a button, with an arrow from the words to it.
H.on('point', ({ id, rect, text, step, bar }) => {
  const group = begin(id);
  const pad = 7;
  const ring = { x: rect.x - pad, y: rect.y - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 };
  const thick = 4;
  const around = svg('g', { class: 'ring' });
  group.g.append(around);
  stroke({ g: around }, () => svg('rect', { ...ring, rx: Math.min(14, ring.height / 2) }), 'var(--gold)', thick);
  const words = put(group, el('label'));
  if (step) { const n = document.createElement('b'); n.textContent = step; words.append(n); }
  words.append(text || (step ? '' : 'Here'));
  const w = words.offsetWidth, h = words.offsetHeight;
  const midX = ring.x + ring.width / 2, midY = ring.y + ring.height / 2;
  const keepX = (x) => Math.min(innerWidth - w - 14, Math.max(10, x)), keepY = (y) => Math.min(innerHeight - h - 10, Math.max(16, y));
  const taken = [...groups].filter(([other, g]) => other !== id && g.words).flatMap(([, g]) => [g.words, g.ring]);
  if (bar) taken.push(bar);
  const tries = [];
  for (const gap of [56, 110, 170]) {
    tries.push({ x: keepX(midX - w / 2), y: ring.y + ring.height + gap }, { x: keepX(midX - w / 2), y: ring.y - gap - h }, { x: ring.x + ring.width + gap, y: keepY(midY - h / 2) }, { x: ring.x - gap - w, y: keepY(midY - h / 2) });
  }
  const fits = tries.map((t) => ({ ...t, width: w, height: h })).filter((t) => t.x >= 6 && t.y >= 12 && t.x + w <= innerWidth - 6 && t.y + h <= innerHeight - 6);
  const spot = fits.find((t) => !taken.some((r) => hit(t, r))) || fits[0] || { x: keepX(midX - w / 2), y: keepY(midY - h / 2), width: w, height: h };
  place(words, spot.x, spot.y);
  // The arrow runs between the nearest edges.
  const near = (v, a, size) => Math.min(a + size, Math.max(a, v));
  const from = { x: near(midX, spot.x + 14, w - 28), y: near(midY, spot.y, h) };
  const to = { x: near(from.x, ring.x + 4, ring.width - 8), y: near(from.y, ring.y, ring.height) };
  const long = Math.hypot(to.x - from.x, to.y - from.y);
  if (long > 24) { const back = (p, q, by) => ({ x: p.x + ((q.x - p.x) / long) * by, y: p.y + ((q.y - p.y) / long) * by }); arrow(group, back(from, to, 5), back(to, from, 6), 'var(--gold)', 5); }
  Object.assign(group, { words: spot, ring });
  grow(group, ring); grow(group, spot);
  finish(id, group, spot);
});

// ---------- Notes ----------
const cards = new Map();
let saveTimer;
let topNote = 0;
const height = (area) => { area.style.height = 'auto'; area.style.height = area.scrollHeight + 'px'; };
function newCard(id) {
  const card = el('note');
  const head = document.createElement('header');
  const name = document.createElement('span');
  name.textContent = `Note ${id}`;
  const close = document.createElement('button');
  close.textContent = '×'; close.title = 'Remove this note'; close.setAttribute('aria-label', `Remove note ${id}`);
  close.onclick = () => H.call('note-remove', id);
  const area = document.createElement('textarea');
  area.spellcheck = false; area.maxLength = 6000; area.setAttribute('aria-label', `Note ${id}`);
  head.append(name, close); card.append(head, area);
  $('notes').append(card);

  const save = () => { clearTimeout(saveTimer); H.call('note-changed', id, { text: area.value }); };
  area.oninput = () => { height(area); report(); clearTimeout(saveTimer); saveTimer = setTimeout(save, 500); };
  area.onpointerdown = () => H.call('note-write', true);
  area.onblur = () => { save(); H.call('note-write', false); };
  area.onkeydown = (e) => { if (e.key === 'Escape') area.blur(); };

  let grip = null;
  head.onmousedown = (e) => e.preventDefault(); // Moving a note does not end the typing in it.
  head.onpointerdown = (e) => {
    if (e.target === close || e.button) return;
    const r = card.getBoundingClientRect();
    grip = { x: e.clientX - r.x, y: e.clientY - r.y };
    head.setPointerCapture(e.pointerId);
    card.classList.add('held');
    card.style.zIndex = ++topNote; // In front of the other notes.
    holding = true; report();
  };
  head.onpointermove = (e) => { if (grip && !e.buttons) drop(); else if (grip) place(card, e.clientX - grip.x, e.clientY - grip.y); };
  function drop() {
    if (!grip) return;
    grip = null; holding = false;
    card.classList.remove('held');
    H.call('note-changed', id, { x: card.offsetLeft, y: card.offsetTop });
    keepOnScreen(card); report();
  }
  head.onpointerup = drop; head.onpointercancel = drop; head.onlostpointercapture = drop;
  cards.set(id, { card, area });
  return cards.get(id);
}
function keepOnScreen(card) {
  place(card, Math.min(innerWidth - card.offsetWidth - 6, Math.max(6, card.offsetLeft)), Math.min(innerHeight - Math.min(card.offsetHeight, 80), Math.max(6, card.offsetTop)));
}
// A free spot, starting at the top right and going down, then further left.
function freeSpot(card) {
  const others = [...cards.values()].filter((c) => c.card !== card && c.card.style.left).map((c) => c.card.getBoundingClientRect());
  const w = card.offsetWidth, h = card.offsetHeight;
  for (let x = innerWidth - w - 24; x > 8; x -= w + 14) {
    for (let y = 70; y + h < innerHeight - 60; y += 20) {
      const r = { x, y, width: w, height: h };
      if (!others.some((o) => hit({ x: o.x - 10, y: o.y - 10, width: o.width + 20, height: o.height + 20 }, r))) return r;
    }
  }
  return { x: innerWidth - w - 24 - (others.length % 8) * 26, y: 70 + (others.length % 8) * 26 };
}
H.on('notes', (list) => {
  for (const [id, { card }] of cards) if (!list.some((n) => n.id === id)) { cards.delete(id); card.remove(); }
  for (const n of list) {
    const { card, area } = cards.get(n.id) || newCard(n.id);
    if (area.value !== n.text) { area.value = n.text; area.scrollTop = area.scrollHeight; }
    height(area);
    if (card.classList.contains('held')) continue;
    if (Number.isFinite(n.x) && Number.isFinite(n.y)) { place(card, n.x * innerWidth, n.y * innerHeight); keepOnScreen(card); } else {
      const at = freeSpot(card);
      place(card, at.x, at.y);
      H.call('note-changed', n.id, { x: at.x, y: at.y });
    }
  }
  report();
});

let numberTimer;
H.on('identify', (n) => {
  $('number').textContent = n;
  $('number').classList.add('on');
  clearTimeout(numberTimer);
  numberTimer = setTimeout(() => $('number').classList.remove('on'), 2500);
});
