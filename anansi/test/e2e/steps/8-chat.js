// Watching a chat: its whole finished reply is copied and put where the person said.
const { clipboard, ClipboardItem } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
module.exports = async ({ app, google, native, state, P, js, senses, page, win, mouse, away, mode, sleep, until, need, step, shot, mid, data }) => {
  const list = () => P("anansi.call('watches')");
  const clear = async () => { for (const w of await list()) await P(`anansi.call('cancel-watch', ${w.id})`); };
  const speaks = () => js(senses, "window.spokenOut = []; OPS.speak = ({ text }) => { spokenOut.push(text); return true; }; 1");
  const spoken = () => js(senses, 'spokenOut');
  // A chat page that works like the big ones: names for screen readers, a Stop button while it writes, a Copy button on code and one under every message.
  const CHAT = (who, { labels = true, old = 'Hi. What are we working on today?' } = {}) => `<style>.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)} pre{background:#ddd} #box{border:1px solid #888;min-height:24px;margin:8px}</style><nav>New chat<br>Algebra help</nav><main id=log></main><div id=box contenteditable aria-label="Message ${who}"></div><button id=send aria-label="Send prompt" onclick="ask(box.innerText)">^</button><small>${who} can make mistakes.</small>
<script>
  const put = (t) => { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); window.copies = (window.copies || 0) + 1; };
  const msg = (mine, text, raw) => { const d = document.createElement('article'); d.innerHTML = ${labels ? `'<h5 class=sr>' + (mine ? 'You said:' : '${who} said:') + '</h5>' + ` : ''}'<div class=t></div>'; d.t = d.querySelector('.t'); d.t.innerText = text; log.append(d); return d; };
  const bar = (d, raw) => { const b = document.createElement('button'); b.setAttribute('aria-label', 'Copy response'); b.textContent = 'c'; b.onclick = () => put(raw); d.append(b); };
  window.asked = [];
  function ask(text) { asked.push(text); box.innerText = ''; msg(true, text); if (window.next) reply(...next.shift()); }
  async function reply(parts, { gap = 250, stop = true, copy = true, code } = {}) {
    if (stop) { send.setAttribute('aria-label', 'Stop streaming'); await new Promise((r) => setTimeout(r, 900)); }
    const d = msg(false, '');
    for (const p of parts) { d.t.innerText += p; await new Promise((r) => setTimeout(r, gap)); }
    if (code) { const pre = document.createElement('pre'); pre.innerHTML = '<button aria-label="Copy">x</button><code></code>'; pre.lastChild.textContent = code; pre.firstChild.onclick = () => put(code); d.append(pre); }
    if (stop) send.setAttribute('aria-label', 'Send prompt');
    if (copy) bar(d, (window.raw || ((t) => t))(parts.join('')) + (code ? '\\n\\n\`\`\`\\n' + code + '\\n\`\`\`' : ''));
    window.finished = (window.finished || 0) + 1;
  }
  if (${JSON.stringify(old)}) bar(msg(false, ${JSON.stringify(old)}), ${JSON.stringify(old)});
</script>`;
  const DOC = (text = '') => `<div id=doc contenteditable aria-label="Document" style="min-height:300px;margin:20px;white-space:pre-wrap">${text}</div><script>doc.focus()</script>`;
  const chat = async (title, options, at = {}) => { const w = await page(title, CHAT(options?.who || 'ChatGPT', options), { x: 40, y: 130, w: 560, h: 520, ...at }); w.anansiProcess = 'chrome'; w.anansiUrl = options?.url || `https://chat.practice/c/${title.replace(/\W/g, '')}`; return w; };
  const LONG = ['First, find the slope. ', 'Take two points and divide the rise by the run. ', 'Then put one point into y = mx + b. ', 'Last, check it with the other point.'];
  const quiet = async () => { if ((await mode()) === 'asks') { mouse(mid, 0); await until('the look', async () => (await mode()) === 'big'); } mouse(1300, 700); await until('quiet', async () => (await mode()) === 'flat', 15000); };

  await step('Copies the whole reply once it is finished, pastes it at the end of a document, and sends nothing', async () => {
    await clear(); await speaks(); await quiet();
    const c = await chat('Algebra help'), d = await page('Essay', DOC('My notes'), { x: 660, y: 130, w: 560, h: 400 });
    const mine = await page('Game', '<h1>I am playing</h1>', { x: 500, y: 420, w: 300, h: 200 });
    await clipboard.write([new ClipboardItem({ 'text/plain': 'what I had copied', 'text/html': '<b>what I had copied</b>' })]); native.focus(c.id); await sleep(200);
    let n = 0; const words = 'watch this chat and when it replies copy the reply and paste it in my essay';
    google.onStep = () => (n++ ? [{ text: 'I am watching that chat.' }] : [{ functionCall: { name: 'monitor', args: { action: 'add', kind: 'reply', put: 'paste', to_window: 'Essay', what: 'The algebra chat replies', their_words: words } } }]);
    await P(`anansi.call('ask', ${JSON.stringify(words)})`);
    await until('the watch', async () => (await list()).length === 1, 9000);
    need(await P("$('approval').hidden"), 'It asked for an OK'); const [w] = await list(); need(/copy the whole reply and paste it at the end in "Anansi practice Essay", without sending it/.test(w.line[1]), w.line[1]);
    await sleep(3000); native.focus(mine.id);
    const asked = google.asked.length;
    await js(c, `raw = (t) => t.replace('First', '**First**'); next = [[${JSON.stringify(LONG)}, { gap: 900, code: 'y = 2x + 1' }]]; ask('How do I write the equation of a line?'); 1`);
    await until('the reply', () => js(c, 'window.finished'), 12000);
    await until('the paste', async () => /check it with the other point/.test(await js(d, 'doc.innerText')), 20000); await sleep(700);
    const got = await js(d, 'doc.innerText');
    need(/^My notes\n+\*\*First\*\*, find the slope\./.test(got) && got.trimEnd().endsWith('```') && got.includes('y = 2x + 1'), JSON.stringify(got));
    need((await js(c, 'asked.length')) === 1, 'It wrote into the chat'); need(google.asked.length === asked, 'It used the AI');
    await until('the clipboard back', async () => (await clipboard.readText()) === 'what I had copied'); need(await clipboard.has('text/html'), 'The formatting of what was copied is gone'); await until('the window back', () => state.front === mine.id);
    need((await list()).length === 0, 'It is still watching'); need((await spoken()).length === 0, 'It spoke'); need((await mode()) !== 'big', 'The big view opened');
    c.destroy(); d.destroy(); mine.destroy(); return `${got.length} characters`;
  });
  await step('Sends it to another chat only when that was said, every time, and two chats do not go on forever', async () => {
    await clear(); await quiet();
    const a = await chat('Chat one', { who: 'Claude' }), b = await chat('Chat two', { who: 'ChatGPT' }, { x: 640 });
    const set = async (from, to) => { const r = await P(`anansi.call('watch-chat', ${JSON.stringify({ chat: from.id, put: 'paste', to: to.id, send: true, again: true })})`); need(r.ok, r.error); };
    await set(a, b); await set(b, a); need(/then press Send/.test((await list())[0].line[1]), 'It does not say that it sends');
    await sleep(4500);
    const talk = (w, name) => js(w, `next = Array.from({ length: 12 }, (_, i) => [['${name} says number ' + (i + 1) + '. ', 'What do you think?'], { gap: 60 }]); 1`);
    await talk(a, 'Claude'); await talk(b, 'GPT');
    await js(a, "ask('Start'); 1");
    await until('the first one', async () => (await js(b, 'asked.length')) === 1, 20000);
    need(/^Claude says number 1\. What do you think\?$/.test((await js(b, 'asked[0]')).trim()), await js(b, 'asked[0]'));
    await until('the end of the circle', async () => (await list()).some((w) => w.paused && /kept answering each other/.test(w.why)), 45000);
    const sent = (await js(b, 'asked.length')) + (await js(a, 'asked.length')) - 1; await sleep(4000);
    need((await js(b, 'asked.length')) + (await js(a, 'asked.length')) - 1 === sent && sent <= 4, `${sent} messages`);
    await clear(); a.destroy(); b.destroy(); return `stopped after ${sent} messages`;
  });
  await step('An old reply, typing in the chat, another tab and a half-written reply do not set it off', async () => {
    await clear(); await quiet(); await clipboard.writeText('mine');
    const c = await chat('History');
    const r = await P(`anansi.call('watch-chat', ${JSON.stringify({ chat: c.id, put: 'clipboard' })})`); need(r.ok, r.error); await sleep(4500);
    await js(c, "box.innerText = 'I am still typing this question'; document.querySelector('nav').append('Something new in the list'); 1"); await sleep(9000);
    need((await list()).length === 1 && (await clipboard.readText()) === 'mine', 'It went off without a reply');
    await js(c, "box.innerText = ''; reply(['Part one. ', 'Part two is very long and slow. ', 'Part three.'], { gap: 4500 }); 1"); await sleep(6000);
    need((await clipboard.readText()) === 'mine', 'It copied a part');
    const was = c.anansiUrl; c.anansiUrl = 'https://other.practice/'; await until('waiting', async () => (await list())[0]?.away, 6000); await until('the reply', () => js(c, 'window.finished'), 16000); await sleep(5000);
    need((await clipboard.readText()) === 'mine', 'It copied from another tab'); c.anansiUrl = was;
    await until('the whole reply', async () => (await clipboard.readText()) === 'Part one. Part two is very long and slow. Part three.', 15000); c.destroy();
  });
  await step('Leaves out passwords and codes, and does not paste them', async () => {
    await clear(); await quiet(); await clipboard.writeText('mine');
    const c = await chat('Accounts'), d = await page('Plan', DOC(''), { x: 660, y: 130, w: 560, h: 400 });
    const r = await P(`anansi.call('watch-chat', ${JSON.stringify({ chat: c.id, put: 'paste', to: d.id, again: true })})`); need(r.ok, r.error); await sleep(4500);
    await js(c, "reply(['Sign in at the team page. ', 'The password: Tiger!2027x and then pick Roster.'], { gap: 100 }); 1");
    await until('the paste', async () => /pick Roster/.test(await js(d, 'doc.innerText')), 20000);
    const got = await js(d, 'doc.innerText'); need(!/Tiger/.test(got) && /left out/.test(got), got);
    await until('the word about it', async () => /looked like a password or code and was left out/.test(await P("$('answer').innerText"))); await sleep(3500);
    await js(c, "reply(['Your verification code is 482913'], { gap: 100 }); 1"); await until('the second', () => js(c, 'window.finished === 2'), 9000); await sleep(9000);
    need(!/482913/.test(await js(d, 'doc.innerText')), 'It pasted a code'); await clear(); c.destroy(); d.destroy();
  });
  await step('Keeps the reply when the place is gone, and says so', async () => {
    await clear(); await quiet(); await clipboard.writeText('mine');
    const c = await chat('Science'), d = await page('Report', DOC(''), { x: 660, y: 130, w: 560, h: 400 });
    const r = await P(`anansi.call('watch-chat', ${JSON.stringify({ chat: c.id, put: 'paste', to: d.id })})`); need(r.ok, r.error); await sleep(4500); d.destroy();
    await js(c, `reply(${JSON.stringify(LONG)}, { gap: 60 }); 1`);
    await until('the clipboard', async () => /check it with the other point/.test((await clipboard.readText())) && await P("/not open/.test($('answer').innerText)"), 25000);
    c.destroy();
  });
  await step('A chat that does not show who wrote what: a small model cuts out the reply, and a job gets it as text only', async () => {
    await clear(); await quiet(); await clipboard.writeText('mine');
    const c = await chat('Team chat', { labels: false, who: 'Coach' });
    const r = await P(`anansi.call('watch-chat', ${JSON.stringify({ chat: c.id, put: 'file', again: true })})`); need(r.ok, r.error); await sleep(4500);
    const dir = path.join(data, 'docs'); fs.mkdirSync(dir, { recursive: true }); app.setPath('documents', dir);
    const looks = [];
    google.onStep = (model, q) => { const t = q.contents[0].parts[0].text; looks.push(model); const lines = t.split('\n').slice(1); const at = lines.findIndex((l) => /Practice moves/.test(l)); return [{ text: JSON.stringify(at < 0 ? { reply: false, from: 0, to: 0 } : { reply: true, from: at + 1, to: at + 1 }) }]; };
    await js(c, "msg(true, 'When is practice? I am asking for everyone.'); 1"); await until('the first look', () => looks.length === 1, 14000); await sleep(3000);
    need(!fs.existsSync(path.join(dir, 'Anansi')), 'It took the person\'s own words for a reply');
    await js(c, "msg(false, 'Practice moves to 5 PM on Tuesday.'); 1");
    const file = await until('the file', () => { try { return fs.readdirSync(path.join(dir, 'Anansi'))[0]; } catch { return null; } }, 15000);
    const got = fs.readFileSync(path.join(dir, 'Anansi', file), 'utf8'); need(got.trim() === 'Practice moves to 5 PM on Tuesday.', JSON.stringify(got));
    need(looks.every((m) => m === 'gemini-3.5-flash-lite') && looks.length === 2, looks.join()); await clear(); c.destroy(); return file;
  });
  await step('Settings: the form for a chat', async () => {
    await clear(); await quiet(); await clipboard.writeText('mine');
    const c = await chat('Biology'), d = await page('Lab book', DOC('')); void d;
    await P("anansi.call('open-settings', 'watching-for')"); const s = await until('settings', () => win('Anansi settings')); await sleep(1800);
    const pick = (id, name) => js(s, `{ const e = document.getElementById('${id}'); e.value = [...e.options].find((o) => o.text.includes('${name}'))?.value; } 1`);
    await pick('c-chat', 'Biology'); await pick('c-to', 'Lab book'); await shot('settings-chat');
    await js(s, "document.getElementById('c-save').click(); 1"); await until('the watch', async () => (await list()).length === 1, 9000); await sleep(500);
    const row = await js(s, "document.getElementById('watches').innerText"); need(/Biology has a new reply[\s\S]*paste it at the end in "Anansi practice Lab book"/.test(row), row);
    await js(s, "[...document.querySelectorAll('#watches button')].find((b) => b.textContent === 'Delete').click(); 1"); await until('the end', async () => (await list()).length === 0);
    c.anansiBlind = true; await js(s, "document.getElementById('c-save').click(); 1"); await until('the reason', () => js(s, "/cannot be read as text/.test(document.getElementById('c-error').textContent)"), 5000);
    s.close(); c.destroy(); d.destroy();
  });
};
