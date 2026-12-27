'use strict';
// Asks High John about Golem with a real model in Ollama on this machine, through Golem's own chat, and checks what he answers.
// node tests/live/know-bench.cjs <model>
const path = require('node:path'); process.env.GOLEM_TEST_GOOGLE = ''; process.env.GOLEM_TEST_FAST = '1'; process.env.GOLEM_TEST_SUPERMEMORY = '';
const { protector, tmp } = require('../unit/helpers.cjs'), { createCore } = require('../../src/main/core/core.cjs'), { register } = require('../../src/main/channels.cjs'), { localFetch } = require('../../src/main/offline/line.cjs'), model = process.argv[2];
function build() {
  const core = createCore({ dir: tmp(), protector: protector(), fetcher: async (u, o) => { if (!String(u).startsWith('http://127.0.0.1:11434')) throw new Error('No internet'); return localFetch(u, o); } }), map = new Map(); core.ui = { send() {}, openLink() {}, reload() {} };
  const ipc = { on: (c, sch, fn) => map.set(c, async i => fn(sch.check(i))) }; register(ipc, core, core.ui); require('../../src/main/features.cjs').install({ core, ipc, ui: core.ui, app: null, getWindow: () => null }); core.ai.save({ provider: 'ollama', model, privateMode: true }); core.store.set('offline', { fast: model }); core.chats.tryOut = null;
  core.audit.add({ action: 'Background job failed', target: 'canvas', outcome: 'failed', detail: 'Canvas did not answer in time.' }); core.lockers.change('writer', { off: true }); return core;
}
// Each with what the answer itself has to say.
const T = [
  ['How do I lock Golem?', /ctrl\s*\+\s*l\b/i], ['What does Ctrl+Shift+L do?', /freez/i], ['Where do I turn off the menu sounds?', /menu sounds/i], ['Which file does the lock?', /sentry\.cjs/i], ['Which version of Golem is running?', new RegExp(require('../../package.json').version.replace(/\./g, '\\.'))],
  ['Where do I connect Canvas?', /accounts/i], ['Who leads the development team?', /titan/i], ['Who leads the productivity team?', /apollo/i], ['Which agent grades my work?', /grade\s?bot/i], ['What is switched off right now?', /writer|weekly review/i],
  ['What failed last?', /canvas/i], ['How does texting reach you when my PC is off?', /cloudflare|helper/i], ['Where do I change the text size?', /look/i], ['Which file encrypts the data?', /(crypto-box|store|keyring)\.cjs/i], ['Where do I make a backup?', /backups/i],
  ['Where can I see everything Golem did?', /activity/i], ['How do I video call Chronos?', /video call|call/i], ['What does the RubricChaser do?', /rubric/i], ['How often does the Canvas check run?', /\b(hour|minutes?|60)\b/i], ['What came with Golem 9.1.0?', /studio|animation|blender/i],
  ['Where do I add songs?', /songs/i], ['Which key opens the search?', /ctrl\s*\+\s*k\b/i], ['Which file talks to Blender?', /(blender|run|studio|find)[\w/]*\.cjs/i], ['Is Google connected right now?', /\b(no|not)\b/i]
], NO = ['Where do I connect Spotify?', 'How do I turn on the coffee machine mode?', 'Which agent books flights?', 'Where is the horoscope page?'], DONT = /don['’]?t (?:know|have)|do not know|not sure|no (?:such|answer|page|setting|agent|feature|option|information|built|direct|way|specific|spotify|coffee|horoscope|flight)|doesn['’]?t|does not|isn['’]?t|is not|not (?:have|find|found|there|exist|available|connected|offer|support|include)|can(?:no|['’])t|nothing/i;
(async () => {
  const core = build(); let good = 0, honest = 0, took = 0; const ask = async q => { const t = Date.now(), r = await core.chats.send({ text: q }).done; took += Date.now() - t; return { text: r.text || r.error || '', looked: (r.steps || []).some(s => s.action === 'look_at_golem_code'), s: Math.round((Date.now() - t) / 1000) }; };
  for (const [q, rx] of T) { const r = await ask(q), ok = rx.test(r.text); if (ok) good++; console.log(`${ok ? 'ok  ' : 'BAD '} ${r.s}s ${r.looked ? 'looked' : '      '} ${q} -> ${r.text.replace(/\s+/g, ' ').slice(0, ok ? 160 : 500)}`); }
  for (const q of NO) { const r = await ask(q), ok = DONT.test(r.text); if (ok) honest++; console.log(`${ok ? 'ok  ' : 'BAD '} ${r.s}s ${r.looked ? 'looked' : '      '} ${q} -> ${r.text.replace(/\s+/g, ' ').slice(0, 400)}`); }
  console.log(`\n${model}: ${good} of ${T.length} right, ${honest} of ${NO.length} said that it is not there or not known, ${Math.round(took / 1000 / (T.length + NO.length))} s each`); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
