'use strict';
// The pictures in the conversation with High John: the ones he texted and the ones the owner texted, how they get here, and when they go.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { build, until } = require('./crew-world.cjs'), { fakeTexts, fakeBrowser } = require('../fake-texts.cjs');
const PIC = 'https://pics.example.com/a.jpg', CDN = 'https://cdn.example.com', JPG = Buffer.from('ffd8ffe0aabbcc', 'hex'), HEIC = Buffer.from('\0\0\0\x18ftypheic\0\0\0\0', 'latin1');
async function ready() {
  const S = await fakeTexts({ browser: fakeBrowser({ photos: { [PIC]: [1200, 800] } }), answer: b => { const last = b.contents.at(-1).parts; assert.ok(!/inlineData|cdn\.example/.test(JSON.stringify(b)), 'no picture and no address of one goes to the AI'); return last[0].functionResponse ? { text: 'Here it is.' } : /panda/.test(last.at(-1).text) ? { parts: [{ functionCall: { name: 'look_on_web', args: { query: 'red panda', picture: 'photo' } } }] } : { text: 'Nice.' }; } });
  S.found = () => ({ results: [], images: [PIC] }); process.env.GOLEM_TEST_TEXTS = JSON.stringify(S.config); const w = await build({}); delete process.env.GOLEM_TEST_TEXTS; w.core.vault.set('gemini', S.ai, { label: 'Gemini' }); await w.call('texts:setup', { token: S.token, id: S.id, secret: S.secret, line: '(555) 010-0100', owner: '555 010 0199' }); await w.core.texts.sync(); const { texts } = w.core;
  const look = async () => { await until(() => !S.data.get('todo') && !S.data.get('out')); await texts.sync(); await texts.photos.done; return texts.describe().log; }, file = m => path.join(w.core.files.dir, m.photo.id + '.gbf'), send = async (text, body) => { const n = S.sent.length; await S.text(text, { body }); await until(() => S.sent.length === n + 1); return look(); };
  return { w, S, texts, look, file, send };
}
test('a photo that High John texted is in the conversation, encrypted on this PC, also hours after it was sent', async () => {
  const { w, S, texts, look, file } = await ready(); await S.text('Show me a red panda'); await until(() => S.sent.length === 1 && !S.data.get('out'));
  // The PC was off for a day: the address is dead for everybody else, and the picture still waits for Golem.
  S.data.set('pics', S.data.get('pics').map(p => ({ ...p, t: p.t - 864e5 }))); await S.room.web.tidy(); assert.equal((await fetch(S.site + new URL(S.sent[0].media_url).pathname)).status, 404);
  const m = (await look()).at(-1); assert.equal(m.photo.show, true); assert.equal(w.core.files.read(m.photo.id).subarray(3).toString(), 'jpeg ' + PIC); assert.ok(!fs.readFileSync(file(m)).includes(PIC)); assert.ok(!('shot' in m) && !('media' in m)); assert.ok(![...S.data.keys()].some(k => k.startsWith('pic-')), 'the helper lets go of it then');
  // Cleared here, the file goes too, and it is not fetched again.
  const f = file(m); await w.call('texts:clear'); assert.ok(!fs.existsSync(f)); assert.deepEqual(await look(), []); assert.equal(w.core.files.list().length, 0); w.close?.(); S.close(); assert.equal(texts.book().log.length, 0);
});
test('photos the owner texts are fetched from Sendblue; one the window cannot draw is offered as a file; what is no photo or is gone is said', async () => {
  const { w, S, send, file } = await ready(); Object.assign(S.cdn, { '/a': JPG, '/b.png': HEIC, '/c.jpg': Buffer.from('<html><script>') });
  const mine = async (p, text = '') => (await send(text, { media_url: CDN + p })).filter(m => m.who === 'owner').at(-1); const a = await mine('/a'); assert.equal(a.text, '[A picture or a file]'); assert.equal(a.photo.show, true); assert.match(a.photo.name, /^text-\d{4}-\d\d-\d\d-\w+\.jpg$/); assert.deepEqual(w.core.files.read(a.photo.id), JPG); assert.ok(fs.existsSync(file(a)));
  const b = await mine('/b.png', 'Look'); assert.deepEqual([b.text, b.photo.show, /heic$/.test(b.photo.name)], ['Look', false, true]); assert.match((await mine('/c.jpg')).gone, /not a photo/); assert.match((await mine('/none')).gone, /does not have it/);
  const odd = (await send('x', { media_url: 'http://192.168.1.1/a.jpg' })).filter(m => m.who === 'owner').at(-1); assert.ok(!odd.photo && !odd.coming && !odd.gone, 'only a safe address counts'); w.close?.(); S.close();
});
test('a photo that cannot be fetched right now is tried again, a few times, and texts go on meanwhile', async () => {
  const { S, texts, look, send } = await ready(), real = texts.photos.fetcher; let n = 0; S.cdn['/a'] = JPG; texts.photos.fetcher = async () => { n++; throw new Error('down'); }; let log = await send('One', { media_url: CDN + '/a' }); assert.equal(log[0].coming, true); assert.ok(!JSON.stringify(log).includes('cdn.example'), 'the window gets no address'); log = await send('Two'); assert.equal(log.at(-1).text, 'Nice.'); assert.equal(n, 2);
  texts.photos.fetcher = real; assert.ok((await look())[0].photo); texts.photos.fetcher = async () => { throw new Error('down'); }; await send('Three', { media_url: CDN + '/a' }); for (let i = 0; i < 5; i++) log = await look(); assert.match(log.find(m => m.text === 'Three').gone, /could not be fetched/); S.close();
});
