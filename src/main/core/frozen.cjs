'use strict';
// Frozen (Ctrl+Shift+L): the pages stay readable and scroll, and nothing else works until the PIN is given. The window ignores clicks and
// keys by itself; this is the second wall, so that a button somebody forgot still does nothing. Only what a page needs to show itself gets through.
const TEXT = 'Golem is frozen.', GRACE = 1000; // what you typed just before is still saved
const READ = new Set(['app:state', 'sentry:unlock', 'sentry:lock', 'ai:describe', 'ai:models', 'anansi:get', 'agentmail:drafts', 'agentmail:lists', 'audit:list', 'auto:get', 'auto:get-run', 'auto:kit', 'auto:list', 'auto:runs', 'backups:list', 'boost:get', 'boost:models', 'briefing:list',
  'browser:accounts', 'browser:bounds', 'browser:here', 'browser:leave', 'browser:logs', 'browser:own', 'browser:open', 'browser:picture', 'browser:state', 'browser:work-get', 'calendar:event', 'calendar:view', 'calls:get', 'calls:list', 'canvasweb:get', 'chats:get', 'chats:list', 'checks:list', 'command:get', 'computer:picture', 'computer:screens', 'computer:state',
  'drive:about', 'drive:cells', 'drive:deck', 'drive:doc', 'drive:doc-picture', 'drive:list', 'drive:path', 'drive:picture', 'drive:sheet', 'drive:slide-picture', 'drive:state',
  'creations:get', 'creations:has-data', 'creations:list', 'fixes:notes', 'google:state', 'grades:get', 'groupchat:consults', 'groupchat:get', 'groupchat:message', 'groupchat:page', 'groupchat:thread', 'groupchat:thread-raw', 'groupchat:threads', 'habits:get', 'hermes:get', 'hub:graph', 'hub:info', 'hub:related', 'invest:get', 'invest:one', 'john-memory:get', 'library:get', 'library:list', 'lockers:get', 'lockers:list', 'made:list', 'made:look', 'mail:drafts', 'mail:feed', 'mail:labels', 'mail:letter', 'mail:original', 'mail:options-get', 'mail:people', 'mail:rules', 'mail:sender', 'mail:signature', 'mail:list', 'mail:open', 'memory:list', 'messages:find', 'messages:get', 'messages:thread', 'menu-use:get', 'mind:get', 'notes:classes', 'notes:find', 'notes:get', 'notes:list', 'notes:state',
  'packs:commands', 'people:state', 'packs:library', 'packs:text', 'phone:state', 'planner:get', 'plugins:state', 'pulse:get', 'recruit:found', 'recruit:get', 'recruit:info', 'recruit:timeline', 'requests:get', 'requests:versions', 'research:get', 'research:list', 'school:get', 'skills:files', 'song:get', 'studio:get', 'studio:maya-look', 'studio:strip', 'supermemory:get', 'supermemory:learned', 'table:get', 'table:watch', 'team:get', 'texts:state', 'tools:list', 'topics:list',
  'undo:list', 'updates:state', 'usage:get', 'voice:info', 'work:get', 'work:marks', 'x:bounds', 'x:leave', 'x:open', 'x:picture', 'x:signed']);
const guard = sentry => channel => { if (sentry.frozen && !sentry.locked && !READ.has(channel) && sentry.now() - sentry.frozenAt > GRACE) throw Object.assign(new Error(TEXT), { code: 'frozen' }); };
// Keys that only move the page. Tab shows where you are, and Enter does nothing there.
const SCROLL = new Set(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'pageup', 'pagedown', 'home', 'end', 'shift', 'control', 'alt', 'meta']);
const scrolls = k => SCROLL.has(String(k.key).toLowerCase()) && !k.control && !k.meta && !k.alt;
// Websites have no part in Golem's own window, so their clicks stop here. The wheel still scrolls.
function holdWeb(contents, frozen) {
  contents.on('before-mouse-event', (e, m) => { if (frozen() && ['mouseDown', 'mouseUp', 'contextMenu'].includes(m.type)) e.preventDefault(); });
  contents.on('will-navigate', e => { if (frozen()) e.preventDefault(); });
}
module.exports = { READ, TEXT, GRACE, guard, scrolls, holdWeb };
