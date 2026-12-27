// Turns the simple Markdown of an answer into page elements. Everything goes in as text, never as HTML, so an answer cannot run anything here.
const INLINE = /(`[^`\n]+`)|(\*\*|__)(?=\S)(.+?)\2|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])|(?<![\w*])[*_](?=\S)([^*_\n]+?)[*_](?![\w*])/;
function inline(to, text) {
  let rest = text;
  for (let m; (m = INLINE.exec(rest)); rest = rest.slice(m.index + m[0].length)) {
    to.append(rest.slice(0, m.index));
    const [all, code, , bold, label, url, bare, slant] = m;
    let el;
    if (code) { el = document.createElement('code'); el.textContent = code.slice(1, -1); }
    else if (bold) { el = document.createElement('strong'); inline(el, bold); }
    else if (url || bare) { el = document.createElement('a'); el.href = '#'; el.title = url || bare; el.textContent = label || bare.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60); const go = url || bare; el.onclick = (e) => { e.preventDefault(); window.anansi.call('open-link', go); }; }
    else if (slant) { el = document.createElement('em'); el.textContent = slant; } else el = all;
    to.append(el);
  }
  to.append(rest);
}
function markdown(text) {
  const out = document.createDocumentFragment();
  const lines = String(text).replace(/\r/g, '').split('\n');
  const make = (tag, words, to = out) => { const el = document.createElement(tag); if (words !== undefined) inline(el, words); to.append(el); return el; };
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  let lists = [], para = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    let m;
    if (/^\s*```/.test(l)) {
      const code = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i]);
      const pre = document.createElement('pre'); pre.textContent = code.join('\n'); out.append(pre); lists = []; para = null;
    } else if (!l.trim()) { para = null; if (!/^\s*([-*•]|\d+[.)])\s/.test(lines[i + 1] || '')) lists = []; }
    else if ((m = /^#{1,6}\s+(.*?)#*$/.exec(l))) { make('h3', m[1]); lists = []; para = null; }
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { make('hr'); lists = []; para = null; }
    else if (l.includes('|') && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] || '')) {
      const table = make('table');
      const row = (tag, line) => { const tr = make('tr', undefined, table); cells(line).forEach((c) => make(tag, c, tr)); };
      row('th', l);
      for (i += 2; i < lines.length && lines[i].includes('|'); i++) row('td', lines[i]);
      i--; lists = []; para = null;
    } else if ((m = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/.exec(l))) {
      const deep = m[1].length, tag = /\d/.test(m[2]) ? 'ol' : 'ul';
      while (lists.length && lists.at(-1).deep > deep) lists.pop();
      if (!lists.length || lists.at(-1).deep < deep - 1 || lists.at(-1).tag !== tag) {
        const to = lists.length && lists.at(-1).deep < deep - 1 ? lists.at(-1).el.lastElementChild || out : out;
        const el = make(tag, undefined, to);
        if (tag === 'ol') el.start = parseInt(m[2], 10);
        if (to === out) lists = [];
        lists.push({ deep, tag, el });
      }
      make('li', m[3], lists.at(-1).el); para = null;
    } else if (/^\s*>/.test(l)) { make('blockquote', l.replace(/^\s*>\s?/, '')); lists = []; para = null; }
    else if (para) { para.append(document.createElement('br')); inline(para, l); }
    else if (lists.length && /^\s{2,}/.test(l)) { const li = lists.at(-1).el.lastElementChild; li.append(' '); inline(li, l.trim()); }
    else { para = make('p', l); lists = []; }
  }
  return out;
}
window.markdown = markdown;
