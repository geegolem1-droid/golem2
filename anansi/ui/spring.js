// Moves a size to a new one the way a drop of water does: quick, soft, and with a hint of overshoot.
class Spring {
  constructor(values, onStep, { stiff = 330, damp = 29 } = {}) { Object.assign(this, { now: { ...values }, to: { ...values }, onStep, stiff, damp }); this.speed = Object.fromEntries(Object.keys(values).map((k) => [k, 0])); }
  go(to) {
    Object.assign(this.to, to);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { Object.assign(this.now, this.to); this.onStep(this.now, true); return; }
    if (this.moving) return;
    this.moving = true;
    let was = performance.now();
    const step = (t) => {
      // Small steps, so a slow frame cannot throw it off.
      let left = Math.min(0.05, Math.max(0.001, (t - was) / 1000)); was = t;
      for (; left > 0; left -= 0.004) for (const k in this.now) {
        const d = Math.min(0.004, left);
        this.speed[k] += ((this.to[k] - this.now[k]) * this.stiff - this.speed[k] * this.damp) * d;
        this.now[k] += this.speed[k] * d;
      }
      const done = Object.keys(this.now).every((k) => Math.abs(this.to[k] - this.now[k]) < 0.4 && Math.abs(this.speed[k]) < 6);
      if (done) { Object.assign(this.now, this.to); for (const k in this.speed) this.speed[k] = 0; this.moving = false; }
      this.onStep(this.now, done);
      if (!done) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
window.Spring = Spring;
