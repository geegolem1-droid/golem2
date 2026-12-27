'use strict';
// What is inside a Google Sheet: its pages, a window of cells at a time, and the owner's changes to them. Google does the sums.
const { clip } = require('../core/util.cjs'), { hex, webLink } = require('./doc.cjs');
const ROWS = 200, COLS = 52, CELL = 'formattedValue,userEnteredValue,hyperlink,note,effectiveFormat(backgroundColor,horizontalAlignment,wrapStrategy,textFormat(bold,italic,strikethrough,foregroundColor)),dataValidation(condition(type))';
const colName = n => { let s = ''; for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; }, a1 = (title, r1, c1, r2, c2) => `'${title.replace(/'/g, '\'\'')}'!${colName(c1)}${r1 + 1}:${colName(c2)}${r2 + 1}`;
const entered = v => { const u = v?.userEnteredValue; if (!u) return ''; if (u.formulaValue !== undefined) return u.formulaValue; if (u.stringValue !== undefined) return u.stringValue; if (u.boolValue !== undefined) return u.boolValue ? 'TRUE' : 'FALSE'; return v.formattedValue ?? String(u.numberValue ?? ''); };

class Sheets {
  constructor({ google, desk, log }) { Object.assign(this, { google, desk, log }); }
  at(id, tail = '') { return '/' + encodeURIComponent(id) + tail; }
  async read(account, id) {
    const a = this.desk.account(account), d = await this.google.api(a.id, 'sheets', this.at(id), { query: { fields: 'spreadsheetId,properties(title),sheets(properties(sheetId,title,index,hidden,sheetType,gridProperties,tabColor),merges,protectedRanges(range,warningOnly,requestingUserCanEdit))' } });
    return { id, account, title: d.properties?.title || 'Untitled', pages: (d.sheets || []).filter(s => !s.properties.hidden).map(s => { const p = s.properties, g = p.gridProperties || {}; return { id: p.sheetId, title: p.title, grid: (p.sheetType || 'GRID') === 'GRID', rows: g.rowCount || 0, cols: g.columnCount || 0, frozen: g.frozenRowCount || 0, tint: hex(p.tabColor && { color: { rgbColor: p.tabColor } }),
      merges: (s.merges || []).map(m => ({ r: m.startRowIndex || 0, c: m.startColumnIndex || 0, rows: (m.endRowIndex || 0) - (m.startRowIndex || 0), cols: (m.endColumnIndex || 0) - (m.startColumnIndex || 0) })).slice(0, 2000), shut: (s.protectedRanges || []).filter(x => !x.warningOnly && !x.requestingUserCanEdit).map(({ range: r = {} }) => ({ r1: r.startRowIndex || 0, r2: r.endRowIndex ?? Infinity, c1: r.startColumnIndex || 0, c2: r.endColumnIndex ?? Infinity })).map(x => ({ ...x, r2: Math.min(x.r2, 1e9), c2: Math.min(x.c2, 1e9) })) }; }) };
  }
  // Up to 200 lines from one place. Empty cells at the end are left out.
  async cells(account, id, { title, from = 0, rows = ROWS, cols = COLS }) {
    const a = this.desk.account(account), d = await this.google.api(a.id, 'sheets', this.at(id), { query: { ranges: a1(title, from, 0, from + rows - 1, cols - 1), fields: `sheets(data(rowData(values(${CELL})),columnMetadata(pixelSize,hiddenByUser),rowMetadata(pixelSize,hiddenByUser,hiddenByFilter)))` } }), g = d.sheets?.[0]?.data?.[0] || {};
    const cell = v => { const f = v.effectiveFormat || {}, t = f.textFormat || {}, o = { v: v.formattedValue ?? '' }, e = entered(v), bg = hex(f.backgroundColor && { color: { rgbColor: f.backgroundColor } }), ink = hex(t.foregroundColor && { color: { rgbColor: t.foregroundColor } }), num = v.userEnteredValue && (v.userEnteredValue.numberValue !== undefined || (v.userEnteredValue.formulaValue !== undefined && /^[-\d(.$€£%,\s)]+$/.test(o.v)));
      if (e !== o.v) o.e = e; if (t.bold) o.b = 1; if (t.italic) o.i = 1; if (t.strikethrough) o.s = 1; if (bg && bg !== '#ffffff' && bg !== '#000000') o.bg = bg; if (ink && ink !== '#000000') o.ink = ink; if (f.wrapStrategy === 'WRAP') o.w = 1; const al = { CENTER: 'c', RIGHT: 'r', LEFT: 'l' }[f.horizontalAlignment] || (num ? 'r' : ''); if (al && al !== 'l') o.a = al; if (v.dataValidation?.condition?.type === 'BOOLEAN') o.box = 1; const url = webLink(v.hyperlink); if (url) o.link = url; if (v.note) o.note = clip(v.note, 1000); return o; };
    return { from, rows: (g.rowData || []).map(r => (r.values || []).map(cell)), wide: (g.columnMetadata || []).map(c => c.hiddenByUser ? 0 : c.pixelSize || 100), hidden: (g.rowMetadata || []).map((r, i) => r.hiddenByUser || r.hiddenByFilter ? from + i : -1).filter(i => i >= 0) };
  }
  async does(account, id, name, run) {
    const a = this.desk.account(account), no = this.desk.lacks(a, null, 'write'); if (no) return no;
    try { const r = await run(a); this.log('Google Sheet changed', account, id, name || 'A Google Sheet', a.email); return r; } catch (e) { if (e.code === '400' && /protected/i.test(e.says || '')) throw new Error('Those cells are protected. The owner of this Sheet decides who may change them.'); if (e.code === '403') return this.desk.said(e, { name: name || 'this Sheet' }, a, 'write'); if (e.code === '400') throw new Error('Google did not take that: ' + clip(e.says || e.message, 200)); throw e; }
  }
  // Writes a block of cells the way typing does: "=" starts a sum, and dates and numbers are understood.
  set({ account, id, title, row, col, values, name }) { return this.does(account, id, name, async a => { const wide = Math.max(...values.map(r => r.length)); await this.google.api(a.id, 'sheets', this.at(id, '/values/' + encodeURIComponent(a1(title, row, col, row + values.length - 1, col + wide - 1))), { method: 'PUT', query: { valueInputOption: 'USER_ENTERED', fields: 'updatedCells' }, body: { majorDimension: 'ROWS', values } }); return { done: true }; }); }
  batch(a, id, requests) { return this.google.api(a.id, 'sheets', this.at(id, ':batchUpdate'), { method: 'POST', body: { requests } }); }
  look({ account, id, page, r1, c1, r2, c2, look, on, align, name }) {
    const range = { sheetId: page, startRowIndex: r1, endRowIndex: r2 + 1, startColumnIndex: c1, endColumnIndex: c2 + 1 }, f = { b: 'bold', i: 'italic', s: 'strikethrough' }[look], cell = f ? { userEnteredFormat: { textFormat: { [f]: !!on } } } : { userEnteredFormat: { horizontalAlignment: { left: 'LEFT', center: 'CENTER', right: 'RIGHT' }[align] } };
    return this.does(account, id, name, async a => { await this.batch(a, id, [{ repeatCell: { range, cell, fields: f ? 'userEnteredFormat.textFormat.' + f : 'userEnteredFormat.horizontalAlignment' } }]); return { done: true }; });
  }
  // Lines, columns and pages: put in, take out, name.
  shape({ account, id, page, do: what, at = 0, count = 1, title = '', name }) {
    const dim = /row/.test(what) ? 'ROWS' : 'COLUMNS', range = { sheetId: page, dimension: dim, startIndex: at, endIndex: at + count }, ask = { 'add-row': { insertDimension: { range, inheritFromBefore: at > 0 } }, 'add-col': { insertDimension: { range, inheritFromBefore: at > 0 } }, 'cut-row': { deleteDimension: { range } }, 'cut-col': { deleteDimension: { range } }, 'add-page': { addSheet: { properties: title ? { title } : {} } }, 'name-page': { updateSheetProperties: { properties: { sheetId: page, title }, fields: 'title' } }, 'cut-page': { deleteSheet: { sheetId: page } } }[what];
    return this.does(account, id, name, async a => { const r = await this.batch(a, id, [ask]); return { done: true, page: r.replies?.[0]?.addSheet?.properties?.sheetId ?? page }; });
  }
}
module.exports = { Sheets, colName, a1, ROWS, COLS };
