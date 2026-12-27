'use strict';
// The page tells a voice from other sounds. The recordings it was taught and measured with are public and not in here, so these are made up.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const load = () => import('data:text/javascript;base64,' + fs.readFileSync(path.join(__dirname, '../../src/main/texts/live/ear.js')).toString('base64')), HOP = 800, RATE = 16000;
const rnd = s => () => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((s ^ s >>> 13) >>> 0) / 2 ** 32; };
const heard = (Ear, make, seconds = 3) => { const E = new Ear(), R = rnd(7), out = []; for (let i = 0; i < 20 + seconds * 20; i++) { const x = new Float32Array(HOP); for (let j = 0; j < HOP; j++) x[j] = (R() - 0.5) * 0.004 + (i < 20 ? 0 : make(((i - 20) * HOP + j) / RATE, R)); out.push(E.hear(x)); } return out.filter(o => o.began).length; };
// A voice: a tone that glides, with overtones that get weaker, in syllables.
const speaks = f => { let ph = 0; return t => { const f0 = f * (1 + 0.12 * Math.sin(t * 5) - 0.05 * t); ph += 2 * Math.PI * f0 / RATE; const s = Math.max(0, Math.sin(2 * Math.PI * 3.3 * t)) ** 0.6; let v = 0; for (let k = 1; k < 14; k++) v += Math.sin(k * ph) / k * (Math.exp(-(((k * f0 - 600) / 350) ** 2)) + 0.6 * Math.exp(-(((k * f0 - 1500) / 400) ** 2)) + 0.3); return 0.12 * s * v; }; };
test('a voice is heard, low and high, and hiss, knocks and a hum are not', async () => {
  let hum = 0; const { Ear } = await load(); for (const f of [110, 210]) assert.ok(heard(Ear, speaks(f)) >= 1, 'voice at ' + f);
  assert.equal(heard(Ear, (t, R) => (R() - 0.5) * 0.3), 0, 'water or a fan'); assert.equal(heard(Ear, (t, R) => (t % 0.7) < 0.03 ? (R() - 0.5) * 0.8 * Math.exp(-(t % 0.7) * 90) : 0), 0, 'typing'); assert.equal(heard(Ear, (t, R) => (hum += ((R() - 0.5) * 4 - hum) * 0.08) * Math.exp(-(t % 0.6) * 40)), 0, 'knocks on a door'); assert.equal(heard(Ear, () => 0), 0);
});
