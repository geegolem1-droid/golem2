// Packs microphone sound into 16-bit chunks of a tenth of a second.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Int16Array(1600); this.n = 0; this.sum = 0; }
  process([input]) {
    const ch = input[0];
    if (!ch) return true;
    for (const s of ch) {
      const v = Math.max(-1, Math.min(1, s));
      this.buf[this.n++] = v < 0 ? v * 0x8000 : v * 0x7fff;
      this.sum += v * v;
      if (this.n === this.buf.length) {
        this.port.postMessage({ pcm: this.buf.slice(0), level: Math.sqrt(this.sum / this.n) });
        this.n = 0; this.sum = 0;
      }
    }
    return true;
  }
}
registerProcessor('mic', Mic);
