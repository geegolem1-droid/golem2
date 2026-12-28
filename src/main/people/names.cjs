'use strict';
// Finds a person by a name that is spelled wrong, or written the way it sounds. Plain code on this PC: no AI and no internet.
const ODD = { ß: 'ss', ø: 'o', ł: 'l', æ: 'ae', œ: 'oe', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };
const plain = t => String(t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[ßøłæœđðþı]/g, c => ODD[c]).replace(/['’`´]/g, '');
const words = t => plain(t).split(/[^a-z0-9]+/).filter(Boolean);

// How a word sounds, roughly: its consonants, with those that sound alike written the same way. "Caitlin", "Katelyn" and "Kaytlinn" are one.
function sound(word) {
  let w = plain(word).replace(/[^a-z]/g, ''); if (!w) return '';
  w = w.replace(/^(?:kn|gn|pn)/, 'n').replace(/^wr/, 'r').replace(/^ps/, 's').replace(/^x/, 's').replace(/^wh/, 'w').replace(/mb$/, 'm')
    .replace(/tch|cz/g, 'C').replace(/sch|sh/g, 'S').replace(/ti(?=on|a)/g, 'S').replace(/ch/g, 'C').replace(/ph|v/g, 'f').replace(/gh(?=t|n|$)/g, '').replace(/gh/g, 'g').replace(/dg(?=[eiy])/g, 'j').replace(/ck/g, 'k').replace(/qu?/g, 'k').replace(/x/g, 'ks')
    .replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/z/g, 's').replace(/g(?=[eiy])/g, 'j').replace(/th/g, 't').replace(/^y(?=[aeiou])/, 'Y').replace(/^[aeiouy]+/, 'A').replace(/^h/, 'H').replace(/^w/, 'W').replace(/[aeiouyhw]/g, '');
  return w.replace(/(.)\1+/g, '$1');
}
// Short names and what they stand for. Both ways count.
const SHORT = `alex alexander alexandra alexis|al albert alan|andy drew andrew|tony anthony antonio|abby abigail|addie adelaide addison|maddie madison madeline madeleine|ben benjamin benji|beth liz lizzie eliza betsy elizabeth|bill billy will willie liam william|bob bobby rob robby robert|brad bradley|cam cameron campbell|charlie chuck charles charlotte|chris christopher christian christina christine|cathy kate katie kathy kat katherine catherine kathryn|dan danny daniel danielle|dave davey david|dom dominic|ed eddie ted edward|ellie nell eleanor elena|em emma emily emmy|evie eve evelyn|frankie frank francis francesca|gabe gabriel gabby gabriella|greg gregory|hank harry henry harold|izzy isabel isabella isabelle|jack johnny john jackson jonathan|jake jacob|jim jimmy james jamie|jen jenny jennifer|jess jessie jessica|joe joey joseph|josh joshua|jon jonathan|kim kimberly|larry lawrence|leo leonardo leonard|lucy lucille lucia|maggie meg margaret|matt matty matthew|max maxwell maximilian maxine|mel melissa melanie|mike mikey mick michael|mo mohamed mohammed muhammad|nate nathan nathaniel|nick nicky nicholas nicolas|nat natalie natasha|olly oliver olivia liv|pat patrick patricia|pete peter|phil philip phillip|ray raymond|rick ricky rich richard|ron ronnie ronald|sam sammy samuel samantha|steve stevie steven stephen|sue susie susan|theo theodore|tim timmy timothy|tom tommy thomas|val valerie valentina|vicky tori victoria|vince vincent|zach zack zachary`.split('|').map(g => new Set(g.split(' ')));
// Names whose sound and spelling have little in common, by the way people write them when they only heard them.
const HEARD = `siobhan shivon shivaun|niamh neeve neve neev|saoirse seersha sersha sirsha|aoife eefa efa|caoimhe keeva kweeva|sean shawn shaun shon|xavier zavier savior havier|joaquin wakeen joakin hoakin|jose hosay|jorge horhay horhe|javier havier|guillermo giyermo gearmo|nguyen nwin winn wen win|xiao shao show|zhang jang jong|zhou joe jo|zhao jow jao|xu shoe shu|qian chien chen|quinn kwin quin|yvonne evon|yves eve|hugh hue hew|sinead shinade shanaid|geoff jeff|geoffrey jeffrey|gene jean|leigh lee|rhys reese reece|aidan ayden aden|anais annaeece anayis|chloe klowy cloey|zoe zowy zoey|phoebe feebee feeby|isaac izik izack|ptolemy tolemy|stephen steven stefan|wojciech voytek voychek|hermione hermyone|jesus haysus`.split('|').map(g => new Set(g.split(' ')));
const together = (sets, a, b) => a !== b && sets.some(s => s.has(a) && s.has(b));

// The same, for a way of writing it that is not on the list but sounds like one that is.
const heard = (t, n) => HEARD.some(s => s.has(n) && [...s].some(x => x !== n && x.length > 2 && sound(x).length > 1 && sound(x) === sound(t)));

// Letters that differ between two words. Two that changed places count once. `start`: how far t is from the best beginning of n, for a name that is still being typed.
function apart(t, n) {
  const a = t.length, b = n.length, d = Array.from({ length: a + 1 }, (_, i) => [i]); for (let j = 1; j <= b; j++) d[0][j] = j;
  for (let i = 1; i <= a; i++) for (let j = 1; j <= b; j++) { const c = t[i - 1] === n[j - 1] ? 0 : 1; d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c); if (i > 1 && j > 1 && t[i - 1] === n[j - 2] && t[i - 2] === n[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); }
  return { full: d[a][b], start: Math.min(...d[a]) };
}
const may = len => len < 3 ? 0 : len < 6 ? 1 : len < 9 ? 2 : 3;
// How well one typed word fits one word of a name: [points, how].
function fit(t, n) {
  if (t === n) return [100, 'exact']; if (n.startsWith(t)) return [t.length === 1 ? 84 : 92, 'exact']; if (t.length < 2) return [0, ''];
  let best = [0, '']; const more = (p, how) => { if (p > best[0]) best = [p, how]; };
  if (together(SHORT, t, n)) more(80, 'short'); if (together(HEARD, t, n)) more(78, 'sound'); else if (t.length > 2 && heard(t, n)) more(70, 'sound');
  const { full, start } = apart(t, n), first = t[0] === n[0] ? 0 : 8; if (full <= may(t.length)) more(84 - 9 * full - first, 'near'); else if (t.length > 3 && start <= may(t.length) - (t.length < 6 ? 0 : 1)) more(74 - 9 * start - first, 'near');
  if (t.length > 2) { const a = sound(t), b = sound(n), far = Math.min(16, 3 * full); if (a.length > 1 && a === b) more(80 - far, 'sound'); else if (a.length > 1 && t.length > 3 && b.startsWith(a)) more(66 - Math.min(12, 3 * start), 'sound'); else if (a.length > 2 && b.length > 2 && apart(a, b).full === 1 && full <= may(t.length) + 1) more(60 - 3 * full, 'sound'); else if (a.length === 1 && a === b && a !== 'A' && full <= 2) more(62 - 3 * full, 'sound'); }
  return best;
}
// A person as words to compare with. Two words of a name also count written as one: "Mary Ann" and "Maryann".
function ready(p) { const name = words(p.name), [box] = String(p.email || '').split('@'), local = words(box); return { name, joined: name.slice(1).map((w, i) => name[i] + w), local, box: plain(box), email: plain(p.email), whole: name.join(' ') }; }
const RANK = { exact: 0, short: 1, near: 2, sound: 3 };
function score(typed, r) {
  const t = plain(typed).trim(); if (!t) return null;
  if (t.includes('@')) { if (r.email.startsWith(t)) return { points: 98, how: 'exact' }; const [a, b = ''] = t.split('@'), [, host] = r.email.split('@'); const d = apart(a, r.box).full; return host.startsWith(b) && a.length > 3 && d <= may(a.length) ? { points: 74 - 9 * d, how: 'near' } : null; }
  const line = list => {
    const left = [...r.name, ...r.joined, ...r.local]; let sum = 0, how = 'exact';
    for (const [i, w] of list.entries()) { let top = [0, ''], at = -1; left.forEach((n, k) => { let f = fit(w, n); if (f[0] < 72 && w.length > 2 && k >= r.name.length + r.joined.length && n.includes(w)) f = [72, 'exact']; if (f[0] > top[0]) { top = f; at = k; } }); if (top[0] < 40) return null; left.splice(at, 1, ''); sum += top[0] + (i === 0 && at === 0 ? 3 : 0); if (RANK[top[1]] > RANK[how]) how = top[1]; }
    return { points: sum / list.length, how };
  };
  const list = words(t); if (!list.length) return null; const ways = [line(list), list.length > 1 && line([list.join('')])].filter(Boolean).sort((a, b) => b.points - a.points); return ways[0] || null;
}
// Two different addresses whose names can be taken for each other, also the same name twice.
function twins(a, b) { const x = words(a.name).join(' '), y = words(b.name).join(' '); if (!x || !y || a.email === b.email) return false; if (x === y) return true; const p = x.split(' '), q = y.split(' '); if (apart(x, y).full <= 1) return true; return p.length === q.length && p.every((w, i) => w === q[i] || (w.length > 2 && q[i].length > 2 && sound(w) === sound(q[i]) && apart(w, q[i]).full <= 3)); }
module.exports = { plain, words, sound, apart, fit, ready, score, twins, may };
