'use strict';
// The small count files of the owner's other two apps, Athena and Crew. Each app counts its own requests on this PC and keeps only numbers in a
// file. Golem reads that file and nothing else of theirs: not their settings, which hold keys, and nothing about what was asked.
const fs = require('node:fs'), path = require('node:path');
const { localDate, addDays } = require('../core/util.cjs');
const MAX = 1e6, DAYS = 30;
const whole = v => Number.isFinite(v) && v > 0 ? Math.round(v) : 0, obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
// Which AI is behind a name in a count file. Athena writes the name of the model that answered, and older versions a word for the kind.
const HERE = 'This computer', engine = id => { const t = String(id).toLowerCase(); return t === 'local' ? HERE : /^gemini.*live/.test(t) ? 'Gemini Live (voice)' : /^gemini/.test(t) ? 'Gemini' : /^(claude|anthropic)/.test(t) ? 'Claude' : /^(openai$|gpt|o\d)/.test(t) ? 'OpenAI' : /^(grok|xai)/.test(t) ? 'Grok' : t === 'groq' || /^[\w-]+\/[\w.-]+$/.test(t) ? 'Groq' : 'Another AI'; };
// The voice line and the rest of Gemini are one company and one key.
const company = name => name.startsWith('Gemini') ? 'Gemini' : name;
const lastDays = (now, n = DAYS) => Array.from({ length: n }, (_, i) => localDate(addDays(now, i - n + 1)));

// Gives the file as it is, or why there is none.
function open(file, app) {
  if (!file) return { found: false }; try { if (fs.statSync(file).size > MAX) return { found: true, error: `${app}'s usage file is too big to read.` }; return { found: true, data: obj(JSON.parse(fs.readFileSync(file, 'utf8'))) }; }
  catch (e) { return e.code === 'ENOENT' || e.code === 'ENOTDIR' ? { found: false } : { found: true, error: `Golem could not read ${app}'s usage right now.` }; }
}
// days: { '2026-12-28': { ai: { gemini: { calls, input, output, limited } } } }. Gives the last 30 days, and the same by AI.
function read(days, now) {
  const dates = lastDays(now), today = dates.at(-1), engines = {}, list = dates.map(day => {
    const row = { day, requests: 0, tokens: 0, here: 0, limited: 0 };
    for (const [id, v] of Object.entries(obj(obj(obj(days)[day]).ai))) { const e = obj(v), n = whole(e.calls), t = whole(e.input) + whole(e.output); if (!n) continue; const name = engine(id), r = engines[name] ||= { id: name, name, today: 0, month: 0, tokens: 0 }; r.month += n; r.tokens += t; if (day === today) r.today += n; if (name === HERE) row.here += n; else { row.requests += n; row.tokens += t; row.limited += whole(e.limited); } }
    return row;
  });
  return { list, engines: Object.values(engines).sort((a, b) => b.month - a.month) };
}
const sum = (list, k) => list.reduce((n, d) => n + d[k], 0);

// ---- Athena ----
// Its folder is still called Anansi, its name for a while, and it took the count of the very first Athena along. So only one of the two files is ever read.
const anansiFile = appData => { if (!appData) return ''; const at = name => path.join(appData, name, 'usage.json'); return !fs.existsSync(at('Anansi')) && fs.existsSync(at('Athena')) ? at('Athena') : at('Anansi'); };
function readAnansi(file, now) {
  const { data, ...f } = open(file, 'Athena'); if (!data) return f; const { list, engines } = read(data, now), asked = list.map(d => ({ asked: whole(obj(data[d.day]).requests), free: whole(obj(data[d.day]).free) })), of = l => ({ asked: sum(l, 'asked'), free: sum(l, 'free') });
  return { found: true, error: '', today: of(asked.slice(-1)), month: of(asked), engines, list, days: list.map(d => ({ day: d.day, requests: d.requests + d.here })) };
}
// ---- Crew ----
// The app is called Poseidon now. Its folder kept the name Crew.
const crewFile = appData => appData ? path.join(appData, 'Crew', 'usage.json') : '';
function readCrew(file, now) {
  const { data, ...f } = open(file, 'Crew'); if (!data) return f; const { list, engines } = read(data.days, now), of = l => ({ requests: sum(l, 'requests') + sum(l, 'here'), tokens: sum(l, 'tokens'), limited: sum(l, 'limited') });
  return { found: true, error: '', since: /^\d{4}-\d\d-\d\d$/.test(data.since) ? data.since : '', today: of(list.slice(-1)), week: of(list.slice(-7)), month: of(list), engines, list, days: list.map(d => ({ day: d.day, requests: d.requests + d.here })) };
}
module.exports = { readAnansi, anansiFile, readCrew, crewFile, lastDays, company, sum, whole, obj, HERE };
