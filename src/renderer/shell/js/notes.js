// Notes for the school day: type them, take a picture of written ones with the webcam, or put in a screenshot.
// The notes on the left by day, the open one on the right. Everything is saved while you type.
import { h, fill, icon, iconBtn, call, run, toast, dialog, promptBox, confirmBox, menu, select, ago, clock, dayName, plural, ymd } from './lib.js';
import { nav, scope } from './state.js';
import { frozen } from './freeze.js';
import { takePicture, shotDialog, shrink } from './notes-pictures.js';
const GAP = '[?]'; let course = '', words = '', deletedToo = false, saving = Promise.resolve(); // one thing after the other, also when you go to another page meanwhile
const later = fn => { const mine = saving.then(fn); saving = mine.catch(() => {}); return mine; };
const pictureFile = f => /^image\//.test(f.type) || /\.(hei[cf]|png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name);

function notesView(main, open) {
  const s = scope(); let alive = true, id = open === 'all' ? '' : open || '', note = null, info = { ready: false, auto: false, name: '', here: false, why: '', screen: false }, classes = [], all = { notes: [], deleted: [] }, cards = new Map(), day = ymd(), named = '', mine = course, turn = 0, dirty = false, timer = null, busy = false, made = false;

  // ---- left: every note ----
  const rows = h('div.nb-rows'), filter = h('div.nb-filter'), search = h('input.input', { type: 'search', placeholder: 'Search your notes', 'aria-label': 'Search your notes', value: words, oninput: () => { words = search.value; list(); }, onkeydown: e => { if (e.key === 'Escape' && search.value) { e.stopPropagation(); search.value = words = ''; list(); } } });
  const line = n => h('div.nb-row', { class: n.id === id ? 'on' : '' }, h('button', { onclick: () => nav.go('notes/' + n.id), 'aria-current': n.id === id ? 'page' : null }, h('b', n.title), n.preview && h('span.nb-pre', n.preview), h('span.nb-sub', [n.course, ymd(new Date(n.created)) === n.day && clock(n.created)].filter(Boolean).join(', '), n.count > 0 && h('span', { title: plural(n.count, 'picture') }, icon('image', 13), String(n.count)), n.private && h('span', { title: 'Private' }, icon('lock', 13)))), deletedToo && h('button.btn.sm', { onclick: run(async () => { await call('notes:put-back', { id: n.id }); toast('It is back.'); }) }, 'Put back'));
  async function list() {
    const me = ++turn, q = words.trim(), got = await call('notes:list').catch(() => null), found = got && q && !deletedToo ? await call('notes:find', { query: q, course: course || undefined }).catch(() => []) : null; if (!alive || me !== turn || !got) return; all = got; if (deletedToo && !got.deleted.length) deletedToo = false;
    const used = [...new Set(got.notes.map(n => n.course).filter(Boolean))].sort((a, b) => a.localeCompare(b)); if (course && !used.includes(course)) course = '';
    fill(filter, deletedToo ? h('button.link', { onclick: () => { deletedToo = false; list(); } }, 'Back to your notes') : used.length > 0 && select(course, [['', 'All classes'], ...used.map(c => [c, c])], v => { course = v; if (!id && !hasSomething()) { mine = v; head(); } list(); }, 'Class')); search.hidden = deletedToo;
    const show = deletedToo ? got.deleted : found || got.notes.filter(n => !course || n.course === course), days = []; for (const n of show) { if (days.at(-1)?.[0] !== n.day || deletedToo) days.push([n.day, []]); days.at(-1)[1].push(n); }
    const top = rows.scrollTop; fill(rows, deletedToo ? [h('p.nb-none.small', 'Deleted notes stay here for 30 days.'), show.map(line)] : show.length ? days.map(([d, ns]) => [h('div.side-head', dayName(d)), ns.map(line)]) : h('p.nb-none', q ? 'No note has all of these words.' : 'Your notes show up here, sorted by day.'), !deletedToo && !q && got.deleted.length > 0 && h('button.link.nb-bin', { onclick: () => { deletedToo = true; list(); } }, icon('trash', 14), `Deleted (${got.deleted.length})`)); rows.scrollTop = top;
  }

  // ---- right: one note ----
  const text = h('textarea.nb-text', { 'aria-label': 'Your notes', placeholder: 'Type your notes here', maxLength: 400000, oninput: () => { dirty = true; soon(); } }), title = h('input.nb-title', { 'aria-label': 'Title', placeholder: 'Title', maxLength: 120, autocomplete: 'off', oninput: () => { dirty = true; named = title.value; soon(); }, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); text.focus(); } } });
  const bar = h('header.nb-bar'), saved = h('span.nb-saved.muted.small', { role: 'status' }), pics = h('div.nb-pics'), gone = h('div.callout.nb-gone', { hidden: true }), sheet = h('div.nb-sheet', gone, title, text, pics), scroll = h('div.nb-scroll', sheet), tools = h('div.nb-tools');
  const hasSomething = () => !!(text.value.trim() || named.trim());
  const say = t => { saved.textContent = t; };
  const soon = () => { if (!timer) { say('Saving'); timer = setTimeout(flush, 250); } };
  // The first real word makes the note. An empty page is never kept.
  function flush(more = {}) {
    clearTimeout(timer); timer = null; const only = Object.keys(more).length > 0; if (!dirty && !only) return saving; if (!id && !hasSomething() && dirty && !only) { dirty = false; say(''); return saving; } if (!id && !hasSomething()) return saving;
    dirty = false; const v = { text: text.value, title: named, day, course: mine, ...more };
    return later(async () => { const d = await call('notes:save', { ...(id ? { id } : {}), ...v }); born(d.id); if (alive && !dirty) say('Saved'); }).catch(e => { dirty = true; if (e.code !== 'locked' && alive) { say('Not saved'); toast(e.message, { bad: true }); } });
  }
  const born = n => { if (id) return; id = n; made = true; if (alive) { nav.go('notes/' + id, { quiet: true }); load(); } };

  function head() {
    const date = h('input', { type: 'date', value: day, tabIndex: -1, 'aria-hidden': 'true', onchange: () => { if (!date.value) return; day = date.value; head(); flush({ day }); } });
    fill(bar, iconBtn('back', 'All notes', () => nav.go('notes/all'), 'nb-back'), h('button.nb-pick', { title: 'Change the day', onclick: () => date.showPicker() }, icon('calendar', 16), dayName(day), date), h('button.nb-pick', { class: mine ? '' : 'none', title: 'Change the class', onclick: e => pickClass(e.currentTarget) }, icon('school', 16), h('span', mine || 'Add a class')), h('span.grow'), saved,
      iconBtn('lock', note?.private ? 'Private: never sent to an AI on the internet, and agents cannot see it' : 'Make this note private', run(async () => { if (!id) { if (!hasSomething()) { toast('Write something first.'); return; } await flush(); } const on = !note?.private; await flush({ isPrivate: on }); toast(on ? 'Private. No agent can read this note.' : 'No longer private.'); }), note?.private ? 'on' : ''), iconBtn('more', 'More', e => more(e.currentTarget)));
  }
  const setClass = v => { mine = v; head(); flush({ course: v }); };
  const pickClass = at => menu(at, [...classes.slice(0, 14).map(c => ({ label: c, on: c === mine, run: () => setClass(c) })), classes.length && '-', { label: 'Another class', icon: 'plus', run: run(async () => { const v = await promptBox('Which class?', { placeholder: 'Biology' }); if (v?.trim()) { classes = [v.trim(), ...classes.filter(c => c !== v.trim())]; setClass(v.trim().slice(0, 80)); } }) }, mine && { label: 'No class', icon: 'close', run: () => setClass('') }].filter(Boolean));
  const more = at => menu(at, [
    id && { label: 'Copy the words', icon: 'copy', run: run(async () => { await navigator.clipboard.writeText([note?.title, text.value, ...(note?.pics || []).map(p => p.text)].filter(t => t?.trim()).join('\n\n')); toast('Copied.'); }) },
    note?.versions.length > 0 && { label: 'Earlier versions', icon: 'clock', run: run(async () => { const v = await dialog({ title: 'Earlier versions', wide: true, body: close => note.versions.map(x => h('div.item', h('div.grow', h('b', ago(x.at)), h('div.muted.small.nb-old', x.text.slice(0, 300))), h('button.btn.sm', { onclick: () => close(x.text) }, 'Use this'))) }); if (v !== null && v !== undefined) { text.value = v; dirty = true; await flush(); } }) },
    { label: info.name ? `Read new pictures right away (${info.name})` : 'Read new pictures right away', icon: 'eye', on: info.auto, run: run(() => setAuto(!info.auto)) },
    id && '-', id && { label: 'Delete this note', icon: 'trash', danger: true, run: run(remove) }]);
  async function remove() { await flush(); const old = id; await call('notes:delete', { id: old }); dirty = false; if (alive) nav.go('notes'); toast('Deleted. You can put it back for 30 days.', { action: 'Undo', onaction: run(async () => { await call('notes:put-back', { id: old }); nav.go('notes/' + old); }), ms: 9000 }); }
  // Going out to an AI provider by itself needs one clear yes, and again when it would go to another one.
  async function setAuto(on) { if (on && !info.ready) { toast(info.why, { bad: true }); return false; } if (on && !info.here && !await confirmBox('Read new pictures right away?', `Every picture you put into a note then goes to ${info.name}, which reads the writing. Pictures in private notes never go out.`, 'Yes, read them')) return false; info = { ...info, ...await call('notes:set', { auto: on }) }; drawPics(); return on; }

  // ---- pictures ----
  const byPic = p => ({ id, pic: p.id }), read = p => run(async () => { await call('notes:read', byPic(p)); })();
  function card(p) {
    let last = null, wait = null, unsaved = false; const img = h('img', { src: '/_blob/' + p.file, alt: 'Picture in this note', loading: 'lazy', width: p.w, height: p.h }), box = h('textarea', { 'aria-label': 'Words in this picture', placeholder: 'What it says', oninput: () => { unsaved = true; say('Saving'); wait ||= setTimeout(put, 250); } }), state = h('div.nb-state'), foot = h('div.nb-foot');
    const put = () => { clearTimeout(wait); wait = null; if (!unsaved) return; unsaved = false; const v = { id, pic: p.id, text: box.value }; later(() => call('notes:picture-text', v)).then(() => { if (alive && !unsaved) say('Saved'); }).catch(e => { if (e.code !== 'locked' && alive) { unsaved = true; say('Not saved'); toast(e.message, { bad: true }); } }); };
    const next = () => { const from = box.selectionEnd >= box.value.length ? 0 : box.selectionEnd, at = box.value.indexOf(GAP, from) < 0 ? box.value.indexOf(GAP) : box.value.indexOf(GAP, from); if (at < 0) return; box.focus(); box.setSelectionRange(at, at + GAP.length); };
    const el = h('article.nb-card', h('div.nb-look', h('button', { title: 'Look at it larger', onclick: () => larger(p) }, img)), h('div.nb-words', state, box, foot));
    const draw = q => {
      last = q; if (!unsaved && document.activeElement !== box || (!unsaved && q.text !== box.value)) box.value = q.text; const read1 = () => { put(); saving.then(() => read(q)); }, blocked = note.private && !info.here, can = info.ready && !blocked, where = info.here ? 'The picture stays on this PC.' : `The picture goes to ${info.name}.`; box.hidden = !!q.reading && !q.text; box.readOnly = !!q.reading;
      fill(state, q.reading ? [h('span.spin'), h('span.grow', `${q.reading} is reading the writing`), h('button.link', { onclick: run(() => call('notes:stop', byPic(q))) }, 'Stop')]
        : q.trouble ? [icon('warning', 16), h('span.grow', q.trouble), can && h('button.link', { onclick: read1 }, 'Try again')]
        : q.gaps ? [icon('eye', 16), h('span.grow', `${plural(q.gaps, 'word')} could not be read, marked ${GAP}`), h('button.link', { onclick: next }, q.gaps > 1 ? 'Go to the next' : 'Go to it')]
        : q.read?.none && !q.text ? [icon('eye', 16), h('span.grow', 'No writing was found in this picture.')]
        : q.text || q.read ? [h('span.grow', q.read ? `Read by ${q.read.by}. Check it against the picture.` : 'Your own words for this picture')]
        : can ? [h('button.btn.sm.primary', { onclick: read1 }, icon('eye', 15), 'Read the writing'), h('span.grow', where), !info.auto && h('button.link', { onclick: run(async () => { if (await setAuto(true)) read1(); }) }, 'Always')]
        : [icon('eye', 16), h('span.grow', blocked ? 'This note is private, so its pictures never go to an AI on the internet. You can type the words yourself.' : info.why), !blocked && h('button.link', { onclick: () => nav.go('settings/ai') }, 'Open Systems')]);
      state.classList.toggle('warn', !!q.trouble || (!q.reading && q.gaps > 0));
      fill(foot, h('span.grow', `${{ camera: 'Webcam', screen: 'Screenshot', file: 'Picture', paste: 'Pasted' }[q.from] || 'Picture'}, ${ymd(new Date(q.at)) === day ? clock(q.at) : dayName(ymd(new Date(q.at)))}`), iconBtn('more', 'More for this picture', e => menu(e.currentTarget, [(q.text || q.read) && can && { label: 'Read it again', icon: 'retry', run: read1 }, q.before && { label: 'Go back to the words before', icon: 'undo', run: run(() => call('notes:put-back', { ...byPic(q), read: true })) }, q.text && { label: 'Copy the words', icon: 'copy', run: run(async () => { await navigator.clipboard.writeText(box.value); toast('Copied.'); }) }, { label: 'Look at it larger', icon: 'expand', run: () => larger(q) }, { label: 'Take it out', icon: 'trash', danger: true, run: run(async () => { put(); await saving; const v = byPic(q); await call('notes:drop-picture', v); toast('Taken out.', { action: 'Undo', onaction: run(() => call('notes:put-back', v)), ms: 9000 }); }) }])));
    };
    return { el, draw, put, again: () => last && draw(last) };
  }
  const larger = p => { const im = h('img', { src: '/_blob/' + p.file, alt: 'Picture in this note' }), box = h('div.nb-large', im); im.onclick = () => box.classList.toggle('full'); dialog({ title: dayName(ymd(new Date(p.at))), body: box, onopen: d => d.classList.add('nb-dialog') }); };
  // Cards stay where they are when something changes, so nothing jumps while you type in one.
  function drawPics() { const now = note?.pics || []; for (const [k, c] of cards) if (!now.some(p => p.id === k)) { c.el.remove(); cards.delete(k); } now.forEach((p, i) => { let c = cards.get(p.id); if (!c) { c = card(p); cards.set(p.id, c); } c.draw(p); if (pics.children[i] !== c.el) pics.insertBefore(c.el, pics.children[i] || null); }); }
  // Makes the picture small enough to send and store, puts it into the note, and shows it.
  const add = (source, from, crop) => { say('Saving'); return later(async () => { const p = await shrink(source, crop), r = await call('notes:add-picture', { ...(id ? { id } : { day, course: mine }), data: p.data, from, w: p.w, h: p.h }); if (!id) born(r.id); await load(); if (alive) { say('Saved'); cards.get(r.pic)?.el.scrollIntoView({ block: 'nearest' }); } }).catch(e => { if (e.code === 'locked') return; if (alive) say(''); toast(e.message, { bad: true }); }); };
  const addAll = async (files, from) => { const good = files.filter(pictureFile); if (!good.length) { if (files.length) toast('That is not a picture. Notes take PNG, JPEG, WebP and GIF.', { bad: true }); return; } await flush(); for (const f of good) await add(f, from); };
  const choose = () => { const i = h('input', { type: 'file', multiple: true, accept: 'image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif', onchange: () => addAll([...i.files], 'file') }); i.click(); };
  const shot = run(async () => { if (busy) return; busy = true; tool(); try { await flush(); const p = await shotDialog(); if (p) await add(p.image, 'screen', p.crop); } finally { busy = false; tool(); } });
  const camera = run(async () => { await flush(); await takePicture(c => add(c, 'camera'), s); });
  const tool = () => fill(tools, h('button.btn', { onclick: camera }, icon('camera', 17), 'Use the camera'), info.screen && h('button.btn', { onclick: shot, disabled: busy }, icon('computer', 17), 'Take a screenshot'), h('button.btn', { onclick: choose }, icon('image', 17), 'Add a picture'), h('span.muted.small.nb-hint', info.screen ? 'You can also paste or drop a picture.' : 'You can also paste a screenshot or drop a picture.'));

  let asked = 0; async function load() {
    const me = ++asked, d = id ? await call('notes:get', { id }).catch(e => { if (e.code !== 'locked' && alive) { toast(e.message, { bad: true }); nav.go('notes'); } return null; }) : null; if (!alive || me !== asked) return; if (id && !d) return; const first = !note; note = d;
    if (d) { if (first || (!dirty && !timer)) { if (first && (dirty || hasSomething())) { /* the owner is ahead of what came back */ } else { if (text.value !== d.typed) text.value = d.typed; named = d.named; if (title.value !== d.named) title.value = d.named; } day = d.day; mine = d.course; } title.placeholder = !d.typed && !d.named && d.pics.some(p => p.text) ? d.title : 'Title'; }
    gone.hidden = !d?.deleted; sheet.classList.toggle('off', !!d?.deleted); text.readOnly = title.readOnly = !!d?.deleted; tools.hidden = !!d?.deleted; if (d?.deleted) fill(gone, icon('trash', 16), h('span.grow', 'This note is deleted.'), h('button.btn.sm', { onclick: run(() => call('notes:put-back', { id })) }, 'Put back')); head(); drawPics();
  }

  // ---- all of it ----
  const box = h('div.nb', { class: open === 'all' ? '' : 'in' }, h('aside.nb-list', h('div.nb-top', h('h1', 'Notes'), h('button.btn.sm.primary', { onclick: () => nav.go('notes') }, icon('plus', 15), 'New note')), search, filter, rows), h('section.nb-page', bar, scroll, tools)); fill(main, box);
  const paste = e => { if (frozen() || document.querySelector('dialog[open]')) return; const d = e.clipboardData, files = [...(d?.files || [])].filter(pictureFile); if (!files.length || d.getData('text/plain').trim()) return; e.preventDefault(); if (!note?.deleted) addAll(files, 'paste'); }; addEventListener('paste', paste); s.add(() => removeEventListener('paste', paste));
  const files = e => [...(e.dataTransfer?.types || [])].includes('Files'), page = box.querySelector('.nb-page'); let over = 0; page.ondragenter = e => { if (files(e)) { over++; page.classList.add('drop'); } }; page.ondragleave = e => { if (files(e) && --over <= 0) { over = 0; page.classList.remove('drop'); } }; page.ondragover = e => { if (files(e)) e.preventDefault(); }; page.ondrop = e => { over = 0; page.classList.remove('drop'); if (!files(e)) return; e.preventDefault(); if (!note?.deleted) addAll([...e.dataTransfer.files], 'file'); };
  // The last letters go in before Golem locks or closes.
  const rest = () => { flush(); for (const c of cards.values()) c.put(); }, hold = e => { if ((e.ctrlKey || e.metaKey) && !e.repeat) rest(); }; addEventListener('keydown', hold, true); addEventListener('pagehide', rest); addEventListener('blur', rest); s.add(() => { removeEventListener('keydown', hold, true); removeEventListener('pagehide', rest); removeEventListener('blur', rest); });
  s.on('notes', ids => { list(); if (ids.includes('')) facts(); if (id && ids.includes(id)) load(); }); s.on('ai', () => facts()); s.on('offline', () => facts());
  const facts = async () => { const [i, c] = await Promise.all([call('notes:state'), call('notes:classes')]).catch(() => []); if (!alive || !i) return; info = i; classes = c; tool(); drawPics(); };
  head(); tool(); list(); facts().then(load); if (!open && !frozen() && !document.querySelector('dialog[open]')) text.focus(); // at once, so the first letter is not lost
  // One that was begun here and emptied again goes to Deleted, so that no blank ones pile up.
  return () => { rest(); if (made && !hasSomething() && !cards.size && !note?.deleted) later(() => call('notes:delete', { id })).catch(() => {}); alive = false; s.end(); };
}
export function installNotes(addView) { addView('notes', notesView); }
