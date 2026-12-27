// Follows one thing in the camera picture, on the device itself and without any AI. It starts from the box that the agent pointed at.
// Three things work together. Small corners inside the box are followed from picture to picture (Lucas and Kanade's way, checked forwards and
// backwards): that is exact, but only from one picture to the next. A filter that learned how the thing and its surroundings look says where it is
// now, and how sure that is (a correlation filter over edges and colors). And the colors of the thing against those around it say it also when the
// thing turns. When it is not there any more, there is no box, rather than one around something else. For a while it looks whether the thing comes back.
const R = 4, LEVELS = 3, TURNS = 8, WAIT = 12000, N = 24;
export const SIDE = 320; // the longest side of the pictures it works on
const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2 : 0; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// Red, green, blue and alpha of a picture, as brightness and two colors for each point.
export function gray(rgba, w, h) { const n = w * h, d = new Float32Array(n), u = new Float32Array(n), v = new Float32Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) { const r = rgba[j], g = rgba[j + 1], b = rgba[j + 2]; d[i] = r * 0.299 + g * 0.587 + b * 0.114; u[i] = r - g; v[i] = (r + g) / 2 - b; } return { d, u, v, w, h }; }
const less = (d, w, W, H) => { const o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0, i = y * 2 * w, k = y * W; x < W; x++, i += 2, k++) o[k] = (d[i] + d[i + 1] + d[i + w] + d[i + w + 1]) / 4; return o; };
function half({ d, u, v, w, h }) { const W = w >> 1, H = h >> 1; return { d: less(d, w, W, H), u: less(u, w, W, H), v: less(v, w, W, H), w: W, h: H }; }
// Several things can be followed at once, so the smaller copies of a picture are made once for all of them.
const made = new WeakMap(), levels = p => { let out = made.get(p); if (!out) { out = [p]; while (out.length < LEVELS && Math.min(out.at(-1).w, out.at(-1).h) > 40) out.push(half(out.at(-1))); made.set(p, out); } return out; };
const at = (p, x, y) => { x = x < 0 ? 0 : x > p.w - 1.001 ? p.w - 1.001 : x; y = y < 0 ? 0 : y > p.h - 1.001 ? p.h - 1.001 : y; const X = x | 0, Y = y | 0, a = x - X, b = y - Y, i = Y * p.w + X, d = p.d; return (d[i] * (1 - a) + d[i + 1] * a) * (1 - b) + (d[i + p.w] * (1 - a) + d[i + p.w + 1] * a) * b; };

// ---- corners ----
const SQ = (2 * R + 1) ** 2, fI = new Float32Array(SQ), fX = new Float32Array(SQ), fY = new Float32Array(SQ);
// A block of a picture around a point, read in one go.
const SPAN = 2 * R + 3, big = new Float32Array(SPAN * SPAN), blk = new Float32Array(SQ);
function read(p, x, y, r, out) {
  const { w, h, d } = p, n = 2 * r + 1; let X = Math.floor(x), Y = Math.floor(y); const a = x - X, b = y - Y, c0 = (1 - a) * (1 - b), c1 = a * (1 - b), c2 = (1 - a) * b, c3 = a * b; X -= r; Y -= r; let q = 0;
  if (X >= 0 && Y >= 0 && X + n < w && Y + n < h) { for (let v = 0; v < n; v++) { let i = (Y + v) * w + X; for (let u = 0; u < n; u++, i++) out[q++] = d[i] * c0 + d[i + 1] * c1 + d[i + w] * c2 + d[i + w + 1] * c3; } return; }
  for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) out[q++] = at(p, x + u, y + v);
}
// Where a point of one picture is in the next. Null when that cannot be told.
function follow(A, B, x, y, gx = 0, gy = 0) {
  for (let l = A.length - 1; l >= 0; l--) {
    const k = 1 / 2 ** l, a = A[l], b = B[l], px = x * k, py = y * k; let xx = 0, xy = 0, yy = 0, q = 0; read(a, px, py, R + 1, big);
    for (let v = 1; v <= 2 * R + 1; v++) for (let u = 1; u <= 2 * R + 1; u++, q++) { const i = v * SPAN + u, ix = (big[i + 1] - big[i - 1]) / 2, iy = (big[i + SPAN] - big[i - SPAN]) / 2; fI[q] = big[i]; fX[q] = ix; fY[q] = iy; xx += ix * ix; xy += ix * iy; yy += iy * iy; }
    const det = xx * yy - xy * xy; if (det < 1) { if (l) continue; return null; } let dx = gx * k, dy = gy * k;
    for (let t = 0; t < TURNS; t++) { let ex = 0, ey = 0; if (!(Math.abs(dx) <= b.w && Math.abs(dy) <= b.h)) return null; read(b, px + dx, py + dy, R, blk); for (let i = 0; i < SQ; i++) { const e = fI[i] - blk[i]; ex += e * fX[i]; ey += e * fY[i]; } const sx = (yy * ex - xy * ey) / det, sy = (xx * ey - xy * ex) / det; dx += sx; dy += sy; if (sx * sx + sy * sy < 0.0025) break; }
    if (!Number.isFinite(dx + dy) || Math.abs(dx) > b.w || Math.abs(dy) > b.h) return null; gx = dx / k; gy = dy / k;
  }
  const nx = x + gx, ny = y + gy; return nx < 0 || ny < 0 || nx >= B[0].w || ny >= B[0].h ? null : [nx, ny];
}
// Points in the box that are easy to find again: corners, spread over the whole box.
function corners(p, b) {
  const out = [], G = 6; let best = 0;
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { let top = null; for (let t = 0; t < 4; t++) { const x = b.x + (i + 0.25 + 0.5 * (t & 1)) * b.w / G, y = b.y + (j + 0.25 + 0.5 * (t >> 1)) * b.h / G; if (x < R + 1 || y < R + 1 || x > p.w - R - 2 || y > p.h - R - 2) continue; let xx = 0, xy = 0, yy = 0; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const ix = at(p, x + u + 1, y + v) - at(p, x + u - 1, y + v), iy = at(p, x + u, y + v + 1) - at(p, x + u, y + v - 1); xx += ix * ix; xy += ix * iy; yy += iy * iy; } const e = (xx + yy - Math.sqrt((xx - yy) ** 2 + 4 * xy * xy)) / 2; if (!top || e > top[2]) top = [x, y, e]; } if (top) { out.push(top); if (top[2] > best) best = top[2]; } }
  return out.filter(c => c[2] > Math.max(200, best * 0.02));
}

// ---- the filter ----
// It looks at a window of 2.5 times the box, always brought to M by M points and from there to C by C cells, whatever size and shape the box has.
const M = 64, C = 32, PAD = 2.5, BINS = 8, F = BINS + 3, CC = C * C, INBOX = M / PAD;
const cosT = [], sinT = [], rev = []; for (let i = 0; i < C / 2; i++) { cosT.push(Math.cos(2 * Math.PI * i / C)); sinT.push(Math.sin(2 * Math.PI * i / C)); } for (let i = 0; i < C; i++) { let r = 0; for (let b = 1, v = i; b < C; b <<= 1, v >>= 1) r = r << 1 | v & 1; rev.push(r); }
const lr = new Float64Array(C), li = new Float64Array(C);
function line(re, im, o, s, sign) { for (let i = 0; i < C; i++) { const j = o + rev[i] * s; lr[i] = re[j]; li[i] = im[j]; } for (let n = 2; n <= C; n <<= 1) { const m = n >> 1, q = C / n; for (let i = 0; i < C; i += n) for (let k = 0; k < m; k++) { const c = cosT[k * q], d = sign * sinT[k * q], a = i + k, b = a + m, x = lr[b] * c - li[b] * d, y = lr[b] * d + li[b] * c; lr[b] = lr[a] - x; li[b] = li[a] - y; lr[a] += x; li[a] += y; } } for (let i = 0; i < C; i++) { re[o + i * s] = lr[i]; im[o + i * s] = li[i]; } }
function fft(re, im, sign = -1) { for (let y = 0; y < C; y++) line(re, im, y * C, 1, sign); for (let x = 0; x < C; x++) line(re, im, x, C, sign); }
const hann = new Float32Array(CC), wish = [new Float32Array(CC), new Float32Array(CC)]; { const s = 0.1 * C / PAD; for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { hann[y * C + x] = 0.25 * (1 - Math.cos(2 * Math.PI * (x + 0.5) / C)) * (1 - Math.cos(2 * Math.PI * (y + 0.5) / C)); const dx = Math.min(x, C - x), dy = Math.min(y, C - y); wish[0][y * C + x] = Math.exp(-(dx * dx + dy * dy) / (2 * s * s)); } fft(wish[0], wish[1]); }
// The window around a box, from the copy of the picture that is just sharp enough.
const wd = new Float32Array(M * M), wu = new Float32Array(M * M), wv = new Float32Array(M * M), bin = new Uint16Array(M * M);
function cut(L, b) {
  const step = Math.min(b.w, b.h) * PAD / M; let l = 0; while (l < L.length - 1 && step / 2 ** l > 1.6) l++; const p = L[l], k = 1 / 2 ** l, { w, h, d, u, v } = p, x0 = (b.x + b.w / 2 - b.w * PAD / 2) * k, y0 = (b.y + b.h / 2 - b.h * PAD / 2) * k, sx = b.w * PAD * k / M, sy = b.h * PAD * k / M, off = (k - 1) / 2;
  for (let j = 0, q = 0; j < M; j++) { const y = clamp(y0 + (j + 0.5) * sy + off, 0, h - 1.001), Y = y | 0, t = y - Y; for (let i = 0; i < M; i++, q++) { const x = clamp(x0 + (i + 0.5) * sx + off, 0, w - 1.001), X = x | 0, s = x - X, n = Y * w + X, a = (1 - s) * (1 - t), c = s * (1 - t), e = (1 - s) * t, f = s * t; wd[q] = d[n] * a + d[n + 1] * c + d[n + w] * e + d[n + w + 1] * f; wu[q] = u[n] * a + u[n + 1] * c + u[n + w] * e + u[n + w + 1] * f; wv[q] = v[n] * a + v[n + 1] * c + v[n + w] * e + v[n + w + 1] * f; } }
}
const hog = new Float32Array(CC * BINS), power = new Float32Array(CC), zr = Array.from({ length: F }, () => new Float32Array(CC)), zi = Array.from({ length: F }, () => new Float32Array(CC));
// What the filter sees in the window: edges by direction, evened out against light, and the brightness and colors.
function features() {
  hog.fill(0); power.fill(0); for (const z of zi) z.fill(0); let mean = 0, mu = 0, mv = 0; for (let i = 0; i < M * M; i++) { mean += wd[i]; mu += wu[i]; mv += wv[i]; } mean /= M * M; mu /= M * M; mv /= M * M;
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = y * M + x, gx = wd[i + (x < M - 1 ? 1 : 0)] - wd[i - (x ? 1 : 0)], gy = wd[i + (y < M - 1 ? M : 0)] - wd[i - (y ? M : 0)], m = Math.sqrt(gx * gx + gy * gy), c = (y >> 1) * C + (x >> 1); if (m > 2) { let a = Math.atan2(gy, gx) / Math.PI * BINS; if (a < 0) a += BINS; if (a >= BINS) a -= BINS; const k = a | 0, f = a - k; hog[c * BINS + k] += m * (1 - f); hog[c * BINS + (k + 1) % BINS] += m * f; } }
  for (let c = 0; c < CC; c++) { let s = 0; for (let k = 0; k < BINS; k++) s += hog[c * BINS + k] ** 2; power[c] = s; }
  for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const c = y * C + x; let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += power[clamp(y + j, 0, C - 1) * C + clamp(x + i, 0, C - 1)]; const n = hann[c] / Math.sqrt(s / 4 + 400), a = (y * 2) * M + x * 2; for (let k = 0; k < BINS; k++) zr[k][c] = hog[c * BINS + k] * n; const q = hann[c] / 512; zr[BINS][c] = (wd[a] + wd[a + 1] + wd[a + M] + wd[a + M + 1] - 4 * mean) * q * 0.6; zr[BINS + 1][c] = (wu[a] + wu[a + 1] + wu[a + M] + wu[a + M + 1] - 4 * mu) * q; zr[BINS + 2][c] = (wv[a] + wv[a + 1] + wv[a + M] + wv[a + M + 1] - 4 * mv) * q; }
  for (let k = 0; k < F; k++) fft(zr[k], zi[k]);
}
// ---- the colors ----
const HB = 12, HS = HB * HB * HB, tone = i => { const a = clamp((wd[i] / 256 * HB) | 0, 0, HB - 1), b = clamp(((wu[i] + 128) / 256 * HB) | 0, 0, HB - 1), c = clamp(((wv[i] + 128) / 256 * HB) | 0, 0, HB - 1); return (a * HB + b) * HB + c; };
const lo = (M - INBOX) / 2, prob = new Float32Array(M * M), sums = new Float32Array((M + 1) * (M + 1));
function count(o) { const fg = o.fg, bg = o.bg, a = lo + INBOX * 0.1, b = M - a, c = lo - 2, d = M - c; fg.fill(0); bg.fill(0); let nf = 0, nb = 0; for (let y = 0, i = 0; y < M; y++) for (let x = 0; x < M; x++, i++) { const t = tone(i); if (x >= a && x < b && y >= a && y < b) { fg[t]++; nf++; } else if (x < c || x >= d || y < c || y >= d) { bg[t]++; nb++; } } for (let i = 0; i < HS; i++) { fg[i] /= nf; bg[i] /= nb; } return o; }
const both = () => ({ fg: new Float32Array(HS), bg: new Float32Array(HS) }), spare = both();
const resp = [new Float32Array(CC), new Float32Array(CC)];

const look = (p, b, n = N) => { const o = new Float32Array(n * n), k = mask(n); let m = 0, s = 0; for (let j = 0, q = 0; j < n; j++) for (let i = 0; i < n; i++, q++) m += k[q] * (o[q] = at(p, b.x + (i + 0.5) * b.w / n, b.y + (j + 0.5) * b.h / n)); for (let i = 0; i < o.length; i++) { o[i] = (o[i] - m) * Math.sqrt(k[i]); s += o[i] * o[i]; } s = Math.sqrt(s); for (let i = 0; i < o.length; i++) o[i] /= s || 1; o.flat = s < 4; return o; };
const masks = new Map(), mask = n => { if (!masks.has(n)) { const m = new Float32Array(n * n); let s = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * 2 - 1, y = (j + 0.5) / n * 2 - 1; s += m[j * n + i] = Math.exp(-2 * (x * x + y * y)); } masks.set(n, m.map(v => v / s)); } return masks.get(n); };
const alike = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const wide = (b, k = 0.08) => ({ x: b.x - b.w * k, y: b.y - b.h * k, w: b.w * (1 + 2 * k), h: b.h * (1 + 2 * k) });
const inside = (b, w, h) => Math.max(0, Math.min(b.x + b.w, w) - Math.max(b.x, 0)) * Math.max(0, Math.min(b.y + b.h, h) - Math.max(b.y, 0)) / (b.w * b.h);
const moved = (b, x, y, sx = 1, sy = sx) => ({ x: b.x + b.w / 2 + x - b.w * sx / 2, y: b.y + b.h / 2 + y - b.h * sy / 2, w: b.w * sx, h: b.h * sy });

export const T = { mixC: 0.25, learn: 0.8, learnC: 0.8, good: 0.24, poor: 0.13, again: 0.3, home: 0.3, zp: 1, zl: 1, zc: 2.4, zt: 0.9, zs: 1.05, zg: 0.4, zk: 0.7, lows: 8, zr: 0.5, zu: 0.7, ut: 300, rest: 0.1, sc: 0.3 };
export class Track {
  // box: { x, y, w, h } in points of the picture it was seen in.
  constructor(p, box) {
    this.p = levels(p); this.box = { ...box }; this.first = look(p, wide(box)); this.over = this.first.flat && !this.colored(p, box); this.on = true; this.lost = 0; this.t = 0; this.v = [0, 0]; this.low = 0; this.score = 1; this.usual = 1.4; this.start = [box.w, box.h];
    this.num = Array.from({ length: F * 2 }, () => new Float32Array(CC)); this.den = new Float32Array(CC); this.hue = both(); this.now = this.first; cut(this.p, this.box); features(); this.train(1, 1); this.num0 = this.num.map(a => a.slice()); this.den0 = this.den.slice(); this.hue0 = { fg: this.hue.fg.slice(), bg: this.hue.bg.slice() };
  }
  // A thing without any pattern can still have a color of its own.
  colored(p, b) { cut(levels(p), b); count(spare); let s = 0; for (let i = 0; i < HS; i++) s += Math.min(spare.fg[i], spare.bg[i]); return s < 0.35; }
  // Learns what is in the window now.
  train(a, c) {
    const [yr, yi] = wish, k = 1 - a; for (let f = 0; f < F; f++) { const nr = this.num[f * 2], ni = this.num[f * 2 + 1], n0 = this.num0?.[f * 2], n1 = this.num0?.[f * 2 + 1], xr = zr[f], xi = zi[f]; if (n0) for (let i = 0; i < CC; i++) { nr[i] += (n0[i] - nr[i]) * a * T.home; ni[i] += (n1[i] - ni[i]) * a * T.home; } for (let i = 0; i < CC; i++) { nr[i] = nr[i] * k + a * (xr[i] * yr[i] + xi[i] * yi[i]); ni[i] = ni[i] * k + a * (xr[i] * yi[i] - xi[i] * yr[i]); } }
    const d = this.den; for (let i = 0; i < CC; i++) { let s = 0; for (let f = 0; f < F; f++) s += zr[f][i] ** 2 + zi[f][i] ** 2; if (this.den0) d[i] += (this.den0[i] - d[i]) * a * T.home; d[i] = d[i] * k + a * s; }
    count(spare); const { fg, bg } = this.hue; for (let i = 0; i < HS; i++) { fg[i] += (spare.fg[i] - fg[i]) * c; bg[i] += (spare.bg[i] - bg[i]) * c; }
  }
  // Where the thing is in the window around b: how far from its middle, how surely (peak), and how much of its color is there.
  find(L, b) {
    cut(L, b); features(); const [rr, ri] = resp, d = this.den; rr.fill(0); ri.fill(0); for (let f = 0; f < F; f++) { const nr = this.num[f * 2], ni = this.num[f * 2 + 1], xr = zr[f], xi = zi[f]; for (let i = 0; i < CC; i++) { rr[i] += nr[i] * xr[i] - ni[i] * xi[i]; ri[i] += nr[i] * xi[i] + ni[i] * xr[i]; } }
    for (let i = 0; i < CC; i++) { const q = 1 / ((d[i] + 0.6) * CC); rr[i] *= q; ri[i] *= q; } fft(rr, ri, 1);
    const { fg, bg } = this.hue; for (let i = 0; i < M * M; i++) { const t = tone(i), a = fg[t], c = bg[t]; prob[i] = (a + 0.0005) / (a + c + 0.001); } for (let y = 0; y < M; y++) { let s = 0; for (let x = 0; x < M; x++) { s += prob[y * M + x]; sums[(y + 1) * (M + 1) + x + 1] = sums[y * (M + 1) + x + 1] + s; } }
    const S = INBOX | 0, o = (M - S) >> 1, col = (x, y) => { const X = clamp(o + x, 0, M - S), Y = clamp(o + y, 0, M - S), W = M + 1; return (sums[(Y + S) * W + X + S] - sums[Y * W + X + S] - sums[(Y + S) * W + X] + sums[Y * W + X]) / (S * S); };
    let top = -9, tx = 0, ty = 0; const E = C / 2 - 3, val = (x, y) => rr[((y + C) % C) * C + (x + C) % C] * (1 - T.mixC) + T.mixC * (col(x * 2, y * 2) - 0.5); for (let y = -E; y <= E; y++) for (let x = -E; x <= E; x++) { const s = val(x, y); if (s > top) { top = s; tx = x; ty = y; } }
    const bend = (a, m, c) => { const q = a - 2 * m + c; return q < -1e-6 ? clamp((a - c) / (2 * q), -0.5, 0.5) : 0; }, peak = rr[((ty + C) % C) * C + (tx + C) % C], u = PAD / C;
    return { x: (tx + bend(val(tx - 1, ty), top, val(tx + 1, ty))) * u * b.w, y: (ty + bend(val(tx, ty - 1), top, val(tx, ty + 1))) * u * b.h, peak, col: col(tx * 2, ty * 2), top };
  }
  // The next picture. Gives the box, or null while the thing cannot be seen. `over`: it is gone for good.
  step(p, t = 0) {
    if (this.over) return null; const L = levels(p), was = this.p, dt = clamp(t - this.t, 10, 200); this.p = L; this.t = t; if (!this.on) return this.search(L, t);
    const b = this.box, go = this.v.map(v => v * dt), flow = this.flow(was, L, b, go); let n, f;
    if (flow) { n = moved(b, flow.x, flow.y, flow.sx, flow.sy); f = this.find(L, n); }
    if (!f || f.peak < T.good + 0.06) for (const g of [[0, 0], go]) { const m = moved(b, g[0], g[1]), q = this.find(L, m); if (!f || q.top > f.top + 0.03) { n = m; f = q; } if (Math.hypot(...go) < 0.15 * Math.min(b.w, b.h)) break; }
    // The corners are exact but may slide off slowly. The filter does not slide, but is a little rough.
    const k = flow && f.peak > T.good && Math.hypot(f.x / n.w, f.y / n.h) < 0.12 ? 0.25 : 1; n = moved(n, f.x * k, f.y * k);
    const seen = look(p, wide(n)), old = alike(seen, this.first), like = Math.max(old, alike(seen, this.now)); 
    const z = this.score = T.zp * f.peak + T.zl * like + T.zc * (f.col - 0.5), sure = f.peak > T.poor && z > T.zk && z > this.usual * T.zr;
    if (n.w < 7 || n.h < 7 || n.w > p.w * 1.7 || n.h > p.h * 1.7 || inside(n, p.w, p.h) < 0.35) return this.gone(t);
    if (!sure) { if (f.peak < T.poor || z < T.zg || ++this.low > T.lows) return this.gone(t); } else this.low = 0;
    if (sure && (!flow || (this.beat = (this.beat || 0) + 1) % 3 === 0)) n = this.size(L, n, f);
    { const q = Math.pow((n.w / n.h) / (this.start[0] / this.start[1]), T.rest * dt / 33); n = moved(n, 0, 0, 1 / Math.sqrt(q), Math.sqrt(q)); } const a = 0.5; this.v = [(this.v[0] * a + (n.x + n.w / 2 - b.x - b.w / 2) / dt * (1 - a)), (this.v[1] * a + (n.y + n.h / 2 - b.y - b.h / 2) / dt * (1 - a))]; this.box = n;
    this.usual += (z - this.usual) * Math.min(1, dt / T.ut); if (sure && f.peak > T.good && z > T.zt && z > this.usual * T.zu && inside(n, p.w, p.h) > 0.85) { cut(L, n); features(); if (like > 0.8 && (this.turn = (this.turn || 0) + 1) % 8 === 0) this.now = seen; this.train(T.learn * dt / 1000 * clamp(f.peak * 2, 0.5, 1.5), T.learnC * dt / 1000); }
    return this.box;
  }
  // Where the box will be a moment later, going on as it does now.
  ahead(ms) { const b = this.box, q = Math.min(ms, 120), most = 0.4; return { ...b, x: b.x + clamp(this.v[0] * q, -most * b.w, most * b.w), y: b.y + clamp(this.v[1] * q, -most * b.h, most * b.h) }; }
  // How the corners moved: the middle one of all, and how much farther apart they are now, sideways and up and down.
  flow(was, L, b, go) {
    let pts = corners(was[0], wide(b, -0.1)); if (pts.length < 8) pts = corners(was[0], wide(b, 0.02)); if (pts.length < 6) return null; const good = [];
    for (const [x, y] of pts) { const f = follow(was, L, x, y, go[0], go[1]); if (!f) continue; const r = follow(L, was, f[0], f[1], x - f[0], y - f[1]); if (r && Math.hypot(r[0] - x, r[1] - y) < 0.7) good.push([x, y, f[0] - x, f[1] - y]); } if (good.length < 6 || good.length < pts.length * 0.3) return null;
    let x = median(good.map(g => g[2])), y = median(good.map(g => g[3])); const near = good.filter(g => Math.hypot(g[2] - x, g[3] - y) < 1 + 0.12 * Math.max(b.w, b.h)); if (near.length < 5 || near.length < good.length * 0.5) return null;
    const ratio = (i, d) => { const r = []; for (let a = 0; a < near.length; a++) for (let c = a + 1; c < near.length; c++) { const q = near[c][i] - near[a][i]; if (Math.abs(q) > d) r.push(1 + (near[c][i + 2] - near[a][i + 2]) / q); } return r.length > 5 ? clamp(median(r), 0.88, 1.13) : 1; };
    // Each corner says where the middle of the box went, once it is known how much everything grew.
    let sx = ratio(0, b.w * 0.2), sy = ratio(1, b.h * 0.2); if (near.length < 14) sx = sy = Math.sqrt(sx * sy); const cx = b.x + b.w / 2, cy = b.y + b.h / 2; x = median(near.map(g => g[2] - (g[0] - cx) * (sx - 1))); y = median(near.map(g => g[3] - (g[1] - cy) * (sy - 1))); return { x, y, sx, sy, n: near.length };
  }
  // Without corners: does it fit better a little bigger or smaller?
  size(L, n, f) {
    const ways = [[1.05, 1.05], [0.95, 0.95], [1.06, 1], [0.94, 1], [1, 1.06], [1, 0.94]], i = this.way = ((this.way || 0) + 1) % 3; let best = n, top = f.peak + 0.01; for (const [x, y] of ways.slice(i * 2, i * 2 + 2)) { const m = moved(n, 0, 0, x, y), q = this.find(L, m); if (q.peak > top) { top = q.peak; best = m; } } return best;
  }
  gone(t) { this.on = false; this.lost = t; this.low = 0; this.next = 0; return null; }
  // Looks for the thing in the whole picture: first where its colors are, then the filter says whether it is there.
  search(L, t) {
    if (t - this.lost > WAIT) { this.over = true; return null; } if (t < (this.next || 0)) return null; this.next = t + 100; const p = L[0], { w, h } = this.box, spots = [{ ...this.box }], step = [Math.max(6, w * 0.55), Math.max(6, h * 0.55)];
    this.turn = (this.turn || 0) + 1; const all = []; for (let y = step[1] * 0.3; y < p.h; y += step[1]) for (let x = step[0] * 0.3; x < p.w; x += step[0]) all.push({ x: x - w / 2, y: y - h / 2, w, h, s: this.tint(L, x, y, w, h) }); all.sort((a, b) => b.s - a.s); spots.push(...all.slice(0, 7)); for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) spots.push(moved(this.box, i * w * 0.7, j * h * 0.7));
    let top = null, second = -1; for (const s of spots) { const f = this.find(L, s), n = moved(s, f.x, f.y); if (inside(n, p.w, p.h) < 0.5) continue; f.top = f.peak + T.sc * (f.col - 0.5); if (!top || f.top > top.f.top) { if (top && Math.hypot(top.n.x - n.x, top.n.y - n.y) > 0.5 * w) second = top.f.peak; top = { f, n }; } else if (Math.hypot(top.n.x - n.x, top.n.y - n.y) > 0.5 * w) second = Math.max(second, f.peak); }
    if (!top) return null; const f = this.find(L, top.n); const m = moved(top.n, f.x, f.y), seen = look(p, wide(m)), like = Math.max(alike(seen, this.first), alike(seen, this.now)); if (f.peak < T.again || T.zp * f.peak + T.zl * like + T.zc * (f.col - 0.5) < T.zs || second > f.peak * 0.8) return null; this.box = moved(top.n, f.x, f.y); this.on = true; this.v = [0, 0]; this.low = 3; this.score = f.peak; return this.box;
  }
  // How much of the thing's color is around a place, from 16 points.
  tint(L, x, y, w, h) { const p = L[Math.min(1, L.length - 1)], k = p.w / L[0].w, { fg, bg } = this.hue; let s = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const X = clamp((x + (i - 1.5) * w * 0.2) * k | 0, 0, p.w - 1), Y = clamp((y + (j - 1.5) * h * 0.2) * k | 0, 0, p.h - 1), n = Y * p.w + X, a = clamp((p.d[n] / 256 * HB) | 0, 0, HB - 1), b = clamp(((p.u[n] + 128) / 256 * HB) | 0, 0, HB - 1), c = clamp(((p.v[n] + 128) / 256 * HB) | 0, 0, HB - 1), q = (a * HB + b) * HB + c; s += (fg[q] + 0.0005) / (fg[q] + bg[q] + 0.001); } return s; }
}
