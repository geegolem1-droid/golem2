// Reads his voice while it plays, so that his mouth says the same. It listens to the very sound that goes to the loudspeaker: when that stops, the mouth
// closes. Loud and in the middle of the voice is an open mouth, much high sound a wide one, only low sound a round one, and hissing nearly closes it.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export class Lips {
  constructor(tap) { this.tap = tap; tap.fftSize = 1024; tap.smoothingTimeConstant = 0; tap.minDecibels = -100; tap.maxDecibels = 0; this.bins = new Float32Array(tap.frequencyBinCount); this.wave = new Float32Array(tap.fftSize); this.top = 0.08; this.past = []; this.quiet = 9; }
  band(a, b) { const k = this.tap.context.sampleRate / this.tap.fftSize; let s = 0; for (let i = Math.max(1, Math.round(a / k)); i <= Math.round(b / k); i++) s += 10 ** (this.bins[i] / 10); return s; }
  // One look at the sound. late: how long the sound still needs to the ear, in seconds; the mouth waits for it.
  read(t, late = 0) {
    this.tap.getFloatTimeDomainData(this.wave); let q = 0; for (const x of this.wave) q += x * x; const rms = Math.sqrt(q / this.wave.length); this.top = Math.max(0.03, this.top * 0.9985, rms); const loud = clamp(rms / this.top); let now = { open: 0, wide: 0, round: 0, loud: 0 };
    if (rms > 0.0025) { this.tap.getFloatFrequencyData(this.bins); const low = this.band(180, 480), mid = this.band(520, 1250), high = this.band(1700, 3000), hiss = this.band(3800, 9000), all = low + mid + high + hiss + 1e-12, s = hiss / all, level = clamp((loud - 0.06) / 0.62) ** 0.7; now = { open: level * clamp(0.28 + 1.5 * mid / all) * (1 - 0.8 * clamp(s * 2.2)), wide: level * clamp(5 * high / all + s) * 0.9, round: level * clamp(1.6 * low / all - 0.75 - 6 * high / all) * 1.2, loud }; }
    this.past.push([t, now]); while (this.past.length > 1 && this.past[1][0] <= t - late) this.past.shift(); return this.past[0][1];
  }
}
