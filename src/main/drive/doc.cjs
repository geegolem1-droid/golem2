'use strict';
// What is inside a Google Doc: its words with their look, as plain data for the window, and the owner's changes to them.
// Google counts every place in a Doc. So does Golem: the letters of a part and Google's places run along together, and something that is no
// letter (a picture, a chip, a footnote mark) stands there as "￼" (U+FFFC), once for each place it takes.
const { clip, sha256 } = require('../core/util.cjs');
const THING = '￼', HEADS = { TITLE: 'title', SUBTITLE: 'subtitle', HEADING_1: 'h1', HEADING_2: 'h2', HEADING_3: 'h3', HEADING_4: 'h4', HEADING_5: 'h5', HEADING_6: 'h6', NORMAL_TEXT: 'p' }, STYLES = Object.fromEntries(Object.entries(HEADS).map(([k, v]) => [v, k])), ALIGN = { START: '', CENTER: 'center', END: 'right', JUSTIFIED: 'justify' };
const LISTS = { bullet: 'BULLET_DISC_CIRCLE_SQUARE', number: 'NUMBERED_DECIMAL_ALPHA_ROMAN', check: 'BULLET_CHECKBOX' };
const hex = c => { const r = c?.color?.rgbColor; return r ? '#' + ['red', 'green', 'blue'].map(k => Math.round((r[k] || 0) * 255).toString(16).padStart(2, '0')).join('') : ''; };
const roman = n => { let s = ''; for (const [v, t] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (n >= v) { s += t; n -= v; } return s; }, letter = n => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(97 + (n - 1) % 26) + s; return s; };
const mark = (type, n) => ({ UPPER_ALPHA: () => letter(n).toUpperCase(), ALPHA: () => letter(n), UPPER_ROMAN: () => roman(n).toUpperCase(), ROMAN: () => roman(n), ZERO_DECIMAL: () => String(n).padStart(2, '0') }[type] || (() => String(n)))();
const webLink = u => /^(https?:\/\/|mailto:)/i.test(u || '') ? u.slice(0, 2000) : '';

class DocReader {
  constructor(tab, picture) { Object.assign(this, { lists: tab.lists || {}, things: tab.inlineObjects || {}, floats: tab.positionedObjects || {}, picture }); this.counts = new Map(); this.part = 0; this.suggested = false; }
  look(s = {}) { const url = webLink(s.link?.url), out = {}; if (s.bold) out.b = 1; if (s.italic) out.i = 1; if (s.underline && !s.link) out.u = 1; if (s.strikethrough) out.s = 1; if (url) out.link = url; const c = hex(s.foregroundColor), g = hex(s.backgroundColor); if (c && c !== '#000000' && !s.link) out.color = c; if (g && g !== '#ffffff') out.mark = g; if (s.baselineOffset === 'SUPERSCRIPT') out.up = 1; if (s.baselineOffset === 'SUBSCRIPT') out.down = 1; if (/courier|mono|consolas/i.test(s.weightedFontFamily?.fontFamily || '')) out.code = 1; if (s.fontSize?.magnitude) out.size = s.fontSize.magnitude; return out; }
  // The number or dot in front of a line of a list.
  bullet(b) {
    if (!b) return null; const level = b.nestingLevel || 0, l = this.lists[b.listId]?.listProperties?.nestingLevels?.[level] || {}, seen = this.counts.get(b.listId) || []; seen.length = Math.min(seen.length, level + 1); seen[level] = (seen[level] || (l.startNumber || 1) - 1) + 1; this.counts.set(b.listId, seen);
    const sort = !l.glyphType || l.glyphType === 'NONE' || l.glyphType === 'GLYPH_TYPE_UNSPECIFIED' ? l.glyphSymbol ? 'bullet' : 'check' : 'number'; return { level, sort, text: sort === 'number' ? mark(l.glyphType, seen[level]) + '.' : sort === 'check' ? '☐' : { '●': '•', '○': '◦', '■': '▪' }[l.glyphSymbol] || l.glyphSymbol };
  }
  para(p) {
    let text = ''; const runs = [], add = (t, more) => { text += t; runs.push({ t, ...more }); }, st = p.paragraphStyle || {};
    for (const e of p.elements || []) {
      if ([e.textRun, e.inlineObjectElement, e.person, e.richLink].some(x => x?.suggestedInsertionIds?.length || x?.suggestedDeletionIds?.length || Object.keys(x?.suggestedTextStyleChanges || {}).length)) this.suggested = true;
      const n = Math.max(1, (e.endIndex || 0) - (e.startIndex || 0)), thing = more => add(THING.repeat(n), more);
      if (e.textRun) { const t = e.textRun.content.replace(/\n$/, ''); if (t) add(t, this.look(e.textRun.textStyle)); }
      else if (e.inlineObjectElement) { const o = this.things[e.inlineObjectElement.inlineObjectId]?.inlineObjectProperties?.embeddedObject || {}, s = o.size || {}; thing({ is: 'picture', src: o.imageProperties?.contentUri ? this.picture(o.imageProperties.contentUri, e.inlineObjectElement.inlineObjectId) : '', alt: clip(o.description || o.title || '', 300), wide: Math.round((s.width?.magnitude || 0) * 4 / 3), high: Math.round((s.height?.magnitude || 0) * 4 / 3) }); }
      else if (e.person) thing({ is: 'chip', say: e.person.personProperties?.name || e.person.personProperties?.email || 'Someone' }); else if (e.richLink) thing({ is: 'chip', say: clip(e.richLink.richLinkProperties?.title || 'Link', 120), link: webLink(e.richLink.richLinkProperties?.uri) }); else if (e.dateElement) thing({ is: 'chip', say: e.dateElement.dateElementProperties?.displayText || 'Date' });
      else if (e.footnoteReference) thing({ is: 'note', say: e.footnoteReference.footnoteNumber || '*' }); else if (e.horizontalRule) thing({ is: 'rule' }); else if (e.pageBreak) thing({ is: 'break' }); else if (e.equation) thing({ is: 'chip', say: 'Equation' }); else if (e.autoText || e.columnBreak) thing({ is: 'chip', say: '…' }); else if (e.endIndex) thing({ is: 'chip', say: 'Google Docs' });
    }
    const list = this.bullet(p.bullet), head = HEADS[st.namedStyleType] || 'p', align = ALIGN[st.alignment] || ''; return { text, line: { head, ...(align ? { align } : {}), ...(list ? { list } : {}), ...(!list && st.indentStart?.magnitude > 0 ? { indent: Math.min(6, Math.round(st.indentStart.magnitude / 36)) } : {}), runs, ...(p.positionedObjectIds?.length ? { floats: p.positionedObjectIds.map(x => [this.floats[x]?.positionedObjectProperties?.embeddedObject?.imageProperties?.contentUri, x]).filter(x => x[0]).map(x => this.picture(...x)) } : {}) } };
  }
  // Lines in a row are one part that can be typed in. A table has parts of its own in its cells. The very last line break of a part is Google's.
  body(content = []) {
    const out = []; let part = null;
    for (const c of content) {
      if (c.paragraph) { const { text, line } = this.para(c.paragraph); if (!part) { part = { is: 'text', part: this.part++, start: c.startIndex || 0, text, lines: [line] }; out.push(part); } else { part.text += '\n' + text; part.lines.push(line); } continue; }
      if (c.sectionBreak) { if (part) part = null; continue; } part = null;
      if (c.table) out.push({ is: 'table', rows: (c.table.tableRows || []).map(r => (r.tableCells || []).map(x => ({ wide: x.tableCellStyle?.columnSpan || 1, high: x.tableCellStyle?.rowSpan || 1, tint: hex(x.tableCellStyle?.backgroundColor), body: this.body(x.content) }))) });
      else if (c.tableOfContents) { const inside = this.body(c.tableOfContents.content); out.push({ is: 'contents', lines: inside.flatMap(b => b.lines || []) }); }
    } return out;
  }
}
const REVISED = /revision/i;
class Docs {
  constructor({ google, audit, desk }) { Object.assign(this, { google, audit, desk }); this.uris = new Map(); this.told = new Map(); }
  // A picture in a Doc gets a name of Golem's own, the same one every time. The window asks for it by that, and never sees Google's address.
  name(account, id, thing, uri) { const k = 'dp' + sha256([account, id, thing].join('/')).slice(0, 24); this.uris.set(k, { account, uri, data: this.uris.get(k)?.data }); if (this.uris.size > 2000) this.uris.delete(this.uris.keys().next().value); return k; }
  async picture(key) { const p = this.uris.get(key); if (!p) return null; this.desk.account(p.account); if (!p.data) p.data = await this.google.picture(p.account, p.uri, { signed: false }); return p.data; }
  async read(account, id, tab = '') {
    const a = this.desk.account(account), d = await this.google.api(a.id, 'docs', '/' + encodeURIComponent(id), { query: { includeTabsContent: true } }), tabs = [], walk = (list, level) => { for (const t of list || []) { tabs.push({ id: t.tabProperties?.tabId || '', title: t.tabProperties?.title || 'Tab', level, doc: t.documentTab || {} }); walk(t.childTabs, level + 1); } }; walk(d.tabs, 0);
    if (!tabs.length) tabs.push({ id: '', title: 'Tab 1', level: 0, doc: d }); const now = tabs.find(t => t.id === tab) || tabs[0], r = new DocReader(now.doc, (uri, thing) => this.name(account, id, thing, uri)), body = r.body(now.doc.body?.content), notes = Object.values(now.doc.footnotes || {}).map(f => new DocReader(now.doc, () => '').body(f.content).map(b => b.text).join('\n'));
    return { id, account, title: d.title || 'Untitled', revision: d.revisionId || '', tab: now.id, tabs: tabs.map(({ id: i, title, level }) => ({ id: i, title, level })), body, notes, suggested: r.suggested, letters: body.reduce((n, b) => n + (b.text?.length || 0), 0) };
  }
  // What the window asks for, as Google's own requests. The changes come from the end of the Doc to its start, so none moves the place of another.
  requests(tab, changes) {
    const at = (from, to) => ({ startIndex: from, endIndex: to, ...(tab ? { tabId: tab } : {}) }), out = [];
    for (const c of [...changes].sort((x, y) => y.from - x.from)) {
      if (c.do === 'text') { const text = String(c.text || '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000c-\u001f\ue000-\uf8ff]/g, ''); if (text.includes(THING)) throw new Error('A picture or a chip cannot be moved here. Do that on Google\'s page.'); if (c.to > c.from) out.push({ deleteContentRange: { range: at(c.from, c.to) } }); if (text) out.push({ insertText: { location: { index: c.from, ...(tab ? { tabId: tab } : {}) }, text } }); }
      else if (c.do === 'look') { const f = { b: 'bold', i: 'italic', u: 'underline', s: 'strikethrough' }[c.look]; if (f) out.push({ updateTextStyle: { range: at(c.from, c.to), textStyle: { [f]: !!c.on }, fields: f } }); else if (c.look === 'link') out.push({ updateTextStyle: { range: at(c.from, c.to), textStyle: c.url ? { link: { url: c.url } } : {}, fields: 'link' } }); else if (c.look === 'plain') out.push({ updateTextStyle: { range: at(c.from, c.to), textStyle: {}, fields: 'bold,italic,underline,strikethrough,foregroundColor,backgroundColor,baselineOffset' } }); }
      else if (c.do === 'line') { if (c.head) out.push({ updateParagraphStyle: { range: at(c.from, c.to), paragraphStyle: { namedStyleType: STYLES[c.head] }, fields: 'namedStyleType' } }); if (c.align) out.push({ updateParagraphStyle: { range: at(c.from, c.to), paragraphStyle: { alignment: { left: 'START', center: 'CENTER', right: 'END', justify: 'JUSTIFIED' }[c.align] }, fields: 'alignment' } }); if (c.list === 'none') out.push({ deleteParagraphBullets: { range: at(c.from, c.to) } }); else if (c.list) out.push({ createParagraphBullets: { range: at(c.from, c.to), bulletPreset: LISTS[c.list] } }); }
    } return out;
  }
  // Writes, and brings back how the Doc is now. Google weaves in what somebody else wrote since the revision the owner saw.
  async write({ account, id, tab = '', revision, changes, title = '' }) {
    const a = this.desk.account(account), no = this.desk.lacks(a, null, 'write'); if (no) return no; const requests = this.requests(tab, changes); if (!requests.length) return this.read(account, id, tab);
    try { await this.google.api(a.id, 'docs', `/${encodeURIComponent(id)}:batchUpdate`, { method: 'POST', body: { requests, ...(revision ? { writeControl: { targetRevisionId: revision } } : {}) } }); }
    catch (e) { if (e.code === '400' && REVISED.test(e.says || '')) throw Object.assign(new Error('This Doc was changed somewhere else in the meantime.'), { code: 'changed' }); if (e.code === '403') return this.desk.said(e, { name: title || 'this Doc' }, a, 'write'); throw e; }
    this.log('Google Doc changed', account, id, title || 'A Google Doc', a.email); return this.read(account, id, tab);
  }
  // One line in the history for a sitting, not one for every word.
  log(action, account, id, name, email) { const k = account + id, last = this.told.get(k) || 0; if (Date.now() - last < 10 * 60e3) return; this.told.set(k, Date.now()); this.audit.add({ actor: 'owner', action, target: clip(name, 200), detail: email, level: 4, outcome: 'done' }); }
}
module.exports = { Docs, DocReader, THING, HEADS, STYLES, LISTS, hex, webLink };
