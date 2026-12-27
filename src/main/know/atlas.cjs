'use strict';
// Golem's map of itself, for High John and Chronos: everything read.cjs finds in the code, the guide and notes that ship with it, and what is only
// known while Golem runs: its agents, tools, checks and automations. It is made when somebody asks for the first time.
const fs = require('node:fs'), path = require('node:path'), { readWindow, readAnansi, readFiles, sections } = require('./read.cjs'), { SCOPES, LEVELS } = require('../core/permissions.cjs'), { TRIGGERS } = require('../automation/flow.cjs'), { DEPTS } = require('../agents/team.cjs');
const ROOT = path.join(__dirname, '../../..'), doc = f => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch { return ''; } }, DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const VERSIONS = 14; // of the change log, how many go along to the helper online
let still = null;
// What only changes with a new Golem.
function fixed() {
  if (still) return still; const missed = [], guide = sections(fs.readFileSync(path.join(__dirname, '../home/user-guide.txt'), 'utf8'), 'guide');
  still = { missed, rows: [...guide, ...sections(doc('anansi/README.md'), 'guide', { prefix: 'Anansi: ' }), ...readWindow(missed), ...readAnansi(), ...sections(doc('docs/ARCHITECTURE.md'), 'inside'), ...sections(doc('docs/THREAT_MODEL.md'), 'safe'), ...sections(doc('docs/CHANGELOG.md'), 'version', { deep: 2, prefix: 'Golem ' }), ...readFiles()] }; return still;
}
const often = m => m < 1 ? `${Math.round(m * 60)} seconds` : m === 1 ? 'minute' : m % 1440 === 0 ? m === 1440 ? 'day' : `${m / 1440} days` : m % 60 === 0 ? m === 60 ? 'hour' : `${m / 60} hours` : `${m} minutes`;
// own: also the agents that the owner added. They stay on this PC.
function living(core, { own = true } = {}) {
  const rows = [], safe = fn => { try { fn(); } catch { /* one part that is not there, such as in a test, is only left out */ } }, team = () => core.team.list().filter(a => own || a.builtIn), name = id => id === 'golem' ? 'High John' : core.team.list().find(a => a.id === id)?.name || id;
  rows.push({ k: 'agent', n: 'High John', w: 'Home in the middle, Chats > High John, Calls, and by text', t: 'The voice of Golem and its main chat, also called Golem. He answers in chat, on a live voice call from Home, by text message and on video calls, and he can ask Apollo or Titan for the owner.', s: 'golem main assistant' });
  safe(() => { for (const a of team()) rows.push({ k: 'agent', n: a.name, w: a.outside ? 'outside of Golem' : a.staff ? 'the staff, beside both teams' : a.dept ? `${DEPTS[a.dept].name} team, led by ${name(DEPTS[a.dept].lead)}` : 'added by the owner', t: `${a.role}.${core.team.leads(a.id) ? ' Leads the team.' : ''}${a.runs === 'scripts' ? ' Works with scripts, without AI.' : ''}${a.was ? ` Was called ${a.was} before.` : ''}`, s: `${a.id} ${a.was || ''}` }); });
  safe(() => { for (const s of Object.entries(SCOPES)) rows.push({ k: 'setting', n: `Permission: ${s[1].label}`, w: 'Systems > Safety > Permissions', t: `${s[1].about}. The levels: ${LEVELS.map((l, i) => `${i} ${l}`).slice(0, s[1].max + 1).join(', ')}.`, s: 'allow level may ask first' }); });
  safe(() => { for (const a of core.actions.map.values()) { const who = a.only ? ` Only ${a.only.map(name).join(' and ')} can use it.` : ''; rows.push({ k: 'tool', n: a.title, w: `${SCOPES[a.scope]?.label || a.scope}`, t: `${a.about.split(/(?<=\.)\s/).slice(0, 2).join(' ')} ${a.level >= 4 ? 'It always asks the owner first.' : a.level === 3 ? 'It changes something, so it needs the level Reversible changes or it asks first.' : a.level === 2 ? 'It only prepares a draft.' : 'It only looks or tells.'}${who}${(a.use || ['chat', 'automation']).includes('automation') ? ' It can be a step of an automation.' : ''}`, s: a.id.replace(/_/g, ' ') }); } });
  safe(() => { for (const c of core.proactive.map.values()) { const f = core.proactive.config(c.id); rows.push({ k: 'check', n: c.title, w: 'Tools > Automations > Background checks', t: `${c.about} ${f.at ? `Runs at ${f.at.join(', ')}${f.days.length < 7 ? ` on ${f.days.map(d => DAYS[d]).join(', ')}` : ' every day'}` : `Runs every ${often(f.every)}`}, while Golem is open. ${f.on ? 'It is switched on.' : 'It is switched off.'}${c.data ? ` It looks at: ${c.data}.` : ''}`, s: `${c.id} background check automatic` }); } });
  safe(() => { for (const j of core.jobs) rows.push({ k: 'job', n: `Job: ${j.name}`, w: 'in the background while Golem runs', t: `Looks every ${often(j.every / 60e3)} if there is something to do.`, s: '' }); });
  safe(() => { for (const [id, t] of Object.entries(TRIGGERS)) rows.push({ k: 'start', n: t.label, w: 'Tools > Automations, what starts it', t: `Group: ${t.group}.${Object.keys(t.fields).length ? ` You can set: ${Object.keys(t.fields).join(', ')}.` : ''}${t.gives.length ? ` It hands on: ${t.gives.join(', ')}.` : ''}`, s: id.replace(/_/g, ' ') + ' trigger' }); }); return rows;
}
// The copy for the helper online: the same map without what the owner added, and with only the newest versions.
function copy(core) { let n = 0; return [...fixed().rows.filter(r => r.k !== 'version' || n++ < VERSIONS), ...living(core, { own: false })].map(({ k, n: name, w, t, s }) => ({ k, n: name, ...(w ? { w } : {}), t: t.length > 6000 ? t.slice(0, 6000) : t, ...(s ? { s } : {}) })); }
module.exports = { fixed, living, copy };
