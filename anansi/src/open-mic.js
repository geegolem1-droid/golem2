var BEFORE = 8;
var AFTER = 14; // A breath in the middle of a sentence is shorter than this.
var BREATH = 6; // Long enough to start judging what was said, which is taken up again when the person goes on.
var LOWEST = 9e-3;
var OpenMic = class {
  // on: start(sound as pieces), sound(piece), pause() after a breath, end()
  constructor(on) {
    this.on = on;
    this.reset();
  }
  reset() {
    this.kept = [];
    this.speaking = false;
    this.quiet = 0;
    this.loud = 0;
    this.floor = 4e-3;
    this.speaking = false;
  }
  get limit() {
    return Math.max(LOWEST, Math.min(0.05, this.floor * 3));
  }
  // One piece is a tenth of a second.
  hear(piece, level) {
    const voice = level > this.limit;
    this.floor += (level - this.floor) * (level < this.floor ? 0.2 : this.speaking ? 2e-3 : 0.02);
    if (this.speaking) {
      this.on.sound(piece);
      this.quiet = voice ? 0 : this.quiet + 1;
      if (this.quiet === BREATH) this.on.pause?.();
      if (this.quiet >= AFTER) this.stop();
      return;
    }
    this.kept.push(piece);
    if (this.kept.length > BEFORE) this.kept.shift();
    this.loud = voice ? this.loud + (level > this.limit * 2.5 ? 2 : 1) : 0;
    if (this.loud >= 2) this.begin();
  }
  begin() {
    if (this.speaking) return;
    this.speaking = true;
    this.quiet = 0;
    this.loud = 0;
    const kept = this.kept;
    this.kept = [];
    this.on.start(kept);
  }
  stop() {
    if (!this.speaking) return;
    this.speaking = false;
    this.on.end();
  }
};
module.exports = { OpenMic };
