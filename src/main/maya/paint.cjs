'use strict';
// Pictures without any picture program: writing and reading PNG files, and the patterns that things and grounds are covered with.
const zlib = require('node:zlib'), { noise, layers, cells } = require('./forms.cjs'), { clamp, smooth, dice, lerp } = require('../blender/sums.cjs');
const crcs = Int32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; }), crc = b => { let c = -1; for (const x of b) c = crcs[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; }, SIGN = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const part = (name, body) => { const n = Buffer.alloc(4), t = Buffer.concat([Buffer.from(name), body]), c = Buffer.alloc(4); n.writeUInt32BE(body.length); c.writeUInt32BE(crc(t)); return Buffer.concat([n, t, c]); };
// px: bytes, from the top left corner, 1, 3 or 4 for each dot.
function png(w, h, px, each = 3) { const line = w * each, raw = Buffer.alloc((line + 1) * h); for (let y = 0; y < h; y++) Buffer.from(px.buffer, px.byteOffset + y * line, line).copy(raw, y * (line + 1) + 1); const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = { 1: 0, 3: 2, 4: 6 }[each]; return Buffer.concat([SIGN, part('IHDR', head), part('IDAT', zlib.deflateSync(raw, { level: 6 })), part('IEND', Buffer.alloc(0))]); }
// Reads what Maya writes: 8 or 16 bits, grey, colour, with or without see-through, not interlaced.
function unpng(data) {
  if (!data.subarray(0, 8).equals(SIGN)) throw new Error('That is not a PNG picture.'); let at = 8, w = 0, h = 0, deep = 8, kind = 2; const parts = [];
  while (at < data.length) { const n = data.readUInt32BE(at), name = data.toString('latin1', at + 4, at + 8), body = data.subarray(at + 8, at + 8 + n); if (name === 'IHDR') { w = body.readUInt32BE(0); h = body.readUInt32BE(4); deep = body[8]; kind = body[9]; if (body[12] || ![8, 16].includes(deep) || ![0, 2, 4, 6].includes(kind)) throw new Error('Golem cannot read this kind of PNG picture.'); } else if (name === 'IDAT') parts.push(body); at += n + 12; }
  const each = { 0: 1, 2: 3, 4: 2, 6: 4 }[kind], step = each * deep / 8, line = w * step, raw = zlib.inflateSync(Buffer.concat(parts)), out = Buffer.alloc(line * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (line + 1)], from = y * (line + 1) + 1, to = y * line; for (let i = 0; i < line; i++) { const a = i >= step ? out[to + i - step] : 0, b = y ? out[to + i - line] : 0, c = y && i >= step ? out[to + i - line - step] : 0; let p = 0; if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } out[to + i] = raw[from + i] + p; } }
  const px = deep === 8 ? out : Buffer.from(Uint8Array.from({ length: w * h * each }, (_, i) => out[i * 2])); return { w, h, each, px };
}
// How bright a picture is, and how much of it is almost white or almost black.
function measure({ w, h, each, px }) { let sum = 0, white = 0, black = 0; const n = w * h, c = each > 2 ? 3 : 1; for (let i = 0; i < n; i++) { let g = 0; for (let k = 0; k < c; k++) g += px[i * each + k]; g /= c * 255; sum += g; if (g > 0.985) white++; if (g < 0.012) black++; } const r = v => Math.round(v / n * 1000) / 1000; return { light: r(sum), white: r(white), black: r(black) }; }

const linear = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4, shown = c => c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055, rgb = hex => [1, 3, 5].map(i => linear(parseInt(hex.slice(i, i + 2), 16) / 255)), mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), byte = v => Math.round(clamp(shown(v)) * 255);

// ---- patterns ---- one tile that goes on without an edge. u and v run from 0 to per; [how much of the second colour, how high, how bright].
const ramp = (v, a, b) => smooth((v - a) / (b - a)), up = v => v * 0.5 + 0.5;
const bricks = (u, v, wide, tall, gap, shift) => { const row = Math.floor(v / tall), x = u / wide + (row % 2) * shift, col = Math.floor(x), a = (x - col) * wide, b = v - row * tall; return { gap: Math.min(a, wide - a, b, tall - b) < gap, id: row * 13 + col * 7 }; };
const PATTERNS = {
  noise: (u, v, n) => { const f = up(layers(u, v, 3, 4, 0.55, n) * 1.5); return [ramp(f, 0.3, 0.75), f]; }, camo: (u, v, n) => { const f = up(layers(u, v, 5, 3, 0.5, n) * 1.5); return [ramp(f, 0.47, 0.53), f]; }, marble: (u, v, n) => { const a = u / 2 + noise(u / 2, v / 2, 9, n / 2) * 0.7, b = v / 2 + noise(u / 2, v / 2, 19, n / 2) * 0.7, f = up(layers(a, b, 1, 5, 0.55, n / 2) * 1.5); return [(1 - ramp(Math.abs(f - 0.5), 0, 0.06)) * 0.8, 0.5]; },
  stone: (u, v, n) => { const f = up(layers(u, v, 7, 6, 0.62, n) * 1.5); return [ramp(f, 0.25, 0.8), f]; }, wood: (u, v, n) => { const f = up(layers(u * 4, v * 0.5 + noise(u, v, 4, n) * 0.6, 2, 5, 0.6, n * 4) * 1.6); return [ramp(f, 0.3, 0.78), f]; },
  planks: (u, v, n) => { const row = Math.floor(v / (n / 16)), b = bricks(u + row % 3 * n * 0.21, v, n / 2, n / 16, n * 0.0014, 0.37), grain = up(layers(u * 1, v * 12, 5, 4, 0.6, n * 12) * 1.5); return [b.gap ? 1 : ((b.id * 7919) % 97) / 97 * 0.8, b.gap ? 0 : 0.6 + grain * 0.2, b.gap ? 0.4 : lerp(0.8, 1.12, grain)]; },
  stripes: (u, v, n) => [Math.floor(u / n * 4) % 2, 0.5], rings: (u, v, n) => [Math.floor(Math.hypot(u - n / 2, v - n / 2) / n * 12) % 2, 0.5], checker: (u, v, n) => [(Math.floor(u / n * 4) + Math.floor(v / n * 4)) % 2, 0.5], bricks: (u, v, n) => { const b = bricks(u, v, n / 4, n / 8, n * 0.007, 0.5); return [b.gap ? 1 : 0, b.gap ? 0 : 0.8, b.gap ? 1 : 0.88 + ((b.id * 31) % 7) / 40]; },
  dots: (u, v, n) => [1 - ramp(cells(u, v, 0, n, true), 0.28, 0.32), 0.5], cells: (u, v, n) => { const d = cells(u, v, 0, n); return [ramp(d, 0.1, 0.8), d]; }, grain: (u, v, n) => { const f = up(layers(u * 8, v * 8, 1, 2, 0.5, n * 8) * 1.5); return [0, f]; }, waves: (u, v, n) => { const f = up(layers(u + noise(u, v, 2, n) * 0.5, v, 8, 3, 0.5, n) * 1.6); return [0, f]; }, worn: (u, v, n) => { const f = up(layers(u, v, 11, 7, 0.7, n) * 1.5); return [ramp(f, 0.52, 0.62), 0.5]; }
};
// How many meters one tile covers at scale 1, and how many steps of the pattern it holds.
const TILE = { noise: [2.7, 8], camo: [2.7, 8], marble: [5, 8], stone: [3.2, 16], wood: [1.8, 4], planks: [3.8, 8], stripes: [2, 8], rings: [2, 8], checker: [2, 8], bricks: [1.4, 8], dots: [2, 8], cells: [2, 8], grain: [0.55, 4], waves: [2.7, 8], worn: [4, 16] };
// Working a pattern out takes much longer than colouring it, and one scene uses the same few again and again. So the last few stay.
const fields = new Map();
function field(pattern, size) {
  const key = pattern + size, old = fields.get(key); if (old) return old; const [, n] = TILE[pattern], fn = PATTERNS[pattern], f = new Float64Array(size * size * 3); for (let y = 0, o = 0; y < size; y++) for (let x = 0; x < size; x++, o += 3) { const [k, h, light = 1] = fn((x + 0.5) / size * n, (y + 0.5) / size * n, n); f[o] = k; f[o + 1] = h; f[o + 2] = light; }
  if (fields.size > 3) fields.delete(fields.keys().next().value); fields.set(key, f); return f;
}
function tile(pattern, base, second, { size = 512, bump = false } = {}) {
  const f = field(pattern, size), a = rgb(base), b = rgb(second), colour = Buffer.alloc(size * size * 3), high = bump ? Buffer.alloc(size * size) : null;
  for (let i = 0; i < f.length; i += 3) { const k = f[i], light = f[i + 2]; for (let j = 0; j < 3; j++) colour[i + j] = byte(lerp(a[j], b[j], k) * light); if (high) high[i / 3] = Math.round(clamp(f[i + 1]) * 255); }
  return { colour: png(size, size, colour), high: high && png(size, size, high, 1) };
}
// The sky as a picture that is laid round everything: rows from straight up to straight down, with stars where there are some.
function sky(rows, stars = 0) {
  const w = stars ? 4096 : 16, h = stars ? 2048 : 1024, px = Buffer.alloc(w * h * 3), list = rows.map(([at, c]) => [at, rgb(c)]);
  for (let y = 0; y < h; y++) { const z = Math.sin((0.5 - (y + 0.5) / h) * Math.PI); let i = 0; while (i < list.length - 1 && z > list[i + 1][0]) i++; const a = list[i], b = list[i + 1] || a, c = mix(a[1], b[1], a === b ? 0 : smooth((z - a[0]) / (b[0] - a[0]))).map(byte); for (let x = 0; x < w; x++) px.set(c, (y * w + x) * 3); }
  if (stars) { const R = dice(91); for (let i = 0; i < 7000; i++) { const v = Math.acos(2 * R() - 1) / Math.PI, x = Math.floor(R() * w), y = Math.floor(v * h), bright = clamp(R() ** 3 * 1.1 + 0.15), wide = 1 / Math.max(0.15, Math.sin(v * Math.PI)); for (let dx = 0; dx < Math.min(6, Math.round(wide)); dx++) { const at = (y * w + (x + dx) % w) * 3; for (let j = 0; j < 3; j++) px[at + j] = Math.max(px[at + j], Math.round(255 * bright * (stars > 5 ? 1 : 0.85))); } } } return png(w, h, px);
}
// From see-through to solid, along the way outwards.
const veil = hex => { const c = rgb(hex).map(byte), px = Buffer.alloc(256 * 4 * 4); for (let y = 0; y < 4; y++) for (let x = 0; x < 256; x++) px.set([...c, Math.round(255 * smooth(x / 252))], (y * 256 + x) * 4); return png(256, 4, px, 4); };
module.exports = { png, unpng, measure, tile, sky, veil, rgb, mix, PATTERNS, TILE };
