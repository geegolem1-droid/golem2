'use strict';
const { s, time } = require('./schema.cjs');
const DEFAULTS = { nick: 'Big bro', sass: '2', theme: 'dark', accent: 'gold', glass: 'clear', textSize: 1, reduceMotion: false, unlockShow: true, menuSounds: true, menuVolume: 0.5, startPage: 'home', galaxyHint: true, keepInTray: true, startWithWindows: false, startupAsked: false, notifications: true, quietFrom: '21:00', quietTo: '06:00', memorySuggestions: true, briefingAt: '', briefing: true,
  speakReplies: false, voice: '', voiceRate: 1, voiceMode: 'hold', pushToTalk: 'Control+Shift+Space', voiceEngine: 'auto', voiceSend: true, wakeWord: false, stopKey: 'Control+Alt+S', hotkey: 'Control+Shift+G', setupDone: false, developer: false, xTab: false };
const ACCENTS = ['gold', 'clay', 'ice', 'green', 'red', 'violet'];
const START = ['home', 'inbox', 'chat', 'planner', 'school', 'projects', 'email'];
const SHAPE = s.obj({ nick: s.str({ max: 40, min: 1, optional: true }), sass: s.str({ enum: ['1', '2', '3'], optional: true }), theme: s.str({ enum: ['dark', 'light', 'system'], optional: true }), accent: s.str({ enum: ACCENTS, optional: true }), glass: s.str({ enum: ['clear', 'frosted', 'off'], optional: true }), textSize: s.num({ min: 0.85, max: 1.3, optional: true }), reduceMotion: s.bool({ optional: true }), unlockShow: s.bool({ optional: true }), menuSounds: s.bool({ optional: true }), menuVolume: s.num({ min: 0, max: 1, optional: true }),
  startPage: s.str({ enum: START, optional: true }), galaxyHint: s.bool({ optional: true }), keepInTray: s.bool({ optional: true }), startWithWindows: s.bool({ optional: true }), startupAsked: s.bool({ optional: true }), notifications: s.bool({ optional: true }), quietFrom: time({ optional: true }), quietTo: time({ optional: true }), memorySuggestions: s.bool({ optional: true }), briefingAt: time({ optional: true }), briefing: s.bool({ optional: true }),
  speakReplies: s.bool({ optional: true }), voice: s.str({ max: 200, optional: true }), voiceRate: s.num({ min: 0.6, max: 1.6, optional: true }), voiceMode: s.str({ enum: ['hold', 'toggle'], optional: true }), pushToTalk: s.str({ max: 60, optional: true }), voiceEngine: s.str({ enum: ['auto', 'windows', 'ai'], optional: true }), voiceSend: s.bool({ optional: true }), wakeWord: s.bool({ optional: true }), stopKey: s.str({ min: 2, max: 60, optional: true }), hotkey: s.str({ max: 60, optional: true }), setupDone: s.bool({ optional: true }), developer: s.bool({ optional: true }), xTab: s.bool({ optional: true }) });
class Prefs {
  constructor(store) { this.store = store; this.listeners = new Set(); this.homeFirst(); }
  // Once, when the galaxy became the page that Golem opens on: a start page from before gives way to it. What is chosen after that stays.
  homeFirst() { const v = this.store.get('prefs', null); if (!v || v.homeFirst) return; const { startPage, ...rest } = v; void startPage; this.store.set('prefs', { ...rest, homeFirst: true }); }
  get() { const v = { ...DEFAULTS, ...this.store.get('prefs', {}) }; if (!START.includes(v.startPage)) v.startPage = DEFAULTS.startPage; if (!ACCENTS.includes(v.accent)) v.accent = DEFAULTS.accent; return v; }
  set(patch) { this.store.set('prefs', { ...this.store.get('prefs', {}), ...patch, homeFirst: true }); const v = this.get(); for (const fn of this.listeners) fn(v, patch); return v; }
}
module.exports = { Prefs, SHAPE, DEFAULTS };
