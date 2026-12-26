// The galaxy on Home, as pixel art: High John is the black hole, each lead is a sun, their agents are planets, and the staff circle him closely.
// Every picture is made of whole pixels from one small palette: about 360 x 230 of them, shown larger without smoothing. The names are normal
// text on top (galaxy-home.js). Nothing here touches the page, so the pictures can be made beside it (galaxy-worker.js).
// The slow parts (how light bends round the black hole, the dust, the planet below) are worked out once for each size.
const TAU = Math.PI * 2, RAD = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), norm = v => { const m = Math.hypot(...v) || 1; return v.map(a => a / m); };
export const PALETTE = [/* black */ '#07070a', '#111114', '#1d1e22', /* gray to silver */ '#393a40', '#65676e', '#989aa2', '#d0d2d8', '#f7f6f2', /* gold */ '#33270f', '#79561d', '#b58933', '#e4b953', '#ffe7a6', /* bright gold, only for "needs your OK" */ '#ffc933'];
export const DEEP = 0.36; // how far the picture sinks into the background, 0 is not at all
export const RGB = PALETTE.map((h, k) => [1, 3, 5].map((i, c) => { const v = parseInt(h.slice(i, i + 2), 16); return Math.round(v + ([9, 8, 9][c] - v) * (k === 13 ? 0.06 : k < 3 ? 0 : k === 7 || k === 12 ? DEEP + 0.06 : DEEP)); })), SILVER = [3, 4, 5, 6, 7], GOLD = [8, 9, 10, 11, 12], DIM = [2, 3, 4, 5, 6], GREY = [2, 2, 3, 4, 4], ASK = 13;
const RAMP = { productivity: GOLD, development: SILVER, staff: DIM, guest: DIM, john: GOLD }, REST = { productivity: [8, 8, 9, 9, 10], development: [2, 3, 3, 4, 5], staff: GREY, guest: GREY }; // REST: nothing to do right now
const rand = s => () => { s = (s + 0x6D2B79F5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const PERM = new Uint8Array(512), VAL = new Float32Array(256); { const R = rand(9); for (let i = 0; i < 256; i++) { PERM[i] = i; VAL[i] = R(); } for (let i = 255; i > 0; i--) { const j = R() * (i + 1) | 0; [PERM[i], PERM[j]] = [PERM[j], PERM[i]]; } for (let i = 0; i < 256; i++) PERM[i + 256] = PERM[i]; }
const sm = t => t * t * (3 - 2 * t), step = (a, b, v) => sm(clamp((v - a) / (b - a)));
function noise(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z), A = PERM[X & 255], B = PERM[(X + 1) & 255], a0 = PERM[A + (Y & 255)], a1 = PERM[A + ((Y + 1) & 255)], b0 = PERM[B + (Y & 255)], b1 = PERM[B + ((Y + 1) & 255)], k = Z & 255, l = (Z + 1) & 255, m = (p, q, t) => p + (q - p) * t; return m(m(m(VAL[PERM[a0 + k]], VAL[PERM[b0 + k]], u), m(VAL[PERM[a1 + k]], VAL[PERM[b1 + k]], u), v), m(m(VAL[PERM[a0 + l]], VAL[PERM[b0 + l]], u), m(VAL[PERM[a1 + l]], VAL[PERM[b1 + l]], u), v), w); }
const fbm = (x, y, z, o = 3) => { let a = 0.5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); n += a; x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return s / n; };
const speck = (a, b) => { let n = Math.imul(a + 11, 374761393) + Math.imul(b + 3, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16 - 0.5), dith = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

// ---- the space: x to the right, y up, z away from you, in window points ----
const EYE = 1700, plane = (up, roll) => { const u = up * RAD, r = roll * RAD; return [[Math.cos(r), Math.sin(r), 0], [-Math.sin(r) * Math.sin(u), Math.cos(r) * Math.sin(u), Math.cos(u)]]; };
const DISC = plane(34, 4), CLOSE = [norm([1, 0.12, 0.1]), norm([-0.1, 1, 0.52])], ROUND = [366, 372], NEAR = [162, 250];
// Where each agent has its place. orbit: how far from the sun, at: where on the circle, in degrees. Found by trying a whole circle, so that nobody meets the dust round the black hole.
export const PLACES = {
  golem: { team: 'john' }, orchestrator: { team: 'productivity', lead: true }, titan: { team: 'development', lead: true },
  'assignment-bot': { team: 'productivity', look: 'land', seed: 3, size: 25, orbit: 128, at: 37 },
  'calendar-bot': { team: 'productivity', look: 'gas', seed: 11, size: 27, ring: true, orbit: 228, at: 106 },
  'rubric-chaser': { team: 'productivity', look: 'lava', seed: 21, size: 23, orbit: 178, at: 240 },
  gradebot: { team: 'productivity', look: 'rock', seed: 31, size: 24, orbit: 153, at: 168 },
  coach: { team: 'productivity', look: 'gas', seed: 47, size: 29, orbit: 253, at: 283 },
  'progress-report-bot': { team: 'productivity', look: 'rock', seed: 53, size: 22, orbit: 203, at: 319 },
  researcher: { team: 'development', look: 'land', seed: 61, size: 27, orbit: 153, at: 24 },
  writer: { team: 'development', look: 'gas', seed: 73, size: 28, ring: true, orbit: 253, at: 77 },
  codebot: { team: 'development', look: 'lava', seed: 83, size: 23, orbit: 128, at: 141 },
  planner: { team: 'development', look: 'rock', seed: 97, size: 22, orbit: 203, at: 221 },
  reviewer: { team: 'development', look: 'gas', seed: 101, size: 26, orbit: 228, at: 262 },
  operator: { team: 'development', look: 'land', seed: 113, size: 25, orbit: 178, at: 311 },
  chronos: { team: 'staff', look: 'rock', seed: 127, size: 23, at: 90 },
  eshu: { team: 'staff', look: 'rock', seed: 131, size: 23, at: 232 },
  gidbot: { team: 'staff', look: 'rock', seed: 139, size: 23, at: 308 }
};
// Agents the owner added, and Hermes: they circle further out, on both sides, where no team passes. Side, distance and angle of each place,
// the emptiest first, found by trying a whole circle.
const OUTER = [[1, 500, -0.05], [-1, 500, 0.6], [-1, 500, -0.5], [1, 500, 0.2], [1, 360, 0], [-1, 380, -0.6], [1, 500, -0.25], [-1, 500, 0.45]];
export const GUESTS = OUTER.length;
const on = (c, [e1, e2], [r1, r2], a) => [0, 1, 2].map(i => c[i] + r1 * Math.cos(a) * e1[i] + r2 * Math.sin(a) * e2[i]);
export function place(agents, turn = 0) {
  const big = Math.PI + turn * TAU + 0.06, /* the systems lie flatter while they pass the black hole, so their planets keep clear of it */ open = Math.abs(Math.cos(big)), tilt = 24 + (50 - 24) * open * open, wide = 0.68 + (1 - 0.68) * open, LEFT = plane(tilt, -10 * open), RIGHT = plane(tilt, 10 * open), suns = { productivity: on([0, 0, 0], DISC, ROUND, big), development: on([0, 0, 0], DISC, ROUND, big + Math.PI) };
  return agents.map(a => { if (a.team === 'john') return { a, w: [0, 0, 0], r: 38 }; if (a.lead) return { a, w: suns[a.team], r: 40 }; if (a.team === 'guest') { const [side, r, off] = OUTER[a.slot % OUTER.length], th = big + side * (Math.PI / 2 + off); return { a, w: on([0, 0, 0], DISC, [r, r], th), r: a.size * 1.02, c: [0, 0, 0], basis: DISC, rad: [r, r], th }; } const staff = a.team === 'staff', c = staff ? [0, 0, 0] : suns[a.team], basis = staff ? CLOSE : a.team === 'productivity' ? LEFT : RIGHT, rad = staff ? NEAR : [a.orbit * wide, a.orbit * wide], th = a.at * RAD + turn * TAU * (staff ? 1 : 2); return { a, w: on(c, basis, rad, th), r: a.size * 1.02, c, basis, rad, th }; });
}
export const camera = (cx, cy) => ([x, y, z]) => { const k = EYE / (EYE + z); return { x: cx + x * k, y: cy - y * k, k, z }; };

// ---- worked out once ----
function bend(P) { // the paths of light round the black hole, one for each pixel
  const RS = 14, w = 2 * Math.round(262 / P), h = 2 * Math.round(136 / P), hits = new Float32Array(w * h * 6), fell = new Uint8Array(w * h), up = 12 * RAD, D = 40, IN = 2.9, OUT = 12, cam = [0, Math.sin(up) * D, -Math.cos(up) * D], f = [0, -Math.sin(up), Math.cos(up)], U = [0, Math.cos(up), Math.sin(up)], roll = -5 * RAD;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const sx = (i + 0.5 - w / 2) * P / RS, sy = -(j + 0.5 - h / 2) * P / RS, X = sx * Math.cos(roll) - sy * Math.sin(roll), Y = sx * Math.sin(roll) + sy * Math.cos(roll); let p = cam.slice(), v = norm([X / D, f[1] + Y / D * U[1], f[2] + Y / D * U[2]]), n = 0; const L = [p[1] * v[2] - p[2] * v[1], p[2] * v[0] - p[0] * v[2], p[0] * v[1] - p[1] * v[0]], h2 = L[0] ** 2 + L[1] ** 2 + L[2] ** 2;
    for (let s = 0; s < 600; s++) { const r2 = p[0] ** 2 + p[1] ** 2 + p[2] ** 2, r = Math.sqrt(r2); if (r < 1) { fell[j * w + i] = 1; break; } if (r > D + 6) break; const dt = Math.max(0.02, Math.min(1.6, (r - 0.9) * 0.09)), q = -1.5 * h2 / (r2 * r2 * r) * dt; v = [v[0] + p[0] * q, v[1] + p[1] * q, v[2] + p[2] * q]; const o = p; p = [p[0] + v[0] * dt, p[1] + v[1] * dt, p[2] + v[2] * dt]; if (o[1] * p[1] < 0 && n < 3) { const m = o[1] / (o[1] - p[1]), x = o[0] + (p[0] - o[0]) * m, z = o[2] + (p[2] - o[2]) * m, rr = Math.hypot(x, z); if (rr > IN && rr < OUT) { hits[(j * w + i) * 6 + n * 2] = rr; hits[(j * w + i) * 6 + n * 2 + 1] = Math.atan2(z, x); n++; } } } }
  return { w, h, hits, fell, IN, OUT };
}
const MA = 720, MR = 200, FAR = 800, arm = r => -1.75 * Math.log(r / 366);
function dust() { // how thick the galaxy's dust is, by distance and angle; it turns as a whole
  const d = new Float32Array(MA * MR); for (let j = 0; j < MR; j++) { const r = 40 + (j + 0.5) / MR * (FAR - 40); for (let i = 0; i < MA; i++) { const a = i / MA * TAU; let near = 9; for (const s of [0, Math.PI]) { const q = Math.abs(((a - arm(r) - s) % TAU + TAU * 1.5) % TAU - Math.PI); near = Math.min(near, q); } const w = 0.5, cloud = fbm(Math.cos(a) * r / 62 + 20, Math.sin(a) * r / 62 + 20, 3, 4), fine = fbm(Math.cos(a) * r / 21 + 50, Math.sin(a) * r / 21 + 50, 8, 3); d[j * MA + i] = (Math.exp(-((near / w) ** 2)) * (0.15 + 1.5 * (cloud - 0.22)) + 0.18 * (cloud - 0.3)) * (0.55 + fine * 0.9) * (1 - step(480, FAR, r)) + 0.55 * Math.exp(-((r / 190) ** 2)) * (0.6 + fine * 0.6); } } return d;
}
let once = null;
function prepare(W, H, P, cx, cy) {
  if (once && once.W === W && once.H === H && once.P === P && once.cx === cx && once.cy === cy) return once; const w = Math.ceil(W / P), h = Math.ceil(H / P), sky = new Uint8Array(w * h), land = new Uint8Array(w * h), R = rand(4242);
  for (let i = 0; i < w * h * 0.0068; i++) { const b = R(); sky[(R() * h | 0) * w + (R() * w | 0)] = b < 0.55 ? 3 : b < 0.85 ? 4 : b < 0.97 ? 5 : 7; }
  const plus = Array.from({ length: 13 }, () => [R() * w | 0, 16 + R() * (h * 0.8) | 0, R()]);
  // Golem's planet at the bottom right: dark water, silver land, gold rim and city lights
  const pr = Math.max(W * 0.42, H * 0.68) / P, px = w * 1.07, py = h * 0.745 + pr; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const nx = (x + 0.5 - px) / pr, ny = -(y + 0.5 - py) / pr, q = nx * nx + ny * ny; if (q > 1) continue; const nz = Math.sqrt(1 - q), n = fbm(nx * 3.1 + 4, ny * 3.1 + 7, nz * 3.1 + 2, 5), deep = (1 - Math.sqrt(q)) * pr; let c = deep < 1.1 ? 10 : deep < 2.4 ? 9 : n > 0.53 ? (n + dith(x, y) * 0.05 > 0.585 ? 4 : 3) : n + dith(x, y) * 0.06 > 0.47 ? 2 : 1; if (deep > 6 && n > 0.54 && fbm(nx * 17, ny * 17, 5, 2) > 0.57 && R() < 0.13) c = 10; sky[y * w + x] = c; land[y * w + x] = 1; }
  // where each pixel looks on the galaxy's disc
  const [e1, e2] = DISC, n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], rr = new Float32Array(w * h), aa = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = (x + 0.5) * P - cx, Y = cy - (y + 0.5) * P, s = X * n[0] + Y * n[1], z = -s / (n[2] + s / EYE), k = 1 + z / EYE, p = [X * k, Y * k, z], u = p[0] * e1[0] + p[1] * e1[1] + p[2] * e1[2], v = p[0] * e2[0] + p[1] * e2[1] + p[2] * e2[2]; rr[y * w + x] = k > 0.2 && k < 5 ? Math.hypot(u, v) : 1e4; aa[y * w + x] = Math.atan2(v, u); }
  const S = rand(31), stars = Array.from({ length: 1500 }, (_, i) => { const r = 70 + 640 * Math.pow(S(), 0.8), loose = S() < 0.3; return { r, a: loose ? S() * TAU : arm(r) + (i % 2) * Math.PI + (S() + S() + S() - 1.5) * 0.55, y: (S() - 0.5) * 24, b: S(), p: S() }; });
  return once = { W, H, P, cx, cy, w, h, sky, land, plus, rr, aa, dust: dust(), stars, hole: bend(P), out: new Uint8Array(w * h) };
}

// ---- one picture ----
// ships: spaceships, each with how far it is from its planet. leads: thin lines to names that had to move away. glow: how loud High John speaks, 0 to 1.
export function pixels(W, H, { agents, turn = 0, time = 0, cx, cy, P = 4, ships = [], leads = [], glow = 0 }) {
  const O = prepare(W, H, P, cx, cy), { w, h, out, rr, aa } = O, see = camera(cx, cy), put = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) out[y * w + x] = c; };
  out.set(O.sky); const base = Math.PI + turn * TAU, beat = time / 1.6;
  // dust: a few flat tones, mixed by a fixed pattern of pixels. Each arm carries a little of its team's tone
  for (let k = 0; k < w * h; k++) { const r = rr[k]; if (r > FAR || r < 40 || O.land[k]) continue; const a = ((aa[k] - base) % TAU + TAU) % TAU, x = k % w, y = k / w | 0, d = O.dust[Math.min(MR - 1, (r - 40) / (FAR - 40) * MR | 0) * MA + Math.min(MA - 1, a / TAU * MA | 0)] + dith(x, y) * 0.17; if (d < 0.2) continue; const core = r < 165, one = Math.cos(a - arm(r)) > 0; out[k] = d < 0.33 ? 1 : d < 0.52 ? 2 : d < 0.74 ? (core || one ? 8 : 3) : core ? (dith(x, y) > 0.2 ? 9 : 8) : one ? 8 : 3; }
  for (const s of O.stars) { const q = on([0, 0, 0], DISC, [s.r, s.r], s.a + base); q[1] += s.y; const p = see(q); if (!O.land[(p.y / P | 0) * w + (p.x / P | 0)]) put(p.x / P | 0, p.y / P | 0, s.b > 0.95 ? 6 : s.b > 0.7 ? 5 : 4); }
  for (const [x, y, b] of O.plus) { const on2 = Math.sin(time * 0.35 + b * 20) > -0.2; if (O.sky[y * w + x] > 7) continue; put(x, y, 7); if (on2) { put(x - 1, y, 5); put(x + 1, y, 5); put(x, y - 1, 5); put(x, y + 1, 5); } }
  const bodies = place(agents, turn).map(b => { const p = see(b.w); return { ...b, p, R: b.r * p.k, X: Math.round(p.x / P), Y: Math.round(p.y / P), n: Math.max(4, Math.round(b.r * p.k / P * 2) / 2), ramp: b.a.state === 'off' ? GREY : b.a.state === 'idle' && REST[b.a.team] && !b.a.lead ? REST[b.a.team] : RAMP[b.a.team] }; }), parts = [];
  // orbits: dots on the far side, a line on the near side, and a bright tail that shows the way
  const orbit = (c, basis, rad, th, ramp, { tail = 1.7, quiet = false, back = 120 }) => { const n = 900, seen = new Set(); let z0 = -1e9, z1 = 1e9; const pts = []; for (let i = 0; i < n; i++) { const p = see(on(c, basis, rad, th - i / n * TAU)); z0 = Math.max(z0, p.z); z1 = Math.min(z1, p.z); pts.push([p.x / P | 0, p.y / P | 0, p.z, i / n * TAU]); }
    const far = [], close = []; for (const [x, y, z, b] of pts) { const key = y * 4096 + x; if (seen.has(key)) continue; seen.add(key); const t = tail ? 1 - b / tail : -1, near = z < (z0 + z1) / 2; if (t > 0) { const lv = t > 0.72 ? 3 : t > 0.38 ? 2 : 1; (z + back > 0 ? far : close).push([x, y, ramp[lv], z + back]); } else if (!quiet && (near || (x + y) % 3 === 0)) (z + back > 0 ? far : close).push([x, y, near ? ramp[0] === 2 ? 2 : ramp[0] : ramp[0] === 2 ? 3 : ramp[0], z + back]); }
    for (const g of [far, close]) { g.sort((a, b) => b[3] - a[3]); for (let i = 0; i < g.length; i += 24) { const s = g.slice(i, i + 24); parts.push({ z: s[0][3], draw() { for (const [x, y, k] of s) put(x, y, k); } }); } } };
  const big = Math.PI + turn * TAU + 0.06; orbit([0, 0, 0], DISC, ROUND, big, SILVER, { tail: 1.5, back: 400 }); orbit([0, 0, 0], DISC, ROUND, big + Math.PI, SILVER, { tail: 1.5, quiet: true, back: 400 });
  for (const b of bodies) if (b.c) orbit(b.c, b.basis, b.rad, b.th, b.a.state === 'asks' ? [ASK, ASK, ASK, ASK] : b.ramp, { tail: ['idle', 'off'].includes(b.a.state) ? 0 : b.a.team === 'staff' ? 0.9 : b.a.team === 'guest' ? 0.35 : 1.6, quiet: b.a.state === 'asks' || b.a.team === 'guest' || (b.a.team === 'staff' && b.a.id !== 'chronos') }); for (const b of bodies) if (b.a.state === 'asks' && b.c) orbit(b.c, b.basis, b.rad, b.th, b.ramp, { tail: 0, back: 175 });

  const disc = (X, Y, n, fn) => { const m = Math.ceil(n); for (let y = -m; y <= m; y++) for (let x = -m; x <= m; x++) { const u = x / n, v = -y / n, q = u * u + v * v; if (x * x + y * y > (n + 0.15) * (n + 0.15)) continue; const c = fn(u, v, Math.sqrt(Math.max(0, 1 - Math.min(1, q))), X + x, Y + y); if (c >= 0) put(X + x, Y + y, c); } };
  const ring = (X, Y, r, c, a0 = 0, a1 = TAU) => { const seen = new Set(); for (let i = 0; i < 260; i++) { const a = a0 + (a1 - a0) * i / 260, x = Math.round(X + Math.cos(a) * r), y = Math.round(Y + Math.sin(a) * r), k = y * 4096 + x; if (!seen.has(k)) { seen.add(k); put(x, y, c); } } };
  const saturn = (b, front) => { const t = b.a.team === 'productivity' ? -0.4 : 0.36, c = Math.cos(t), s = Math.sin(t); for (const [f, k] of [[1.55, 3], [1.85, 2]]) for (let i = 0; i <= 200; i++) { const a = (front ? 0 : Math.PI) + i / 200 * Math.PI, u = Math.cos(a) * b.n * f, v = Math.sin(a) * b.n * f * 0.3; put(Math.round(b.X + u * c - v * s), Math.round(b.Y + u * s + v * c), b.ramp[front ? k : k - 1]); } };
  const sprite = (X, Y, rows, c) => rows.forEach((row, y) => [...row].forEach((q, x) => { if (q === '#') put(X + x, Y + y, c); }));
  for (const b of bodies) parts.push({ z: b.w[2], draw() {
    const { a, X, Y, n, ramp } = b;
    if (a.team === 'john') { // dust that falls round the hole: loose grains on their own rings, the inner ones faster, in slow drifting clouds
      const { w: bw, h: bh, hits, fell, IN } = O.hole; for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const k = j * bw + i; let c = -1; for (let q = 0; q < 3 && c < 0; q++) { const r = hits[k * 6 + q * 2]; if (!r) break; const an = hits[k * 6 + q * 2 + 1], t = (r - IN) / 9.1, band = Math.floor(r * 5.2), cells = Math.round(band * 3.3), cell = ((Math.floor((an + time * 0.135 * Math.pow(band / 15.6, -1.5)) / TAU * cells) % cells) + cells) % cells, g = speck(band, cell), g2 = speck(cell + 7, band * 3 + 1);
          const th = an + time * 0.035, cloud = fbm(Math.cos(th) * r * 0.62 + 20, Math.sin(th) * r * 0.62 + 20, 4, 3), wisp = fbm(Math.cos(th) * r * 1.5 + 60, Math.sin(th) * r * 1.5 + 60, r * 0.8, 2), side = 1 - 0.3 * Math.cos(an);
          const thick = step(-0.02, 0.05, t) * (Math.exp(-((t / 0.44) ** 2)) * 0.86 + 0.13 * (1 - step(0.6, 1, t))) * (0.22 + 1.5 * step(0.26, 0.72, cloud * 0.62 + wisp * 0.38)) * side; // how much dust is here
          if (g < thick) { const light = (1.12 + glow * 0.5 - t * 1.35) * side + (g2 - 0.5) * 1.05; c = light > 1.18 ? 12 : light > 0.72 ? 11 : light > 0.34 ? 10 : light > 0.02 ? 9 : 8; } else if (thick + dith(i, j) * 0.5 > 0.52) c = 8; }
        if (c >= 0) put(X - bw / 2 + i, Y - bh / 2 + j, c); else if (fell[k]) put(X - bw / 2 + i, Y - bh / 2 + j, 0); } return; }
    if (a.lead) { // a sun: boiling light in flat tones, with short rays that breathe
      const hot = [ramp[1], ramp[2], ramp[3], ramp[4]]; for (let y = -n * 2.4 | 0; y <= n * 2.4; y++) for (let x = -n * 2.4 | 0; x <= n * 2.4; x++) { const d = Math.hypot(x, y); if (d < n || d > n * 2.35) continue; const g = Math.pow(1 - (d - n) / (n * 1.35), 1.7) + dith(X + x, Y + y) * 0.5; if (g > 0.72) put(X + x, Y + y, ramp[1]); else if (g > 0.3) put(X + x, Y + y, ramp[0]); }
      for (let i = 0; i < 12; i++) { const an = i / 12 * TAU + 0.13, l = n + 2.5 + (i % 2 ? 2 : 4.5) + 1.5 * Math.sin(time * 0.25 + i * 2.1); for (let d = n + 1.6; d < l; d++) put(Math.round(X + Math.cos(an) * d), Math.round(Y + Math.sin(an) * d), d > l - 2 ? ramp[2] : ramp[3]); }
      const cs = Math.cos(turn * TAU * 2), sn = Math.sin(turn * TAU * 2); disc(X, Y, n, (u, v, z, x, y) => { const g = fbm((u * cs + z * sn) * 3.6 + 6, v * 3.6 + 6, (z * cs - u * sn) * 3.6 + 6, 2), e = (g - 0.42) * 1.5 + z * 0.78 + dith(x, y) * 0.12; return hot[e < 0.36 ? 0 : e < 0.66 ? 1 : e < 0.94 ? 2 : 3]; }); if (a.state === 'asks') { ring(X, Y, n + 6, ASK); sprite(X + Math.round(n) + 7, Y - Math.round(n) - 4, ['##', '##', '##', '..', '##'], ASK); } return; }
    // a planet: day and night in flat tones, its own surface, a dark edge that lifts it off the dust
    const L = norm([b.c[0] - b.w[0], b.c[1] - b.w[1], -(b.c[2] - b.w[2]) + b.r * 5]), S = a.seed * 1.7, sp = turn * TAU * 3 + a.seed, cs = Math.cos(sp), sn = Math.sin(sp); disc(X, Y, n + 1.2, () => 0); if (a.ring) saturn(b, false);
    disc(X, Y, n, (u, v, z, x, y) => { const vv = v * 0.94 - u * 0.34, uu = u * 0.94 + v * 0.34, U = uu * cs + z * sn, Z = z * cs - uu * sn; let t = 0;
      if (a.look === 'gas') { const q = Math.sin((vv * 5.4 + (fbm(U * 1.6 + S, vv * 2 + S, Z * 1.6, 2) - 0.5) * 1.6) * 1.75 + S); t = q > 0.35 ? 0.9 : q < -0.45 ? -0.8 : 0; } else if (a.look === 'land') { const q = fbm(U * 1.9 + S, vv * 1.9 + S, Z * 1.9 + S, 3); t = q > 0.52 ? 1.05 : q > 0.47 ? 0 : -0.75; } else if (a.look === 'lava') { const q = Math.abs(fbm(U * 2.1 + S, vv * 2.1 + S, Z * 2.1 + S, 3) - 0.5); t = q < 0.035 ? 1.5 : q < 0.08 ? 0 : -0.6; } else { const q = fbm(U * 2.7 + S, vv * 2.7 + S, Z * 2.7 + S, 2); t = q > 0.6 ? 0.9 : q < 0.37 ? -1 : 0; }
      const nl = u * L[0] + v * L[1] + z * L[2], day = nl + dith(x, y) * 0.16, lit = day > 0.62 ? 2.7 : day > 0.22 ? 2 : day > -0.18 ? 1.2 : 0.55; return ramp[clamp(Math.round(lit + t * (day > -0.18 ? 0.8 : 0.45)), ['idle', 'off'].includes(a.state) ? 1 : 0, 4)]; }); if (a.ring) saturn(b, true);
    if (a.state === 'asks') { ring(X, Y, n + 3, ASK); sprite(X + Math.round(n) + 5, Y - Math.round(n) - 3, ['##', '##', '##', '..', '##'], ASK);  }
    else if (a.state === 'off') { const up = Math.floor(beat + a.seed) % 2; sprite(X + Math.round(n * 0.75), Y - Math.round(n) - 4 - up, ['####', '..#.', '.#..', '####'], 5); sprite(X + Math.round(n * 0.75) + 5, Y - Math.round(n) - 8 - up, ['###', '.#.', '###'], 4); }
  } });
  parts.sort((a, b) => b.z - a.z).forEach(p => p.draw());
  for (const l of leads) { const b = bodies.find(q => q.a.id === l.id); if (!b) continue; const d = Math.hypot(l.x, l.y) / P, n0 = b.n + (b.a.state === 'asks' ? 5 : 2.5), c = b.a.state === 'asks' ? ASK : b.ramp[2]; for (let t = n0; t < d; t++) put(Math.round(b.X + l.x / P / d * t), Math.round(b.Y + l.y / P / d * t), c); }
  // spaceships: one for each connection that is open right now, tied to its planet by a line with light running along it
  const SHIP = ['...oooo.......', '..oaaao.......', '..obbbaooooo..', 'offbbbbbbwwboo', 'offbbbbbbwwbbo', '..obbbaooooo..', '..oaaao.......', '...oooo.......'], SMALL = ['.oooo..', 'oabbao.', 'fbbbwbo', 'oabbao.', '.oooo..'];
  for (const s of ships) { const b = bodies.find(q => q.a.id === s.id); if (!b) continue; const bob = Math.sin(time * 0.7 + s.seed) > 0.3 ? 1 : 0, X = Math.round((b.p.x + s.dx) / P), Y = Math.round((b.p.y + s.dy) / P) + (s.size > 0.99 ? bob : 0), left = b.X < X, rows = s.size > 0.66 ? SHIP : s.size > 0.3 ? SMALL : ['b'];
    if (s.line > 0) { const dx = X - b.X, dy = Y - b.Y, d = Math.hypot(dx, dy), n0 = b.n + (b.a.team === 'john' ? 10 : b.a.ring ? 2 : 0.8), n1 = d - 5.5 * Math.abs(dx / d) - 1.5 * Math.abs(dy / d), m = Math.ceil((n1 - n0) * 1.5), seen = new Set(); let q = 0; for (let i = 0; i <= m * s.line; i++) { const t = n0 + (n1 - n0) * i / m, x = Math.round(b.X + dx / d * t), y = Math.round(b.Y + dy / d * t), k = y * 4096 + x; if (seen.has(k)) continue; seen.add(k); const run = ((q++ - time * 5) % 7 + 7) % 7; put(x, y, run < 1.2 ? 7 : run < 2.6 ? 12 : 11); } }
    const C = { o: 0, a: 5, b: 7, w: 11, f: Math.floor(time * 5 + s.seed) % 2 ? 11 : 10 }, w0 = rows[0].length; rows.forEach((row, y) => [...row].forEach((q, x) => { if (q !== '.') put(X + (left ? w0 - 1 - x : x) - (w0 >> 1), Y + y - (rows.length >> 1), C[q]); })); }
  return { w, h, out };
}

// ---- names ----
// Where each name goes. It hangs below its planet, tries other places round it when it would cover something, and only moves on when another
// place is clearly better. agents: with lines and w, the widths of name and lines. keep: what was picked before. Gives the middle of each name.
const STEPS = [0, 20, 44, 74, 110], ROUNDS = [[0, 1, 0], [0, -1, 260], [1, 0, 300], [-1, 0, 300], [0.55, 1, 160], [-0.55, 1, 160], [0.55, -1, 330], [-0.55, -1, 330], [1, 0.7, 280], [-1, 0.7, 280], [1, -0.7, 360], [-1, -0.7, 360]];
export function layout(W, H, { agents, turn = 0, cx, cy, keep = new Map(), top = 118, bottom = 842, left = 84 }) {
  const see = camera(cx, cy), box = (c, X, Y) => [X - c.bw, Y - c.bh, X + c.bw, Y + c.bh], cover = (a, b, m = 0) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]) + m) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]) + m), had = id => { if (!keep.has(id)) keep.set(id, {}); return keep.get(id); };
  const cards = place(agents, turn).map(b => { const p = see(b.w); return { b, a: b.a, p, R: b.r * p.k, k: had(b.a.id), bw: b.a.bw, bh: b.a.bh, john: b.a.team === 'john' }; }), solid = cards.map(({ p, R, john }) => { const w = john ? 84 : R + 3, h = john ? 42 : R + 3; return [p.x - w, p.y - h, p.x + w, p.y + h]; });
  for (const c of [...cards]) if (c.a.link) cards.push({ ...c, k: had(c.a.id + ' ship'), ship: true, bw: c.a.link.bw, under: Math.max(16, (c.a.link.nh || 8) + 6), bh: Math.max(24, (c.a.link.nh || 8) * 2 + 6), id: c.a.id });
  for (const c of cards) {
    const { p, R } = c, asks = c.a.state === 'asks', rx = c.john ? 92 : R + (asks ? 17 : c.a.ring ? 20 : 11), ry = c.john ? 52 : R + (asks ? 17 : 11); c.tries = [];
    if (c.ship) { // a spaceship keeps some distance, away from the sun if it can, and its line crosses nobody
      const s = c.b.c && see(c.b.c), away = s ? Math.atan2(-(p.y - s.y), p.x - s.x) : 0;
      for (const far of c.john ? [120, 140, 165] : [72, 88, 106, 126, 150, 176]) for (let n = 0; n < 16; n++) {
        const an = n / 16 * TAU, X = p.x + Math.cos(an) * (R + far + 8 * Math.abs(Math.cos(an))), off = Math.sin(an) > 0.25 ? -8 : 8, Y = p.y - Math.sin(an) * (R + far) + off, b = box(c, X, Y); let e = far * 5 + (Math.sin(an) < -0.6 ? 520 : 0) + 90 * (1 - Math.cos(an - away)) + (b[0] < left || b[2] > W - 8 || b[1] < top || b[3] > bottom ? 24000 : 0);
        solid.forEach((q, i) => { const o = cover(b, q, cards[i].john ? 44 : 8); if (o) e += 700 + o * 2; if (cards[i].b !== c.b) for (const m of [0.35, 0.5, 0.65, 0.8]) { const x = p.x + (X - p.x) * m, y = p.y + (Y - off - p.y) * m; if (x > q[0] && x < q[2] && y > q[1] && y < q[3]) { e += 420; break; } } }); c.tries.push({ id: far * 100 + n, X, Y, off, e, b });
      }
    } else for (const far of STEPS) for (const [n, [u, v, cost]] of ROUNDS.entries()) {
      const X = p.x + u * (rx + c.bw + far), Y = p.y + v * (ry + c.bh + far), XX = clamp(X, left + c.bw, W - 8 - c.bw), YY = clamp(Y, top + c.bh, bottom - c.bh), b = box(c, XX, YY); let e = cost + far * 9 + (Math.abs(X - XX) + Math.abs(Y - YY)) * 14;
      solid.forEach((q, i) => { const o = cover(b, q, 2); if (o) e += (cards[i] === c ? 3 : cards[i].john ? 0.55 : 1) * (o * 0.9 + 150); }); c.tries.push({ id: far * 100 + n, X: XX, Y: YY, e, b });
    }
    c.at = c.tries.find(t => t.id === c.k.pick) || (c.ship ? c.tries.reduce((a, t) => t.e < a.e ? t : a) : c.tries[0]); c.k.pick = c.at.id;
  }
  for (let round = 0; round < 7; round++) {
    let moved = false; for (const c of cards) {
      let best = null, low = 1e12; for (const t of c.tries) {
        let e = t.e - (t.id === c.k.pick ? 420 : 0); for (const o of cards) { if (o === c) continue; const q = cover(t.b, o.at.b, 5); if (q) e += q * 2.4 + (c.ship || o.ship ? 1500 : 420); if (c.ship && !o.ship) for (const m of [0.4, 0.55, 0.7, 0.85]) { const x = c.p.x + (t.X - c.p.x) * m, y = c.p.y + (t.Y - t.off - c.p.y) * m, z = o.at.b; if (x > z[0] && x < z[2] && y > z[1] && y < z[3]) { e += 420; break; } } if (e > low) break; }
        if (e < low) { low = e; best = t; }
      } if (best !== c.at) { c.at = best; moved = true; }
    } if (!moved) break;
  }
  let touch = 0; for (const c of cards) c.k.pick = c.at.id; for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) { const A = cards[i].at.b, B = cards[j].at.b, o = Math.min(Math.min(A[2], B[2]) - Math.max(A[0], B[0]) - 5, Math.min(A[3], B[3]) - Math.max(A[1], B[1]) - 4); touch = Math.max(touch, o); }
  const names = [], ships = []; for (const c of cards) {
    const { p, R, at } = c; if (c.ship) { ships.push({ id: c.id, x: at.X - p.x, y: at.Y - at.off - p.y, up: at.off < 0, X: at.X, Y: at.Y + (at.off > 0 ? c.under : -c.under) }); continue; }
    const x = clamp(p.x, at.X - c.bw, at.X + c.bw) - p.x, y = clamp(p.y, at.Y - c.bh, at.Y + c.bh) - p.y; names.push({ id: c.a.id, X: at.X, Y: at.Y, x: p.x, y: p.y, R: c.john ? 60 : R, lead: !c.john && Math.hypot(x, y) > R + 21 ? { id: c.a.id, x, y } : null });
  } return { names, ships, touch };
}
