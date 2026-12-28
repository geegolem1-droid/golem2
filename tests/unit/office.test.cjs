'use strict';
// Word, Excel and PowerPoint files and tables, shown as a plain page. The three sample files are made up.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { zipSync, unzipSync, strToU8, strFromU8 } = require('fflate'), { parseHTML } = require('linkedom'), O = require('../../src/main/viewer/office.cjs');
const file = n => fs.readFileSync(path.join(__dirname, '../files', n)), page = r => { assert.ok(!r.bad, r.bad); return parseHTML(`<html><body>${r.html}</body></html>`).document; }, words = n => n.textContent.replace(/\s+/g, ' ').trim();
// The sample with one part changed, as somebody with bad intentions would do it.
const changed = (n, part, fn) => { const z = unzipSync(file(n)); z[part] = strToU8(fn(strFromU8(z[part]))); return Buffer.from(zipSync(z)); };

test('Word: headings, bold and color, lists, a table and a picture', () => {
  const r = O.read('word', file('plan.docx')), d = page(r), h = [...d.querySelectorAll('h1')].map(words); assert.deepEqual(h, ['Tournament plan', 'Travel']); const bold = [...d.querySelectorAll('span')].find(x => words(x) === '6:15 AM'); assert.match(bold.getAttribute('style'), /font-weight:700.*#B02A1E/i);
  assert.deepEqual([...d.querySelectorAll('.li')].map(words), ['•Helmet', '•Two sticks', '•Mouthguard', '1.Check in', '2.Warm up', '3.Play']); assert.deepEqual([...d.querySelectorAll('tr')].map(x => [...x.querySelectorAll('td')].map(words).join('|')), ['Game|Time|Field', 'Eagles|9:00|2', 'Hawks|11:30|4']); assert.equal(r.pictures.length, 1); assert.equal(r.pictures[0].type, 'image/png'); assert.equal(d.querySelectorAll('img').length, 1); assert.ok([...d.querySelectorAll('p')].some(p => /text-align:center/.test(p.getAttribute('style')) && words(p) === 'Centered line'));
});
test('Excel: sheets, money, shares, dates, sums and joined cells as Excel shows them', () => {
  const d = page(O.read('excel', file('budget.xlsx'))); assert.deepEqual([...d.querySelectorAll('.tabs > label')].map(words), ['Budget', 'Players']); const rows = [...d.querySelector('section').querySelectorAll('tbody tr')].map(x => [...x.querySelectorAll('td')].map(words)); assert.deepEqual(rows[1], ['Bus', '$420.50', '20.4%', 'Jan 3, 2027']); assert.deepEqual(rows[4].slice(0, 2), ['Total', '2065.75']); assert.equal([...d.querySelectorAll('td')].find(x => words(x) === 'Send to Dana by Friday').getAttribute('colspan'), '4');
  for (const [v, f, want] of [['0.5', '0%', '50%'], ['-3', '#,##0;(#,##0)', '(3)'], ['1234.5', '#,##0.00', '1,234.50'], ['46388', 'm/d/yyyy', '1/1/2027'], ['0.75', 'h:mm AM/PM', '6:00 PM'], ['0.1', '', '0.1'], ['0.30000000000000004', 'General', '0.3']]) assert.equal(O.shown(v, f), want, `${v} as ${f}`);
});
test('PowerPoint: every slide with its title, points, shapes, picture and table', () => {
  const r = O.read('slides', file('season.pptx')), d = page(r), s = [...d.querySelectorAll('.slide')]; assert.equal(s.length, 3); assert.match(words(s[0]), /Spring season.*Team meeting, January 9/); assert.match(words(s[1]), /What we need.*New goals.*Two for the north field.*Balls/); assert.match(words(s[2]), /Field map/); assert.equal(s[2].querySelectorAll('img').length, 1); assert.equal(s[2].querySelectorAll('td').length, 4); assert.equal(r.pictures.length, 1);
});
test('a table with quotes, commas and lines inside the cells', () => {
  const d = page(O.read('csv', Buffer.from('\ufeffName,Note\r\n"Reyes, Dana","Says ""hi""\nand bye"\r\n<b>x</b>,=1+1\r\n'))), rows = [...d.querySelectorAll('tbody tr')].map(x => [...x.querySelectorAll('td')].map(c => c.textContent)); assert.deepEqual(rows[1], ['Reyes, Dana', 'Says "hi"\nand bye']); assert.deepEqual(rows[2], ['<b>x</b>', '=1+1']); assert.equal(d.querySelector('td b'), null); assert.deepEqual([...page(O.read('csv', Buffer.from('a;b\n1;2'))).querySelectorAll('tbody tr')].map(x => x.querySelectorAll('td').length), [2, 2]);
});
test('nothing in a file can become code, a style of its own or a request', () => {
  const evil = '&lt;img src=x onerror=alert(1)&gt;&lt;script&gt;alert(1)&lt;/script&gt;', r = O.read('word', changed('plan.docx', 'word/document.xml', x => x.replace('Centered line', evil).replace('<w:color w:val="B02A1E"/>', '<w:color w:val="red;background:url(https://bad.example/a)"/><w:rFonts w:ascii="x&quot; onclick=&quot;alert(1);background:url(https://bad.example/b)"/>'))), d = page(r);
  assert.equal(d.querySelectorAll('script,iframe,object,embed,form,link,style').length, 0); assert.equal(d.querySelectorAll('img').length, 1, 'only the picture in the file'); assert.ok(d.body.textContent.includes('<script>alert(1)</script>'), 'shown as the text that it is'); for (const n of d.querySelectorAll('*')) for (const a of n.attributes) { assert.ok(!/^on/i.test(a.name), a.name); assert.ok(!/url\(|javascript:|expression/i.test(a.value), a.value); }
  const l = O.read('word', changed('plan.docx', 'word/_rels/document.xml.rels', x => x.replace('</Relationships>', '<Relationship Id="rEvil" Type="x/hyperlink" Target="javascript:alert(1)" TargetMode="External"/><Relationship Id="rPic" Type="x/image" Target="https://bad.example/p.png" TargetMode="External"/></Relationships>'))); assert.ok(!/bad\.example|javascript:/.test(l.html));
});
test('a damaged file, a locked file, another file with that name, and one that unpacks to gigabytes', async () => {
  for (const [k, data] of [['word', Buffer.from('not a zip')], ['excel', file('plan.docx')], ['slides', Buffer.alloc(0)], ['word', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3])]]) { const r = await O.open(k, data); assert.match(r.bad, /cannot read this file/, k); }
  const big = Buffer.from(zipSync({ '[Content_Types].xml': strToU8('<Types/>'), 'word/document.xml': new Uint8Array(70e6) }, { level: 9 })); assert.ok(big.length < 200e3); assert.match((await O.open('word', big)).bad, /too big/); assert.match((await O.open('slides', file('season.pptx'), 1)).bad, /too big/, 'and never longer than its time');
  const ok = await O.open('word', file('plan.docx')); assert.ok(Buffer.isBuffer(ok.pictures[0].data)); assert.match(ok.html, /Tournament plan/);
});
