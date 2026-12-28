'use strict';
// The Notes page: its channels, the tool for agents, and the picture of the screen.
const { s, id, date } = require('../core/schema.cjs'), { Notes, FROM } = require('./notes.cjs'), sleep = ms => new Promise(r => setTimeout(r, ms));
// High John, and Apollo's team, which looks after schoolwork
const READERS = ['golem', 'orchestrator', 'assignment-bot', 'gradebot', 'progress-report-bot', 'coach'];
const bytes = max => ({ optional: false, check(v, p) { if (!(v instanceof ArrayBuffer) || !v.byteLength) throw new Error(p + ' is empty'); if (v.byteLength > max) throw new Error('That picture is too large.'); return Buffer.from(v); }, json: () => ({}) });
function install({ core, on, ui, getWindow }) {
  const notes = core.notes = new Notes(core), byId = s.obj({ id: id() }), byPic = s.obj({ id: id(), pic: id() }), none = s.none(), say = f => { try { return f() || []; } catch { return []; } };
  notes.known = () => [...say(() => core.school.grades().classes.map(c => c.name)), ...say(() => core.school.assignments().map(a => a.course))];
  const fresh = new Set(); let timer = null; notes.listeners.add(n => { fresh.add(n); timer ||= setTimeout(() => { timer = null; const ids = [...fresh]; fresh.clear(); if (!core.sentry.locked) ui.send('notes', ids); }, 60); });
  core.addJob('tidy notes', 720, () => notes.tidy());
  on('notes:list', none, () => notes.list()); on('notes:get', byId, v => notes.get(v.id)); on('notes:classes', none, () => notes.classes()); on('notes:state', none, () => ({ ...notes.state(), screen: core.computer.helper.available }));
  on('notes:find', s.obj({ query: s.str({ max: 200 }), course: s.str({ max: 80, optional: true }) }), v => notes.find(v.query, v));
  on('notes:save', s.obj({ id: id({ optional: true }), text: s.str({ max: 400000, trim: false, optional: true }), title: s.str({ max: 120, optional: true }), day: date({ min: 10, optional: true }), course: s.str({ max: 80, optional: true }), isPrivate: s.bool({ optional: true }) }), v => notes.save(v));
  // A new picture is read at once only when the owner said yes to that, for the AI that would do it now.
  on('notes:add-picture', s.obj({ id: id({ optional: true }), data: bytes(20_000_000), from: s.str({ enum: FROM }), w: s.num({ min: 1, max: 20000 }), h: s.num({ min: 1, max: 20000 }), day: date({ min: 10, optional: true }), course: s.str({ max: 80, optional: true }) }), v => { const r = notes.addPicture(v); if (notes.state().auto && notes.reader(!!notes.row(r.id).private).ready) notes.read(r.id, r.pic).catch(() => {}); return r; });
  on('notes:picture-text', s.obj({ id: id(), pic: id(), text: s.str({ max: 400000, trim: false }) }), v => { notes.pictureText(v); }); on('notes:drop-picture', byPic, v => { notes.dropPicture(v); });
  on('notes:put-back', s.obj({ id: id(), pic: id({ optional: true }), read: s.bool({ optional: true }) }), v => { if (v.read) notes.undoRead(v); else if (v.pic) notes.putBackPicture(v); else notes.putBack(v.id); });
  on('notes:delete', byId, v => { notes.remove(v.id); }); on('notes:set', s.obj({ auto: s.bool() }), v => notes.setAuto(v.auto));
  on('notes:read', byPic, v => { notes.read(v.id, v.pic).catch(() => {}); }); on('notes:stop', byPic, v => { notes.stop(v.id, v.pic); });
  // The screen without Golem in front of it. Golem's helper paints over the windows the owner blocked, and nothing is written to the disk here.
  let busy = false; on('notes:shot', s.obj({ screen: s.str({ max: 60, optional: true }) }), async v => {
    const { helper } = core.computer; if (!helper.available) throw new Error('Taking a picture of the screen works only on Windows. You can still paste one here.'); if (busy) throw new Error('One moment, the last picture is still being taken.'); busy = true; const win = getWindow?.();
    try {
      return await helper.use(async () => {
        const screens = await helper.call('screens'), b = win?.getBounds(), at = b && { x: b.x + b.width / 2, y: b.y + b.height / 2 }, mine = at && screens.find(x => at.x >= x.x && at.x < x.x + x.w && at.y >= x.y && at.y < x.y + x.h), pick = screens.find(x => x.id === v.screen) || mine || screens.find(x => x.primary) || screens[0]; if (!pick) throw new Error('No display found.');
        win?.setOpacity(0); try { await sleep(280); const r = await helper.call('look', { screen: pick.id, maxWidth: 2560, image: true }); if (!r.image) throw new Error('Windows gave no picture of the screen.'); return { image: 'data:image/jpeg;base64,' + r.image, screen: pick.id, screens: screens.map(x => ({ id: x.id, primary: !!x.primary })) }; } finally { if (win && !win.isDestroyed()) win.setOpacity(1); }
      });
    } finally { busy = false; }
  });
  core.actions.add({ id: 'look_at_class_notes', title: 'Look at class notes', about: 'The notes the owner took for school, typed or read out of pictures: what they wrote, on which day and for which class. Use it when they ask about their notes or what they wrote down in a class. query: a few key words; leave it out for the newest notes. Private notes are never shown. Notes can be wrong or unfinished, so say that something comes from their notes.', scope: 'golem', level: 1, untrusted: true, only: READERS, input: s.obj({ query: s.str({ max: 200, optional: true }), class: s.str({ max: 80, optional: true, description: 'Part of the name of the class' }), from: date({ optional: true, description: 'First day, such as 2026-09-01' }), to: date({ optional: true, description: 'Last day' }) }), summary: i => [i.query, i.class].filter(Boolean).join(', ') || 'The newest notes', run: i => notes.look({ query: i.query, course: i.class, from: i.from, to: i.to }) });
  // What earlier versions left behind goes once this version has really opened.
  let clean = false; core.addJob('what was left behind', 1, () => { if (clean || !core.opened) return; require('../core/left-behind.cjs').clear(core); clean = true; });
}
module.exports = { install };
