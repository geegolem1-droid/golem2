'use strict';
// Puts finished video pieces into an MP4 file that every player opens: one picture track, no sound. chunks: { data, key, at }, in the order they
// have to be read, at in microseconds. avcc: how to read them, as the encoder says it.
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4)); return b; }, u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16BE(x & 65535, i * 2)); return b; };
const box = (name, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length + 8), Buffer.from(name, 'latin1'), body]); }, full = (name, version, flags, ...parts) => box(name, u32(version << 24 | flags), ...parts), MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
function mp4({ w, h, fps, chunks, avcc }) {
  if (!chunks.length || !avcc?.length) throw new Error('There are no pictures for a film.'); const N = chunks.length, RATE = 1000, one = RATE, scale = fps * RATE, long = N * one, ms = Math.round(N / fps * 1000), order = chunks.map(c => Math.round(c.at / 1e6 * fps)), moved = order.some((o, i) => o !== i);
  const shift = moved ? order.map((o, i) => (o - i) * one) : null, sizes = u32(...chunks.map(c => c.data.length)), keys = chunks.flatMap((c, i) => c.key ? [i + 1] : []);
  const avc1 = box('avc1', Buffer.alloc(6), u16(1), Buffer.alloc(16), u16(w, h), u32(0x480000, 0x480000, 0), u16(1), Buffer.alloc(32), u16(24, 0xFFFF), box('avcC', avcc), box('colr', Buffer.from('nclx'), u16(1, 1, 1), Buffer.from([0])));
  // 64 bit places, so that a long film cannot run over. The place of the pictures is known once the head is as long as it will be.
  const head = at => box('moov', full('mvhd', 0, 0, u32(0, 0, 1000, ms, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, u32(0, 0, 0, 0, 0, 0, 2)), box('trak', full('tkhd', 0, 3, u32(0, 0, 1, 0, ms, 0, 0), u16(0, 0, 0, 0), MATRIX, u32(w * 65536, h * 65536)), box('mdia', full('mdhd', 0, 0, u32(0, 0, scale, long), u16(0x55C4, 0)), full('hdlr', 0, 0, u32(0), Buffer.from('vide'), u32(0, 0, 0), Buffer.from('Golem\0')),
    box('minf', full('vmhd', 0, 1, u16(0, 0, 0, 0)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), box('stbl', full('stsd', 0, 0, u32(1), avc1), full('stts', 0, 0, u32(1, N, one)), ...(shift ? [full('ctts', 1, 0, u32(N), ...shift.map(s => u32(1, s)))] : []), full('stss', 0, 0, u32(keys.length, ...keys)), full('stsc', 0, 0, u32(1, 1, N, 1)), full('stsz', 0, 0, u32(0, N), sizes), full('co64', 0, 0, u32(1, 0, at)))))));
  const type = box('ftyp', Buffer.from('isom'), u32(512), Buffer.from('isomiso2avc1mp41')), at = type.length + head(0).length + 8, bytes = chunks.reduce((s, c) => s + c.data.length, 0); return Buffer.concat([type, head(at), u32(bytes + 8), Buffer.from('mdat'), ...chunks.map(c => c.data)]);
}
module.exports = { mp4 };
