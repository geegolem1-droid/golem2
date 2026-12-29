// What makes a figure alive: breathing, blinking, looking, listening, talking with his hands, and his actions.
// An action is a small file in acts/. It says for each part of him where that part is at which second. Everything that it leaves out goes on by itself, and
// it starts and ends in whatever he is doing anyway, so nothing jumps. Breaking off runs an action back, or quickly to its end.
import { add, mul, sub, len, mix, mixV, clamp, Q } from '/live/figure/stage.js';
import { mixGrip, GRIPS } from '/live/figure/body.js';
const ease = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); }, near = (a, b, t) => Array.isArray(a) ? a.map((x, i) => mix(x, b[i], t)) : typeof a === 'number' ? mix(a, b, t) : Object.fromEntries(Object.keys({ ...a, ...b }).map(k => [k, near(a[k] ?? b[k], b[k] ?? a[k], t)]));
// Goes to a place softly and never past it, however often the place changes.
class Soft { constructor(v, quick = 6) { this.v = v; this.s = Array.isArray(v) ? v.map(() => 0) : 0; this.quick = quick; }
  to(x, dt, w = this.quick) { const one = (v, s, x) => { const e = Math.exp(-w * dt), d = v - x, k = (s + w * d) * dt; return [x + (d + k) * e, (s - w * k) * e]; }; if (Array.isArray(x)) x.forEach((t, i) => { [this.v[i], this.s[i]] = one(this.v[i], this.s[i], t); }); else [this.v, this.s] = one(this.v, this.s, x); return this.v; } }
export class Life {
  // home: how he sits, and where his things are. acts: his actions. rand: chance, given by the tests.
  constructor({ body, home, acts, rand = Math.random, still = false }) {
    Object.assign(this, { body, home, acts, rand, still }); this.t = 0; this.act = null; this.last = null; this.bag = []; this.wait = 2.5 + rand() * 3; this.left = 0; this.blink = 2; this.lid = 0; this.look = [0, 0]; this.lookAt = 1; this.hands = { R: new Soft([0, 0, 0, 0], 5), L: new Soft([0, 0, 0, 0], 5) }; this.beat = { R: 0, L: 0, until: 0 };
    this.soft = { lean: new Soft(0, 2.5), talk: new Soft(0, 5), hear: new Soft(0, 3), nod: new Soft([0, 0, 0], 4), gaze: new Soft([0, 0], 18), jaw: new Soft(0, 34), wide: new Soft(0, 22), round: new Soft(0, 22), loud: new Soft(0, 7), smile: new Soft(home.face.smile, 3) }; this.turned = [0, 0, 0]; this.nodAt = 3; this.nodding = -1; this.log = [];
  }
  between(a, b) { return a + (b - a) * this.rand(); }
  // Chance, but fair: every action comes once before one comes again, and never the same twice in a row.
  pick() { if (!this.bag.length) { this.bag = this.acts.map((_, i) => i); for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } if (this.acts.length > 1 && this.acts[this.bag.at(-1)] === this.last) [this.bag[0], this.bag[this.bag.length - 1]] = [this.bag.at(-1), this.bag[0]]; } return this.bag; }
  // How many actions follow each other is chance too: one to four, with short or long pauses.
  next(busy) {
    const bag = this.pick(); let at = bag.length - 1; if (busy) { while (at >= 0 && (this.acts[bag[at]].quiet || this.acts[bag[at]] === this.last)) at--; if (at < 0) { this.wait = 1.5; return; } } const act = this.acts[bag.splice(at, 1)[0]]; this.start(act);
    if (this.left > 0) this.left--; else this.left = Math.floor(this.rand() * 4); this.wait = this.left > 0 ? this.between(0.8, 3) : this.between(6, 18);
  }
  start(act) { this.act = act; this.at = 0; this.speed = 1; this.goal = 1; this.last = act; this.log.push(act.name); if (this.log.length > 60) this.log.shift(); }
  // Out of an action early, the short way.
  leave() { if (this.act) this.goal = this.at < this.act.secs * 0.42 ? -1.7 : 1.9; }
  // One moment. voice: { on, open, wide, round, loud }. hears: the owner is talking.
  step(dt, { voice = {}, hears = false } = {}) {
    dt = Math.min(dt, 0.1); this.t += dt; const S = this.soft, t = this.t, on = !!voice.on; if (this.still) return this.quiet(dt, voice);
    if (this.act) { if (on && this.act.quiet && this.goal === 1) this.leave(); this.speed += (this.goal - this.speed) * Math.min(1, dt * 7); this.at += dt * this.speed; if (this.at >= this.act.secs || this.at <= 0) this.act = null; } else if ((this.wait -= dt * (on || hears ? 0.6 : 1)) <= 0) this.next(on || hears);
    const talk = S.talk.to(on ? 1 : 0, dt), hear = S.hear.to(hears && !on ? 1 : 0, dt), loud = S.loud.to(on ? voice.loud || 0 : 0, dt), h = this.home, wob = (a, b, k) => Math.sin(t * a + k) * 0.6 + Math.sin(t * b + k * 2.7) * 0.4;
    // The eyes: on you most of the time, away for a moment now and then. The head comes along a little later.
    if ((this.lookAt -= dt) <= 0) { const away = this.rand() < (on ? 0.38 : hears ? 0.08 : 0.3); this.look = away ? [this.between(-15, 15), this.between(-9, 5)] : [this.between(-1.5, 1.5), this.between(-1, 1)]; this.lookAt = away ? this.between(0.5, 1.4) : this.between(1.2, 4); if (away && this.rand() < 0.4) this.blink = 0; }
    if ((this.blink -= dt) <= -0.24) this.blink = this.between(1.6, 5.5); const b = this.blink < 0 ? Math.sin(clamp(-this.blink / 0.24) * Math.PI) ** 0.7 : 0;
    // Nods while he listens, and small ones with the beat of his own words.
    if (hears && !on && (this.nodAt -= dt) <= 0) { this.nodding = 0; this.nodAt = this.between(2.2, 6); } let nod = 0; if (this.nodding >= 0) { this.nodding += dt; nod = Math.sin(clamp(this.nodding / 1.1) * Math.PI * 2 - 0.4) * 3.2 * Math.sin(clamp(this.nodding / 1.1) * Math.PI); if (this.nodding > 1.1) this.nodding = -1; }
    this.turned = S.nod.to([hear * 2 + talk * (wob(2.1, 3.7, 1) * 2.4 + loud * 2.8), this.look[0] * 0.42 + talk * wob(1.1, 1.9, 4) * 3.4, hear * 4 + talk * wob(0.9, 1.7, 2) * 2.4 + wob(0.23, 0.41, 5) * 1.3], dt);
    // His hands go along with his words: one, the other, both, or none, for a few seconds each.
    if (on && t > this.beat.until) { const r = this.rand(); this.beat = { R: r < 0.42 || r > 0.78 ? 1 : 0, L: (r >= 0.42 && r < 0.6) || r > 0.78 ? 1 : 0, until: t + this.between(1.3, 3.4), x: this.between(-3, 4), y: this.between(5, 11), z: this.between(-2, 5), o: this.between(0.55, 1) }; }
    const hand = (s, m) => { const B = this.beat, k = on ? B[s] : 0, w = this.hands[s].to([m * (B.x || 0) * k, ((B.y || 0) + loud * 5 + wob(4.3, 6.1, m) * 0.8) * k, ((B.z || 0) + loud * 2) * k, k * (B.o || 0)], dt), r = h[s], o = h.talk[s]; return { ...r, at: add(r.at, [w[0] + m * w[3] * 5, w[1], w[2]]), f: mixV(r.f, o.f, w[3]), p: mixV(r.p, o.p, w[3]), grip: mixGrip(GRIPS[r.grip], GRIPS.open, w[3]) }; };
    const breath = Math.sin(t * 1.35) * 0.5 + 0.5, lean = S.lean.to(hear * 3.2 + talk * 1.6, dt), smile = S.smile.to(h.face.smile + (hear * 0.12) + (on ? 0.08 : 0), dt), g = S.gaze.to(this.look, dt);
    const base = { hips: [0, 0, 0], spine: [h.spine[0] + lean + breath * 0.35, h.spine[1] + wob(0.31, 0.47, 1) * 0.9, h.spine[2] + wob(0.21, 0.37, 3) * 0.7], chest: [h.chest[0] - breath * 0.7 + loud * 0.8, h.chest[1] + talk * wob(0.8, 1.3, 2) * 1.6, h.chest[2]], head: [h.head[0] + this.turned[0] + nod - breath * 0.3, h.head[1] + this.turned[1], h.head[2] + this.turned[2]], breath, shrug: breath * 0.12, gaze: [g[0] - this.turned[1] * 0.9, g[1] + (this.turned[0] + nod) * 0.7], hat: { at: [0, 0, 0], deg: [0, 0, 0] },
      face: { ...h.face, smile, brow: h.face.brow + talk * (wob(0.7, 1.6, 6) * 0.3 + loud * 0.35) + hear * 0.22, frown: h.face.frown, lid: 0, ...this.mouth(dt, voice) }, R: hand('R', -1), L: hand('L', 1) };
    return this.play(base, b);
  }
  mouth(dt, v) { const S = this.soft; return { jaw: S.jaw.to(v.on ? v.open || 0 : 0, dt), wide: S.wide.to(v.on ? v.wide || 0 : 0, dt), round: S.round.to(v.on ? v.round || 0 : 0, dt) }; }
  // For people who asked their device for less motion: he sits still. Only his mouth moves, and he blinks.
  quiet(dt, voice) { const h = this.home; this.act = null; if ((this.blink -= dt) <= -0.24) this.blink = this.between(3, 7); const b = this.blink < 0 ? Math.sin(clamp(-this.blink / 0.24) * Math.PI) : 0; return this.play({ hips: [0, 0, 0], spine: h.spine, chest: h.chest, head: h.head, breath: 0.5, shrug: 0, gaze: [0, 0], hat: { at: [0, 0, 0], deg: [0, 0, 0] }, face: { ...h.face, lid: 0, ...this.mouth(dt, voice) }, R: { ...h.R, grip: GRIPS[h.R.grip] }, L: { ...h.L, grip: GRIPS[h.L.grip] } }, b); }
  // Where a part is at this second of the action. null in an action means: what he would do anyway.
  at_(keys, base, blend) { const T = this.at; let i = 0; while (i < keys.length && keys[i][0] <= T) i++; const a = keys[i - 1], b = keys[i], t0 = a ? a[0] : 0, t1 = b ? b[0] : this.act.secs, A = a ? a[1] : null, B = b ? b[1] : null; if (A === null && B === null) return base; if (A === B) return blend(base, A, B, 0, T); return blend(base, A, B, ease((T - t0) / Math.max(1e-3, t1 - t0)), T); }
  play(s, blink) {
    const A = this.act, B = this.body, h = this.home, val = (v, base, T) => { const x = v === null ? base : typeof v === 'function' ? v(T, base) : v; return x; };
    if (A) for (const k of ['hips', 'spine', 'chest', 'head', 'gaze', 'shrug', 'face', 'hat']) if (A[k]) { const add_ = (v, b) => v === b ? b : Array.isArray(b) ? b.map((x, i) => x * (k === 'gaze' ? 0.2 : k === 'head' ? 0.45 : 0.5) + (v[i] || 0)) : typeof b === 'number' ? v : { ...b, ...v }; s[k] = this.at_(A[k], s[k], (base, a, b, u, T) => near(add_(val(a, base, T), base), add_(val(b, base, T), base), u)); }
    s.face.lid = Math.max(s.face.lid || 0, blink); B.trunk(s); const arc = (a, b, u, up) => { const p = mixV(a, b, u), d = Math.min(1, len(sub(a, b)) / 22); return add(p, mul(up || [0, 1, 0.35], Math.sin(u * Math.PI) * 4.2 * d)); };
    for (const n of Object.keys(h.things)) {
      const rest = h.things[n], put = v => { B.thing(n, v); return B.get(n); }; put(rest); if (!A?.[n]) continue;
      const r = this.at_(A[n], null, (_, a, b, u, T) => { const [qa, pa] = put(val(a, rest, T) || rest), [qb, pb] = put(val(b, rest, T) || rest); return [Q.slerp(qa, qb, u), A.straight?.includes(n) ? mixV(pa, pb, u) : arc(pa, pb, u)]; }); if (r) B.set(n, r[0], r[1]);
    }
    for (const S of ['R', 'L']) { const base = B.goal(S, s[S]); let g = base; if (A?.[S]) g = this.at_(A[S], base, (_, a, b, u, T) => { const x = a === null ? base : B.goal(S, val(a, s[S], T)), y = b === null ? base : B.goal(S, val(b, s[S], T)); return { at: arc(x.at, y.at, u, a?.up || b?.up), q: Q.slerp(x.q, y.q, u), grip: mixGrip(x.grip, y.grip, clamp(u * 1.25 - 0.12)), pole: mixV(x.pole, y.pole, u) }; }); B.arm(S, g, s.shrug || 0); }
    return B.pose;
  }
}
