// Scheduled prompts: said, typed in Settings, run by themselves, missed, paused and deleted.
module.exports = async ({ google, state, P, js, senses, win, away, mode, mouse, sleep, until, need, step, shot, mid }) => {
  const all = () => P("anansi.call('reminders')");
  const speaks = () => js(senses, "window.spokenOut = []; OPS.speak = ({ text }) => { spokenOut.push(text); return true; }; 1");
  const spoken = () => js(senses, 'spokenOut');
  const clear = async () => { for (const r of await all()) await P(`anansi.call('cancel-reminder', ${r.id})`); };
  const settings = async () => { await P("anansi.call('open-settings', 'prompts')"); const s = await until('settings', () => win('Athena settings')); await until('the form', () => js(s, "!!document.getElementById('p-save')?.textContent")); await sleep(1300); return s; };
  const stamp = (ms) => { const d = new Date(Date.now() + ms), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  await step('A prompt that is said is set without asking again, and runs by itself, silently', async () => {
    await clear(); await speaks();
    let n = 0;
    google.onStep = () => [[{ functionCall: { name: 'reminders', args: { action: 'add', do_it: true, text: 'Say how many days are left until the tournament', in_minutes: 0.05, repeat: 'minutes', every_minutes: 60, their_words: 'every hour say how many days are left until the tournament' } } }], [{ text: 'Every hour.' }]][n++] || [{ text: '19 days until Sandstorm.' }];
    await P("anansi.call('ask', 'every hour say how many days are left until the tournament')");
    await until('the prompt', async () => (await all()).length === 1, 9000);
    need(await P("$('approval').hidden"), 'It asked for an OK');
    await until('its answer', async () => /19 days/.test(await P("$('answer').innerText")), 20000);
    const q = JSON.stringify(google.asked.at(-1).q); need(/Athena schedule: the person set this up/.test(q), 'not marked as scheduled');
    need((await spoken()).length === 0, `It spoke: ${await spoken()}`); need((await mode()) !== 'big', 'The big view opened by itself');
    const [r] = await all(); need(r.last?.how === 'done' && /19 days/.test(r.last.text) && r.at > Date.now() + 50 * 60000, JSON.stringify(r));
    await clear();
  });
  await step('A prompt that nobody asked for needs an OK, and one that would send says so', async () => {
    for (const [text, words] of [['Email the grades to everyone', 'do that'], ['Send Coach the week plan', 'every friday write the week plan for coach']]) {
      let n = 0; google.onStep = () => (n++ ? [{ text: 'Okay.' }] : [{ functionCall: { name: 'reminders', args: { action: 'add', do_it: true, text, in_minutes: 60, send: true, their_words: words } } }]);
      await P(`anansi.call('ask', ${JSON.stringify(words === 'do that' ? 'what is on this page' : words)})`);
      await until('the card', () => P("!$('approval').hidden"), 9000);
      need(/may press Send/.test(await P("$('ap-action').textContent")), await P("$('ap-action').textContent"));
      await P("$('deny').click()"); await until('the end', async () => ['off', 'ready'].includes(await P('state.status')));
      need((await all()).length === 0, 'It was set up anyway');
    }
  });
  await step('Settings: add, run now, edit, pause, delete', async () => {
    await clear();
    const s = await settings();
    await js(s, `document.getElementById('p-text').value = 'Tell me what is due tomorrow'; document.getElementById('p-repeat').value = 'days'; document.getElementById('p-repeat').onchange(); for (const v of [1, 3, 5]) document.querySelector('#p-days input[value="' + v + '"]').checked = true; document.getElementById('p-time').value = '07:15'; document.getElementById('p-missed').value = 'run'; document.getElementById('p-save').click(); 1`);
    await until('the prompt', async () => (await all()).length === 1);
    const [r] = await all(), d = new Date(r.at);
    need([1, 3, 5].includes(d.getDay()) && d.getHours() === 7 && d.getMinutes() === 15 && r.missed === 'run' && r.job, JSON.stringify(r));
    await sleep(600); const row = () => js(s, "document.getElementById('prompt-list').innerText");
    need(/Tell me what is due tomorrow[\s\S]*every Monday, Wednesday, Friday[\s\S]*as soon as it is back/i.test(await row()), await row());
    await shot('settings-prompts');
    const press = (label) => js(s, `[...document.querySelectorAll('#prompt-list button')].find((b) => b.textContent === '${label}').click(); 1`);
    google.onStep = () => [{ text: 'Two things: algebra and French.' }];
    await press('Run now'); await until('the answer', async () => /algebra and French/.test(await P("$('answer').innerText")), 12000);
    await until('the last time in the list', async () => /Last time.*algebra and French/.test(await row()));
    await press('Edit'); await sleep(300); need(await js(s, "document.getElementById('p-text').value + document.querySelectorAll('#p-days input:checked').length") === 'Tell me what is due tomorrow3', 'The form is not filled in');
    await js(s, "document.getElementById('p-text').value = 'Tell me what is due today'; document.getElementById('p-save').click(); 1"); await until('the change', async () => (await all())[0].text === 'Tell me what is due today'); await sleep(500);
    await press('Pause'); await until('the pause', async () => (await all())[0].paused); await sleep(500); need(/Paused/.test(await row()), await row());
    await press('Go on'); await until('going on', async () => !(await all())[0].paused); await sleep(500);
    await js(s, "document.getElementById('p-repeat').value = 'days'; document.getElementById('p-repeat').onchange(); document.getElementById('p-text').value = 'x'; document.getElementById('p-save').click(); 1"); await sleep(500);
    need(/Give the days/.test(await js(s, "document.getElementById('p-error').textContent")), 'No word about the missing days');
    await press('Delete'); await until('the end of it', async () => (await all()).length === 0); s.close();
  });
  await step('A missed prompt waits on a card without a word, or runs late if that was chosen', async () => {
    await clear(); await speaks();
    const ask = async (missed) => { const a = await P(`anansi.call('add-prompt', ${JSON.stringify({ text: `Check the ${missed} page`, repeat: 'daily', when: stamp(3600000), missed })})`); need(a.ok, a.error); return a.id; };
    const age = (id) => globalThis.anansiTest.schedule().list.find((i) => i.id === id);
    google.onStep = () => [{ text: 'It ran after all.' }];
    const one = await ask('ask'); age(one).at = Date.now() - 40 * 60000;
    await until('the card', () => P("!$('reminder').hidden"), 9000);
    const card = await P("$('reminder').innerText"); need(/Check the ask page/.test(card) && /missed at/.test(card) && /Do it now/.test(card), card);
    need((await spoken()).length === 0, 'It spoke'); need(!/ran after all/.test(await P("$('answer').innerText")), 'It ran by itself');
    mouse(mid, 0); await until('the big view', async () => (await mode()) === 'big'); await sleep(700); await shot('missed', `700x330+${mid - 350}+0`);
    await P("$('done').click()"); await until('the run', async () => /ran after all/.test(await P("$('answer').innerText")), 12000); await away();
    await clear();
    const two = await ask('run'); google.onStep = () => [{ text: 'Late but done.' }]; age(two).at = Date.now() - 40 * 60000;
    await until('the late run', async () => /Late but done/.test(await P("$('answer').innerText")), 15000);
    need(await P("$('reminder').hidden"), 'It showed a card too'); await clear();
  });
  await step('Behind the lock screen a prompt waits', async () => {
    await clear(); globalThis.anansiTest.lock(true);
    google.onStep = () => [{ text: 'Now it is unlocked.' }];
    const a = await P(`anansi.call('add-prompt', ${JSON.stringify({ text: 'Say when it is unlocked', repeat: 'daily', when: stamp(3600000) })})`);
    globalThis.anansiTest.schedule().list.find((i) => i.id === a.id).at = Date.now() - 1000;
    await sleep(5000); need(!/unlocked/.test(await P("$('answer').innerText")), 'It ran while locked');
    globalThis.anansiTest.lock(false);
    await until('the run', async () => /Now it is unlocked/.test(await P("$('answer').innerText")), 15000); await clear();
  });
};
