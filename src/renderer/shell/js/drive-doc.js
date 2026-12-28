// A Google Doc, open in Golem: read it, press Edit and type. What is typed goes to Google by itself after a short pause, and only the letters that changed.
import { h, fill, icon, iconBtn, call, run, toast, menu, promptBox, plural } from './lib.js';
import { drive, allow, pictures, stopCard, ink } from './drive-kit.js';
import { changes, moved, follow } from './drive-text.js';
import { fileHead } from './drive-head.js';
const THING = '\uFFFC', PAUSE = 700, MOST_WAIT = 5000, HEADS = [['p', 'Normal text'], ['title', 'Title'], ['subtitle', 'Subtitle'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3'], ['h4', 'Heading 4']];
// Words that Google did not take, kept until the owner had a chance to copy them.
const unsaved = new Map();

// ---- drawing ----
const TAG = { title: 'h1', subtitle: 'p', h1: 'h2', h2: 'h3', h3: 'h4', h4: 'h5', h5: 'h6', h6: 'h6', p: 'p' };
const lined = t => t.split('\v').flatMap((x, i) => i ? [h('br'), x] : [x]).filter(x => x !== '');
function runEl(r, pics) {
  if (r.is) { const n = { data: { n: r.t.length }, contentEditable: 'false' }; if (r.is === 'picture') { const img = h('img', { alt: r.alt || 'Picture', draggable: false, style: r.wide ? { width: Math.min(r.wide, 680) + 'px', aspectRatio: r.high ? `${r.wide}/${r.high}` : '' } : {} }); if (r.src) pics.lazy(img, 'drive:doc-picture', { key: r.src }); return h('span.thing.of-picture', n, img); } return h('span.thing.of-' + r.is, n, r.is === 'rule' || r.is === 'break' ? '' : r.link ? h('button.link', { onclick: () => call('mail:go', { url: r.link }) }, r.say) : r.say || ''); }
  const el = h('span', { class: ['b', 'i', 'u', 's', 'up', 'down', 'code', r.link && 'to'].filter(k => k && (k === 'to' || r[k])).join(' ') }, lined(r.t)); if (r.link) { el.dataset.link = r.link; el.title = r.link; } if (r.color) el.style.color = ink(r.color); if (r.mark) { el.style.backgroundColor = r.mark; el.style.color = ink('', r.mark); } if (r.size) el.style.fontSize = Math.min(96, r.size * 4 / 3) + 'px'; return el;
}
function lineEl(l, pics) {
  const el = h(TAG[l.head] || 'p', { class: 'dl', data: { head: l.head, ...(l.list ? { list: l.list.sort, mark: l.list.text } : {}), ...(l.align ? { align: l.align } : {}) } }, l.runs.map(r => runEl(r, pics))); const last = l.runs.at(-1); if (!last || last.t.endsWith('\v')) el.append(h('br')); if (l.list) el.style.setProperty('--level', l.list.level); if (l.indent) el.style.setProperty('--level', l.indent); return el;
}
// ---- the letters of a part, as Google counts them ----
// Every piece with letters, in order: a text, a soft line break, or a thing. A line break at the very end of a line only holds the line open.
function pieces(root) {
  const out = []; let first = true; const block = n => n.nodeType === 1 && /^(P|DIV|H[1-6]|LI|UL|OL|BLOCKQUOTE)$/.test(n.nodeName), walk = n => {
    if (n.nodeType === 3) { if (n.data) { out.push({ n, t: n.data.replace(/\n/g, ' ') }); if (n.parentNode === root) first = false; } return; } if (n.nodeType !== 1) return; if (n.dataset.n) { out.push({ n, t: THING.repeat(+n.dataset.n) }); return; }
    if (n.nodeName === 'BR') { const line = n.parentElement.closest('.dl, p, div') || root; let x = n; while (x && x !== line && !x.nextSibling) x = x.parentElement; out.push({ n, t: x === line || !x ? '' : '\v' }); return; }
    if (block(n) && n !== root) { const inner = [...n.childNodes].some(block); if (!inner) { if (!first) out.push({ n: null, t: '\n', of: n }); first = false; } } for (const c of n.childNodes) walk(c);
  }; for (const c of root.childNodes) walk(c); return out;
}
const textOf = root => pieces(root).map(p => p.t).join('');
function placeOf(root, node, off) { let at = 0; const target = node.nodeType === 1 ? node.childNodes[off] : null; for (const p of pieces(root)) { if (p.n === node && node.nodeType === 3) return at + off; if (target && p.n && (p.n === target || target.contains(p.n))) return at; if (target && p.of && p.of === target) return at + p.t.length; if (!target && node.nodeType === 1 && p.n && node.compareDocumentPosition(p.n) & 4 && !node.contains(p.n)) return at; if (!target && p.of && node.compareDocumentPosition(p.of) & 4 && !node.contains(p.of)) return at; at += p.t.length; } return at; }
function spotAt(root, want) { let at = 0; const all = pieces(root); for (const [i, p] of all.entries()) { if (p.n?.nodeType === 3 && want <= at + p.t.length) return [p.n, want - at]; if (p.n && p.n.nodeType === 1 && want <= at) return [p.n.parentNode, [...p.n.parentNode.childNodes].indexOf(p.n)]; if (p.of && want === at + 1 && (!all[i + 1] || all[i + 1].of)) return [p.of, 0]; at += p.t.length; } const end = root.lastElementChild || root; return [end, end.childNodes.length]; }
const picked = () => { const s = getSelection(); return s.rangeCount ? s.getRangeAt(0) : null; };
const select = (root, a, b = a) => { const r = document.createRange(); r.setStart(...spotAt(root, a)); r.setEnd(...spotAt(root, b)); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };

export function docPage(root, { account, id, sc, edit: now = false }) {
  const pics = pictures(), paper = h('div.paper-sheet', h('span.spin')), head = fileHead({ account, id, kind: 'doc' }), tabs = h('div.places'), tools = h('div.doc-tools', { hidden: true }), notes = h('div'); let doc = null, tab = '', parts = [], editing = false, over = false, timer = 0, first = 0, sending = null, again = false, failed = 0;
  const page = h('div.drive-inside', head.el, tools, h('div.doc-scroll', notes, tabs, paper)); root.append(page);
  const canEdit = () => doc && !doc.suggested && head.file?.can.edit !== false;

  // ---- the page ----
  const partEl = b => { const el = h('div.doc-part', { data: { part: b.part }, contentEditable: String(editing), spellcheck: true, role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Text of the Doc' }, b.lines.map(l => lineEl(l, pics))); if (!editing) el.removeAttribute('role'); const p = { el, part: b.part, start: b.start, server: b.text, base: b.text, lines: b.lines }; parts.push(p); return el; };
  const blocks = list => list.map(b => b.is === 'text' ? partEl(b) : b.is === 'contents' ? h('div.doc-contents', b.lines.map(l => lineEl(l, pics))) : h('div.tablewrap', h('table.doc-table', h('tbody', b.rows.map(r => h('tr', r.map(c => { const td = h('td', { colSpan: c.wide, rowSpan: c.high }, blocks(c.body)); if (c.tint && c.tint !== '#ffffff') { td.style.backgroundColor = c.tint; td.style.color = ink('', c.tint); } return td; }))))))), words = () => parts.map(p => textOf(p.el)).join(' ').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
  const texts = list => list.flatMap(b => b.is === 'text' ? [b] : b.is === 'table' ? b.rows.flat().flatMap(c => texts(c.body)) : []);
  function draw() { parts = []; fill(paper, blocks(doc.body), doc.notes.length > 0 && h('div.doc-notes', h('hr'), doc.notes.map((n, i) => h('p', h('sup', String(i + 1)), ' ', n)))); count(); }
  const count = () => { const n = words(); head.say(plural(n, 'word') ); };
  function frame() {
    fill(tabs, doc.tabs.length > 1 && doc.tabs.map(t => h('button.chip', { class: t.id === doc.tab ? 'on' : '', 'aria-pressed': String(t.id === doc.tab), onclick: run(async () => { await flush(); tab = t.id; await open(); }) }, t.title)));
    fill(notes, doc.suggested && h('div.callout', 'Somebody suggested changes in this Doc, so Golem only shows it. Accept or edit them on ', h('button.link', { onclick: run(() => drive.page({ account, id })) }, 'Google\'s page'), '.'), unsaved.has(account + id) && h('div.callout', 'Your last words did not reach Google. ', h('button.link', { onclick: () => { navigator.clipboard.writeText(unsaved.get(account + id)); unsaved.delete(account + id); frame(); toast('Copied. Paste them where they belong.'); } }, 'Copy them')));
    head.tools(canEdit() && h('button.btn', { class: editing ? '' : 'primary', 'aria-pressed': String(editing), onclick: run(() => edit(!editing)) }, icon(editing ? 'check' : 'edit', 16), editing ? 'Done' : 'Edit')); head.title(doc.title);
  }
  const open = async () => { try { const d = await drive.doc(account, id, tab); if (over) return; doc = d; tab = d.tab; draw(); frame(); if (now) { now = false; await edit(true); } } catch (e) { if (!over) fill(paper, stopCard(e, { account, id, service: 'docs', again: () => { fill(paper, h('span.spin')); void open(); } })); } };
  head.ready.then(() => { if (doc && !over) frame(); });

  // ---- editing ----
  async function edit(on) {
    if (on && !(await drive.state()).accounts.find(a => a.id === account)?.write && !await allow('write', account, { id })) return; if (!on) await flush(); if (over) return; editing = on; tools.hidden = !on; if (on) toolbar(); page.classList.toggle('editing', on); for (const p of parts) { p.el.contentEditable = String(on); on ? p.el.setAttribute('role', 'textbox') : p.el.removeAttribute('role'); } document.execCommand('defaultParagraphSeparator', false, 'p'); frame(); if (on) { parts[0]?.el.focus(); head.state('Saves as you type'); } else head.state('');
  }
  const dirty = () => parts.some(p => textOf(p.el) !== p.base);
  const typed = () => { count(); clearTimeout(timer); first ||= Date.now(); timer = setTimeout(() => void flush(), Math.max(0, Math.min(PAUSE, first + MOST_WAIT - Date.now()))); };
  // What Google has now, laid beside what is on the screen.
  function adopt(next, sent = new Map()) {
    const fresh = texts(next.body), same = fresh.length === parts.length && next.tab === doc.tab, at = picked(), here = at && parts.findIndex(p => p.el.contains(at.startContainer)); doc = next; if (!same) { draw(); frame(); return; } const fix = [];
    fresh.forEach((b, i) => {
      const p = parts[i], now = textOf(p.el); let mine = sent.has(p) ? sent.get(p) : p.base; p.start = b.start; p.server = b.text; if (now === b.text) mine = now; if (now !== mine) { p.base = mine; p.lines = b.lines; return; } // still typing: the rest follows with the next round
      const heads = [...p.el.children].map(x => x.dataset.head || 'p'), look = JSON.stringify(b.lines) === JSON.stringify(p.lines), text = now === b.text; p.base = b.text; if (sent.has(p) && text && !look) { b.lines.forEach((l, n) => { if (heads.length === b.lines.length && heads[n] !== l.head && l.head !== 'p' && heads[n] === 'p') { const from = b.start + b.text.split('\n').slice(0, n).join('\n').length + (n ? 1 : 0); fix.push({ do: 'line', from, to: from + 1, head: 'p' }); } }); }
      // Only words were typed and nothing else moved: the page is right as it stands, and the PC's own Undo goes on working.
      const plain = text && heads.length === b.lines.length && b.lines.every((l, n) => heads[n] === l.head && (p.el.children[n].dataset.list || '') === (l.list?.sort || '') && (p.el.children[n].dataset.mark || '') === (l.list?.text || '') && (p.el.children[n].dataset.align || '') === (l.align || '')); p.lines = b.lines; if (plain && sent.has(p)) return; if (look && text) return;
      const a = here === i && [placeOf(p.el, at.startContainer, at.startOffset), placeOf(p.el, at.endContainer, at.endOffset)]; fill(p.el, b.lines.map(l => lineEl(l, pics))); if (a) select(p.el, follow(a[0], now, b.text), follow(a[1], now, b.text));
    }); count(); if (fix.length) void write(fix);
  }
  // Sends what was typed. One after the other, so that every change knows where the last one left things.
  async function flush(more = []) {
    clearTimeout(timer); while (sending) { again = true; await sending; } if (!doc) return true; const list = [], sent = new Map(); first = 0; again = false;
    for (const p of parts) { const now = textOf(p.el); if (now === p.base) continue; sent.set(p, now); for (const c of moved(changes(p.base, now), p.base, p.server)) list.push({ do: 'text', from: p.start + c.from, to: p.start + c.to, text: c.text }); } if (!list.length && !more.length) return true;
    if (list.length) { if (!await write(list, sent)) return false; } return more.length ? write(more) : true;
  }
  async function write(list, sent = new Map()) {
    head.state('Saving'); let done = false; sending = (async () => {
      try { const r = await drive.docWrite({ account, id, tab: doc.tab, revision: doc.revision, changes: list, title: doc.title }); if (!r) { head.state('Not saved', true); return; } done = true; failed = 0; unsaved.delete(account + id); if (!over) { adopt(r, sent); head.state('Saved in Drive'); } }
      catch (e) {
        if (over) { unsaved.set(account + id, [...sent.values()].join('\n\n')); return; } if (e.code === 'changed') { const d = await drive.doc(account, id, tab).catch(() => null); if (d) { for (const p of parts) if (sent.has(p)) sent.set(p, p.base); adopt(d, sent); again = true; return; } }
        if (e.code === 'offline' || e.code === '429' || /^5/.test(e.code)) { failed++; head.state('Not saved yet. Golem tries again.', true); if (e.code === 'offline') { const d = await drive.doc(account, id, tab).catch(() => null); if (d) { const got = texts(d.body); adopt(d, new Map([...sent].filter(([p, t]) => got[parts.indexOf(p)]?.text === t))); if (!dirty()) { head.state('Saved in Drive'); failed = 0; return; } } } clearTimeout(timer); timer = setTimeout(() => void flush(), Math.min(30000, 3000 * failed)); return; }
        head.state('Not saved', true); toast(e.message, { bad: true }); const d = await drive.doc(account, id, tab).catch(() => null); if (d) { if (sent.size) unsaved.set(account + id, [...sent.values()].join('\n\n')); doc = d; draw(); frame(); }
      }
    })(); await sending; sending = null; if (again && !over) { again = false; if (dirty()) typed(); } return done;
  }

  // ---- the toolbar ----
  // The part, and from where to where in it. Without a selection it is the word at the caret.
  const range = (word = true) => { const r = picked(), p = r && parts.find(x => x.el.contains(r.startContainer)); if (!p || !p.el.contains(r.endContainer)) return null; let a = placeOf(p.el, r.startContainer, r.startOffset), b = placeOf(p.el, r.endContainer, r.endOffset); if (a === b && word) { const t = textOf(p.el); while (a > 0 && /[\p{L}\p{N}'_-]/u.test(t[a - 1])) a--; while (b < t.length && /[\p{L}\p{N}'_-]/u.test(t[b])) b++; } return { p, a, b, el: (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement) }; };
  const change = async make => { const r = range(); if (!r) { toast('Click into the text first.'); return; } const { p, a, b } = r, was = textOf(p.el); if (!await flush()) return; const one = make({ from: p.start + follow(a, was, p.server), to: p.start + follow(b, was, p.server), el: r.el, empty: a === b }); if (one) await flush([one]); };
  const look = k => run(() => change(({ from, to: end, el, empty }) => { if (empty) { toast('Choose some words first.'); return null; } return { do: 'look', from, to: end, look: k, on: !el.closest('.dl span')?.classList.contains(k) }; })), line = v => run(() => change(({ from, to: end }) => ({ do: 'line', from, to: Math.max(end, from + 1), ...v })));
  const addLink = run(async () => { const r = range(); if (!r || r.a === r.b) { toast('Choose the words of the link first.'); return; } const { p, a, b } = r, had = r.el.closest('[data-link]')?.dataset.link || '', url = await promptBox('Link', { value: had, placeholder: 'https://…', label: 'Save', note: 'Leave it empty to take the link away.' }); if (url === null) return; const u = url.trim(); if (u && !/^(https?:\/\/|mailto:)\S+$/i.test(u)) { toast('A link starts with https://', { bad: true }); return; } select(p.el, a, b); await change(({ from, to: end }) => ({ do: 'look', from, to: end, look: 'link', ...(u ? { url: u } : {}) })); });
  function toolbar() {
    const keep = e => e.preventDefault(), b = (ic, label, fn) => { const x = iconBtn(ic, label, fn); x.addEventListener('mousedown', keep); return x; }, t = (letter, label, k) => h('button.icon.fmt', { class: 'fmt-' + k, title: label, 'aria-label': label, onmousedown: keep, onclick: look(k) }, letter);
    fill(tools, h('select.input', { 'aria-label': 'Style', onchange: e => { const v = e.target.value; if (v) line({ head: v })(); e.target.value = ''; } }, h('option', { value: '' }, 'Style'), HEADS.map(([v, l]) => h('option', { value: v }, l))), h('i.gap'), t('B', 'Bold (Ctrl+B)', 'b'), t('I', 'Italic (Ctrl+I)', 'i'), t('U', 'Underline (Ctrl+U)', 'u'), t('S', 'Strikethrough', 's'), b('link', 'Link (Ctrl+K)', addLink), h('i.gap'),
      b('bullets', 'List with dots', line({ list: 'bullet' })), b('numbers', 'List with numbers', line({ list: 'number' })), b('check', 'Checklist', line({ list: 'check' })), b('less', 'No list', line({ list: 'none' })), h('i.gap'), b('align', 'Place on the line', e => menu(e.currentTarget, [['left', 'Left'], ['center', 'Middle'], ['right', 'Right'], ['justify', 'Both sides']].map(([v, l]) => ({ label: l, icon: 'align', run: line({ align: v }) })))), b('clean', 'Plain words again', run(() => change(({ from, to: end }) => ({ do: 'look', from, to: end, look: 'plain' })))));
  }
  paper.addEventListener('input', typed); paper.addEventListener('focusout', () => { if (editing && dirty()) typed(); });
  paper.addEventListener('beforeinput', e => { if (/^format/.test(e.inputType)) e.preventDefault(); });
  paper.addEventListener('paste', e => { if (!editing) return; e.preventDefault(); const t = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').replaceAll(THING, ''); if (!t) return; const list = t.split('\n'); if (list.length > 200) { void (async () => { const r = range(false); if (!r) return; const { p, a, b } = r, was = textOf(p.el); if (await flush()) await flush([{ do: 'text', from: p.start + follow(a, was, p.server), to: p.start + follow(b, was, p.server), text: t }]); })(); return; } list.forEach((l, i) => { if (i) document.execCommand('insertParagraph'); if (l) document.execCommand('insertText', false, l); }); });
  paper.addEventListener('drop', e => { if (editing) e.preventDefault(); });
  paper.addEventListener('keydown', e => { if (!editing) return; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey; if (c && !e.altKey && ['b', 'i', 'u'].includes(k)) { e.preventDefault(); e.stopPropagation(); look(k)(); } else if (c && !e.shiftKey && k === 'k') { e.preventDefault(); e.stopPropagation(); addLink(); } else if (c && k === 's') { e.preventDefault(); void flush(); } else if (e.key === 'Tab' && !e.shiftKey && !c) { e.preventDefault(); document.execCommand('insertText', false, '\t'); } else if (e.key === 'Escape') document.activeElement?.blur(); });
  paper.addEventListener('click', e => { const l = e.target.closest?.('[data-link]'); if (l && (!editing || e.ctrlKey)) { e.preventDefault(); run(() => call('mail:go', { url: l.dataset.link }))(); } });
  sc.every(45e3, async () => { if (document.hidden || !doc || sending || dirty() || document.querySelector('dialog[open]')) return; const d = await drive.doc(account, id, tab).catch(() => null); if (d && !over && !sending && !dirty() && d.revision !== doc.revision) adopt(d); });
  void open();
  return { end() { if (editing && dirty()) { const words2 = parts.map(p => textOf(p.el)).filter(Boolean).join('\n\n'); unsaved.set(account + id, words2); void flush().then(ok => { if (ok) unsaved.delete(account + id); else toast('Your last words did not reach Google. Open the Doc again to copy them.', { bad: true }); }); } over = true; clearTimeout(timer); pics.end(); } };
}
