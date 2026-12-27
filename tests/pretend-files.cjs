'use strict';
// Small files for tests of the viewer, made here so that nobody's real file is ever part of Golem.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
// A picture of one color.
function png(w = 40, h = 30, [r, g, b] = [200, 160, 60]) {
  const part = (t, d) => { const x = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(crc(x)); return Buffer.concat([n, x, c]); }, head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.concat(Array(w).fill(Buffer.from([r, g, b])))]); return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), part('IEND', Buffer.alloc(0))]);
}
// A PDF with one line of text on each page, and a link on the first when there is one.
function pdf(pages = ['Hello'], link = '') {
  const objs = [], add = t => objs.push(t), n = pages.length; add('<< /Type /Catalog /Pages 2 0 R >>'); add(`<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`); add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  pages.forEach((t, i) => { const s = `BT /F1 28 Tf 60 700 Td (${t.replace(/[()\\]/g, '\\$&')}) Tj ET`; add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R${link && !i ? ` /Annots [<< /Type /Annot /Subtype /Link /Rect [60 690 400 730] /Border [0 0 0] /A << /S /URI /URI (${link}) >> >>]` : ''} >>`); add(`<< /Length ${s.length} >>\nstream\n${s}\nendstream`); });
  let out = '%PDF-1.4\n'; const at = objs.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; }), x = out.length; return Buffer.from(`${out}xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`, 'latin1');
}
const clip = () => fs.readFileSync(path.join(__dirname, 'files', 'clip.mp4')); // six seconds of a test picture and a tone, made with ffmpeg
module.exports = { png, pdf, clip };
