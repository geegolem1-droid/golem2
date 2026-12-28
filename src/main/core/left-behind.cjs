'use strict';
// What a part of Golem kept that is gone now, and that the owner wants erased with it. Runs after the new version has opened, finishes
// where it broke off, and does nothing once there is nothing left.
// Until 9.17.0 each agent had lessons from a Teacher: the lessons, the chats they came from, and who taught.
const LESSON = /^le[0-9a-f]{20}$/, one = v => !!v && typeof v === 'object' && typeof v.agent === 'string' && Array.isArray(v.messages) && 'work' in v;
const OLD = (name, value) => ['lessons', 'starter-lessons', 'classroom-teacher'].includes(name) || (name.startsWith('class-') && one(value));
function clear(core) {
  const { store, chats, groupchat, audit } = core, names = store.names().filter(n => (/^(lessons|starter-lessons|classroom-teacher)$/.test(n) || n.startsWith('class-')) && OLD(n, store.get(n))); if (!names.length) return 0;
  const lessons = store.get('lessons', []), said = new Set(lessons.flatMap(l => [l, ...(l.versions || [])]).map(v => `${v.topic}: ${v.rule}`));
  // Copies: what was said there in the Group Chat (and with it in the shared memory of Chronos), and the line under an answer or in a thread that names a lesson.
  groupchat.takeOut(groupchat.side(), m => String(m.key || '').startsWith('class-g'));
  for (const c of chats.index()) { const full = store.get('chat-' + c.id); if (!full?.messages?.some(m => m.used?.some(u => LESSON.test(u.ref)))) continue; for (const m of full.messages) if (m.used) m.used = m.used.filter(u => !LESSON.test(u.ref)); store.set('chat-' + c.id, full); }
  for (const name of store.names().filter(n => n.startsWith('gt-'))) { const th = store.get(name), mine = u => u.kind === 'lesson' && [...said].some(t => t === u.title || (u.title.endsWith('…') && t.startsWith(u.title.slice(0, -1)))); if (!th?.steps?.some(s => s.used?.some(mine))) continue; for (const s of th.steps) if (s.used) s.used = s.used.filter(u => !mine(u)); store.set(name, th); }
  // The lessons go last, so that a sudden end before this begins again. Supermemory deletes its copies at the next sync, because they are no longer here.
  for (const n of names.sort((a, b) => (a === 'lessons') - (b === 'lessons'))) store.delete(n);
  audit.add({ actor: 'golem', action: 'Lessons of the agents erased', target: `${lessons.length} ${lessons.length === 1 ? 'lesson' : 'lessons'}`, detail: 'You asked for it when the page they came from was removed.' }); return names.length;
}
module.exports = { clear, OLD };
