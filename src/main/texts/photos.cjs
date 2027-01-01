'use strict';
// The pictures of the texts with High John, for the conversation in Systems, Texting and calls. The ones he sent come from the helper online, which keeps
// them until this PC has them. The ones the owner sent lie at Sendblue for 30 days. Each becomes an encrypted file here. No AI gets to see them.
const { localDate } = require('../core/util.cjs');
const TRIES = 5, MOST = 25e6;
// By what is really in the file, never by its name. The window cannot draw the last one, an iPhone's own format, so it is offered to be saved.
const ascii = (b, from, to) => b.toString('latin1', from, to);
const KINDS = [['jpg', 'image/jpeg', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff], ['png', 'image/png', b => ascii(b, 1, 4) === 'PNG'], ['gif', 'image/gif', b => ascii(b, 0, 4) === 'GIF8'], ['webp', 'image/webp', b => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP'], ['heic', 'image/heic', b => ascii(b, 4, 8) === 'ftyp' && /^(?:hei|hev|mif1|msf1)/.test(ascii(b, 8, 12))]];
const waits = m => !!(m.shot || m.media) && !m.photo && !m.gone;
class Photos {
  // ask: one request to the helper. fetcher: Golem's own way to the internet, which refuses private addresses.
  constructor({ texts, files, fetcher }) { Object.assign(this, { texts, files, fetcher }); this.done = Promise.resolve(); this.busy = false; }
  // Fetches what the conversation still lacks, one after the other, and never holds up a text.
  collect(s) { if (!this.busy && this.texts.book().log.some(waits)) { this.busy = true; this.done = this.run(s).catch(() => {}).finally(() => { this.busy = false; }); } return this.done; }
  async run(s) {
    for (const m of this.texts.book().log.filter(waits).reverse()) {
      if (!this.texts.on) return; let data = null, gone = '';
      try { if (m.shot) { const d = await this.texts.pc(s, { got: Number.MAX_SAFE_INTEGER, shot: m.shot }, 60000); data = d.shot ? Buffer.from(String(d.shot), 'base64') : null; if (!data) gone = 'It is not online any more.'; } else ({ data, gone } = await this.load(m.media)); } catch { /* tried again at the next look */ }
      const kind = data && KINDS.find(k => k[2](data)); if (data && !kind) gone = 'It is not a photo that Golem knows.';
      const file = kind ? this.files.add({ name: `text-${localDate(new Date(m.t))}-${Date.now().toString(36)}.${kind[0]}`, type: kind[1], data, last: true }) : null; let here = false;
      // The conversation may have been cleared meanwhile, and then the picture goes too.
      const log = this.texts.book().log.map(x => { if (!waits(x) || x.t !== m.t || x.shot !== m.shot || x.media !== m.media) return x; here = true; const { shot, media, tries = 0, ...rest } = x; if (file) return { ...rest, photo: { id: file.id, name: file.name, show: this.files.canShow(file.type) } }; if (gone || tries + 1 >= TRIES) return { ...rest, gone: gone || 'It could not be fetched.' }; return { ...x, tries: tries + 1 }; });
      if (here) this.texts.save({ log }); else if (file) this.files.remove(file.id);
      if (file && m.shot) { this.texts.store.flush?.(); await this.texts.pc(s, { got: Number.MAX_SAFE_INTEGER, had: [m.shot] }).catch(() => {}); }
    }
  }
  async load(address) {
    let url = address; for (let i = 0; i < 5; i++) {
      const r = await this.fetcher(url, { headers: { Accept: 'image/*' }, redirect: 'manual', signal: AbortSignal.timeout(60000) }), stop = () => r.body?.cancel().catch(() => {}); if ([301, 302, 303, 307, 308].includes(r.status)) { stop(); url = new URL(r.headers.get('location') || '', url).href; if (!url.startsWith('https:')) return { gone: 'Its address is not safe.' }; continue; }
      if (!r.ok) { stop(); if ([403, 404, 410].includes(r.status)) return { gone: 'Sendblue does not have it any more.' }; throw new Error('not now'); } const parts = []; let n = 0; for await (const c of r.body || []) { n += c.length; if (n > MOST) return { gone: 'It is too large.' }; parts.push(c); } return { data: Buffer.concat(parts) };
    } throw new Error('too many turns');
  }
  // What is no longer in the conversation is no longer kept.
  drop(before, after) { const stay = new Set(after.map(m => m.photo?.id)); for (const m of before) if (m.photo && !stay.has(m.photo.id)) try { this.files.remove(m.photo.id); } catch { /* gone already */ } }
}
// For the window: the picture itself by its number, and no address.
const shown = m => { const { shot, media, tries, ...rest } = m; return waits(m) ? { ...rest, coming: true } : rest; };
module.exports = { Photos, shown };
