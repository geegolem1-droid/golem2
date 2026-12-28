'use strict';
// Does a text hold a password, a key or a sign-in code? Asked before something is remembered or handed on.
const { redact } = require('./redact.cjs');
// "Basic chemistry" is not a sign-in, though the log cleaner reads it as one.
const SECRET = [/\b(password|passcode|pin|(sign-?in|log-?in|one-time|verification|recovery|security) code|api key|secret key|token)\b\s*(is|was|:|=)?\s*["'`]?(?=[^\s"'`]*\d)[^\s"'`]{4,}/i, /\b(password|passcode)\s+(is|was)\s+["'`]\S+/i, /\b(?=\w*\d)(?=\w*[a-z])(?=\w*[A-Z])\w{24,}\b/, /\b(sk|sm|am|ghp|github_pat|xox[a-z])[_-][\w-]{12,}/];
const looksSecret = t => { const x = String(t || '').replace(/\b(basic|bearer)\s+(?=[a-z-]+\b)(?![a-z-]+[\d_=])/gi, ''); return redact(x) !== x || SECRET.some(r => r.test(x)); };
// One line without hidden characters, cut at a word.
const oneLine = (t, max) => { const x = String(t ?? '').replace(/[\s\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]+/g, ' ').replace(/<\/?\s*outside_content[^>]*>/gi, '').trim(); if (x.length <= max) return x; const cut = x.slice(0, max - 1), at = cut.lastIndexOf(' '); return (at > max * 0.6 ? cut.slice(0, at) : cut) + '…'; };
module.exports = { looksSecret, oneLine };
