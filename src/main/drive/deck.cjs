'use strict';
// What is inside Google Slides: a picture of every slide, the words on it, the notes of the speaker, and the owner's changes.
const { clip } = require('../core/util.cjs'), { THING } = require('./doc.cjs');
const TEXT = 'text(textElements(startIndex,endIndex,textRun(content),autoText(content),paragraphMarker(bullet(glyph))))', PART = `objectId,title,description,shape(shapeType,placeholder(type),${TEXT}),table(tableRows(tableCells(${TEXT})))`;
const FIELDS = `presentationId,title,revisionId,pageSize,slides(objectId,pageElements(${PART},elementGroup(children(${PART}))),slideProperties(isSkipped,notesPage(notesProperties(speakerNotesObjectId),pageElements(objectId,shape(${TEXT}))))),layouts(objectId,layoutProperties(name,displayName))`;
const NAME = { TITLE: 'Title', CENTERED_TITLE: 'Title', SUBTITLE: 'Subtitle', BODY: 'Text' };
// The words of one box. The last line break is Google's own. What Google fills in by itself, such as the number of the slide, cannot be typed over.
const wordsOf = text => { let t = '', auto = false; for (const e of text?.textElements || []) { if (e.textRun) t += e.textRun.content; if (e.autoText) { auto = true; t += THING.repeat(Math.max(1, (e.endIndex || 0) - (e.startIndex || 0))); } } return { text: t.replace(/\n$/, ''), auto }; };

class Decks {
  constructor({ google, desk, log }) { Object.assign(this, { google, desk, log }); this.seen = new Map(); this.line = Promise.resolve(); }
  at(id, tail = '') { return '/' + encodeURIComponent(id) + tail; }
  async read(account, id) {
    const a = this.desk.account(account), d = await this.google.api(a.id, 'slides', this.at(id), { query: { fields: FIELDS } }), wide = d.pageSize?.width?.magnitude || 16, high = d.pageSize?.height?.magnitude || 9;
    const slides = (d.slides || []).map(s => {
      const parts = (s.pageElements || []).flatMap(e => e.elementGroup ? e.elementGroup.children || [] : [e]), boxes = parts.filter(e => e.shape && (e.shape.text || e.shape.placeholder)).map(e => { const { text, auto } = wordsOf(e.shape.text), kind = e.shape.placeholder?.type || ''; return { id: e.objectId, name: NAME[kind] || (kind ? '' : 'Text box'), text, auto }; }).filter(b => b.name || b.text), n = s.slideProperties?.notesPage, nid = n?.notesProperties?.speakerNotesObjectId || '';
      const table = parts.filter(e => e.table).map(e => (e.table.tableRows || []).map(r => (r.tableCells || []).map(c => wordsOf(c.text).text).join(' | ')).join('\n')).join('\n'); return { id: s.objectId, skipped: !!s.slideProperties?.isSkipped, boxes, more: table, notes: { id: nid, text: wordsOf((n?.pageElements || []).find(e => e.objectId === nid)?.shape?.text).text }, title: clip(boxes.find(b => b.name === 'Title' && b.text)?.text || boxes.find(b => b.text)?.text || '', 120).replace(/\s+/g, ' ') };
    });
    return { id, account, title: d.title || 'Untitled', revision: d.revisionId || '', wide, high, slides, layouts: (d.layouts || []).map(l => ({ id: l.objectId, name: l.layoutProperties?.displayName || l.layoutProperties?.name || 'Layout' })) };
  }
  // Google counts these pictures, so they come one after the other and stay until the Slides change.
  picture(account, id, slide, revision) {
    const k = [account, id, slide, revision].join(' '); if (this.seen.has(k)) return this.seen.get(k); this.desk.account(account);
    const job = this.line.then(async () => { const t = await this.google.api(account, 'slides', this.at(id, `/pages/${encodeURIComponent(slide)}/thumbnail`), { query: { 'thumbnailProperties.thumbnailSize': 'LARGE' } }); return this.google.picture(account, t.contentUrl, { signed: false }); }); this.line = job.catch(() => {}); this.seen.set(k, job); job.then(p => { if (!p) this.seen.delete(k); }, () => this.seen.delete(k)); if (this.seen.size > 150) this.seen.delete(this.seen.keys().next().value); return job;
  }
  async does(account, id, name, revision, requests) {
    const a = this.desk.account(account), no = this.desk.lacks(a, null, 'write'); if (no) return no;
    try { const r = await this.google.api(a.id, 'slides', this.at(id, ':batchUpdate'), { method: 'POST', body: { requests, ...(revision ? { writeControl: { requiredRevisionId: revision } } : {}) } }); this.log('Google Slides changed', account, id, name || 'Google Slides', a.email); return { made: r.replies?.map(x => x.createSlide?.objectId || x.duplicateObject?.objectId).find(Boolean) || '', revision: r.writeControl?.requiredRevisionId || '' }; }
    catch (e) { if (e.code === '400' && /revision/i.test(e.says || '')) throw Object.assign(new Error('These Slides were changed somewhere else in the meantime.'), { code: 'changed' }); if (e.code === '403') return this.desk.said(e, { name: name || 'these Slides' }, a, 'write'); if (e.code === '400') throw new Error('Google did not take that: ' + clip(e.says || e.message, 200)); throw e; }
  }
  // from..to of the box goes out, text goes in. Only the letters that changed, so the rest keeps its look.
  async words({ account, id, box, from, to, text, revision, name }) { const out = [], t = String(text).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000c-\u001f\ue000-\uf8ff]/g, ''); if (t.includes(THING)) throw new Error('Google fills that part in by itself.'); if (to > from) out.push({ deleteText: { objectId: box, textRange: { type: 'FIXED_RANGE', startIndex: from, endIndex: to } } }); if (t) out.push({ insertText: { objectId: box, insertionIndex: from, text: t } }); return out.length ? this.does(account, id, name, revision, out) : { revision }; }
  slide({ account, id, do: what, slide = '', at = 0, layout = '', name }) {
    return this.does(account, id, name, '', [{ add: { createSlide: { insertionIndex: at, slideLayoutReference: layout ? { layoutId: layout } : { predefinedLayout: 'BLANK' } } }, copy: { duplicateObject: { objectId: slide } }, cut: { deleteObject: { objectId: slide } }, move: { updateSlidesPosition: { slideObjectIds: [slide], insertionIndex: at } }, skip: { updateSlideProperties: { objectId: slide, slideProperties: { isSkipped: true }, fields: 'isSkipped' } }, show: { updateSlideProperties: { objectId: slide, slideProperties: { isSkipped: false }, fields: 'isSkipped' } } }[what]]);
  }
}
module.exports = { Decks, wordsOf };
