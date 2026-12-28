// The viewer: a file from an email or from Google Drive, open inside Golem. Pictures, PDFs, videos, sound and text. Nothing in a file can run.
import { h, fill, icon, iconBtn, call, run, toast, size, confirmBox, effects } from './lib.js';
import { nav, state } from './state.js';
import { connectGoogle } from './accounts.js';
const ICONS = { picture: 'image', pdf: 'file', video: 'film', sound: 'speaker', text: 'file', word: 'file', sheet: 'grid', slides: 'film' }, ICON_OF = name => ICONS[{ png: 'picture', jpg: 'picture', jpeg: 'picture', gif: 'picture', webp: 'picture', mp4: 'video', mov: 'video', webm: 'video', m4v: 'video', mp3: 'sound', m4a: 'sound', wav: 'sound', docx: 'word', xlsx: 'sheet', csv: 'sheet', pptx: 'slides' }[String(name).split('.').pop().toLowerCase()]] || 'file';
export const fileIcon = ICON_OF;
// The addresses of a file or folder in Drive, as src/main/viewer/drive.cjs reads them. Only to know which links open here.
export const isDrive = url => /^https:\/\/(drive\.google\.com\/(?:[\w./-]*file\/|(?:[\w./-]*\/)?(?:open|uc)\?|drive\/(?:[\w./-]*\/)?folders\/)|docs\.google\.com\/(?:a\/[^/]+\/)?(?:document|spreadsheets|presentation|drawings|file)\/(?:u\/\d+\/)?d\/(?!e\/))/i.test(url || '');
const closeAll = () => document.querySelectorAll('dialog[open]:not(.writer)').forEach(d => d.close());
// Opens a link from an email: a Drive file right here, a page in Golem's browser, or outside when the owner wants that.
export const visit = (url, { outside = false, account = '', ...more } = {}) => run(async () => { if (!outside && isDrive(url)) { openDrive(url, { account, ...more }); return; } closeAll(); const r = await call('mail:go', { url, outside }); if (r.outside) toast('Opened in your usual browser.'); else if (r.drive) openDrive(url, { account, ...more }); })();

// ---- the parts that show something ----
const at = f => '/_open/' + f.token, minutes = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function picture(f, bad) {
  const img = h('img', { src: at(f), alt: f.name, draggable: false, onerror: () => bad('This picture cannot be shown.') }), box = h('div.vw-picture', img); let big = false;
  box.addEventListener('click', e => { if (e.target !== img) return; big = !big; box.classList.toggle('big', big); if (big) { const r = img.getBoundingClientRect(); box.scrollTo((e.offsetX / r.width) * box.scrollWidth, 0); } }); img.title = 'Click for full size'; return { el: box };
}
function film(f, bad) {
  const v = h(f.show === 'sound' ? 'audio' : 'video', { src: at(f), controls: true, autoplay: true, playsInline: true, onerror: () => bad(f.show === 'sound' ? 'Golem cannot play this sound.' : 'Golem cannot play this kind of video.') });
  // Some phones record in a format that only gives sound here. Then Google's own player is the better one.
  v.addEventListener('loadeddata', () => { if (f.show === 'video' && !v.videoWidth) bad('Only the sound of this video can be played here.'); });
  return { el: h('div', { class: f.show === 'sound' ? 'vw-sound' : 'vw-film' }, f.show === 'sound' && [icon('speaker', 44), h('b', f.name)], v), stop: () => { v.pause(); v.removeAttribute('src'); v.load(); } };
}
function words(f, bad) { const pre = h('pre.vw-text', 'Opening'); fetch(at(f)).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('gone'))).then(b => { const u = new Uint8Array(b), wide = u[0] === 0xff && u[1] === 0xfe ? 'utf-16le' : u[0] === 0xfe && u[1] === 0xff ? 'utf-16be' : 'utf-8'; let t; try { t = new TextDecoder(wide, { fatal: true }).decode(b); } catch { t = new TextDecoder('windows-1252').decode(b); } pre.textContent = t.length > 1e6 ? t.slice(0, 1e6) + '\n\n[Only the first part is shown. Save the file to see all of it.]' : t || 'This file is empty.'; }).catch(() => bad('This file cannot be shown.')); return { el: pre }; }
function pdf(f, bad, close, account) {
  const frame = h('iframe.vw-pdf', { title: f.name }), count = h('span.muted.small'), tools = [iconBtn('less', 'Smaller', () => say({ zoom: 1 / 1.2 })), iconBtn('plus', 'Larger', () => say({ zoom: 1.2 })), count], say = (m, move) => frame.contentWindow?.postMessage(m, '*', move); frame.setAttribute('sandbox', 'allow-scripts'); frame.src = 'golem://viewer/frame.html'; let pages = 0;
  const hear = async e => {
    if (e.source !== frame.contentWindow) return; const m = e.data || {};
    if (m.hello) { try { const r = await fetch(at(f)); if (!r.ok) throw new Error('gone'); const data = await r.arrayBuffer(); say({ data }, [data]); } catch { bad('This file cannot be shown.'); } }
    else if (m.bad) bad('This PDF cannot be shown.'); else if (m.close) close(); else if (m.link) visit(String(m.link), { account });
    else if (m.locked) { const box = h('input.input', { type: 'password', autocomplete: 'off', 'aria-label': 'Password of this PDF', onkeydown: x => { if (x.key === 'Enter') { say({ password: box.value }); ask.remove(); } } }), ask = h('div.vw-ask', icon('lock', 22), h('p', m.wrong ? 'That password did not fit. Try again.' : 'This PDF has a password.'), box, h('button.btn.primary', { onclick: () => { say({ password: box.value }); ask.remove(); } }, 'Open')); frame.parentElement?.append(ask); box.focus(); }
    if (m.pages) pages = m.pages; if (m.page || m.ready) count.textContent = `Page ${m.page || 1} of ${pages}`;
  };
  addEventListener('message', hear); return { el: frame, tools, stop: () => removeEventListener('message', hear) };
}
// Word, Excel and PowerPoint, as the page Golem made of the file. Its frame has no scripts; links are followed from here.
function office(f, bad, close, account) {
  const frame = h('iframe.vw-pdf', { title: f.name }); frame.setAttribute('sandbox', 'allow-same-origin'); frame.src = '/_letter/' + f.page; frame.addEventListener('load', () => { const doc = frame.contentDocument; if (!doc?.body?.childElementCount) { bad('This file cannot be shown.'); return; } doc.addEventListener('click', e => { const a = e.target.closest?.('a[href]'); if (a) { e.preventDefault(); visit(a.getAttribute('href'), { account }); } }); doc.addEventListener('keydown', e => { if (e.key === 'Escape') close(); }); });
  return { el: h('div.vw-office', f.missing?.length > 0 && h('p.vw-note', `Not shown here: ${f.missing.join(', ')}. Save the file to see everything.`), frame) };
}
const SHOW = { office, picture, video: film, sound: film, text: words, pdf };

// ---- the window of the viewer ----
// list: [{ name, size, get }]. get() brings the opened file, or what stands in the way of it ({ need }).
export function openFiles(list, start = 0, { account = '', from = '', ask = null } = {}) {
  let n = start, turn = 0, now = null, part = null, back = document.activeElement; const name = h('b.vw-name'), about = h('span.vw-about'), tools = h('div.vw-tools'), stage = h('div.vw-stage'), d = h('dialog.vw', { 'aria-label': 'File' });
  const close = () => d.close(), clear = () => { part?.stop?.(); part = null; if (now?.token) call('view:close', { token: now.token }).catch(() => {}); now = null; };
  const go = to => { if (to < 0 || to >= list.length) return; n = to; void show(); };
  const say = (ic, title, text, ...more) => fill(stage, h('div.vw-say', icon(ic, 34), h('h2', title), text && h('p', text), h('div.row', more)));
  const here = f => { close(); closeAll(); run(() => call('mail:go', { url: f.url, here: true }))(); };
  const web = f => f?.url && h('button.btn', { onclick: () => here(f) }, icon('research', 16), 'Open Google\'s page'), outside = f => f?.url && h('button.btn', { onclick: () => run(async () => { await call('mail:go', { url: f.url, outside: true }); toast('Opened in your usual browser.'); })() }, icon('external', 16), 'Open in my usual browser');
  const save = f => run(async e => { const b = e?.currentTarget; if (f.risky && !await confirmBox('Save this file?', `"${f.name}" is a program or can start one. Only save it when you know who sent it and why.`, 'Save it', true)) return; if (b) b.disabled = true; try { if (await call('view:save', { token: f.token })) toast('Saved.'); } finally { if (b) b.disabled = false; } });
  const stuck = (f, text) => say(ICON_OF(f.name), text, f.drive ? 'Google\'s own page may still show it.' : 'You can save it and open it with another app.', f.token && h('button.btn', { onclick: save(f) }, icon('download', 16), 'Save'), web(f), outside(f));
  function needs(f) {
    if (f.need === 'allow') return say('lock', 'Golem may not open Drive files yet', f.account ? `Allow "Read files" for ${f.email}. Golem may then see all files in that Google Drive, and what others shared with it. It cannot change, delete or share any of them. If you do not want that, email works as before, and Google's own page can open this file.` : 'Connect your Google account and allow "Read files". Golem may then see the files in that Google Drive, but cannot change them.', h('button.btn.primary', { onclick: () => run(async () => { const g = await call('google:state'); d.close(); if (!g.client) { nav.go('settings/accounts'); return; } const old = g.accounts.find(a => a.id === f.account); if (await connectGoogle(g.caps, old?.role || 'personal', old, ['files.read'])) openFiles(list, n, { account, from, ask }); })() }, 'Allow Drive files'), web(f), outside(f));
    if (f.need === 'switch') return say('link', 'Drive is still switched off in your Google project', 'Open the page of the Google Drive API, press Enable, wait a minute and try again.', h('button.btn.primary', { onclick: () => run(async () => { const s = (await call('google:switches', { id: f.account })).find(x => x.service === 'drive'); if (s) { close(); await call('app:open', { url: s.url }); } })() }, 'Open that page'), h('button.btn', { onclick: () => show() }, icon('retry', 16), 'Try again'), web(f));
    if (f.need === 'share') return say('shield', 'This file is not shared with you', `Google does not let ${f.email} open it. Whoever sent it can share it with that address. On Google's page you can also press "Request access".`, ask && h('button.btn.primary', { onclick: () => { close(); ask(f); } }, icon('reply', 16), 'Ask them to share it'), web(f), outside(f));
    return say('research', f.name || 'This file', f.why || 'Google only shows this on its own page.', web(f), outside(f));
  }
  function folder(f) { fill(stage, h('div.vw-folder', f.items.length ? f.items.map(x => h('button.item', { onclick: () => { close(); openDrive(x.url, { account, from, ask }); } }, icon(x.folder ? 'projects' : ICON_OF(x.name), 18), h('span.grow', x.name), h('span.muted.small', x.folder ? 'Folder' : x.what || (x.size ? size(x.size) : '')))) : h('p.muted', 'This folder is empty.'))); }
  async function show() {
    const mine = ++turn, it = list[n]; clear(); name.textContent = it.name; about.textContent = ''; bar(); fill(stage, h('div.vw-say', h('span.spin'), h('p', it.size > 3e6 ? `Opening ${size(it.size)}` : 'Opening')));
    let f; try { f = await it.get(); } catch (e) { if (mine === turn && d.open) say('warning', 'It did not open', e.message, h('button.btn', { onclick: () => show() }, icon('retry', 16), 'Try again')); return; } if (mine !== turn || !d.open) { if (f?.token) call('view:close', { token: f.token }).catch(() => {}); return; }
    now = f; if (f.name) name.textContent = f.name.replace(/\.pdf$/i, x => f.what ? '' : x); about.textContent = [f.what || (f.size ? size(f.size) : ''), f.long ? minutes(f.long) : '', f.owner ? 'from ' + f.owner : from].filter(Boolean).join(' · ');
    if (f.need) needs(f); else if (f.folder) folder(f); else if (f.risky) say('warning', 'Golem does not open this', 'This kind of file can start a program. If you do not know who sent it, leave it alone.', h('button.btn', { onclick: save(f) }, icon('download', 16), 'Save it anyway')); else if (!SHOW[f.show]) stuck(f, f.why || 'Golem cannot show this kind of file'); else { part = SHOW[f.show](f, text => { if (mine === turn) { part?.stop?.(); part = null; bar(f); stuck(f, text); } }, close, account); fill(stage, part.el); }
    bar(f);
  }
  const bar = f => fill(tools, part?.tools && [part.tools, h('i.vw-gap')], list.length > 1 && [iconBtn('back', 'File before', () => go(n - 1), n ? '' : 'dim'), h('span.muted.small', `${n + 1} of ${list.length}`), iconBtn('forward', 'Next file', () => go(n + 1), n < list.length - 1 ? '' : 'dim'), h('i.vw-gap')], f?.url && [iconBtn('research', 'Open Google\'s page in Golem\'s browser', () => here(f)), iconBtn('external', 'Open in my usual browser', () => run(() => call('mail:go', { url: f.url, outside: true }))())], f?.token && iconBtn('download', 'Save', save(f)), iconBtn('close', 'Close (Esc)', close));
  d.append(h('header.vw-bar', h('span.vw-ic', icon('file', 18)), h('div.vw-title', name, about), tools), stage);
  d.addEventListener('keydown', e => { if (e.target.matches?.('input, textarea, video, audio')) return; if (e.key === 'ArrowLeft') go(n - 1); else if (e.key === 'ArrowRight') go(n + 1); });
  d.addEventListener('click', e => { if (e.target === d || e.target === stage) close(); }); d.addEventListener('close', () => { turn++; clear(); d.remove(); back?.focus?.(); }); document.body.append(d); d.showModal(); effects.sound('open'); void show(); return d;
}
export const openDrive = (url, more = {}) => openFiles([{ name: 'Google Drive', size: 0, get: () => call('view:drive', { url, ...(more.account && state.accounts.some(a => a.id === more.account && a.kind !== 'agentmail') ? { account: more.account } : {}) }) }], 0, more);
