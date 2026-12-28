// An open conversation without the name, who is meant, and the door for Golem.
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { proofOf, lines } = require('../../../src/link');
module.exports = async ({ google, state, panel, P, mouse, away, mode, text, speech, silence, asleep, sentAudio, sleep, until, need, step, shot, mid, data, win, page, js, x }) => {
  const inner = () => globalThis.anansiTest;
  // What the judge says. words is what it heard.
  let verdict = { words: '', to_athena: true, sure: 0.9 }, judged = [];
  const before = google.onStep;
  google.onStep = async (model, q) => {
    if (/is the newest thing that was said meant for Athena/.test(JSON.stringify(q.systemInstruction || ''))) { judged.push({ model, q }); await sleep(120); return [{ text: JSON.stringify(verdict) }]; }
    return before ? before(model, q) : [{ text: 'Okay.' }];
  };
  const say = async (v, tenths = 10) => { verdict = v; await speech(tenths, 0.08, 9); await silence(18); };
  const setting = (name, v) => P(`anansi.call('set', ${JSON.stringify(name)}, ${JSON.stringify(v)})`);
  const open = async () => { await P("anansi.call('voice', true)"); await until('listening', () => P('state.called')); await until('the connection', () => !!google.live && google.sockets.size > 0); await sleep(150); };
  await step('The microphone button opens a conversation, and the first words need no judge', async () => {
    judged = []; await open(); need(await P('state.staying'), 'no conversation');
    const sent = sentAudio(); await say({ to_athena: false, sure: 1, words: 'x' }); need(sentAudio() > sent, 'the first words were held back'); need(!judged.length, 'it was judged');
    google.live.heard('What day is it?'); google.live.speak('It is Saturday.', 300); google.live.done();
    await until('the open island', async () => (await mode()) === 'open'); await sleep(500); await shot('open', `400x90+${mid - 200}+0`);
  });
  await step('Talk to somebody else goes to the small model only, and Athena stays out of it', async () => {
    judged = []; const sent = sentAudio(), was = google.setups.length;
    await say({ to_athena: false, sure: 0.95, words: 'Mom, can you pass the ball?' }); await sleep(500);
    need(judged.length >= 1 && judged.length <= 2, `${judged.length} judged`); need(/flash-lite/.test(judged[0].model), judged[0].model);
    need(sentAudio() === sent && google.setups.length === was, 'The talking model heard it'); need((await mode()) === 'open', await mode());
    const parts = judged[0].q.contents[0].parts; need(parts.some((p) => p.inlineData?.mimeType === 'audio/wav') && parts.some((p) => p.inlineData?.mimeType === 'image/jpeg'), 'sound and picture'); need(/It is Saturday/.test(JSON.stringify(parts)), 'what was said before');
    need(!/pass the ball/.test(await text()), 'It was shown'); need(/Left out 1 thing/.test(await P("$('line').textContent")), await P("$('line').textContent"));
  });
  await step('Words that are meant for Athena go through without the name, all of them', async () => {
    judged = []; const from = google.heard.length; await say({ to_athena: true, sure: 0.9, words: 'and tomorrow?' }, 14);
    await until('the sound', () => google.heard.slice(from).filter((m) => m.realtimeInput?.audio && Buffer.from(m.realtimeInput.audio.data, 'base64')[0] === 9).length === 14);
    google.live.heard('And tomorrow?'); google.live.speak('Sunday.', 300); google.live.done(); await until('the answer', async () => /Sunday/.test(await text())); await until('open again', async () => (await mode()) === 'open');
    return `${judged.length} looks`;
  });
  await step('The name always goes through, also when the judge said no', async () => {
    const sent = sentAudio(); await say({ to_athena: false, sure: 0.9, words: 'an answer' }); await sleep(400); need(sentAudio() === sent, 'went through'); state.hearName(0.9); await until('the sentence', () => sentAudio() > sent + 9);
    google.live.heard('Athena, go on'); google.live.done(); await sleep(200);
  });
  await step('While another app uses the microphone it only listens for its name', async () => {
    await sleep(4100); state.mics = ['Discord']; judged = []; const sent = sentAudio(); await say({ to_athena: true, sure: 1, words: 'yes do it' }); await sleep(400);
    need(!judged.length && sentAudio() === sent, 'It went somewhere'); need(/Discord is using the microphone/.test(await P("$('line').textContent")), await P("$('line').textContent")); state.mics = []; await sleep(4100);
  });
  await step('If it cannot be judged, the open conversation needs the name', async () => {
    google.refuse = (model, q) => /meant for Athena/.test(JSON.stringify(q.systemInstruction || '')) ? { code: 400, message: 'no' } : null; const sent = sentAudio(); await say({}); await sleep(600); google.refuse = null; need(sentAudio() === sent, 'It went through');
  });
  await step('"That\'s all" ends it, and so do Esc twice, locking the computer and time', async () => {
    await say({ to_athena: true, sure: 0.9, words: "that's all" }); google.live.heard("That's all, thanks."); await asleep(); need(!(await P('state.staying')), 'still open');
    await open(); state.down.add(27); await sleep(80); state.down.delete(27); await sleep(120); state.down.add(27); await sleep(80); state.down.delete(27); await asleep();
    await open(); inner().lock(true); await asleep(); inner().lock(false); await sleep(200);
    await open(); inner().attention().answer(); inner().attention().last -= 179000; await sleep(700); need(await P('state.called'), 'too soon'); inner().attention().last -= 2000; await asleep();
  });
  await step('Saying the name alone opens no conversation, "let\'s talk" does, and it can be switched off', async () => {
    await speech(10); await silence(6); state.hearName(0.9); await until('listening', () => P('state.called')); need(!(await P('state.staying')), 'the name opened one'); await until('connected', () => google.sockets.size > 0); await sleep(300);
    google.live.heard("Athena, let's talk"); await until('a conversation', () => P('state.staying')); google.live.done(); await P("anansi.call('voice', false)"); await asleep();
    await setting('conversation', 'off'); await open(); need(!(await P('state.staying')), 'it opened one'); await P("anansi.call('voice', false)"); await asleep(); await setting('conversation', 'button');
  });
  await step('After a normal answer, talk to somebody else sends it back to sleep', async () => {
    await speech(10); await silence(6); state.hearName(0.9); await until('listening', () => P('state.called')); await until('connected', () => google.sockets.size > 0); await sleep(300); google.live.heard('Athena, hi'); google.live.speak('Hi.', 200); google.live.done(); await sleep(500);
    const sent = sentAudio(); await say({ to_athena: false, sure: 0.9, words: 'Dad, are you ready?' }); await until('sleep', async () => !(await P('state.called')), 3000); need(sentAudio() === sent, 'It was sent');
  });
  await step('Its memory is asked for on the screen when somebody asks out loud', async () => {
    const c = inner().computer(); c.longTerm = { search: async () => 'Sandstorm is in January.' }; await open(); inner().attention().touch(); c.begin();
    const run = c.run('recall', { query: 'Sandstorm' }, null); await until('the card', async () => (await mode()) === 'asks'); need(/Look in your memory/.test(await P("$('ap-action').textContent")), 'which card'); await sleep(1400); mouse(mid, 0); await until('big', async () => (await mode()) === 'big'); await P("anansi.call('approval', { id: pending.id, allowed: true })");
    need(/January/.test((await run).result), 'no answer'); need(/January/.test((await c.run('recall', { query: 'Sandstorm' }, null)).result), 'asked twice'); await away(); await P("anansi.call('stop')"); await P("anansi.call('voice', false)"); await asleep();
  });
  // ---------- Golem ----------
  const golem = async () => {
    const at = JSON.parse(fs.readFileSync(path.join(data, 'link.json'), 'utf8')), s = net.connect(at.at), waiting = new Map(), events = []; let n = 0, ready; const known = new Promise((ok) => { ready = ok; });
    s.on('error', () => {}); lines(s, (m) => { if (m.nonce) { const mine = randomBytes(24).toString('hex'); s.write(JSON.stringify({ nonce: mine, proof: proofOf(at.key, 'golem', m.nonce, mine) }) + '\n'); } else if (m.proof) ready(m); else if (m.event) events.push(m.data); else waiting.get(m.id)?.(m); }, () => {});
    await known; return { s, events, ask: (what, values) => new Promise((ok) => { waiting.set(++n, ok); s.write(JSON.stringify({ id: n, do: what, with: values }) + '\n'); }) };
  };
  await step('Golem sees its state and version, opens its settings and starts a conversation', async () => {
    const g = await golem(); await g.ask('golem', { locked: false, pin: true }); const { result } = await g.ask('state'); need(result.mode === 'asleep' && /^\d+\.\d+\.\d+$/.test(result.version), JSON.stringify(result)); need(!/Sandstorm|Saturday/.test(JSON.stringify(result)), 'it told what was said');
    need(!win('Athena settings'), 'already open'); await g.ask('settings', { section: 'golem' }); await until('the settings', () => win('Athena settings')); await sleep(900); need(/Connected to Golem/.test(await js(win('Athena settings'), "document.getElementById('golem-note').textContent")), 'the note'); await shot('settings-golem'); win('Athena settings').close();
    await g.ask('talk'); await until('a conversation', () => P('state.staying')); await until('the news', () => g.events.some((e) => e.mode === 'in a conversation')); need((await g.ask('close')).result.busy === 'you are talking to it', 'it would close in the middle'); await g.ask('sleep'); await asleep();
    need((await g.ask('ask', { text: 'open Chrome' })).error, 'it takes orders'); g.s.destroy();
  });
  await step('A note from Golem is used while Golem is unlocked, and hidden when it is locked or closed', async () => {
    const g = await golem(), c = inner().computer(); await g.ask('guide', { text: '- School: Planner, Grades and Classroom.' }); await g.ask('golem', { locked: false, pin: true, call: '' }); await g.ask('note', { id: 'p1', title: 'Faceoff timer', text: 'Open Golem, then Creations.' });
    c.begin(); need(/Creations/.test((await c.run('golem_info', { question: 'faceoff timer' }, null)).result), 'not found'); await g.ask('golem', { locked: true, pin: true }); need(!/Creations/.test((await c.run('golem_info', { question: 'faceoff timer' }, null)).result), 'shown while locked'); need(/Planner/.test((await c.run('golem_info', { question: 'grades' }, null)).result), 'the guide');
    await g.ask('golem', { locked: false, pin: true }); g.s.destroy(); await sleep(200); need(!/Creations/.test((await c.run('golem_info', { question: 'faceoff timer' }, null)).result), 'shown while Golem is closed');
  });
  await step('On a call in Golem, an open conversation needs the name', async () => {
    const g = await golem(); await g.ask('golem', { locked: false, pin: true, call: 'High John' }); await open(); google.live.heard('Hi'); google.live.done(); await sleep(300); judged = []; const sent = sentAudio(); await say({ to_athena: true, sure: 1, words: 'what is due' }); await sleep(300); need(sentAudio() === sent && !judged.length, 'It answered into the call'); need(/on a call with High John/.test(await P("$('line').textContent")), await P("$('line').textContent")); need((await g.ask('state')).result.mine === false, 'High John would not hear'); inner().store().set('judge', false); await say({ words: 'and tomorrow' }); await sleep(300); inner().store().set('judge', true); need(sentAudio() === sent, 'It answered into the call when judging is off');
    await g.ask('golem', { locked: false, pin: true, call: '' }); await P("anansi.call('voice', false)"); await asleep(); g.s.destroy();
  });
  await step('Practising the name sets it to the voice, and wakes nothing', async () => {
    await P("anansi.call('open-settings')"); const w = await until('the settings', () => win('Athena settings')); await sleep(900); await js(w, "document.getElementById('practise').click()"); await until('the helper again', () => state.ears.length === 1); await sleep(200);
    for (const s of [0.18, 0.3, 0.35, 0.5, 0.42]) { state.hearName(s); await sleep(60); } await until('the end', async () => /set to your voice/.test(await js(w, "document.getElementById('practise-note').textContent"))); need(!(await P('state.called')), 'it woke up');
    const st = inner().store(); need(st.get('athenaLow') === 0.14 && st.get('athenaSure') === 0.35 && st.get('nameLow') === 0.2, `${st.get('athenaLow')} ${st.get('athenaSure')} ${st.get('nameLow')}`); st.set('athenaLow', 0.2); st.set('athenaSure', 0.6); w.close(); return 'low 0.14, sure 0.35';
  });
  google.onStep = before;
};
