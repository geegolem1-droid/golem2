// The small figure of the agent on a call. It is drawn on this device, so it costs nothing and sends nothing. It is an extra: whatever goes wrong here,
// the call goes on without it. For another agent: a model from tools/figure, a file like john.js, and a line here.
const WHO = { john: () => import('/live/figure/john.js') };
export const seated = who => Object.hasOwn(WHO, who);
const CALM = matchMedia('(prefers-reduced-motion: reduce)'), RATE = 1000 / 31;
export class Figure {
  // state: gives { talking, hears } at any moment. gone: called when the figure cannot go on.
  constructor(who, { tap, state, gone = () => {} }) { Object.assign(this, { who, tap, state, gone }); this.el = document.createElement('div'); this.el.className = 'figure'; this.el.setAttribute('role', 'img'); this.over = false; this.sharp = 1; }
  async load() {
    const [{ Stage, unpack }, { Body }, { Life }, { Lips }, { default: me }] = await Promise.all([import('/live/figure/stage.js'), import('/live/figure/body.js'), import('/live/figure/life.js'), import('/live/figure/lips.js'), WHO[this.who]()]); if (this.over) return false;
    const r = await fetch(me.model); if (!r.ok) throw new Error('No model'); const model = await unpack(await r.text()); if (this.over) return false; const c = this.canvas = document.createElement('canvas'); c.width = c.height = 8; this.stage = new Stage(c, model, me.plate); this.body = new Body(model); this.life = new Life({ body: this.body, home: me.home, acts: me.acts, still: CALM.matches }); this.me = me; this.lips = this.tap && new Lips(this.tap); this.el.setAttribute('aria-label', `${me.name} at his desk`);
    c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!this.over) this.fail(); }); this.calm = () => { this.life.still = CALM.matches; }; CALM.addEventListener?.('change', this.calm); this.el.append(c); this.sizes = new ResizeObserver(() => this.fit()); this.sizes.observe(this.el); this.last = this.drawn = performance.now(); this.tick = this.tick.bind(this); this.frame = requestAnimationFrame(this.tick); return true;
  }
  // A new size empties the picture, so it is drawn again at once.
  fit() { const b = this.el.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2) * this.sharp, w = Math.round(b.width * k), h = Math.round(b.height * k); if (!w || !h) return; const c = this.canvas; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this.small = b.height < 230; if (this.frames) this.paint(); } }
  paint() { this.stage.draw(this.small ? { ...this.me.view, ...this.me.near } : this.me.view); }
  tick(now) {
    if (this.over) return; this.frame = requestAnimationFrame(this.tick); if (now - this.drawn < RATE - 4) return; const gap = now - this.drawn, dt = Math.min(0.1, (now - this.last) / 1000); this.last = this.drawn = now; if (this.canvas.width < 16 || document.hidden) return;
    try {
      const { talking, hears } = this.state(), ctx = this.tap?.context, late = Math.min(0.3, ctx ? (ctx.outputLatency || ctx.baseLatency || 0) : 0), v = this.lips ? this.lips.read(now / 1000, late) : {}; this.voice = { ...v, on: talking }; this.stage.bones(this.life.step(dt, { voice: this.voice, hears })); this.paint(); this.frames = (this.frames || 0) + 1;
    } catch { this.fail(); return; }
    // A device that cannot keep up gets a coarser picture first. When even that crawls, he goes, because the call comes first.
    this.gap = (this.gap ?? 40) * 0.95 + Math.min(gap, 400) * 0.05; if (this.frames > 40) { if (this.gap > 70 && this.sharp > 0.5) { this.sharp *= 0.7; this.frames = 0; this.gap = 40; this.fit(); } else if (this.gap > 180) this.fail(); }
  }
  fail() { if (this.over) return; this.stop(); this.gone(); }
  stop() { this.over = true; cancelAnimationFrame(this.frame); this.sizes?.disconnect(); if (this.calm) CALM.removeEventListener?.('change', this.calm); this.stage?.end(); this.el.remove(); }
}
