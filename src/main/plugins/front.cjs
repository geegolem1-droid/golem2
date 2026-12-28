'use strict';
// The few lines between --- at the top of a skill or command. People write them in many ways, so this reads the usual forms of YAML: text over
// several lines, quotes, lists and groups. Text it does not understand stays text; nothing in there can run.
const quote = v => { const q = /^"([\s\S]*)"$|^'([\s\S]*)'$/.exec(v); return !q ? v : q[1] !== undefined ? q[1].replace(/\\n/g, '\n').replace(/\\(["\\])/g, '$1') : q[2].replace(/''/g, '\''); };
const plain = v => /^["'].*["']$/s.test(v) ? quote(v) : v.replace(/\s+#\s.*$/, '').trim();
const items = v => (v.slice(1, -1).match(/"(?:\\.|[^"])*"|'[^']*'|[^,]+/g) || []).map(x => plain(x.trim())).filter(Boolean);
const deep = l => /^\s*/.exec(l)[0].length, pull = lines => { const full = lines.filter(l => l.trim()), n = Math.min(...full.map(deep)); return full.length ? lines.map(l => l.slice(Math.min(n, deep(l)))) : []; };
const fold = lines => { let out = ''; for (const l of lines) out += !l.trim() ? '\n' : (out && !out.endsWith('\n') ? ' ' : '') + l.trim(); return out.trim(); };
function read(lines, level = 0) {
  const out = {};
  for (let i = 0; i < lines.length; i++) {
    const k = /^("[^"]+"|'[^']+'|[A-Za-z_][\w. -]*?):(?:[ \t]+(.*)|[ \t]*)$/.exec(lines[i]); if (!k) continue; let v = (k[2] || '').trim(); const more = []; while (i + 1 < lines.length && (!lines[i + 1].trim() || /^\s/.test(lines[i + 1]) || (!v && /^- /.test(lines[i + 1])))) more.push(lines[++i]);
    const rest = pull(more), first = rest.find(l => l.trim()) || '';
    if (/^[|>][+-]?\d?[+-]?(\s+#.*)?$/.test(v)) v = v[0] === '|' ? rest.join('\n').trim() : fold(rest);
    else if (!v && /^- /.test(first)) v = rest.filter(l => /^- /.test(l)).map(l => plain(l.slice(2).trim()));
    else if (!v && /^[\w"'][^:]*:(\s|$)/.test(first) && level < 6) v = read(rest, level + 1);
    else { if (more.length && (!v || !/^\w[\w-]*:\s/.test(first))) v = [v, fold(rest)].filter(Boolean).join(' '); v = /^\[[\s\S]*\]$/.test(v) && k[1] !== 'argument-hint' ? items(v) : plain(v); }
    out[quote(k[1]).toLowerCase()] = v;
  } return out;
}
function front(text) { text = String(text).replace(/\r\n?/g, '\n'); const m = /^\uFEFF?---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(text); return m ? { meta: read(m[1].split('\n')), body: text.slice(m[0].length).trim() } : { meta: {}, body: text.replace(/^\uFEFF/, '').trim() }; }
const flag = v => /^(true|yes|on|1)$/i.test(String(v ?? '')), off = v => /^(false|no|off|0)$/i.test(String(v ?? '')), words = v => Array.isArray(v) ? v.map(String) : typeof v === 'string' ? v.split(/[\s,]+/).filter(Boolean) : [], line = v => typeof v === 'string' ? v : Array.isArray(v) ? v.join(', ') : '';
module.exports = { front, flag, off, words, line };
