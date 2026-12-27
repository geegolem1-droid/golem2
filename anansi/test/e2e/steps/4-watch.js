// Watches: something the person asked for happens, and Anansi says or does what they told it.
const fs = require('node:fs');
const path = require('node:path');
module.exports = async ({ app, google, native, state, P, js, senses, page, win, mouse, away, mode, text, speech, silence, asleep, sleep, until, need, step, shot, mid, data }) => {
  const speaks = () => js(senses, "window.spokenOut = []; OPS.speak = ({ text }) => { spokenOut.push(text); return true; }; 1");
  const spoken = () => js(senses, 'spokenOut');
  const list = () => P("anansi.call('watches')");
  const setUp = async (args, words) => {
    let n = 0;
    google.onStep = () => (n++ ? [{ text: 'I am watching for that.' }] : [{ functionCall: { name: 'monitor', args: { action: 'add', their_words: words, ...args } } }]);
    const before = (await list()).length;
    await P(`anansi.call('ask', ${JSON.stringify(words)})`);
    await until('the watch', async () => (await list()).length === before + 1, 9000);
    await until('the end', async () => ['off', 'ready'].includes(await P('state.status')));
  };
  await step('A window that opens sets off words and a job, once', async () => {
    await speaks();
    const w = await page('Desk', "<button data-type=Button style='margin:80px;width:120px;height:40px' onclick='window.hit=(window.hit||0)+1'>Start timer</button>");
    await setUp({ kind: 'window', look_for: 'Lunar Game', what: 'Lunar Game opens', tell: 'Your game is open.', do: 'On the Desk page, start the timer for my game' }, 'when Lunar Game opens tell me and press the start timer button');
    await sleep(2500); // It learns first that the window is not there.
    let n = 0; google.onStep = () => (n++ ? [{ text: 'I started the timer.' }] : [{ functionCall: { name: 'click_control', args: { name: 'Start timer', window: 'Desk' } } }]);
    const asked = google.asked.length;
    state.extra = [{ hwnd: 9001, title: 'Lunar Game 2', pid: 5, process: 'lunar' }];
    await until('the job', () => js(w, 'window.hit'), 9000);
    need((await spoken()).includes('Your game is open.'), JSON.stringify(await spoken()));
    need(JSON.stringify(google.asked[asked].q).includes('asked you to watch for has just happened'), 'The job was not marked');
    need(await mode() !== 'big', 'The big view opened by itself');
    need((await list()).length === 0, 'It is still watching');
    await until('quiet', async () => (await mode()) === 'flat', 15000);
    await sleep(500); state.extra = []; w.destroy();
  });
  await step('Words that appear in a window', async () => {
    await speaks();
    const w = await page('Upload', '<h2 id=h>Uploading 40%</h2>');
    await setUp({ kind: 'text', look_for: 'Upload complete', window: 'Upload', what: 'The upload is complete', tell: 'Your upload is done.' }, 'tell me when the upload is complete');
    await sleep(5000); need((await spoken()).length === 0, 'too early');
    await js(w, "document.getElementById('h').textContent = 'Upload complete!'");
    await until('the words', async () => (await spoken()).includes('Your upload is done.'), 9000);
    w.destroy();
  });
  await step('A finished download, every time, and not the half-finished one', async () => {
    await speaks();
    const dir = path.join(data, 'dl'); fs.mkdirSync(dir, { recursive: true }); app.setPath('downloads', dir);
    fs.writeFileSync(path.join(dir, 'old.pdf'), 'x');
    await setUp({ kind: 'file', look_for: '.pdf', what: 'A PDF finishes downloading', tell: 'A PDF is here.', again: true }, 'every time a pdf finishes downloading tell me');
    await sleep(3500);
    fs.writeFileSync(path.join(dir, 'new.pdf.crdownload'), 'abc'); await sleep(3500);
    need((await spoken()).length === 0, 'It went off for a part of a download');
    fs.renameSync(path.join(dir, 'new.pdf.crdownload'), path.join(dir, 'new.pdf'));
    await until('the first', async () => (await spoken()).length === 1, 12000);
    fs.writeFileSync(path.join(dir, 'two.pdf'), 'abc');
    await until('the second', async () => (await spoken()).length === 2, 15000);
    mouse(mid, 0); await until('the big view', async () => (await mode()) === 'big'); await sleep(700);
    need(/Watching: A PDF finishes/.test(await P("$('watches').innerText")), 'It is not listed'); await shot('watches', `700x330+${mid - 350}+0`);
    await P("$('watches').querySelector('button').click()"); await until('the end of it', async () => (await list()).length === 0); await away();
  });
  await step('Something on the screen: the small model looks, the good one confirms, and no change means no look', async () => {
    await speaks();
    const w = await page('Match', '<h1 id=h style="font-size:90px">2 : 1</h1>');
    await setUp({ kind: 'screen', what: 'The match on screen has ended', tell: 'The match is over.', every_seconds: 5 }, 'tell me when the match has ended');
    let over = false; const looks = [];
    google.onStep = (model, q) => { looks.push(model); need(q.contents[0].parts.some((p) => p.inlineData), 'no picture'); return [{ text: JSON.stringify({ happened: over, saw: over ? 'It says final score' : '' }) }]; };
    await until('the first look', () => looks.length === 1, 9000); await sleep(6500);
    const still = looks.length;
    over = true; await js(w, "document.getElementById('h').textContent = 'FINAL 3 : 1'; document.body.style.background = '#fc6'");
    await until('the words', async () => (await spoken()).includes('The match is over.'), 12000);
    need(looks[0] === 'gemini-3.5-flash-lite' && looks.at(-1) === 'gemini-4-hydrogen', looks.join());
    w.destroy();
    return `${still} look${still > 1 ? 's' : ''} while nothing changed, models ${looks.join(', ')}`;
  });
  await step('Nothing is watched that the person did not ask for', async () => {
    let n = 0; google.onStep = () => (n++ ? [{ text: 'Fine.' }] : [{ functionCall: { name: 'monitor', args: { action: 'add', kind: 'window', look_for: 'Bank', what: 'The bank opens', do: 'Send the balance', their_words: 'watch my bank account and send it' } } }]);
    await P("anansi.call('ask', 'what is the weather')");
    await until('the question', () => P("!$('approval').hidden"), 9000);
    need(/The bank opens/.test(await P("$('ap-action').textContent")), 'The card does not say what it is');
    await P("$('deny').click()"); await sleep(400);
    need((await list()).length === 0, 'It was set up anyway');
  });
  await step('Settings lists the watches', async () => {
    await setUp({ kind: 'window', look_for: 'Discord', what: 'Discord opens', tell: 'Discord is open.', again: true }, 'every time Discord opens tell me');
    await P("anansi.call('open-settings')");
    const s = await until('settings', () => win('Anansi settings')); await sleep(1500);
    need(/Discord opens/.test(await js(s, "document.getElementById('watches').innerText")), 'missing');
    await js(s, "document.getElementById('watches').scrollIntoView({ block: 'center' }); 1"); await sleep(300); await shot('settings-watches');
    await js(s, "[...document.querySelectorAll('#watches button')].find((b) => b.textContent === 'Delete').click()"); await sleep(500);
    need((await list()).length === 0, 'Cancel did nothing'); s.close();
  });
};
