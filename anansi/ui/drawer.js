// Earlier conversations, behind the left edge of the screen.
const $ = (id) => document.getElementById(id);
const H = window.anansi;
const TAB = { w: 5, h: 104, r: 4 };
const glass = new Glass($('glass'), { left: true });
let open = false, over = false, stepping = false, chosen = -1, list = [], view = null, leaving = 0;
const spring = new Spring({ ...TAB }, (now, done) => {
  $('shell').style.width = now.w + 'px'; $('shell').style.height = now.h + 'px';
  glass.shape(now.w, now.h, now.r);
  if (done && !open) { H.call('drawer', false); glass.rest(); }
});
async function show(on) {
  if (on === open) return;
  open = on;
  if (on) { await H.call('drawer', true); await draw(); }
  document.documentElement.style.setProperty('--tall', innerHeight + 'px');
  $('shell').classList.toggle('folded', !on);
  if (!on) { $('find').value = ''; chosen = -1; }
  glass.shimmer();
  spring.go(on ? { w: 246, h: innerHeight - 30, r: 24 } : TAB);
  watch();
}
const watch = () => { if (view?.on && open) glass.watch(() => ({ win: { x: screenX, y: screenY }, screen: view.screen })); else glass.rest(); };
H.on('glass', (g) => { view = g; watch(); });
addEventListener('resize', () => { document.documentElement.style.setProperty('--tall', innerHeight + 'px'); if (open) spring.go({ w: 246, h: innerHeight - 30, r: 24 }); glass.draw(); });
const pinned = () => $('pin').getAttribute('aria-pressed') === 'true';
const leave = () => { clearTimeout(leaving); leaving = setTimeout(() => { if (!over && !pinned() && !stepping && !(document.hasFocus() && $('find').value)) show(false); }, 350); };
document.documentElement.onmouseenter = () => { over = true; clearTimeout(leaving); show(true); };
document.documentElement.onmouseleave = () => { over = false; leave(); };
H.on('drawer-blur', leave);
$('pin').onclick = () => { $('pin').setAttribute('aria-pressed', !pinned()); };
$('find').oninput = () => draw();

const dayOf = (at) => { const d = new Date(at), now = new Date(); const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5); return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? d.toLocaleDateString([], { weekday: 'long' }) : d.toLocaleDateString([], { month: 'long', day: 'numeric' }); };
async function draw() {
  list = (await H.call('chats', $('find').value)) || [];
  let day = '';
  const out = [];
  list.forEach((c, i) => {
    if (dayOf(c.at) !== day) { day = dayOf(c.at); const h = document.createElement('h2'); h.textContent = day; out.push(h); }
    const row = document.createElement('div'), go = document.createElement('button'), no = document.createElement('button');
    row.className = 'chat' + (i === chosen ? ' on' : '');
    go.className = 'go'; go.textContent = c.title; go.title = `${c.title}, ${new Date(c.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
    go.onclick = () => { H.call('open-chat', c.id); if (!pinned()) show(false); };
    no.className = 'no'; no.textContent = 'Delete'; no.setAttribute('aria-label', `Delete ${c.title}`);
    no.onclick = async () => { await H.call('delete-chat', c.id); draw(); };
    row.append(go, no);
    out.push(row);
  });
  if (!out.length) { const h = document.createElement('h2'); h.textContent = $('find').value ? 'Nothing found' : 'Your conversations will be here.'; out.push(h); }
  $('list').replaceChildren(...out);
  $('list').querySelector('.on')?.scrollIntoView({ block: 'nearest' });
}
H.on('chats-changed', () => { if (open) draw(); });
H.on('step', async (by) => { stepping = true; await show(true); if (!list.length) return; chosen = (chosen + by + list.length) % list.length; draw(); });
H.on('step-done', () => { stepping = false; if (list[chosen]) H.call('open-chat', list[chosen].id); chosen = -1; leave(); });
spring.onStep(spring.now, false);
