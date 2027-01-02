'use strict';
const { s } = require('../core/schema.cjs');
const { Helper, command } = require('./helper.cjs'), { ComputerSession } = require('./session.cjs'), { Voice } = require('../voice/voice.cjs'), { micFacts } = require('../voice/mic.cjs');
const { matchAssignment, reviewText } = require('./screen-help.cjs');
const none = s.none();
function install({ core, on, ui, app, getWindow }) {
  const helper = new Helper(command({ packaged: !!app?.isPackaged, resources: process.resourcesPath })), { permissions, audit, store, prefs, ai, actions } = core;
  const pc = core.computer = new ComputerSession({ helper, ai, actions, permissions, audit, store, prefs, notify: text => core.showNotice?.({ title: 'Golem', body: text, open: 'computer' }) });
  if (app) { const { Overlay } = require('./overlay.cjs'); pc.overlay = new Overlay({ electron: require('electron'), session: pc, permissions, getWindow, answer: async (a, yes) => core.sentry.frozen ? undefined : core.answerApproval(a, yes), locked: () => core.sentry.locked }); }
  let last = 0, timer = null; pc.listeners.add(() => { const wait = Math.max(0, 80 - (Date.now() - last)); if (!timer) timer = setTimeout(() => { timer = null; last = Date.now(); ui.send('computer', pc.view()); }, wait); });
  actions.add({ id: 'hand_to_computer', title: 'Prepare a computer task', about: 'When the owner asks you to do something in an app or website on their own PC, write the goal here. It opens the Computer tab with the goal filled in. The owner then starts the session. This does not control anything by itself.', scope: 'computer', level: 0, use: ['chat'], input: s.obj({ goal: s.str({ min: 3, max: 1500 }) }), summary: a => a.goal, run: ({ goal }) => { pc.suggested = goal; ui.send('computer', pc.view()); return { note: 'Ready in the Computer tab. Press Start there.', open: 'computer' }; } });
  on('computer:state', none, () => ({ ...pc.view(), suggested: pc.suggested || '' }));
  actions.add({ id: 'apollo_ask_about_screen', title: 'Answer a question about the screen', about: 'Answer a question from what is visible on the screen in the active Computer session. Read only; does not click or change anything.', scope: 'computer', level: 1, use: ['chat'], input: s.obj({ question: s.str({ min: 2, max: 1000 }) }), summary: a => a.question, run: async ({ question }) => ({ note: await pc.answerScreen(question) }) });
  actions.add({ id: 'apollo_highlight_on_screen', title: 'Highlight something on the screen', about: 'Highlight one clearly identified visible item in the active Computer session. Read only; does not click or change anything.', scope: 'computer', level: 1, use: ['chat'], input: s.obj({ target: s.str({ min: 2, max: 200 }) }), summary: a => a.target, run: async ({ target }) => ({ note: await pc.highlightScreen(target) }) });
  const visibleAssignment = async () => {
    const seen = await pc.assignmentOnScreen(); if (!seen.title) throw new Error('Apollo could not read an assignment name on the screen. Open the assignment page or tell Apollo its exact name.');
    try { await core.canvas.sync({ quick: true, dates: true }); } catch { /* an already saved exact rubric can still be used below */ }
    const items = core.school.assignments(), found = matchAssignment(items, seen.title, seen.course);
    if (!found) throw new Error(`Apollo saw "${seen.title}"${seen.course ? ` in ${seen.course}` : ''}, but Canvas has no single exact assignment match. Tell Apollo the class or assignment name.`);
    const id = found.same || found.id, rubric = core.rubrics.get(id);
    if (!rubric || (!rubric.criteria.length && !rubric.instructions)) throw new Error(`RubricChaser has no saved rubric for "${found.title}" in ${found.course || 'this class'} yet. Open Canvas's assignment page and ask Apollo to get the rubric again.`);
    return { found, id, rubric };
  };
  actions.add({ id: 'apollo_get_screen_rubric', title: 'Get the rubric for the assignment on screen', about: 'Identify the exact Canvas assignment and class shown on screen, refresh its Canvas rubric through RubricChaser, and return that rubric and teacher instructions. Ask the owner when the match is not exact.', scope: 'computer', level: 1, untrusted: true, use: ['chat'], input: s.obj({}), summary: () => 'Assignment and rubric on the current screen', run: async () => { const { found, rubric } = await visibleAssignment(); return { note: `Rubric for ${found.title} — ${found.course || 'class'} (from ${rubric.from || 'Canvas'}):\n${core.rubrics.words(rubric)}` }; } });
  actions.add({ id: 'apollo_grade_screen_work', title: 'Review the assignment on screen against its rubric', about: 'Use the exact Canvas assignment and class visible on screen, then ask GradeBot for a standards-based check of the visible work. Give what meets, what is not there yet, and improvement guidance without writing examples or answers.', scope: 'computer', level: 1, untrusted: true, use: ['chat'], input: s.obj({}), summary: () => 'Review visible assignment work', run: async () => { const { found, id } = await visibleAssignment(), image = pc.picture(); if (!image) throw new Error('Apollo has no current screen image. Start a Computer session and try again.'); const row = await core.checkWork(id, { images: [image], from: 'Apollo screen' }); return { note: `Standards-based review of ${found.title} — ${found.course || 'class'}:\n${reviewText(row)}\nThis review covers only what is visible on screen; it is not a teacher grade.` }; } });
  on('computer:start', s.obj({ screen: s.str({ max: 60, optional: true }) }), v => { pc.suggested = ''; return pc.start(v); });
  on('computer:tell', s.obj({ text: s.str({ min: 1, max: 2000 }) }), ({ text }) => { pc.tell(text).catch(e => ui.send('toast', e.message)); if (!ai.ready()) throw new Error(ai.missing('Choose an AI provider in Systems first.')); });
  on('computer:plan-answer', s.obj({ text: s.str({ min: 1, max: 1000 }) }), ({ text }) => { pc.answerPlan(text).catch(e => ui.send('toast', e.message)); });
  on('computer:go', s.obj({ steps: s.arr(s.str({ min: 1, max: 300 }), { max: 14 }) }), ({ steps }) => { pc.go(steps); });
  on('computer:replan', none, () => { if (pc.s?.state === 'approve') { pc.set('idle'); } });
  on('computer:pause', none, () => pc.pause('You paused it.')); on('computer:resume', none, () => pc.resume()); on('computer:stop', none, () => pc.stopTask()); on('computer:end', none, () => pc.end());
  on('computer:screens', none, () => helper.available ? helper.use(() => helper.call('screens')) : []); // sizes only, no picture
  on('computer:picture', none, () => pc.picture());
  on('computer:config', s.obj({ speed: s.str({ enum: ['slow', 'normal', 'fast'], optional: true }), asks: s.str({ enum: ['plan', 'step'], optional: true }), screen: s.str({ max: 60, optional: true }), maxSteps: s.num({ int: true, min: 5, max: 120, optional: true }), maxMinutes: s.num({ int: true, min: 1, max: 60, optional: true }), blocked: s.arr(s.str({ min: 1, max: 80 }), { max: 100, optional: true }) }), patch => { audit.add({ actor: 'owner', action: 'Computer settings changed', detail: Object.keys(patch).join(', ') }); return pc.setConfig(patch); });

  const voice = core.voice = new Voice({ helper, ai, prefs, send: ui.send, busy: () => !!pc.s && pc.s.state !== 'ended' }); Object.defineProperty(pc, 'listening', { get: () => !!voice.mode });
  pc.onStop = () => { voice.stop(); };
  // Read only when the microphone did not open.
  on('voice:mic', none, () => micFacts({ control: helper.cmd?.file || '', status: () => app && require('electron').systemPreferences.getMediaAccessStatus?.('microphone') }));
  on('voice:info', none, () => voice.info()); on('voice:start', s.obj({ mode: s.str({ enum: ['talk', 'wake'] }) }), ({ mode }) => voice.start(mode)); on('voice:stop', none, () => voice.stop());
  const wav = { optional: false, check(v, p) { if (!(v instanceof ArrayBuffer) || v.byteLength > 6_000_000) throw new Error(p + ' is not a short recording'); const b = Buffer.from(v); if (b.toString('latin1', 0, 4) !== 'RIFF') throw new Error(p + ' is not a recording'); return b; }, json: () => ({}) };
  on('voice:transcribe', s.obj({ sound: wav }), ({ sound }) => voice.transcribe(sound));
  core.shortcuts.push((bind, p) => { bind(p.stopKey, () => { if (pc.s && pc.s.state !== 'ended') { pc.stopTask('You pressed the stop keys.'); } voice.stop(); ui.send('voice', { kind: 'off', text: '' }); }); bind(p.pushToTalk, () => ui.send('talk')); });

}
module.exports = { install };
