const $ = (id) => document.getElementById(id);
const H = window.anansi;
let now = { text: '', title: '' };
H.on('answer', (a) => { now = a; $('title').textContent = a.title; $('text').replaceChildren(markdown(a.text)); $('note').textContent = ''; scrollTo(0, 0); });
$('copy').onclick = async () => { await H.call('copy', now.text); $('note').textContent = 'Copied'; };
$('save').onclick = async () => { try { $('note').textContent = `Saved: ${await H.call('save-answer', now.text, now.title || 'Answer')}`; } catch (e) { $('note').textContent = e.message; } };
