'use strict';
// The figure of High John on a video call: his 15 actions, how they follow each other, his mouth, and that he never jumps.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib'), { pathToFileURL } = require('node:url'), { helper } = require('../../src/main/texts/texts.cjs');
const HOME = path.join(__dirname, '../../src/main/texts/live/figure'), ACTS = fs.readdirSync(path.join(HOME, 'acts')).filter(f => f.endsWith('.js'));
// The page's own files, with addresses that work here.
let all; const load = () => all ||= (async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golem-figure-')); fs.mkdirSync(path.join(dir, 'acts')); fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}'); const root = pathToFileURL(dir).href;
  for (const f of ['stage.js', 'body.js', 'life.js', 'lips.js', 'john.js', ...ACTS.map(f => 'acts/' + f)]) fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(HOME, f), 'utf8').replaceAll("'/live/figure/", `'${root}/`));
  const get = f => import(`${root}/${f}.js`), [stage, body, life, lips, john] = await Promise.all(['stage', 'body', 'life', 'lips', 'john'].map(get)); const model = await stage.unpack(fs.readFileSync(path.join(HOME, 'john.txt'), 'utf8')); fs.rmSync(dir, { recursive: true, force: true }); return { ...stage, ...body, ...life, ...lips, john: john.default, model };
})();
const chance = seed => () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
async function him(seed = 11, o = {}) { const M = await load(), body = new M.Body(M.model); return { M, body, life: new M.Life({ body, home: M.john.home, acts: M.john.acts, rand: chance(seed), ...o }) }; }
const SPEAK = t => ({ on: true, open: Math.abs(Math.sin(t * 9)), wide: Math.max(0, Math.sin(t * 5)), round: Math.max(0, -Math.sin(t * 5)), loud: 0.6 });

test('his model is one light file, and nothing in it is a photo', async () => {
  const M = await load(), text = fs.readFileSync(path.join(HOME, 'john.txt')); assert.ok(text.length < 420_000, String(text.length)); assert.ok(M.model.idx.length / 3 < 60_000); for (const b of ['head', 'jaw', 'hat', 'handR', 'handL', 'mug', 'pen', 'watch', 'page']) assert.ok(M.model.names.includes(b), b); assert.ok(M.model.names.length <= 72, 'as many bones as the drawing has room for'); const raw = require('node:zlib').inflateRawSync(Buffer.from(text.toString().split('\n').slice(1).join(''), 'base64')).toString('latin1'); assert.ok(raw.length > 200_000); assert.ok(!/\x89PNG\r\n|\xff\xd8\xff[\xe0\xe1]..(JFIF|Exif)\0/s.test(raw));
});
test('15 actions, each in a file of its own, and each begins and ends in what he does anyway', async () => {
  const { john, model } = await load(); assert.equal(ACTS.length, 15); assert.equal(john.acts.length, 15); assert.equal(new Set(john.acts.map(a => a.name)).size, 15);
  const parts = ['hips', 'spine', 'chest', 'head', 'gaze', 'shrug', 'face', 'hat', 'R', 'L', ...Object.keys(john.home.things)];
  for (const a of john.acts) { assert.ok(a.secs >= 3 && a.secs <= 9, a.name); for (const [k, keys] of Object.entries(a)) { if (['name', 'secs', 'quiet', 'straight'].includes(k)) continue; assert.ok(parts.includes(k), `${a.name}: ${k}`); keys.forEach(([t], i) => assert.ok(t >= 0.4 && t <= a.secs && (!i || t > keys[i - 1][0]), `${a.name}, ${k}, ${t}`)); } }
  for (const n of Object.keys(john.home.things)) assert.ok(model.names.includes(n), n);
});
test('chance picks: all of them come, never one twice in a row, in groups of different size', async () => {
  const { life, M } = await him(5), order = [], gaps = new Set(); life.start = act => { order.push(act); life.last = act; }; for (let i = 0; i < 400; i++) { life.next(i % 3 === 0); gaps.add(life.left); }
  assert.equal(new Set(order).size, 15); order.forEach((a, i) => assert.ok(!i || a !== order[i - 1])); assert.ok(gaps.size >= 4); const other = [], b = (await him(6)).life; b.start = act => { other.push(act); b.last = act; }; for (let i = 0; i < 40; i++) b.next(false); assert.notDeepEqual(other.map(a => a.name), order.slice(0, 40).map(a => a.name));
  for (const a of order.filter((_, i) => i % 3 === 0)) assert.ok(!a.quiet, 'no coffee while he talks'); assert.ok(M.john.acts.some(a => a.quiet));
});
test('ten minutes of a call: no part of him ever jumps, his hands stay above the desk, and what he holds comes back', async () => {
  const { M, body, life } = await him(3), F = 30, talk = chance(9); let on = false, hears = false, until = 2, last = null, worst = [0, ''], low = 9; const seen = new Set();
  for (let i = 0; i < F * 600; i++) {
    const t = i / F; if (t > until) { on = talk() < 0.45; hears = !on && talk() < 0.5; until = t + 0.4 + talk() * 6; } const pose = life.step(1 / F, { voice: on ? SPEAK(t) : {}, hears }); if (life.act) seen.add(life.act.name);
    if (last) pose.forEach(([q, p], k) => { const [q0, p0] = last[k], d = M.len(M.sub(p, p0)), n = M.model.names[k]; if (!/^(cover)$/.test(n) && d > worst[0]) worst = [d, `${n} at ${t.toFixed(2)} in ${life.act?.name}`]; const turn = 2 * Math.acos(Math.min(1, Math.abs(q[0] * q0[0] + q[1] * q0[1] + q[2] * q0[2] + q[3] * q0[3]))) * 57.3; assert.ok(turn < (/^(eye|lid|low)/.test(n) ? 40 : 28), `${n} turns ${turn.toFixed(0)} degrees at ${t.toFixed(2)} in ${life.act?.name}`); });
    for (const h of ['handR', 'handL']) low = Math.min(low, body.get(h)[1][1]); last = pose.map(([q, p]) => [q, p]);
  }
  assert.ok(worst[0] < 5.5, `${worst[0].toFixed(1)} cm in one picture: ${worst[1]}`); assert.ok(low > 1, `a wrist at ${low.toFixed(1)}`); assert.equal(seen.size, 15);
  life.act = null; life.wait = 99; life.step(0.03); const mug = body.get('mug')[1]; assert.deepEqual(mug.map(Math.round), M.john.home.things.mug.at);
});
test('when he starts to talk, his cup goes down; when his voice stops, his mouth closes at once', async () => {
  const { M, body, life } = await him(4); life.wait = 99; const sip = M.john.acts.find(a => /coffee/.test(a.name)); life.start(sip); for (let i = 0; i < 100; i++) life.step(1 / 30); assert.ok(body.get('mug')[1][1] > 35, 'at his mouth'); let n = 0; while (life.act && n++ < 200) life.step(1 / 30, { voice: SPEAK(n / 30) }); assert.ok(n < 100, 'back on the desk in three seconds');
  for (let i = 0; i < 20; i++) life.step(1 / 30, { voice: { on: true, open: 1, wide: 0, round: 0, loud: 1 } }); assert.ok(life.soft.jaw.v > 0.8); for (let i = 0; i < 5; i++) life.step(1 / 30, { voice: {} }); assert.ok(life.soft.jaw.v < 0.1, String(life.soft.jaw.v));
});
test('for people who asked for less motion he sits still, and only his mouth moves', async () => {
  const { M, body, life } = await him(8, { still: true }), first = life.step(1 / 30).map(([q, p]) => [q, p]); let moved = 0; for (let i = 0; i < 900; i++) { const p = life.step(1 / 30, { voice: SPEAK(i / 30) }); moved = Math.max(moved, M.len(M.sub(p[body.i.handR][1], first[body.i.handR][1])), M.len(M.sub(p[body.i.head][1], first[body.i.head][1]))); } assert.equal(life.act, null); assert.ok(moved < 0.01); assert.ok(life.soft.jaw.v > 0);
});
test('his mouth follows the sound: open for "ah", wide for "ee", round for "oo", shut for silence', async () => {
  const { Lips } = await load(), RATE = 48000; let tones = [], amp = 0.2; const wave = n => { let s = 0; tones.forEach(([f, a]) => { s += a * Math.sin(2 * Math.PI * f * n / RATE); }); return s * amp; };
  const tap = { context: { sampleRate: RATE }, get frequencyBinCount() { return 512; }, getFloatTimeDomainData(o) { for (let i = 0; i < o.length; i++) o[i] = wave(i); }, getFloatFrequencyData(o) { for (let k = 0; k < o.length; k++) { let p = 1e-12; for (const [f, a] of tones) { const d = Math.abs(k * RATE / 1024 - f) / (RATE / 1024); if (d < 1.5) p += (a * amp) ** 2 * (1 - d / 1.5); } o[k] = 10 * Math.log10(p); } } };
  const at = v => { tones = v; const L = new Lips(tap); let r; for (let i = 0; i < 5; i++) r = L.read(i / 30); return r; }, ah = at([[730, 1], [1090, 0.7], [2440, 0.1]]), ee = at([[270, 1], [2290, 0.4], [2900, 0.3]]), oo = at([[300, 1], [870, 0.15]]), ss = at([[5200, 0.5], [6400, 0.6]]), no = at([]);
  assert.ok(ah.open > 0.8 && ah.open > ee.open + 0.2 && ah.open > oo.open + 0.2, JSON.stringify([ah, ee, oo])); assert.ok(ee.wide > 0.5 && ee.wide > ah.wide + 0.2); assert.ok(oo.round > 0.4 && ee.round < 0.1 && ah.round < 0.1); assert.ok(ss.open < 0.3); assert.equal(no.open, 0);
  // The mouth waits for a loudspeaker that is late.
  tones = []; const L = new Lips(tap); L.read(0, 0.2); tones = [[730, 1]]; assert.equal(L.read(0.1, 0.2).open, 0); for (const t of [0.2, 0.3, 0.4]) L.read(t, 0.2); assert.ok(L.read(0.5, 0.2).open > 0.5);
});
test('the helper brings all his files along, and stays small', () => {
  const code = helper(), page = JSON.parse(/PAGE = (\{.*\});/.exec(code)[1]); for (const f of ['figure.js', 'stage.js', 'body.js', 'life.js', 'lips.js', 'john.js', 'john.txt', ...ACTS.map(f => 'acts/' + f)]) { const x = page['/live/figure/' + f]; assert.ok(x, f); assert.match(x[2], /^"[0-9a-f]{16}"$/); }
  for (const [p, x] of Object.entries(page)) for (const m of x[1].matchAll(/(?:from |import\()'(\/live\/[^']+)'/g)) assert.ok(page[m[1]], `${p} asks for ${m[1]}`); assert.ok(zlib.gzipSync(code).length < 1_000_000, 'Cloudflare takes three megabytes on its free plan');
});
