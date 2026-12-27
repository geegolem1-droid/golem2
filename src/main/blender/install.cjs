'use strict';
// Connects the workshop to Golem: the one tool of the Animation Agent, the Studio page, and what happens after an answer.
const { s, id } = require('../core/schema.cjs'), { Studio, SIZES } = require('./studio.cjs'), S = require('./scene.cjs'), { SITE } = require('./find.cjs'), { dresser } = require('./kit.cjs'), { shown, ref } = require('../creations/creations.cjs');
const AGENT = 'animation';
// Another Blender for the tests, only in a source checkout.
const given = app => { const t = process.env.GOLEM_BLENDER; if (!t || app?.isPackaged) return null; return /\.c?js$/.test(t) ? { file: process.env.GOLEM_NODE || 'node', args: [t] } : { file: t, args: [] }; };
function awake() { try { const { powerSaveBlocker } = require('electron'), n = powerSaveBlocker?.start('prevent-app-suspension'); return () => { if (n !== undefined) powerSaveBlocker.stop(n); }; } catch { return () => {}; } }
function install({ core, on, ui, app }) {
  const made = core.creations, studio = core.studio = made.studio = core.chats.studio = new Studio({ dir: core.dir, store: core.store, audit: core.audit, files: core.files, creations: made, paused: () => core.permissions.settings().paused, awake, given: given(app) });
  const file = (cid, n) => { try { const c = made.at(cid, n); return c.kind === 'model' && c.file?.model ? studio.bytes(c.file.model) : null; } catch { return null; } }; Object.assign(shown, dresser(file));
  let timer = null; const view = () => ({ ...studio.view(), site: SITE }), tell = () => { timer ||= setTimeout(() => { timer = null; if (!core.sentry.locked) ui.send('studio', view()); }, 250); }; studio.listeners.add(tell);
  const NOT = 'Blender is not connected on this PC, so it is only written down for now. The owner opens Studio in Golem and presses Connect Blender; if they do not have Blender, that page leads to its free download. Tell them that.';

  // ---- the tool ----
  core.actions.add({ id: 'make_3d', title: 'Make a video or 3D model', scope: 'golem', level: 1, use: ['chat'], only: [AGENT], about: 'Make a video or a 3D model with Blender. Give the whole scene as one JSON object, written the way your instructions explain. Golem checks it, builds it, shows you test pictures, and then makes the film in the background. A model is made at once and can go into a game. To change one that exists use change_creation with exact edits of its text.',
    input: s.obj({ title: s.str({ min: 1, max: 100, description: 'Short name' }), kind: s.str({ enum: ['video', 'model'] }), scene: s.str({ min: 2, max: S.MOST.text, trim: false, description: 'The scene as JSON' }) }), summary: i => i.title,
    run: async (i, ctx) => {
      const from = ctx.ref?.chatId, chat = from ? core.chats.get(from) : null, who = ctx.who || chat?.agent || ''; let c; try { c = made.add({ title: i.title, kind: i.kind, text: i.scene, by: who || 'golem', agent: who, chatId: from || '', project: chat?.project || '', hidden: !!chat?.private, outside: !!ctx.tainted }); } catch (e) { if (e.list) return { note: 'The scene has mistakes, so nothing was made yet', mistakes: e.list, tell: 'Put all of them right and call make_3d again with the whole scene.' }; throw e; }
      const creation = ref(made.row(c)); if (!studio.on) ctx.onStep?.('Looking for Blender'); if (!await studio.first()) return { note: 'Written down. Blender is not connected yet', creation, blender: `${studio.lost || ''} ${NOT}`.trim() };
      if (i.kind === 'video') { const p = S.plan(c.versions[0].text); return { note: 'The scene is ready', creation, seconds: p.seconds, tell: 'Test pictures come next, and after your answer the film is made in the background. The owner sees it next to the chat. Say in a sentence or two what it shows and that the film is being made.' }; }
      ctx.onStep?.('Building the model'); const m = await studio.model(c.id, { signal: ctx.signal }); return { note: 'Made the model', creation, id: c.id, size: `${m.size[0].toFixed(2)} wide, ${m.size[1].toFixed(2)} deep, ${m.size[2].toFixed(2)} high, in meters`, parts: m.names, moves: m.moving, tell: 'The owner sees it next to the chat. For a game, use its id with the 3D kit.' };
    } });

  // ---- after an answer ----
  // What an answer made is finished in the background: films get their place in the list, and a model that changed is built again.
  const after = (e, m) => {
    if (m.stopped || !studio.on) return; const got = new Map(), broken = new Set((m.steps || []).filter(x => x.broken).map(x => x.tests?.id)); for (const x of m.steps || []) if (x.creation && x.status === 'done' && ['video', 'model'].includes(x.creation.kind)) got.set(x.creation.id, x.creation.kind);
    for (const [cid, kind] of got) try { const c = made.at(cid); if (broken.has(cid)) continue; if (kind === 'model') { if (!c.file?.model) studio.model(cid).catch(() => {}); } else if (!c.file?.film && studio.view().settings.auto) studio.film(cid, { by: m.agent || 'golem', chatId: e.chatId }); } catch { /* deleted meanwhile */ }
  };
  core.chats.listeners.add(e => { if (e.type === 'done') after(e, e.message); });
  // The news when a film is ready goes where it was asked for. In a project the team tells about it itself.
  studio.done.add(j => {
    if (!['done', 'failed'].includes(j.state)) return; let c; try { c = made.at(j.creation, j.n); } catch { return; } const ok = j.state === 'done', chat = j.chatId && (core.chats.secret.get(j.chatId) || core.store.get('chat-' + j.chatId)), text = ok ? `"${c.title}" is ready: ${Math.round(j.file.seconds * 10) / 10} seconds, ${j.file.w} by ${j.file.h}.` : `"${c.title}" could not be made. ${j.why}`;
    if (ok) core.events?.emit('film', { id: c.id, title: c.title });
    if (chat && (!chat.project || chat.talk)) { const put = () => { try { core.chats.post(j.chatId, { agent: j.agent || AGENT, text, more: ok ? { creations: [ref(c)] } : {} }); } catch { /* the chat is gone */ } }; if (core.chats.live.has(j.chatId)) { const wait = e => { if (e.type === 'end' && e.chatId === j.chatId) { core.chats.listeners.delete(wait); put(); } }; core.chats.listeners.add(wait); } else put(); }
    if (!c.hidden) core.notices.add({ title: ok ? 'Your video is ready: ' + c.title : 'A video could not be made: ' + c.title, body: ok ? 'Open it to watch or save it.' : j.why, open: 'creations/' + c.id, source: 'Studio', who: AGENT });
  });
  if (core.team) core.team.settle = async (pid, signal) => { if (!studio.jobs().some(j => j.project === pid && ['waiting', 'working'].includes(j.state))) return; const note = core.team.settings(pid).note; core.team.change(pid, x => { x.note = 'The film is being made.'; }); try { await studio.settle(pid, signal); } finally { core.team.change(pid, x => { if (x.note === 'The film is being made.') x.note = note || ''; }); } };

  // ---- the page ----
  const byId = s.obj({ id: id() }), one = { id: id(), version: s.num({ int: true, min: 0, max: 1e6, optional: true }) };
  on('studio:get', s.none(), view); on('studio:connect', s.none(), async () => { await studio.connect(); return view(); });
  on('studio:pick', s.none(), async () => { const [p] = await ui.pickPaths({ filters: [{ name: 'Blender', extensions: process.platform === 'win32' ? ['exe'] : ['*'] }] }); if (p) await studio.connect(p); return view(); });
  on('studio:site', s.none(), () => ui.openLink(SITE)); on('studio:settings', s.obj({ size: s.str({ enum: ['auto', ...Object.keys(SIZES)], optional: true }), auto: s.bool({ optional: true }) }), v => { studio.settings(Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined))); return view(); });
  on('studio:make', s.obj({ ...one, size: s.str({ enum: Object.keys(SIZES), optional: true }) }), async v => { if (!await studio.first()) throw new Error('Connect Blender first, on the Studio page.'); const c = made.at(v.id, v.version); if (c.kind === 'model') { if (v.version && v.version !== made.at(v.id).version) throw new Error('Only the newest version of a model can be made again.'); await studio.model(v.id); return null; } return studio.film(v.id, { size: v.size || '', n: v.version || 0, by: 'owner' }); });
  on('studio:pause', byId, v => studio.pause(v.id)); on('studio:resume', byId, v => studio.resume(v.id)); on('studio:cancel', byId, v => studio.cancel(v.id));
  // Small pictures of a film while it is made, twelve along its length. What is not there yet stays empty.
  on('studio:strip', byId, v => { studio.job(v.id); return studio.strip(v.id).map(f => f && ui.thumb ? ui.thumb(f, 200) : ''); });
  on('studio:blend', s.obj(one), async v => { if (!await studio.first()) throw new Error('Connect Blender first, on the Studio page.'); const data = await studio.blend(v.id, v.version); return ui.save((made.at(v.id).title.replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 60).trim() || 'scene') + '.blend', data); });
  on('studio:frame', s.obj({ name: s.str({ min: 1, max: 100 }), data: s.str({ max: 4e7, trim: false, pattern: /^[A-Za-z0-9+/=]+$/ }) }), v => ui.save((v.name.replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 60).trim() || 'picture') + '.png', Buffer.from(v.data, 'base64')));
  core.addJob('studio', 0.25, () => { if (studio.on) studio.next(); }); app?.on?.('will-quit', () => studio.close());
}
module.exports = { install, AGENT };
