'use strict';
// What a file from an email or from Drive is, and how Golem can show it. The name can lie, so the first bytes are asked too.
const EXT = {
  png: ['picture', 'image/png'], jpg: ['picture', 'image/jpeg'], jpeg: ['picture', 'image/jpeg'], jfif: ['picture', 'image/jpeg'], gif: ['picture', 'image/gif'], webp: ['picture', 'image/webp'], avif: ['picture', 'image/avif'], bmp: ['picture', 'image/bmp'], svg: ['picture', 'image/svg+xml'], ico: ['picture', 'image/x-icon'],
  pdf: ['pdf', 'application/pdf'], mp4: ['video', 'video/mp4'], m4v: ['video', 'video/mp4'], mov: ['video', 'video/mp4'], webm: ['video', 'video/webm'], ogv: ['video', 'video/ogg'], mkv: ['video', 'video/x-matroska'],
  mp3: ['sound', 'audio/mpeg'], m4a: ['sound', 'audio/mp4'], aac: ['sound', 'audio/aac'], wav: ['sound', 'audio/wav'], ogg: ['sound', 'audio/ogg'], oga: ['sound', 'audio/ogg'], opus: ['sound', 'audio/ogg'], flac: ['sound', 'audio/flac'],
  docx: ['office', 'word'], dotx: ['office', 'word'], xlsx: ['office', 'excel'], xltx: ['office', 'excel'], pptx: ['office', 'slides'], ppsx: ['office', 'slides'], potx: ['office', 'slides'], csv: ['office', 'csv'], tsv: ['office', 'csv'],
  ...Object.fromEntries('txt md log json xml yml yaml ini srt vtt ics vcf eml js ts css py lua c h cpp java rb go sql sh html htm tex'.split(' ').map(x => [x, ['text', 'text/plain']]))
};
// The kind of file by what its sender says, used when the name has no ending Golem knows.
const OFFICE = [[/wordprocessingml\.document/, 'word'], [/spreadsheetml\.sheet/, 'excel'], [/presentationml\.(presentation|slideshow)/, 'slides'], [/^text\/(csv|tab-separated-values)$/, 'csv']];
const TYPES = [[/^image\/(png|jpeg|gif|webp|avif|bmp|svg\+xml|x-icon)$/, 'picture'], [/^application\/pdf$/, 'pdf'], [/^video\/(mp4|quicktime|webm|ogg|x-m4v|x-matroska)$/, 'video'], [/^audio\/(mpeg|mp4|x-m4a|aac|wav|x-wav|ogg|webm|flac)$/, 'sound'], [/^text\/(plain|markdown|calendar)$|^application\/json$/, 'text']];
const extOf = name => (/\.([a-z0-9]{1,8})$/i.exec(String(name || '').trim()) || [])[1]?.toLowerCase() || '';
// These run on a PC when they are opened. Golem never opens them, and says so before saving one.
const RISKY = new Set('exe msi msix appx bat cmd com scr pif ps1 psm1 vbs vbe js jse wsf wsh hta cpl jar reg lnk url scf inf dll sys iso img vhd vhdx application gadget msc chm docm xlsm pptm dotm xlam one'.split(' '));
function kindOf(name, type = '') {
  const ext = extOf(name), mime = String(type).split(';')[0].trim().toLowerCase(), risky = RISKY.has(ext), known = EXT[ext]; if (known) return { show: known[0], type: known[1], risky };
  const doc = OFFICE.find(([rx]) => rx.test(mime)); if (doc && !risky) return { show: 'office', type: doc[1], risky }; const by = TYPES.find(([rx]) => rx.test(mime)); return by && !risky ? { show: by[1], type: mime === 'video/quicktime' || mime === 'video/x-m4v' ? 'video/mp4' : by[1] === 'text' ? 'text/plain' : mime, risky } : { show: '', type: 'application/octet-stream', risky };
}
// Looks at the start of the file. A picture that is none, or a PDF that is a program, is not shown.
function truly(kind, data) {
  const at = (n, ...b) => b.every((x, i) => data[n + i] === x), word = (n, t) => data.length >= n + t.length && data.toString('latin1', n, n + t.length) === t;
  if (at(0, 0x4d, 0x5a)) return { show: '', type: 'application/octet-stream', risky: true };
  if (kind.show === 'pdf') return data.toString('latin1', 0, 1024).includes('%PDF-') ? kind : { ...kind, show: '' };
  if (kind.show === 'office' && kind.type !== 'csv') return at(0, 0x50, 0x4b, 3, 4) ? kind : { ...kind, show: '' };
  if (kind.show === 'text' || kind.type === 'csv') return data.subarray(0, 4000).includes(0) && !at(0, 0xff, 0xfe) && !at(0, 0xfe, 0xff) ? { ...kind, show: '' } : kind;
  if (kind.show !== 'picture') return kind;
  const type = at(0, 0x89, 0x50, 0x4e, 0x47) ? 'image/png' : at(0, 0xff, 0xd8, 0xff) ? 'image/jpeg' : word(0, 'GIF8') ? 'image/gif' : word(0, 'RIFF') && word(8, 'WEBP') ? 'image/webp' : word(4, 'ftypavi') ? 'image/avif' : word(0, 'BM') ? 'image/bmp' : at(0, 0, 0, 1, 0) ? 'image/x-icon' : kind.type === 'image/svg+xml' && /<svg[\s>]/i.test(data.toString('utf8', 0, 4000)) ? 'image/svg+xml' : '';
  return type ? { ...kind, type } : { ...kind, show: '' };
}
module.exports = { kindOf, truly, extOf, RISKY };
