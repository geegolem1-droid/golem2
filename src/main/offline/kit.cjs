'use strict';
// What a small model on this PC gets to read. It reads slowly: every thousand words it is sent are half a minute of waiting.
// So in offline mode a question brings only the few tools that suit it, in short words, and the model can ask for others.
const { ABOUT } = require('../know/about.cjs');
const MORE = 'more_tools', MOST = 9;
const DAY = ['get_overview', 'add_task', 'change_task'];
// words that call for tools: [pattern, tools]. The first ones that fit win when there are too many.
const KITS = [
  [ABOUT, ['look_at_golem_code']],
  [/\b(assignments?|homework|due|quiz|test|exam|canvas|class(es)?|school|teacher|essay|packet|portfolio)\b/i, ['add_assignment', 'finish_assignment', 'look_at_canvas', 'look_at_progress', 'set_progress']],
  [/\b(class notes?|my notes|notes? (from|for|in|on|about)|wrote down|took notes)\b/i, ['look_at_class_notes', 'search_knowledge']],
  [/\b(rubrics?|grade|graded|instructions)\b/i, ['look_at_rubric', 'look_at_progress']],
  [/\b(algebra|equations?|solve|factor|simplify|polynomials?)\b|[xyz\d)]\s*[=<>+*/^-]\s*-?\d*\s*\(?[xyz]\b|\b\d*[xyz]\)?\s*[=<>+*/^-]\s*[\d(xyz-]/i, ['check_math']],
  [/\b(events?|calendar|meetings?|appointments?|schedule|busy|free (on|at|time))\b/i, ['list_events', 'add_event', 'change_event']],
  [/\b(trained|training|wall ?ball|face ?offs?|shooting|shots|reps|gym|workout|practice[sd]?|log(ged)?)\b/i, ['log_training']],
  [/\b(tournaments?|ramp)\b/i, ['add_tournament']],
  [/\b(study|studying|timer|focus)\b/i, ['study_timer']],
  [/\b(day type|no school|bus day|home day|day off)\b/i, ['set_day_type']],
  [/\b(remember|memory|memories|told you|said|earlier|last (time|week|month)|forgot|know about me|what did)\b/i, ['look_back', 'search_knowledge', 'suggest_memory']],
  [/\b(notes?|write down|save (this|that|a)|documents?|knowledge|files?|report)\b/i, ['save_note', 'search_knowledge', 'look_back']],
  [/\b(e-?mails?|mails?|inbox|repl(y|ies)|gmail)\b/i, ['search_mail', 'read_mail', 'draft_mail', 'send_mail']],
  [/\b(coach(es)?|recruit\w*|colleges?|universit\w+)\b/i, ['list_colleges', 'look_at_college', 'update_college', 'draft_coach_email', 'look_back']],
  [/\b(bought|purchased|stock list)\b/i, ['add_to_stock_list']],
  [/\b(stocks?|shares?|invest\w*|etfs?|dividends?|ticker)\b/i, ['look_at_investments', 'look_at_stock', 'research_stock', 'find_stock_ideas']],
  [/\b(search the web|google|look up|online|website|internet|news)\b|https?:/i, ['web_search', 'read_page']],
  [/\b(research)\b/i, ['start_research', 'web_search', 'look_at_research_notes']],
  [/\b(make|build|create|design|code|draw|generate|program)\b.{0,80}\b(page|app|game|tool|quiz|timer|document|picture|script|code|calculator|tracker|list|cards?|flashcards?|website)\b/i, ['make_creation', 'change_creation', 'list_creations']],
  [/\b(creations?|change it|fix it|make it)\b/i, ['change_creation', 'read_creation', 'list_creations', 'make_creation']],
  [/\b(projects?|(?:your|agent|development|productivity) teams?|apollo|titan|agents?)\b/i, ['check_projects', 'start_project', 'ask_lead', 'search_group_chats']],
  [/\b(round table)\b/i, ['bring_to_round_table', 'look_at_browsers', 'check_projects']], [/\bbrowsing\b|\b(agents?|everybody|everyone|who)\b.*\bon the web\b/i, ['look_at_browsers']],
  [/\b(blender|maya|3d|animation|render|video|film|photo)\b/i, ['make_3d', 'make_creation']],
  [/\b(watch|keep an eye|let me know when|tell me when)\b/i, ['start_watch', 'look_at_attention']],
  [/\b(plan|today|tomorrow|week|remind|reminder|task|to-?do|when|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tonight|morning|move|cancel|finish(ed)?|done)\b/i, DAY]
];
// Shorter words for the tools that are used most. The others keep the first sentence of what they say.
const SAY = {
  look_at_golem_code: 'How Golem itself works, on this PC and now. Put the whole question into question. Use it for where something is, what it does, why it failed and which file does it.',
  get_overview: 'See today: tasks with their ids, assignments due, events, tournaments, training. Use it first for any question about the day, school or plans.',
  add_task: 'Add a task or reminder. For a reminder give date, time and remind "at time".',
  change_task: 'Change something on the task list, appointments too: done, move, rename, skip or cancel. Needs its id from get_overview.',
  add_assignment: 'Add a school assignment with its due date.',
  finish_assignment: 'Tick an assignment off. Needs its id from get_overview.',
  add_to_stock_list: 'Write down a stock the owner says they bought. It buys nothing.',
  log_training: 'Log training that is already done.',
  look_back: 'Search everything remembered about the owner: memories, earlier chats, notes, projects.',
  search_knowledge: 'Search the owner\'s saved notes and documents.',
  look_at_class_notes: 'Find and read the notes the owner took for school, by words, class or day.',
  save_note: 'Save a note or draft for the owner.',
  check_math: 'Works algebra out exactly. Use it before you say an answer.',
  study_timer: 'Start, pause, resume or stop the study timer.',
  read_creation: 'Read the whole text of something made before. Do this before you change it.',
  make_creation: 'Make a page, document, code or picture the owner keeps. A page is one complete HTML file.',
  change_creation: 'Change something made before, with the whole new text or exact edits.',
  web_search: 'Search the web. Needs internet.', read_page: 'Read one web page. Needs internet.',
  search_mail: 'Search the mail. Needs internet.', read_mail: 'Read one email conversation by its threadId. Needs internet.'
};
const first = t => { const s = String(t || '').replace(/\s+/g, ' ').trim(), m = /^.{20,}?[.!?](?=\s|$)/.exec(s); const x = m ? m[0] : s; return x.length > 160 ? x.slice(0, 157) + '...' : x; };
// The same tool in few words. What it accepts stays the same, and Golem checks every call anyway.
function lean(v, top = true) {
  if (Array.isArray(v)) return v.map(x => lean(x, false)); if (!v || typeof v !== 'object') return v;
  const out = {}; for (const [k, x] of Object.entries(v)) { if (k === 'description' && !top) { out[k] = String(x).slice(0, 60); continue; } if (k === 'required' && !x.length) continue; out[k] = k === 'properties' ? Object.fromEntries(Object.entries(x).map(([n, p]) => [n, lean(p, false)])) : lean(x, false); } return out;
}
const short = t => ({ name: t.name, description: SAY[t.name] || first(t.description), parameters: lean(t.parameters) });
// tools: all this conversation may use. asked: what the question is about. found: names the model asked for, or that were used before.
// sum: Golem worked the sum of the question out already, so the algebra tool would only be in the way.
function pick(asked, tools, found = new Set(), { most = MOST, sum = false } = {}) {
  const have = new Map(tools.filter(t => !(sum && t.name === 'check_math')).map(t => [t.name, t])), names = [], add = n => { if (have.has(n) && !names.includes(n)) names.push(n); if (n === 'change_creation' && have.has(n)) add('read_creation'); }; // nothing can be changed without reading it
  for (const n of found) add(n); const hits = KITS.filter(([p]) => p.test(asked)); for (const [, list] of hits) add(list[0]); for (const [, list] of hits) list.forEach(add);
  // A conversation without a job in it, such as a hello, needs no tools but the way to them.
  return [...names.slice(0, Math.max(most, found.size)).map(n => short(have.get(n))), ASK];
}
// For more_tools: what fits a few words about the job. Names and one line each.
function look(words, tools) {
  const w = String(words || '').toLowerCase().split(/\W+/).filter(x => x.length > 2), byKit = new Set(KITS.filter(([p]) => p.test(words)).flatMap(([, l]) => l));
  return tools.map(t => ({ t, n: (byKit.has(t.name) ? 2 : 0) + w.filter(x => `${t.name} ${t.description}`.toLowerCase().includes(x)).length })).filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 5).map(x => x.t);
}
// Empty fields say nothing, but each one takes time to read.
function slim(v) {
  if (Array.isArray(v)) return v.map(slim).filter(x => x !== undefined); if (!v || typeof v !== 'object') return v === '' || v === null ? undefined : v;
  const out = {}; for (const [k, x] of Object.entries(v)) { const y = slim(x); if (y === undefined || (Array.isArray(y) && !y.length) || (y && typeof y === 'object' && !Object.keys(y).length) || (k === 'repeat' && y === 'none') || (k === 'priority' && y === 'normal') || (k === 'remind' && y === 'none') || (k === 'status' && y === 'todo')) continue; out[k] = y; } return out;
}
// Does this need the dates, the time and what is off without internet? With a small question a small model answers those notes and not the question.
const WHEN = /\b(dates?|days?|daily|time|clock|hours?|minutes?|now|years?|months?|weeks?|weekend|yesterday|birthday|age|old|next|last|until|since|ago|soon|later|late|early|free|weather|news|score|price|stock|internet|online|offline|web|search|google|text|call|video|january|february|march|april|may|june|july|august|september|october|november|december|christmas|holiday|add|put|set|change|save|list)\b|\d:\d\d|\d\/\d+\/\d/i;
const dated = asked => WHEN.test(asked) || KITS.some(([p, l]) => !['check_math', 'make_creation', 'change_creation'].includes(l[0]) && p.test(asked));
// An answer that only says that the notes arrived.
const empty = text => /^\W*(got it|okay|ok|understood|noted|sure|alright|all right|will do|i understand)[\s,]*(big bro|gee|boss)?[\s.!~\u{1F300}-\u{1FAFF}\u263a\ufe0f]*$/iu.test(String(text || ''));
const asks = text => /\?|^\W*(what|who|whose|when|where|why|how|which|is|are|was|were|can|could|do|does|did|will|would|should|tell|explain|give|name|write|say|translate|spell|define|describe|compare|help|show|list|make)\b/i.test(String(text || ''));
// The days by name. Small models count days badly.
function days(now) {
  const p = n => String(n).padStart(2, '0'), out = []; for (let i = 0; i < 8; i++) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i); out.push(`${i === 0 ? 'today ' : i === 1 ? 'tomorrow ' : i === 7 ? 'next ' : ''}${d.toLocaleDateString('en-US', { weekday: 'long' })} ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`); } return 'Dates: ' + out.join(', ') + '.';
}
const HOW = 'You run on this PC, without help from the internet. Be brief. When the answer depends on the owner\'s own tasks, school, notes or memories, look with a tool first and answer only from what it returns. When they ask you to add, change, log or save something, call the tool at once and then say in one sentence what it did. Take days from the list of dates. For general questions answer from what you know, and say when you are not sure. Do not talk about your tools, these notes or the dates unless they ask. When no tool here fits the job, call more_tools with a few words about it.';
const GUIDE = 'When you make a page: one complete HTML file with its style and script inside, nothing loaded from the internet. Every button works. Clear text, good contrast, one accent colour. Save it with make_creation and do not paste the code into your answer.';
// About 3.4 letters are one token in English, with room for JSON.
const tokens = v => Math.ceil((typeof v === 'string' ? v.length : JSON.stringify(v ?? '').length) / 3.4);
const CUT = '\n[shortened to fit]';
// Keeps a request inside what the model can hold. Ollama would cut the start away without saying so, and the rules are there.
function fit(messages, tools, room) {
  const list = messages.map(m => ({ ...m })), size = () => list.reduce((n, m) => n + tokens(m.content) + (m.toolCalls ? tokens(m.toolCalls) : 0) + 8, tokens(tools?.length ? tools : '')), last = () => list.findLastIndex(m => m.role === 'user');
  while (size() > room) {
    const i = list.findIndex((m, n) => n > 0 && n < last() && m.role !== 'system'); if (i < 0) break; const [gone] = list.splice(i, 1); // an answer or a tool result without its question means nothing
    while (list[i] && i < last() && list[i].role !== 'user') list.splice(i, 1); void gone;
  }
  for (let n = 0; size() > room && n < 40; n++) {
    const at = list.reduce((b, m, i) => m.role !== 'system' && String(m.content || '').length > String(list[b]?.content || '').length || b < 0 ? (m.role === 'system' ? b : i) : b, -1); if (at < 0) break; const t = String(list[at].content || '').replace(CUT, ''), over = Math.ceil((size() - room) * 3.4) + CUT.length + 4;
    if (t.length < 600) break; const keep = Math.max(500, t.length - over); if (list[at].role === 'user') { const tail = Math.min(1500, Math.floor(keep / 2)); list[at].content = t.slice(0, keep - tail) + CUT + '\n' + t.slice(-tail); } else list[at].content = t.slice(0, keep) + CUT;
  }
  return list;
}
const ASK = { name: MORE, description: 'Find other tools of Golem. Say in a few words what has to be done.', parameters: { type: 'object', properties: { job: { type: 'string' } }, required: ['job'] } };
// "30 minutes before", "4:30 PM" or "yes" as the moment of a reminder.
const soon = (x, list) => { if (!list.includes('at time')) return ''; const m = /(\d+)\s*(min|hour|h\b|day)/i.exec(x); return m && list.find(e => e.startsWith(`${m[1]} ${m[2][0].toLowerCase() === 'm' ? 'min' : m[2][0].toLowerCase() === 'h' ? 'hour' : 'day'}`)) || (/^(no|false|never)$/i.test(x.trim()) ? 'none' : 'at time'); };
// Small slips a small model makes, put right before the call is checked: empty fields, numbers as words, 4:30 PM instead of 16:30.
function mend(args, spec) {
  const props = spec?.properties; if (!props || !args || typeof args !== 'object' || Array.isArray(args)) return args; const must = new Set(spec.required || []), out = {};
  for (const [k, v] of Object.entries(args)) {
    const p = props[k]; if (!p) continue; if ((v === null || v === '') && !must.has(k)) continue; let x = v;
    if (['number', 'integer'].includes(p.type) && typeof x === 'string' && x.trim() && Number.isFinite(+x)) x = +x; if (p.type === 'boolean' && typeof x === 'string' && /^(true|false)$/i.test(x)) x = x.toLowerCase() === 'true'; if (p.type === 'string' && typeof x === 'number') x = String(x);
    if (p.enum && typeof x === 'string' && !p.enum.includes(x)) x = p.enum.find(e => e.toLowerCase().replace(/[_-]/g, ' ') === x.toLowerCase().trim().replace(/[_-]/g, ' ')) || soon(x, p.enum) || x;
    if (p.type === 'string' && typeof x === 'string' && /(^|_)time$/.test(k)) { const m = /^(\d{1,2})(?::(\d\d))?(?::\d\d)?\s*(a\.?m\.?|p\.?m\.?)?$/i.exec(x.trim()); if (m && +m[1] < 24) { const pm = /^p/i.test(m[3] || ''), am = /^a/i.test(m[3] || ''); x = String(pm && +m[1] < 12 ? +m[1] + 12 : am && +m[1] === 12 ? 0 : +m[1]).padStart(2, '0') + ':' + (m[2] || '00'); } }
    if (p.type === 'string' && typeof x === 'string' && /^\d{4}-\d\d-\d\dT/.test(x) && /^(date|due|occurrence|from|to)$/.test(k)) x = x.slice(0, 10);
    if (p.type === 'array' && !Array.isArray(x)) x = [x]; if (p.type === 'object') x = mend(x, p); if (p.type === 'array' && p.items?.type === 'object') x = x.map(y => mend(y, p.items)); out[k] = x;
  }
  return out;
}
// A tool by a name that is nearly right, such as finish for finish_assignment, when only one of those it was given fits.
const real = (name, given) => { if (given.some(t => t.name === name)) return name; const n = String(name || '').toLowerCase().replace(/[^a-z]+/g, '_'), fit = given.filter(t => t.name !== MORE && (t.name.startsWith(n + '_') || t.name.endsWith('_' + n) || n.startsWith(t.name + '_') || t.name.replace(/_/g, '') === n.replace(/_/g, ''))); return n.length > 2 && fit.length === 1 ? fit[0].name : name; };
// The day a request names: today, tomorrow or a weekday. Empty when it names none, or two different ones.
function day(text, now) {
  const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], hit = [...new Set((String(text).toLowerCase().match(/\b(today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\b/g) || []).map(w => w === 'tonight' ? 'today' : w))]; if (hit.length !== 1) return '';
  const n = hit[0] === 'today' ? 0 : hit[0] === 'tomorrow' ? 1 : ((names.indexOf(hit[0]) - now.getDay() + 7) % 7 || 7), d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n), p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const FILL = new Set('the a an my our for of on at to in and do is it me i session unit task assignment appointment'.split(' ')), words = t => String(t || '').toLowerCase().split(/[^a-z0-9\u00c0-\u024f]+/).filter(w => w && !FILL.has(w));
// Small models give a title where an id belongs, or ask for the id. rows: { id, title, list } of what is open. Only one clear match counts.
const LOGS = [[/wall ?ball/i, 'wallball'], [/face ?offs?/i, 'faceoff'], [/\b(shots?|shooting)\b/i, 'shooting'], [/\b(gym|lift(ed|ing)?|weights)\b/i, 'gym'], [/\bpractice/i, 'practice'], [/\bgame\b/i, 'game']];
function named(call, asked, rows, now) {
  if (!call.args || typeof call.args !== 'object') return call;
  // They asked to be reminded, and the reminder was forgotten.
  if (call.name === 'add_task' && call.args.time && /\bremind/i.test(asked) && [undefined, null, '', 'none'].includes(call.args.remind)) return { ...call, args: { ...call.args, remind: 'at time' } };
  if (call.name === 'log_training') { const hit = LOGS.filter(([p]) => p.test(`${call.args.what || ''}`)), kinds = hit.length ? hit : LOGS.filter(([p]) => p.test(asked)); return kinds.length === 1 ? { ...call, args: { ...call.args, kind: kinds[0][1] } } : call; }
  // The algebra tool reads sums and equations, not words around them.
  if (call.name === 'check_math') { const a = { ...call.args }, tidy = t => String(t ?? '').replace(/=\s*\??\s*$/, '').replace(/^\s*(solve|factor|simplify|expand|work out)\b:?\s*/i, '').replace(/[,;]?\s*(solve\s+)?for\s+[a-z]\s*$/i, '').replace(/\$|\\\(|\\\)/g, '').trim(); a.first = tidy(a.first); if (a.second) a.second = tidy(a.second); if (a.letter && !/^[a-z]{1,3}$/i.test(a.letter)) delete a.letter; const eq = a.first.includes('='); if (!/[a-z]/i.test(a.first)) { const [l, r] = a.first.split('='); if (r?.trim()) { a.do = 'check'; a.first = l.trim(); a.second = r.trim(); } else if (a.do !== 'check' || !a.second) { a.do = 'work_out'; delete a.second; } delete a.letter; return { ...call, args: a }; } if (!eq && a.do === 'solve' && /^[-+]?[\d.]+$/.test(a.second || '')) { a.first += ' = ' + a.second; delete a.second; } else if (!eq && a.do !== 'check' && /\bfactor|\broots?\b|\bzeros\b/i.test(asked)) { a.do = 'solve'; a.first += ' = 0'; delete a.second; } else if (eq && (a.do === 'work_out' || (a.do === 'check' && !a.second))) a.do = 'solve'; if (!a.second) delete a.second; return { ...call, args: a }; }
  if (!['change_task', 'finish_assignment'].includes(call.name) || !call.args || typeof call.args !== 'object') return call; const a = { ...call.args }; let name = call.name; if (name === 'change_task' && !a.do) a.do = /\b(cancel|delete|remove)\b/i.test(asked) ? 'cancel' : /\bskip\b/i.test(asked) ? 'skip' : /\b(finished|done|tick|complete)/i.test(asked) ? 'done' : /\brename\b/i.test(asked) && a.title ? 'rename' : a.date || a.time || /\b(move|reschedule|push|change)\b/i.test(asked) ? 'move' : undefined; let row = rows.find(r => r.id === a.id);
  if (!row) { const said = new Set(words(`${asked} ${a.id || ''} ${a.title || ''}`)), best = rows.map(r => { const w = words(r.title), n = w.filter(x => said.has(x)).length; return { r, n: w.length ? n / w.length : 0, k: n }; }).filter(x => x.k && x.n >= 0.5).sort((x, y) => y.n - x.n || y.k - x.k); if (best[0] && !(best[1] && best[1].n === best[0].n && best[1].k === best[0].k)) { row = best[0].r; a.id = row.id; } }
  if (row?.list === 'assign' && name === 'change_task' && ['done', 'undo_done'].includes(a.do)) { name = 'finish_assignment'; return { ...call, name, args: { id: a.id, done: a.do === 'done' } }; }
  if (row?.list === 'plan' && name === 'finish_assignment') return { ...call, name: 'change_task', args: { id: a.id, do: a.done === false ? 'undo_done' : 'done' } };
  if (name === 'change_task' && row && a.do === 'move' && !a.date) a.date = day(asked, now) || (a.time ? row.date : '') || undefined; for (const k of ['date', 'do']) if (!a[k]) delete a[k]; return { ...call, name, args: a };
}
// Changes to Golem's own lists say all there is to say. When that was the whole request, the answer needs no second round.
const SAID = new Set(['add_task', 'add_assignment', 'finish_assignment', 'log_training', 'add_tournament', 'study_timer', 'set_day_type', 'save_note', 'change_task']);
const single = text => text.length < 160 && !/\?|\b(and|then|also|plus|after that)\b/i.test(text);
// Schoolwork and puzzles that the small model often gets wrong. The bigger one takes them when it is there and fits.
const hard = text => /\b(solve|factor|simplify|equations?|prove|proof|derive|translate|conjugate|correct my|grammar|french|francais|essay|thesis|paragraph|debug|javascript|python|code|why does|does it follow|how many|step by step|think (hard|carefully))\b/i.test(text) || text.length > 1500;
module.exports = { hard, dated, empty, asks, ASK, real, named, day, SAID, single, mend, MORE, KITS, HOW, GUIDE, pick, look, short, slim, days, tokens, fit };
