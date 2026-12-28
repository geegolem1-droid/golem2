'use strict';
// One number for everything: every request that Golem, its texts and calls, Crew and Anansi sent to an AI on the internet.
// Nothing here is guessed. A part that keeps no count is named as missing, and what ran on this PC stands beside the total, because it uses up no limit.
const { lastDays, company, sum, whole } = require('./counts.cjs');
const AIS = { gemini: 'Gemini', anthropic: 'Claude', openai: 'OpenAI', xai: 'Grok', deepseek: 'DeepSeek', groq: 'Groq', openrouter: 'OpenRouter', custom: 'Your own AI server', copilot: 'GitHub Copilot', ollama: 'Ollama' };
// Ollama also has models that run on its makers' computers. Their names end in "cloud".
const FAR = /(^|[:-])cloud$/i;
// days: what is counted for Golem itself, as it is stored. Gives a row for each of the last 30 days, and the requests by AI.
function own(days, now) {
  const ais = {}, dates = lastDays(now), today = dates.at(-1), list = dates.map(day => {
    const row = { day, requests: 0, tokens: 0, here: 0 };
    for (const [id, name] of Object.entries(AIS)) {
      const d = days?.[day]?.[id]; if (!d) continue; let n = whole(d.requests), t = whole(d.input) + whole(d.output);
      if (id === 'ollama') { const far = Object.entries(d.models || {}).filter(([m]) => FAR.test(m)).map(([, x]) => x), f = Math.min(n, sum(far, 'requests')); row.here += n - f; n = f; t = Math.min(t, sum(far, 'tokens')); }
      if (!n) continue; row.requests += n; row.tokens += t; const a = ais[name] ||= { name, today: 0, month: 0 }; a.month += n; if (day === today) a.today += n;
    }
    return row;
  });
  return { list, ais: Object.values(ais) };
}
const spans = l => ({ today: sum(l.slice(-1), 'requests'), week: sum(l.slice(-7), 'requests'), month: sum(l, 'requests'), tokens: sum(l, 'tokens') });
// mine and far: stored days, of this PC and of the helper for texts and calls. online: whether that helper is set up, and whether it counts yet.
function total({ now, mine, far, online = {}, crew, crewApp = { folder: '', set: false }, anansi }) {
  const rows = [], missing = [], ais = {}, all = lastDays(now).map(day => ({ day, requests: 0, tokens: 0, here: 0 }));
  const add = (id, name, list, by, more = {}) => { rows.push({ id, name, ...spans(list), ...more }); list.forEach((d, i) => { for (const k of ['requests', 'tokens', 'here']) all[i][k] += d[k]; }); for (const x of by) { const n = company(x.name), a = ais[n] ||= { name: n, today: 0, month: 0 }; a.today += x.today; a.month += x.month; } };
  const g = own(mine, now), f = own(far, now); add('golem', 'Golem', g.list, g.ais); if (online.on || sum(f.list, 'requests')) add('online', 'Texts and video calls', f.list, f.ais, { counted: !online.on || !!online.counts });
  if (online.on && !online.counts) missing.push({ id: 'online', name: 'Texts and video calls', why: 'They run online, on an older helper that does not count yet. Press Set up again in Systems, Texting and calls.' });
  const there = e => e.engines.filter(x => x.name !== 'This computer');
  if (crew.list) add('crew', 'Crew', crew.list, there(crew), { counted: true, since: crew.since }); else { rows.push({ id: 'crew', name: 'Crew', counted: false }); missing.push({ id: 'crew', name: 'Crew', why: crew.error || (crewApp.set ? 'The count is in Crew now. It starts the next time Crew opens.' : 'Crew does not keep a count yet. Its card below adds one.') }); }
  // A new version of Crew was put over the old one, and the count went with it.
  if (crew.list && crewApp.folder && !crewApp.set) missing.push({ id: 'crew', name: 'Crew', why: 'Crew was changed, and its count stopped. Its card below adds it again.' });
  if (anansi.list) add('anansi', 'Anansi', anansi.list, there(anansi), { counted: true }); else if (anansi.error) { rows.push({ id: 'anansi', name: 'Anansi', counted: false }); missing.push({ id: 'anansi', name: 'Anansi', why: anansi.error }); }
  return { ...spans(all), here: { today: sum(all.slice(-1), 'here'), month: sum(all, 'here') }, rows, missing, ais: Object.values(ais).filter(a => a.month).sort((a, b) => b.month - a.month), days: all.map(({ day, requests }) => ({ day, requests })) };
}
module.exports = { total };
