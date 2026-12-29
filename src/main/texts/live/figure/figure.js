// The small figure of the agent on a call. It is drawn on this device, so it costs nothing and sends nothing. It is an extra: whatever goes wrong here,
// the call goes on without it. For another agent: a model from tools/figure, a file like john.js, and a line here.
const WHO = { john: () => import('/live/figure/john.js') };
export const seated = who => Object.hasOwn(WHO, who);
const CALM = matchMedia('(prefers-reduced-motion: reduce)'), RATE = 1000 / 31, LONG = 60, REST = 1.7;
export class Figure {
  // state: gives { talking, hears } at any moment. gone: called when the figure cannot go on.
  constructor(who, { tap, state, gone = () => {} }) { Object.assign(this, { who, tap, state, gone }); this.el = document.createElement('div'); this.el.className = 'figure'; this.el.setAttribute('role', 'img'); this.over = false; this.sharp = 1; }
  async load() {
    const [{ Stage, unpack, bare }, { Body }, { Life }, { Lips }, { default: me }] = await Promise.all([import('/live/figure/stage.js'), import('/live/figure/body.js'), import('/live/figure/life.js'), import('/live/figure/lips.js'), WHO[this.who]()]); if (this.over) return false;
    const r = await fetch(me.model); if (!r.ok) throw new Error('No model'); const model = await unpack(await r.text()); if (this.over) return false; const c = this.canvas = document.createElement('canvas'); c.width = c.height = 8; this.plain = bare(); this.rate = this.plain ? 100 : RATE; this.stage = new Stage(c, model, me.plate, this.plain); this.body = new Body(model); this.life = new Life({ body: this.body, home: me.home, acts: me.acts, still: CALM.matches }); this.me = me; this.lips = this.tap && new Lips(this.tap); this.el.setAttribute('aria-label', `${me.name} at his desk`);
    c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!this.over) this.fail(); }); this.calm = () => { this.life.still = CALM.matches; }; CALM.addEventListener?.('change', this.calm); this.slept = () => { this.nap = true; }; document.addEventListener('visibilitychange', this.slept); this.el.append(c); this.sizes = new ResizeObserver(() => this.fit()); this.sizes.observe(this.el); this.last = this.drawn = performance.now(); this.tick = this.tick.bind(this); this.frame = requestAnimationFrame(this.tick); return true;
  }
  // A new size empties the picture, so it is drawn again at once.
  fit() { const b = this.el.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2) * this.sharp, w = Math.round(b.width * k), h = Math.round(b.height * k); if (!w || !h) return; const c = this.canvas; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this.small = b.height < 230; if (this.frames) this.paint(); } }
  paint() { this.stage.draw(this.small ? { ...this.me.view, ...this.me.near } : this.me.view); }
  tick(now) {
    if (this.over) return; this.frame = requestAnimationFrame(this.tick); if (now - this.drawn < this.rate - 4) return;
    // The next picture waits for the last one, and after a slow one it waits a while longer, so that drawing him never takes the whole device.
    const { done, busy } = this.blind ? { done: 0, busy: 0 } : this.stage.took(); if (this.nap) { this.nap = false; this.rest = 0; } else if (done) this.measure(done); if (this.over) return; if (busy > 4000) { if (this.seen || this.plain) { this.fail(); return; } this.blind = true; } else if (busy > LONG || now - this.drawn < (this.rest || 0)) return;
    const dt = Math.min(0.3, (now - this.last) / 1000), parts = Math.ceil(dt / 0.06) || 1; this.last = this.drawn = now; if (this.canvas.width < 16 || document.hidden) return;
    try {
      const { talking, hears } = this.state(), ctx = this.tap?.context, late = Math.min(0.3, ctx ? (ctx.outputLatency || ctx.baseLatency || 0) : 0), v = this.lips ? this.lips.read(now / 1000, late) : {}; this.voice = { ...v, on: talking }; let pose; for (let i = 0; i < parts; i++) pose = this.life.step(dt / parts, { voice: this.voice, hears }); this.stage.bones(pose); this.paint(); this.frames = (this.frames || 0) + 1;
    } catch { this.fail(); return; }
  }
  // ms: how long one picture took. A device that cannot keep up gets a coarser picture first. When even that crawls, he goes, because the call comes first.
  measure(ms) {
    this.rest = ms > LONG ? ms * REST : 0; this.seen = (this.seen || 0) + 1; if (this.seen < 3) return; this.cost = this.cost ? this.cost * 0.75 + ms * 0.25 : ms; // the first two also set everything up
    if (this.seen > 8 && this.cost > 80 && this.sharp > 0.6) { this.sharp *= 0.7; this.seen = 2; this.cost = 0; this.fit(); } else if (this.seen > 8 && this.cost > 400) this.fail();
  }
  fail() { if (this.over) return; this.stop(); this.gone(); }
  stop() { this.over = true; cancelAnimationFrame(this.frame); this.sizes?.disconnect(); if (this.calm) { CALM.removeEventListener?.('change', this.calm); document.removeEventListener('visibilitychange', this.slept); } this.stage?.end(); this.el.remove(); }
}
