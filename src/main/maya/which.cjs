'use strict';
// Which program makes a video: what the owner said, else what they chose for always, else the only one there is, else Golem asks. Models and
// games stay with Blender, because Maya has no way here to hand a model to a game.
const NAMES = { blender: 'Blender', maya: 'Autodesk Maya' }, IDS = Object.keys(NAMES);
// Maya is also a name and a people, so the word alone does not count: it has to be named as something to work with.
const M = '(?:the\\s+|my\\s+)?(?:program\\s+|app\\s+)?maya(?:\\s+20\\d\\d)?\\b(?!\\s*(?:\'s|’s|civili[sz]ation|people|culture|empire|calendar|temple|pyramid|ruins|art|god|and\\s+(?:the\\s+)?aztec|angelou))', WORD = {
  maya: new RegExp(`\\bautodesk\\s+maya\\b|\\b(?:in|using|use|used|uses|via|through|try|open|switch\\s+to|change\\s+(?:it\\s+)?to|prefer)\\s+${M}|\\b(?:with|on|pick|choose|take)\\s+${M}(?!\\s+(?:is|was|as|who|plays?|runs?|scores?|\\w+ing|and|&)\\b)|^\\s*maya\\s*[.!]?\\s*$`, 'i'),
  blender: /\bblender\b(?!\s+(?:full|jar|jug|bottle|smoothie|that\s+makes|on\s+(?:a|the)\s+(?:table|counter|kitchen)))/i };
const BOTH = /\bblender\s+(?:or|and)\s+(?:autodesk\s+)?maya\b|\bmaya\s+(?:or|and)\s+blender\b/i, NOT = /\b(?:not|no|never|instead\s+of|rather\s+than|without|don['’]?t\s+(?:want\s+(?:to\s+use\s+)?|use))\s+(?:in\s+|with\s+|using\s+|use\s+|on\s+)?(?:the\s+)?(?:autodesk\s+)?(blender|maya)\b/gi;
// The program named in the owner's own words, or ''. "in Maya, not Blender" is Maya; both at once is no answer.
function named(text) {
  const t = String(text || '').slice(0, 8000); if (BOTH.test(t)) return ''; const out = new Set(), left = t.replace(NOT, (_, p) => { out.add(p.toLowerCase()); return ' '; }), said = IDS.filter(p => WORD[p].test(left)); if (said.length === 1) return said[0]; if (!said.length && out.size === 1) return IDS.find(p => !out.has(p)); return '';
}
// have: the programs that can be used now. ask: whether somebody is there to answer. last: what was picked the last time.
function which({ said = '', always = '', last = '', have, ask = true }) { if (said) return { program: said, why: 'said' }; if (have.length < 2) return { program: have[0] || 'blender', why: 'only' }; if (have.includes(always)) return { program: always, why: 'always' }; return ask ? { ask: have } : { program: have.includes(last) ? last : 'blender', why: 'quiet' }; }
module.exports = { NAMES, IDS, named, which };
