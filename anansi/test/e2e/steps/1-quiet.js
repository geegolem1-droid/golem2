// Quiet until spoken to, and big only for a mouse that is pressed against the top edge.
module.exports = async ({ google, state, panel, P, mouse, away, mode, text, speech, silence, asleep, sentAudio, sleep, until, need, step, shot, mid }) => {
  await step('It starts flat and asleep, with the name helper running', async () => {
    await until('the helper', () => state.ears.length === 1);
    need(await mode() === 'flat', await mode());
    need(google.setups.length === 0, 'It connected by itself');
    const b = panel.getBounds();
    await shot('flat', `500x120+${mid - 250}+0`);
    return `window ${b.width} x ${b.height}`;
  });
  await step('The mouse near the top, passing along the edge, or clicking there does not open it', async () => {
    mouse(mid, 1); await sleep(900); need(await mode() === 'flat', 'one pixel below the edge opened it');
    mouse(mid, 4); await sleep(700); need(await mode() === 'flat', 'near the edge opened it');
    for (let i = -60; i <= 60; i += 4) { mouse(mid + i, 0); await sleep(25); }
    need(await mode() === 'flat', 'sliding along the edge opened it');
    mouse(mid - 200, 0); await sleep(700); need(await mode() === 'flat', 'beside the tab opened it');
    mouse(mid, 0); await sleep(200); mouse(mid, 30); await sleep(500); need(await mode() === 'flat', 'a short touch opened it');
    state.down.add(1); mouse(mid, 0); await sleep(700); state.down.delete(1); await sleep(600); need(await mode() === 'flat', 'dragging along the top opened it');
    mouse(300, 500); await sleep(150);
  });
  await step('Pressed against the top edge it opens, stays under the mouse, and closes when the mouse leaves', async () => {
    mouse(mid, 0);
    const t = Date.now();
    await until('the big view', async () => (await mode()) === 'big', 3000);
    const took = Date.now() - t;
    need(took >= 300, `too soon: ${took} ms`);
    await sleep(700);
    mouse(mid, 25); await sleep(900); need(await mode() === 'big', 'it closed under the mouse');
    await shot('big-empty', `700x200+${mid - 350}+0`);
    const at = Date.now(); mouse(300, 600);
    await until('it to close', async () => (await mode()) === 'flat', 3000);
    return `opened after ${took} ms, closed ${Date.now() - at} ms after leaving`;
  });
  await step('Talk in the room goes nowhere', async () => {
    const before = sentAudio(), asked = google.asked.length;
    await speech(40); await silence();
    await sleep(600);
    need(google.setups.length === 0 && sentAudio() === before && google.asked.length === asked, 'Something was sent to Google');
    need(await mode() === 'flat', 'It reacted');
  });
  await step('Its name wakes it, the whole sentence arrives, and it answers', async () => {
    google.onLive = null;
    const setups = google.setups.length, sent = sentAudio();
    await speech(25, 0.08, 7); await silence(6);
    state.hearName(0.9, Buffer.alloc(32 * 2500, 7));
    await until('the island', async () => (await mode()) === 'hears');
    need(await mode() !== 'big', 'The big view opened');
    await until('the connection', () => google.setups.length === setups + 1);
    await until('the sound', () => sentAudio() - sent >= 25);
    const loud = google.heard.filter((m) => m.realtimeInput?.audio && Buffer.from(m.realtimeInput.audio.data, 'base64')[0] === 7).length;
    need(loud === 25, `${loud} of 25 pieces of the sentence arrived`);
    const s = google.setups.at(-1);
    need(s.inputAudioTranscription.customVocabulary?.[0] === 'Athena', `vocabulary ${JSON.stringify(s.inputAudioTranscription)}`);
    need(s.realtimeInputConfig.automaticActivityDetection.silenceDurationMs === 1000, 'the pause');
    const tools = s.tools[0].functionDeclarations.map((t) => t.name);
    need(tools.includes('do_on_screen') && !tools.includes('click'), tools.join());
    await silence();
    google.live.heard('Athena, what day is it?');
    google.live.speak('It is Friday.', 900);
    await until('its voice lines', async () => (await mode()) === 'speaks');
    await sleep(250); await shot('speaks', `400x90+${mid - 200}+0`);
    google.live.done();
    await until('listening for a reply', async () => (await mode()) === 'hears');
    need(await mode() !== 'big', 'The answer opened the big view');
    return `${tools.length} tools`;
  });
  await step('The big view shows the question and the answer', async () => {
    mouse(mid, 0);
    await until('the big view', async () => (await mode()) === 'big');
    await sleep(800);
    need(/what day is it/.test(await text()) && /It is Friday/.test(await text()), await text());
    await shot('big-answer', `700x260+${mid - 350}+0`);
    await away();
  });
  await step('A reply needs no name, and then it goes back to sleep', async () => {
    const sent = sentAudio();
    await speech(8); await silence(16);
    need(sentAudio() > sent, 'The reply was not heard');
    google.live.heard('Thanks.'); google.live.done();
    const t = Date.now();
    await asleep();
    const quiet = sentAudio();
    await speech(20); await silence();
    need(sentAudio() === quiet, 'It still sent sound while asleep');
    return `asleep after ${Math.round((Date.now() - t) / 1000)} s`;
  });
  await step('A sound that is only like the name is checked first, and nothing shows', async () => {
    const seen = [];
    await speech(12); await silence(6);
    state.hearName(0.3);
    const watch = setInterval(async () => seen.push(await mode()), 60);
    await sleep(500);
    google.live.heard('Nancy, are you coming?');
    google.live.speak('Yes, on my way.', 400);
    google.live.call('do_on_screen', { job: 'open the door', their_words: 'x' });
    google.live.done();
    await sleep(1200); clearInterval(watch);
    need(seen.every((m) => m === 'flat'), `It showed ${[...new Set(seen)]}`);
    need(!/on my way/.test(await text()), 'The answer was shown');
    need(google.asked.length === 0 || !google.asked.some((a) => JSON.stringify(a.q).includes('open the door')), 'It acted');
    await asleep();
  });
  await step('An unsure call that really has the name in it goes through', async () => {
    await speech(12); await silence(6);
    const setups = google.setups.length;
    state.hearName(0.3);
    await until('a new connection', () => google.setups.length === setups + 1);
    await sleep(200);
    need(await mode() === 'flat', 'It showed before it was sure');
    google.live.heard('Ananzi, tell me a joke');
    await until('the island', async () => (await mode()) === 'hears');
    google.live.speak('Here is one.', 300); google.live.done();
    await until('the answer', async () => /Here is one/.test(await text()));
    await asleep();
  });
  await step('Its own voice does not wake it', async () => {
    await speech(6); await silence(6); state.hearName(0.95);
    await until('the island', async () => (await mode()) === 'hears');
    google.live.heard('Athena, talk'); google.live.speak('I am Athena and I talk for a while.', 1500);
    await until('its voice', async () => (await mode()) === 'speaks');
    state.hearName(0.4); await sleep(300);
    need(await mode() === 'speaks', 'It broke itself off');
    google.live.done();
    await asleep();
  });
  await step('The shortcut and the microphone button listen without the name', async () => {
    mouse(mid, 0); await until('the big view', async () => (await mode()) === 'big');
    await P("$('mic').click()");
    await until('listening', () => P('state.called'));
    await sleep(150);
    need(/^Listening/.test(await P("$('line').textContent")), await P("$('line').textContent"));
    await P("$('mic').click()");
    await until('not listening', async () => !(await P('state.called')));
    await away();
  });
};
