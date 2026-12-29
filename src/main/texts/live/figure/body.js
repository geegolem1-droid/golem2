// The skeleton of a figure: from "his right hand is on the brim, his head is turned a little" to a turn and a place for every bone.
// Hands go where they are told and the arm follows. Whatever he holds is moved, and the hand stays on it, so nothing ever slips out of it.
import { V, add, sub, mul, dot, cross, len, unit, mix, mixV, clamp, Q } from '/live/figure/stage.js';
const FINGERS = ['one', 'two', 'three', 'four'], flip = v => [-v[0], v[1], v[2]], flipQ = q => [q[0], -q[1], -q[2], q[3]];
// How far each finger is bent, at the knuckle and in the middle, in degrees. The thumb: across the palm, down, and bent, and how far they are spread.
export const GRIPS = {
  rest: { thumb: [-4, 7, 19], one: [14, 16], two: [18, 20], three: [22, 22], four: [24, 22], spread: 3 }, flat: { thumb: [-2, 2, 4], one: [2, 4], two: [2, 4], three: [2, 4], four: [3, 4], spread: 4 }, open: { thumb: [-22, -4, 8], one: [4, 8], two: [8, 10], three: [12, 14], four: [14, 16], spread: 8 },
  fist: { thumb: [36, 47, 0], one: [78, 88], two: [80, 90], three: [80, 90], four: [78, 88], spread: 0 }, pinch: { thumb: [21, 34, 0], one: [58, 52], two: [60, 50], three: [44, 44], four: [36, 40], spread: 1 }, point: { thumb: [19, 41, 30], one: [4, 5], two: [70, 84], three: [76, 86], four: [76, 84], spread: 0 },
  mug: { thumb: [21, 16, 0], one: [46, 66], two: [50, 70], three: [54, 70], four: [50, 60], spread: 1 }, pen: { thumb: [21, 32, 0], one: [52, 48], two: [48, 42], three: [62, 60], four: [66, 62], spread: 0 }, palm: { thumb: [5, 21, 0], one: [34, 34], two: [32, 32], three: [32, 32], four: [36, 32], spread: 2 }, brim: { thumb: [24, 34, 0], one: [30, 12], two: [32, 14], three: [36, 18], four: [40, 22], spread: 2 },
  steeple: { thumb: [2, 8, 0], one: [8, 14], two: [8, 14], three: [8, 14], four: [10, 14], spread: 7 }
};
// The spot of a hand that touches: between thumb and finger, the middle of the palm, the fingertips, the knuckles, or where it holds a handle.
export const TIP = { pinch: [-10, -6.8, 3.9], palm: [-8.5, -2.2, 0.4], tips: [-18.6, -2.2, 1.6], knuckles: [-10.6, -1.2, 0], handle: [-9.2, -4.4, 0.6] };
export const mixGrip = (a, b, t) => { const o = { spread: mix(a.spread, b.spread, t) }; for (const k of ['thumb', ...FINGERS]) o[k] = a[k].map((x, i) => mix(x, b[k][i], t)); return o; };
export class Body {
  constructor(model) { this.m = model; this.i = Object.fromEntries(model.bones.map((b, i) => [b.name, i])); this.at = Object.fromEntries(model.bones.map(b => [b.name, b.at])); this.pose = model.bones.map(b => [Q.one, b.at, 1]); const a = this.at; this.upper = len(sub(a.foreR, a.armR)); this.lower = len(sub(a.handR, a.foreR)); }
  set(n, q, p, k = 1) { this.pose[this.i[n]] = [q, p, k]; return this.pose[this.i[n]]; }
  get(n) { return this.pose[this.i[n]]; }
  // A bone that hangs on another one, turned by q in that one's own way of looking.
  hang(n, up, q = Q.one, off = null) { const [uq, up_] = this.get(up), p = add(up_, Q.turn(uq, sub(this.at[n], this.at[up]))); return this.set(n, Q.mul(uq, q), off ? add(p, Q.turn(uq, off)) : p); }
  // A place given in something's own space, to the room.
  room(frame, at) { if (!frame || frame === 'room') return at; const [q, p] = this.get(frame), rest = ['mug', 'pen', 'watch', 'page', 'desk', 'cover'].includes(frame) ? [0, 0, 0] : this.at[frame]; return add(p, Q.turn(q, sub(at, rest))); }
  way(frame, v) { return !frame || frame === 'room' ? v : Q.turn(this.get(frame)[0], v); }
  // The trunk, the head and the face. s: see REST in life.js.
  trunk(s) {
    this.set('hips', Q.deg(...s.hips), add(this.at.hips, [0, 0, 0])); this.hang('spine', 'hips', Q.deg(...s.spine)); this.hang('chest', 'spine', Q.deg(...s.chest)); const br = this.get('chest'); br[2] = 1 + s.breath * 0.012; this.hang('neck', 'chest', Q.deg(...s.head.map(x => x * 0.38)), [0, -s.shrug * 0.5, 0]); this.hang('head', 'neck', Q.deg(...s.head.map(x => x * 0.62)));
    const f = s.face, up = clamp(f.lid), gx = s.gaze[0], gy = s.gaze[1]; this.hang('jaw', 'head', Q.deg(f.jaw * 10.2 - 2.1), [0, -f.jaw * 0.18, f.jaw * 0.1 - f.round * 0.05]);
    for (const [S, m] of [['R', -1], ['L', 1]]) {
      this.hang('lip' + S, 'head', Q.one, [m * (f.smile * 0.6 + f.wide * 0.34 - f.round * 0.62), f.smile * 0.78 - f.jaw * 0.36, f.round * 0.38 - f.smile * 0.35 - f.wide * 0.12]); this.hang('brow' + S, 'head', Q.deg(0, 0, m * (f.brow * 5 - f.frown * 13)), [-m * f.frown * 0.28, f.brow * 0.5 - f.frown * 0.36, 0]);
      this.hang('eye' + S, 'head', Q.deg(-gy, gx)); this.hang('lid' + S, 'head', Q.deg(mix(-8 - f.brow * 7 - gy * 0.6 + f.frown * 6, 24, up))); this.hang('low' + S, 'head', Q.deg(mix(5 - f.smile * 13, -8, up)));
    }
    this.hang('lipU', 'head', Q.one, [0, f.jaw * 0.16 + f.smile * 0.06, f.round * 0.34]); this.hang('hat', 'head', Q.deg(...s.hat.deg), s.hat.at); this.set('desk', Q.one, [0, 0, 0]);
  }
  // deg: how a thing is turned. lean: turned once more, as a whole. along: where its long side points, for a pen.
  thing(n, t) { let q = t.along ? Q.look(t.along, [0, 1, 0]) : Q.deg(...(t.deg || [0, 0, 0])); if (t.lean) q = Q.mul(Q.deg(...t.lean), q); if (t.in) q = Q.mul(this.get(t.in)[0], q); this.set(n, q, this.room(t.in, t.at)); }
  // at: where the wrist is, or with a tip, where that spot of the hand is. f: where the fingers point. p: where the palm looks. free: f and p as seen from the room.
  // Where a hand has to be, in the room: the place of the wrist, how the hand is turned, and where the elbow goes.
  goal(S, h) {
    const m = S === 'R' ? 1 : -1, fr = h.in, to = h.free ? 'room' : fr, f = this.way(to, h.f), p = this.way(to, h.p), q = Q.look(mul(f, -m), mul(p, -1)); let at = this.room(fr, h.at); if (h.tip) at = sub(at, Q.turn(q, m > 0 ? h.tip : flip(h.tip))); return { at, q, grip: typeof h.grip === 'string' ? GRIPS[h.grip] : h.grip || GRIPS.rest, pole: h.pole || [-m * 0.6, -0.62, -0.5] };
  }
  arm(S, g, shrug) {
    const m = S === 'R' ? 1 : -1, [cq, cp] = this.get('chest'), base = add(cp, Q.turn(cq, sub(this.at['arm' + S], this.at.chest))), far = sub(g.at, base), high = clamp((far[1] + 14) / 34), cross_ = clamp(far[0] * m / 30), s = add(base, Q.turn(cq, [m * (cross_ * 2.4 + high * 0.8), high * 2.6 + shrug * 1.6, cross_ * 2.2 + high * 0.8])), to = sub(g.at, s), a = this.upper, b = this.lower, d = clamp(len(to), Math.abs(a - b) + 2, (a + b) * 0.997), u = unit(to), pole = unit(sub(g.pole, mul(u, dot(g.pole, u)))), ca = (a * a + d * d - b * b) / (2 * a * d), e = add(s, add(mul(u, a * ca), mul(pole, a * Math.sqrt(1 - ca * ca)))), w = add(s, mul(u, d)), du = unit(sub(e, s)), df = unit(sub(w, e));
    // The arm is made with the inside of the elbow looking forward, so both halves turn around the same hinge.
    const bend = unit(sub(df, mul(du, dot(df, du)))), y = cross(bend, mul(du, -m)), hinge = len(y) > 0.1 ? unit(y) : [0, 1, 0], qu = Q.look(mul(du, -m), hinge), qf = Q.look(mul(df, -m), hinge);
    // The forearm goes along with half of the twist of the hand, as a real one does.
    const hy = Q.turn(g.q, [0, 1, 0]), fx = mul(df, -m), py = unit(sub(hy, mul(fx, dot(hy, fx)))), ang = Math.atan2(dot(cross(hinge, py), fx), dot(hinge, py)), turn = Math.abs(ang) > 2.6 ? Math.sign(ang) * 2.6 : ang, qf2 = Q.mul(Q.axis(fx, turn * 0.62), qf);
    this.set('arm' + S, qu, s); this.set('bend' + S, Q.slerp(qu, Q.mul(Q.axis(fx, turn * 0.2), qf), 0.5), e, 1 + 0.10 * (1 - dot(du, df)) / 2); this.set('fore' + S, qf2, e); this.set('hand' + S, g.q, w);
    const k = Math.PI / 180, put = (n, up, q) => this.hang(n + S, up + S, m > 0 ? q : flipQ(q)); FINGERS.forEach((n, i) => { const [x, z] = g.grip[n], sp = (1.4 - i) * g.grip.spread; put(n, 'hand', Q.mul(Q.axis([0, 1, 0], sp * k), Q.axis([0, 0, 1], x * k))); put(n + 's', n, Q.axis([0, 0, 1], z * k)); });
const [x, y_, z] = g.grip.thumb; put('thumb', 'hand', Q.mul(Q.axis([0, 1, 0], -x * k), Q.axis([0.6, 0, 0.8], y_ * k))); put('thumbs', 'thumb', Q.axis([0.4, -0.7, 0.55], z * k));
  }
}
export { V, mixV, clamp, mix };
