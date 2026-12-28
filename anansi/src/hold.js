var CHORDS = {
  "ctrl+alt": [[17], [18]],
  "ctrl+shift": [[17], [16]],
  "ctrl+win": [[17], [91, 92]],
  "right ctrl": [[163]],
  "caps lock": [[20]],
  f8: [[119]],
  f9: [[120]],
  off: null
};
var MODIFIERS = /* @__PURE__ */ new Set([16, 17, 18, 20, 91, 92, 160, 161, 162, 163, 164, 165]);
var HOLD_MS = 220;
var TWICE_MS = 450;
var Hold2 = class {
  // down(vk), sentAgo() milliseconds since Athena itself pressed something, chord() the name of the keys.
  // on: start(), end(), cancel(), twice()
  constructor({ down, sentAgo = () => Infinity, chord, on }) {
    Object.assign(this, { down, sentAgo, chord, on });
    this.state = "up";
    this.lastTap = 0;
  }
  others(keys) {
    const mine = new Set(keys.flat());
    const family = (vk) => ({ 160: 16, 161: 16, 162: 17, 163: 17, 164: 18, 165: 18, 92: 91 })[vk] || vk;
    const kinds = new Set([...mine].map(family));
    for (let vk = 1; vk <= 222; vk++) {
      if (vk === 3 || vk === 7 || mine.has(vk) || MODIFIERS.has(vk) && kinds.has(family(vk))) continue;
      if (this.down(vk)) return true;
    }
    return false;
  }
  tick(now = Date.now()) {
    const keys = CHORDS[this.chord()];
    if (!keys) {
      if (this.state === "on") this.on.cancel();
      this.state = "up";
      return;
    }
    const all = keys.every((k) => k.some((vk) => this.down(vk)));
    const any = keys.some((k) => k.some((vk) => this.down(vk)));
    if (this.state === "up") {
      if (!all || this.sentAgo() < 150) return;
      this.state = this.others(keys) ? "spoiled" : "maybe";
      this.since = now;
    } else if (this.state === "maybe") {
      if (this.others(keys)) this.state = "spoiled";
      else if (!all) {
        this.state = any ? "spoiled" : "up";
        if (now - this.lastTap < TWICE_MS) {
          this.lastTap = 0;
          this.on.twice?.();
        } else this.lastTap = now;
      } else if (now - this.since >= HOLD_MS) {
        this.state = "on";
        this.on.start();
      }
    } else if (this.state === "on") {
      if (now - this.since < 700 && this.others(keys)) {
        this.state = "spoiled";
        this.on.cancel();
      } else if (!all) {
        this.state = any ? "spoiled" : "up";
        this.on.end();
      }
    } else if (!any) this.state = "up";
  }
};
function lastLoop2(path2) {
  const b = path2[path2.length - 1];
  for (let from = 0; from <= path2.length - 9; from++) {
    const a = path2[from];
    if (Math.hypot(a.x - b.x, a.y - b.y) > 90) continue;
    const points = path2.slice(from);
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    const w = Math.max(...xs) - Math.min(...xs), h2 = Math.max(...ys) - Math.min(...ys);
    if (w < 60 || h2 < 30 || Math.hypot(a.x - b.x, a.y - b.y) > 0.3 * Math.hypot(w, h2)) continue;
    let inside = 0, long = 0;
    points.forEach((p, i2) => {
      const q = points[(i2 + 1) % points.length];
      inside += p.x * q.y - q.x * p.y;
      long += Math.hypot(p.x - q.x, p.y - q.y);
    });
    if (Math.abs(inside) / 2 > 0.5 * w * h2 && long < 1.6 * 2 * (w + h2)) return points;
  }
  return null;
}
module.exports = { Hold: Hold2, CHORDS, lastLoop: lastLoop2, HOLD_MS };
