// What it is told to do, out loud or typed.
module.exports = async ({ google, state, P, js, senses, page, mouse, away, mode, text, speech, silence, asleep, sleep, until, need, step, shot, mid }) => {
  const call = async (sure = 0.95) => { await speech(10); await silence(5); const n = google.setups.length, warm = google.sockets.size; state.hearName(sure); if (!warm) await until('the connection', () => google.setups.length > n); await silence(); };
  const listen = () => js(senses, "window.spokenOut = []; OPS.speak = ({ text }) => { spokenOut.push(text); return true; }; 1");
  const spoken = () => js(senses, 'spokenOut');
  await listen();
  await step('A job that is said goes to the model that clicks well, with the sharpest pictures, and is really done', async () => {
    const w = await page('Buttons', "<button data-type=Button style='position:absolute;left:60px;top:80px;width:120px;height:40px' onclick='window.hit=(window.hit||0)+1;this.textContent=`Pressed`'>Save grades</button>");
    let n = 0;
    google.onStep = (model, q) => { n++; if (n === 1) { const list = JSON.stringify(q.contents.at(-1)); const number = /(\d+) Save grades/.exec(list)?.[1]; return [{ functionCall: { name: 'click_control', args: { number: Number(number) } } }]; } return [{ text: 'I pressed Save grades.' }]; };
    await call();
    google.live.heard('Athena, press the save grades button');
    google.live.call('do_on_screen', { job: 'Press the button "Save grades"', their_words: 'press the save grades button' }, 'job1');
    await until('working lines', async () => (await mode()) === 'works'); await shot('works', `400x90+${mid - 200}+0`);
    const back = await until('the result', () => google.heard.find((m) => m.toolResponse?.functionResponses?.[0]?.id === 'job1'));
    need(await js(w, 'window.hit') === 1, 'The button was not pressed once');
    need(back.toolResponse.functionResponses[0].response.result === 'I pressed Save grades.', JSON.stringify(back.toolResponse));
    const first = google.asked[0];
    need(first.model === 'gemini-4-hydrogen', first.model);
    const picture = first.q.contents[0].parts.find((p) => p.inlineData);
    need(picture?.mediaResolution?.level === 'MEDIA_RESOLUTION_ULTRA_HIGH', `picture ${JSON.stringify(picture?.mediaResolution)}`);
    need(/their|own words|heard/.test(JSON.stringify(first.q.contents[0].parts)), 'The words that were heard are missing');
    google.live.speak('Done, I pressed it.', 400); google.live.done();
    await asleep(); w.destroy();
    return `${google.asked.length} steps`;
  });
  await step('"Athena, stop" ends a job that is running', async () => {
    let going = 0;
    google.onStep = async (model, q) => { if (JSON.stringify(q).includes('You write down speech')) return [{ text: 'Athena, stop.' }]; going++; return [{ functionCall: { name: 'wait', args: { seconds: 0.3 } } }]; };
    await call();
    google.live.heard('Athena, wait for the page'); google.live.call('do_on_screen', { job: 'Wait for the page to change', their_words: 'wait' }, 'job2');
    await until('it to work', () => going >= 2);
    await speech(10); await silence(5); state.hearName(0.9);
    await until('it to stop', async () => (await mode()) !== 'works');
    await sleep(500); const n = going; await sleep(1200);
    need(going <= n, 'It went on');
    await asleep();
  });
  await step('Typed requests work, and the answer is not read out or shown by itself', async () => {
    google.onStep = () => [{ text: 'Two plus two is **4**.' }];
    await listen();
    mouse(mid, 0); await until('the big view', async () => (await mode()) === 'big');
    await P("$('box').value = 'what is two plus two'; $('box').dispatchEvent(new Event('input')); submit()");
    await away();
    await until('the answer', async () => /is 4/.test(await text()));
    await sleep(500);
    need(await mode() === 'flat', await mode());
    need((await spoken()).length === 0, 'It spoke although nobody spoke to it');
    mouse(mid, 0); await until('the big view', async () => (await mode()) === 'big'); await sleep(600); await shot('typed', `700x300+${mid - 350}+0`); await away();
  });
  await step('What needs an OK turns the island gold, waits, and shows its card under the mouse', async () => {
    const w = await page('Mail', "<button data-type=Button style='margin:80px;width:120px;height:40px' onclick='window.hit=1'>Send</button>");
    let n = 0;
    google.onStep = () => (n++ ? [{ text: 'Sent.' }] : [{ functionCall: { name: 'click_control', args: { name: 'Send', risky: true } } }]);
    await P("anansi.call('ask', 'press send')");
    await until('gold', async () => (await mode()) === 'asks');
    await sleep(800); await shot('asks', `400x90+${mid - 200}+0`);
    need(!(await js(w, 'window.hit')), 'It did not wait');
    mouse(mid, 0); await until('the big view', async () => (await mode()) === 'big');
    await sleep(1500); await shot('approval', `700x300+${mid - 350}+0`);
    const at = JSON.parse(await P("JSON.stringify((() => { const r = $('allow').getBoundingClientRect(); return { x: screenX + r.x + r.width / 2, y: screenY + r.y + r.height / 2 }; })())"));
    mouse(Math.round(at.x), Math.round(at.y)); await sleep(200); require('node:child_process').execFileSync('xdotool', ['click', '1']);
    await until('the click', () => js(w, 'window.hit'));
    await away(); await until('flat', async () => (await mode()) === 'flat'); w.destroy();
  });
  await step('When the good models are at their limit, the small one does not take over the clicking', async () => {
    google.refuse = (model) => (model === 'gemini-3.5-flash-lite' ? null : { code: 429, message: 'Quota exceeded per day' });
    const before = google.asked.length;
    await P("anansi.call('ask', 'open the settings of my game')");
    await until('the problem', async () => /limit|requests for today/i.test(await text()));
    const used = google.asked.slice(before).map((a) => a.model);
    google.refuse = null;
    need(!used.includes('gemini-3.5-flash-lite'), used.join());
    need(await P("$('shell').classList.contains('trouble')"), 'No red line');
    await P("anansi.call('set', 'models', { ...settings.models })"); // Wakes the models up again.
    return used.join(', ');
  });
  await step('If Google refuses the newer listening settings, it still connects', async () => {
    google.refuseSetup = (s) => (s.inputAudioTranscription?.customVocabulary ? "Unknown name \"customVocabulary\" at 'setup.input_audio_transcription': Cannot find field." : null);
    await speech(10); await silence(5); state.hearName(0.95);
    await until('a plain connection', () => google.setups.at(-1) && !google.setups.at(-1).inputAudioTranscription.customVocabulary, 8000);
    google.refuseSetup = null;
    google.live.heard('Athena, hello'); google.live.speak('Hi.', 200); google.live.done();
    await until('the answer', async () => /Hi\./.test(await text()));
    await asleep();
  });
  await step('With the talking model at its limit, it answers in the computer voice', async () => {
    await P("anansi.call('set', 'voiceBy', 'gemini')"); await sleep(200);
    await listen();
    google.onStep = (model, q) => (JSON.stringify(q).includes('You write down speech') ? [{ text: 'Athena, how tall is Rainier?' }] : [{ text: 'It is 14,410 feet high.' }]);
    await speech(15); await silence(5); state.hearName(0.8); await silence();
    await until('the spoken answer', async () => (await spoken()).some((t) => /14,410/.test(t)));
    need(/how tall is Rainier/.test(await text()) && !/Athena, how/.test(await text()), await text());
    // Only the name: it says that it is there.
    google.onStep = () => [{ text: 'Athena.' }];
    await asleep(); await listen();
    await speech(8); await silence(5); state.hearName(0.8); await silence();
    await until('yes', async () => (await spoken()).includes('Yes?'));
    // Unsure, and the words show that it was something else.
    google.onStep = () => [{ text: 'Nancy, come here.' }];
    await asleep(); await listen(); const before = google.asked.length;
    await speech(12); await silence(5); state.hearName(0.3); await silence();
    await until('the check', () => google.asked.length > before); await sleep(700);
    need((await spoken()).length === 0 && await mode() === 'flat' && google.asked.length === before + 1, 'It reacted to another name');
    await P("anansi.call('set', 'voiceBy', 'gemini-live')");
  });
};
