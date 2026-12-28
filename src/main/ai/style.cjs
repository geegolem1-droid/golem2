'use strict';
// How every agent writes to the owner. One rule for all of them: only what matters, the answer in italics, the next steps in bold.
// It goes along with the requests whose answer the owner reads in Golem, and with no others: what agents hand to each other, JSON,
// texts, calls and emails keep their own form. It costs about 150 tokens for each of those requests, so every word has to earn its place.
const SHOWN = `How you write to the owner: only what matters for what they asked. No introduction, no repeating, no extras.
- *Italics* for the answer itself: the few words or the one or two sentences that settle their question. Reasons and details stay plain.
- **Bold** for what the owner has to do next, each step a short sentence. Nothing to do means nothing in bold, and you do not make a step up.
- Nothing else is in italics or bold, no names, labels or headings. Small talk has neither.
- Never leave out a warning, something that failed or something you could not check. Say it plainly.
Work they asked for (code, an essay, a report, a plan, a quiz, a page) stays complete, in its own form. This is for what you say about it. When your job says to give a hint and no answer, that comes first.`;
// A small model on this PC reads slowly, and puts signs on names, dates and labels. So it only hears to be short, and dress() below sets the signs.
const SMALL = 'Write only what matters. The first sentence is the answer to their question. After that at most one or two more, only if they matter. When the owner has to do something, say it as "You need to". Always say what failed or what you do not know. No stars and no headings.';
// Said out loud, or sent as a text or an email: no signs at all.
const PLAIN = 'Answer in a few short sentences of plain text, without Markdown and without stars.';
const USUAL = 'Answer in a few sentences or a short list unless they ask for more. Use simple Markdown when it helps.';
const form = (how, near = false) => how === 'shown' ? near ? SMALL : SHOWN : how === 'plain' ? PLAIN : near ? '' : USUAL;

// Takes the signs out of an answer that leaves Golem's window. Stars and lines inside words, sums and addresses stay: 2 * 3, my_file, **kwargs in code.
function plain(text) {
  const kept = [], keep = t => `\u0000${kept.push(t) - 1}\u0000`;
  let t = String(text || '').replace(/\u0000/g, '').replace(/^```[^\n]*\n([\s\S]*?)^```[ \t]*$/gm, (_, code) => keep(code.replace(/\n$/, ''))).replace(/`([^`\n]+)`/g, (_, code) => keep(code)).replace(/https?:\/\/[^\s<>()[\]*]+/g, keep);
  t = t.replace(/^#{1,6}\s+/gm, '').replace(/^(\s*)\*\s+/gm, '$1- ');
  for (let i = 0; i < 3; i++) t = t.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*(?!\*)/g, '$1').replace(/(?<![\w_])__(?=\S)([^\n]*?\S)__(?![\w_])/g, '$1').replace(/(?<![\w*])\*(?=[^\s*])([^*]*?[^\s*])\*(?![\w*])/g, '$1').replace(/(?<![\w_])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\w_])/g, '$1');
  return t.replace(/\u0000(\d+)\u0000/g, (_, n) => kept[n]).trim();
}

// Sets the signs in the answer of a small model: the answer in italics, what the owner has to do in bold. Work with a form of its own
// (code, a table, headings, a long text) stays as it is, and so does small talk, which has no signs.
const GREET = /^\W*(?:(?:hey|hi|hello|yo|sup|good (?:morning|afternoon|evening|night))\b[\s,!.]*(?:\w+[\s,!.]*)?)?(?:how(?:'?s| is| are|re)? (?:you|it going|things|everything|life)\b.*|what'?s (?:up|new|good)\b.*|who are you\W*|thanks?\b.*|thank you\b.*)?$/i;
const LEAD = /^(?:(?:ok(?:ay)?|sure|got it|alright|hmm|well|let me|let's|i'?ll|i will|i(?:'ve| have)? checked|(?:based on|according to|from) (?:your|the) (?:overview|schedule|notes?|planner|calendar))\b)/i, FILL = /\b(?:let me know|just say|anything else|feel free|if you(?:'d| would)? (?:like|want)|want me to|would you like|i(?:'ll| will| can| could))\b/i;
const DUTY = /\b(?:you(?:'ll| will)? (?:need to|have to|must|should)|you(?:'ve| have) got to|make sure (?:you|to)|please)\b(?! know\b)/i, DO = /^(?:(?:first|then|next|now|after that|finally|so|today|tomorrow|tonight)[,:]? )?(?:start|begin|finish|open|close|delete|remove|empty|uninstall|move|clear|free up|hand in|turn in|submit|study|review|practice|read|write|call|email|text|ask|check|go to|sign|send|pay|buy|bring|pack|set|press|click|tap|choose|pick|restart|update|install|save|print|fill|upload|download|do|work on|complete)\b/i;
const TODO = /\bwhat (?:(?:else )?(?:should|do|must|can|could|would) i (?:have to |need to )?do|(?:are|is) (?:my|the) next steps?)\b|\bhow (?:do|can|should|would|could) i\b|\bwhat(?:'s| is)? next\b/i;
const sentences = t => t.split(/(?<=[.!?][)"'\u201d]?)(?<!\b(?:Mr|Mrs|Ms|Dr|St|vs|No|e\.g|i\.e|a\.m|p\.m|[A-Z])\.)\s+(?=[^\s\p{Ll}])/u);
function dress(text, question = '') {
  const from = String(text || ''); if (!from.trim() || from.length > 1500 || /`|^#{1,6} |^\s*\|.*\|/m.test(from)) return from;
  const asked = String(question).trim(), todo = TODO.test(asked), talk = GREET.test(asked), wrap = (t, sign) => /\*/.test(t) ? t : t.replace(/^(\s*)([\s\S]*?)(\s*)$/, (all, a, b, c) => b ? a + sign + b + sign + c : all);
  let said = false, list = false, steps = 0; const lines = plain(from).replace(/^Golem[:,] (.)/, (all, a) => a.toUpperCase()).split('\n');
  // An answer that is a list has its sentence before it, ending in a colon: then the lines of the list are the answer.
  const out = lines.map((line, i) => {
    if (!line.trim()) return line; const m = /^(\s*(?:[-\u2022]|\d+[.)])\s+)(.*)$/.exec(line), body = m ? m[2] : line;
    if (m && list) return m[1] + (todo ? DO.test(body) ? wrap(body, '**') : body : wrap(body, '*')); list = false;
    return (m ? m[1] : '') + sentences(body).map(s => {
      if (/:$/.test(s)) { const next = lines.slice(i + 1).find(x => x.trim()); if (!said && /^\s*(?:[-\u2022]|\d+[.)])\s/.test(next || '')) list = said = true; return s; }
      if (!FILL.test(s) && !s.endsWith('?') && (DUTY.test(s) || (todo && DO.test(s))) && steps < 6) { steps++; said = said || todo; return wrap(s, '**'); }
      if (said || talk || s.endsWith('?') || (LEAD.test(s) && !/\d/.test(s)) || FILL.test(s)) return s;
      said = true; return wrap(s, '*');
    }).join(' ');
  });
  return out.join('\n');
}
module.exports = { form, plain, dress, SHOWN, SMALL, PLAIN };
