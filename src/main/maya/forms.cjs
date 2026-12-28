'use strict';
// The shapes of a scene as plain corners and faces, worked out here and not in Maya. So Maya only has to take them over, and what a scene looks
// like can be tested without it. A mesh is { p: [[x, y, z]...], f: [[corner, ...]...], angle }: edges sharper than angle stay sharp. Meters, z up.
const earcut = require('earcut'), { dice, TAU, clamp } = require('../blender/sums.cjs'), LETTERS = require('./letters.json');
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a); return l > 1e-12 ? mul(a, 1 / l) : [0, 0, 1]; };
const span = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1)), turn = n => Array.from({ length: n }, (_, i) => i / n * TAU);

// Corners in the same place become one, and faces that have no area left go.
function weld(m, off = 1e-6) {
  const seen = new Map(), to = [], p = [], key = v => v.map(x => Math.round(x / off)).join(); m.p.forEach(v => { const k = key(v); if (!seen.has(k)) { seen.set(k, p.length); p.push(v); } to.push(seen.get(k)); });
  const f = []; for (const face of m.f) { const g = []; for (const i of face) if (to[i] !== g.at(-1)) g.push(to[i]); if (g.length > 1 && g[0] === g.at(-1)) g.pop(); if (new Set(g).size > 2) f.push(g); } return { ...m, p, f };
}
// Faces of a closed body look outwards.
function outward(m) { let v = 0; for (const f of m.f) for (let i = 1; i < f.length - 1; i++) v += dot(m.p[f[0]], cross(m.p[f[i]], m.p[f[i + 1]])); if (v < 0) m.f = m.f.map(f => f.slice().reverse()); return m; }
const stretch = (m, s) => ({ ...m, p: m.p.map(v => [v[0] * s[0], v[1] * s[1], v[2] * s[2]]) });
const normal = (p, f) => { const n = [0, 0, 0]; for (let i = 0; i < f.length; i++) { const a = p[f[i]], b = p[f[(i + 1) % f.length]]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); } return unit(n); };
function join(list, angle) { const out = { p: [], f: [], angle }; for (const m of list) { const at = out.p.length; for (const v of m.p) out.p.push(v); for (const f of m.f) out.f.push(f.map(i => i + at)); } return out; }

// ---- noise that is the same every time ----
const P = (() => { const r = dice(20261227), t = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; } return Uint16Array.from([...t, ...t]); })();
const wrap = (i, n) => n ? ((i % n) + n) % n & 255 : i & 255, fade = t => t * t * t * (t * (t * 6 - 15) + 10), slope = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
// per: after how many steps it begins again, for pictures that go on without an edge.
function noise(x, y = 0, z = 0, per = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = x - X, b = y - Y, c = z - Z, u = fade(a), v = fade(b), w = fade(c), y0 = wrap(Y, per), y1 = wrap(Y + 1, per), z0 = wrap(Z, 0), z1 = wrap(Z + 1, 0), A = P[wrap(X, per)], B = P[wrap(X + 1, per)], A0 = P[A + y0], A1 = P[A + y1], B0 = P[B + y0], B1 = P[B + y1], l = (p, q, k) => p + (q - p) * k;
  return l(l(l(slope(P[A0 + z0], a, b, c), slope(P[B0 + z0], a - 1, b, c), u), l(slope(P[A1 + z0], a, b - 1, c), slope(P[B1 + z0], a - 1, b - 1, c), u), v), l(l(slope(P[A0 + z1], a, b, c - 1), slope(P[B0 + z1], a - 1, b, c - 1), u), l(slope(P[A1 + z1], a, b - 1, c - 1), slope(P[B1 + z1], a - 1, b - 1, c - 1), u), v), w);
}
const layers = (x, y, z, n, rough = 0.5, per = 0) => { let s = 0, a = 1, all = 0, k = 1; for (let i = 0; i < n; i++) { s += a * noise(x * k, y * k, z + i * 7.3, per * k); all += a; a *= rough; k *= 2; } return s / all; };
const cellAt = (i, j, k, n) => P[P[P[wrap(i, n)] + wrap(j, n)] + wrap(k, 0)] / 255;
// How far the nearest of many scattered points is.
function cells(x, y, z = 0, per = 0, even = false) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let best = 9;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const a = X + i, b = Y + j, u = per ? wrap(a, per) : a, v = per ? wrap(b, per) : b, h = o => even ? 0.5 : cellAt(u + o * 17, v + o * 31, Z + k + o * 47, 0); best = Math.min(best, Math.hypot(a + h(1) - x, b + h(2) - y, even ? 0 : Z + k + h(3) - z)); } return best;
}

// ---- bodies ----
function box(w, d, h, r = 0, n = 4) {
  const s = [w / 2, d / 2, h / 2]; if (r <= 1e-6) return { p: [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map(v => v.map((x, i) => x * s[i])), f: [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], angle: 38 };
  // An eighth of a ball in each corner, and everything between them is stretched.
  const rows = [-1, 1].flatMap(z => span(z < 0 ? -TAU / 4 : 0, z < 0 ? 0 : TAU / 4, n + 1).map(a => [a, z])), cols = [0, 1, 2, 3].flatMap(q => span(q * TAU / 4, (q + 1) * TAU / 4, n + 1).map(a => [a, q === 0 || q === 3 ? 1 : -1, q < 2 ? 1 : -1])), C = cols.length, p = rows.flatMap(([a, z]) => cols.map(([b, x, y]) => [x * (s[0] - r) + r * Math.cos(a) * Math.cos(b), y * (s[1] - r) + r * Math.cos(a) * Math.sin(b), z * (s[2] - r) + r * Math.sin(a)])), f = [];
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < C; j++) f.push([i * C + j, i * C + (j + 1) % C, (i + 1) * C + (j + 1) % C, (i + 1) * C + j]); f.push(Array.from({ length: C }, (_, j) => C - 1 - j), Array.from({ length: C }, (_, j) => (rows.length - 1) * C + j)); return weld({ p, f, angle: 38 });
}
function lathe(rows, around, angle = 38) {
  const p = [], rings = rows.map(([r, z]) => { const at = p.length; if (r < 1e-5) { p.push([0, 0, z]); return Array(around).fill(at); } for (const a of turn(around)) p.push([r * Math.cos(a), r * Math.sin(a), z]); return Array.from({ length: around }, (_, i) => at + i); }), f = [];
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < around; i++) { const j = (i + 1) % around, q = [...new Set([rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]])]; if (q.length > 2) f.push(q); } return outward({ p, f, angle });
}
// Corners of a line become soft: by is how far from the corner that starts.
function bend(line, by, n = 3) { return line.flatMap((c, i) => { const a = line[i - 1], b = line[i + 1]; if (!a || !b || by <= 0) return [c]; const A = Math.hypot(c[0] - a[0], c[1] - a[1]), B = Math.hypot(b[0] - c[0], b[1] - c[1]), k = Math.min(by, A * 0.49, B * 0.49); if (k < 1e-6) return [c]; const u = [c[0] + (a[0] - c[0]) / A * k, c[1] + (a[1] - c[1]) / A * k], v = [c[0] + (b[0] - c[0]) / B * k, c[1] + (b[1] - c[1]) / B * k]; return Array.from({ length: n + 1 }, (_, j) => { const t = j / n; return [0, 1].map(x => (1 - t) ** 2 * u[x] + 2 * t * (1 - t) * c[x] + t * t * v[x]); }); }); }
function cylinder({ r, r2, h, round = 0, sides, low }) { const a = r < 1e-4 ? 0 : r, b = r2 < 1e-4 ? 0 : r2; return lathe(bend([[0, -h / 2], ...(a ? [[a, -h / 2]] : []), ...(b ? [[b, h / 2]] : []), [0, h / 2]], Math.min(round, h * 0.49)), low ? 8 : sides || 64, 35); }
const capsule = ({ r, r2, h }) => lathe([...span(0, TAU / 4, 9).map(a => [r * Math.sin(a), -h / 2 - r * Math.cos(a)]), ...span(0, TAU / 4, 9).map(a => [r2 * Math.cos(a), h / 2 + r2 * Math.sin(a)])], 32, 60);
// Twenty even faces, each cut in four again and again.
function ico(times) {
  const t = (1 + Math.sqrt(5)) / 2; let p = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(unit), f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let k = 1; k < times; k++) { const half = new Map(), mid = (a, b) => { const key = a < b ? a * 1e6 + b : b * 1e6 + a; if (!half.has(key)) { half.set(key, p.length); p.push(unit(add(p[a], p[b]))); } return half.get(key); }; f = f.flatMap(([a, b, c]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; }); } return { p, f, angle: 60 };
}
const ball = ({ size, low }) => stretch(low ? ico(2) : lathe(span(-TAU / 4, TAU / 4, 25).map(a => [Math.cos(a), Math.sin(a)]), 48, 60), size);

// A soft line through all points.
function soften(pts, per, closed = false) {
  const n = pts.length; if (n < 3 && !closed) return pts; const at = i => closed ? pts[(i % n + n) % n] : pts[clamp(i, 0, n - 1)], out = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; for (let s = 0; s < per; s++) { const t = s / per; out.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))); } } if (!closed) out.push(pts[n - 1]); return out;
}
const anySide = d => unit(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
function tube({ points, r, r2 = r, closed = false, soft = true }, around = 16, caps = true, angle = 50) {
  const line = soft ? soften(points, 8, closed) : points, n = line.length, p = [], f = []; let side = null;
  line.forEach((c, i) => { const a = closed || i ? line[(i - 1 + n) % n] : c, b = closed || i < n - 1 ? line[(i + 1) % n] : c, d = len(sub(b, a)) > 1e-9 ? unit(sub(b, a)) : [0, 0, 1]; side ||= anySide(d); side = sub(side, mul(d, dot(side, d))); side = len(side) > 1e-6 ? unit(side) : anySide(d); const up = cross(d, side), R = r + (r2 - r) * i / Math.max(1, n - 1); for (const t of turn(around)) p.push(add(c, add(mul(side, Math.cos(t) * R), mul(up, Math.sin(t) * R)))); });
  for (let k = 0; k < (closed ? n : n - 1); k++) for (let i = 0; i < around; i++) { const j = (i + 1) % around, a = k * around, b = (k + 1) % n * around; f.push([a + i, a + j, b + j, b + i]); } if (caps && !closed) f.push(Array.from({ length: around }, (_, i) => around - 1 - i), Array.from({ length: around }, (_, i) => (n - 1) * around + i)); return outward({ p, f, angle });
}
// A net between corners, as thin strings.
function net({ grid, r }) { const lines = [...grid, ...grid[0].map((_, i) => grid.map(row => row[i]))]; return join(lines.flatMap(l => l.slice(1).flatMap((b, i) => len(sub(b, l[i])) < 1e-6 ? [] : [tube({ points: [l[i], b], r, soft: false }, 4, false)])), 80); }

// ---- flat outlines made thick ----
const area = o => o.reduce((s, a, i) => { const b = o[(i + 1) % o.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2, within = (q, o) => { let c = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) if ((o[i][1] > q[1]) !== (o[j][1] > q[1]) && q[0] < (o[j][0] - o[i][0]) * (q[1] - o[i][1]) / (o[j][1] - o[i][1]) + o[i][0]) c = !c; return c; };
const clean = o => o.filter((a, i) => { const b = o[(i + 1) % o.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6; });
// The outline moved inwards by a little. Its solid side is always on the left.
function inset(o, by) { const n = o.length; return o.map((c, i) => { const a = o[(i - 1 + n) % n], b = o[(i + 1) % n], A = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, B = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1, n1 = [-(c[1] - a[1]) / A, (c[0] - a[0]) / A], n2 = [-(b[1] - c[1]) / B, (b[0] - c[0]) / B], k = Math.min(2.2, 1 / Math.max(0.2, Math.sqrt((1 + n1[0] * n2[0] + n1[1] * n2[1]) / 2))), m = [n1[0] + n2[0], n1[1] + n2[1]], l = Math.hypot(...m) || 1; return [c[0] + m[0] / l * by * k, c[1] + m[1] / l * by * k]; }); }
function cut({ outlines, depth, round = 0, soft = false, middle = true }, bevel = 3, angle = 32) {
  const all = outlines.map(o => clean(soft ? soften(o, 8, true) : o)).filter(o => o.length > 2 && Math.abs(area(o)) > 1e-9), deep = all.map((o, i) => all.filter((x, j) => j !== i && within(o[0], x)).length), rings = all.map((o, i) => (deep[i] % 2 === 0) === (area(o) > 0) ? o : o.slice().reverse()), p = [], f = [], r = Math.min(round, depth * 0.49);
  const steps = r > 1e-5 ? [...Array.from({ length: bevel + 1 }, (_, i) => { const a = i / bevel * TAU / 4; return [r * (1 - Math.sin(a)), depth / 2 - r + r * Math.cos(a)]; })] : [[0, depth / 2]], floors = [...steps, ...steps.slice().reverse().map(([a, z]) => [a, -z])];
  const start = rings.map(o => { const thin = inset(o, r), ok = Math.sign(area(thin)) === Math.sign(area(o)) && Math.abs(area(thin)) > Math.abs(area(o)) * 0.05, at = []; for (const [by, z] of floors) { at.push(p.length); for (const v of by && ok ? inset(o, by) : o) p.push([v[0], v[1], z]); } for (let k = 0; k < floors.length - 1; k++) for (let i = 0; i < o.length; i++) { const j = (i + 1) % o.length; f.push([at[k] + i, at[k + 1] + i, at[k + 1] + j, at[k] + j]); } return at; });
  rings.forEach((o, i) => { if (deep[i] % 2) return; const holes = rings.map((_, j) => j).filter(j => deep[j] === deep[i] + 1 && within(rings[j][0], o)), parts = [i, ...holes]; for (const top of [true, false]) { const where = parts.map(j => start[j][top ? 0 : floors.length - 1]), flat = [], at = [], cuts = []; parts.forEach((j, k) => { if (k) cuts.push(flat.length / 2); rings[j].forEach((_, q) => { const v = p[where[k] + q]; flat.push(v[0], v[1]); at.push(where[k] + q); }); }); const t = earcut(flat, cuts); for (let q = 0; q < t.length; q += 3) { const tri = [at[t[q]], at[t[q + 1]], at[t[q + 2]]], n = normal(p, tri); f.push((n[2] > 0) === top ? tri : tri.reverse()); } } });
  const m = { p: p.map(([x, y, z]) => [x, -z, y]), f, angle }; if (!middle || !m.p.length) return m; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const v of m.p) v.forEach((x, i) => { lo[i] = Math.min(lo[i], x); hi[i] = Math.max(hi[i], x); }); m.p = m.p.map(v => v.map((x, i) => x - (lo[i] + hi[i]) / 2)); return m;
}
function outlinesOf(text, font) {
  const F = LETTERS[font] || LETTERS['jost-latin-wght-normal'], out = [], lines = text.split('\n'), num = s => s.trim().split(/ /).map(Number);
  lines.forEach((line, row) => { const signs = [...line].map(c => F.letters[c] || F.letters['?']), wide = signs.reduce((s, g) => s + g[0], 0); let x = -wide / 2; for (const [w, d] of signs) { let o = null, at = [0, 0]; for (const m of d.matchAll(/([MLQC])([^MLQC]+)/g)) { const v = num(m[2]), end = v.slice(-2), q = (t, a, b) => (1 - t) ** 2 * at[a] + 2 * t * (1 - t) * v[b] + t * t * end[a]; if (m[1] === 'M') { o = []; out.push(o); o.push(end); } else if (m[1] === 'L') o.push(end); else if (m[1] === 'Q') for (let i = 1; i <= 6; i++) o.push([q(i / 6, 0, 0), q(i / 6, 1, 1)]); else for (let i = 1; i <= 8; i++) { const t = i / 8; o.push([0, 1].map(k => (1 - t) ** 3 * at[k] + 3 * t * (1 - t) ** 2 * v[k] + 3 * t * t * (1 - t) * v[2 + k] + t ** 3 * end[k])); } at = end; } for (const c of out.slice(out.mark || 0)) c.forEach((v, i) => { c[i] = [(v[0] + x) / F.em, v[1] / F.em - row * 1.08]; }); out.mark = out.length; x += w; } }); return out;
}
const text = ({ text: t, h, depth, font, round }) => { const size = h / 0.7, o = outlinesOf(t, font).map(c => c.map(v => v.map(x => x * size))); return o.length ? cut({ outlines: o, depth, round: Math.min(round, h * 0.05, depth * 0.45) }, 2) : { p: [], f: [], angle: 32 }; };

// ---- things from nature ----
const rock = ({ size, seed, low }) => { const m = ico(low ? 2 : 4), s = seed * 7.13; return stretch({ ...m, p: m.p.map(c => { const k = 0.34 * noise(c[0] * 0.9 + s, c[1] * 0.9, c[2] * 0.9) * 1.6 + (low ? 0 : 0.2 * noise(c[0] * 2.7, c[1] * 2.7 + s, c[2] * 2.7) + 0.05 * noise(c[0] * 9, c[1] * 9, c[2] * 9)); return mul(c, 0.86 + k + 0.16 * cells(c[0] * 1.3 + s, c[1] * 1.3 + s, c[2] * 1.3)); }), angle: low ? 0 : 45 }, size); };
// Nine balls in a row, seen from the middle: how far each way goes until it leaves the last of them.
function cloud({ size: [w, d, h], seed, low }) {
  const R = dice(seed + 11), balls = Array.from({ length: 9 }, (_, i) => { const a = i / 8 * 2 - 1, r = (0.55 - 0.32 * a * a) * (0.8 + 0.4 * R()); return { c: [a * 0.75, (R() - 0.5) * 0.5, r * 0.45], r }; }), m = ico(low ? 3 : 5), mid = [0, 0, 0.2], near = m.p.map(() => []); for (const f of m.f) f.forEach((a, i) => near[a].push(f[(i + 1) % 3]));
  let far = m.p.map(u => { let t = 0.15; for (const b of balls) { const o = sub(mid, b.c), B = dot(o, u), D = B * B - dot(o, o) + b.r * b.r; if (D > 0) t = Math.max(t, -B + Math.sqrt(D)); } return t; }); for (let k = 0; k < (low ? 1 : 5); k++) far = far.map((v, i) => 0.4 * v + 0.6 * near[i].reduce((s, j) => s + far[j], 0) / near[i].length);
  return stretch({ ...m, p: m.p.map((u, i) => add(mid, mul(u, far[i]))), angle: low ? 0 : 180 }, [w / 1.9, d / 1.2, h / 0.95]);
}
function hills({ size: [w, d, h], seed, flat, low }) {
  const n = low ? 40 : 130, s = seed * 3.7, p = [], f = [], big = Math.max(w, d); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * w, y = (j / n - 0.5) * d, z = layers(x / big * 5 + s, y / big * 5, s, low ? 2 : 6, 0.52) * 0.85 + 0.42, k = flat ? clamp((Math.hypot(x, y) - flat) / Math.max(0.01, flat * 0.9)) : 1; p.push([x, y, Math.max(0, z) * h * k * k * (3 - 2 * k)]); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; f.push([a, a + 1, a + n + 2, a + n + 1]); } return { p, f, angle: low ? 0 : 70 };
}
const FORMS = {
  box: s => box(...s.size, Math.min(s.round || 0, Math.min(...s.size) * 0.49)), ball, cylinder, capsule, tube, net, cut, text, rock, cloud, hills, ring: s => tube({ points: turn(72).map(a => [Math.cos(a) * s.r, Math.sin(a) * s.r, 0]), r: s.thick, closed: true, soft: false }),
  lathe: s => { const rows = (s.soft && s.outline.length > 2 ? soften(s.outline, 6) : s.outline).map(([r, z]) => [Math.max(0, r), z]), m = lathe(rows, 64); return s.flat ? stretch(m, [1, s.flat, 1]) : m; }, plane: s => ({ p: [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]].map(v => [v[0] * s.size[0] / 2, v[1] * s.size[1] / 2, 0]), f: [[0, 1, 2, 3]], angle: 38 })
};
const form = shape => FORMS[shape.kind](shape);
module.exports = { form, FORMS, noise, layers, cells, normal, join, ico, box, lathe, add, sub, mul, dot, cross, len, unit, turn, span };
