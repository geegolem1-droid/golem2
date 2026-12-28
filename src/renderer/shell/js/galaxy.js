// The galaxy on Home, as pixel art: High John is the black hole, each lead is a sun, their agents are planets, and the staff circle him closely.
// Everything is made of large pixels from one small palette, but in layers, so that things can move between the pixels: the sky with the dust is one
// picture, and each sun, planet and ship is a small one of its own that glides over it. Nothing here touches the page: galaxy-worker.js lays the
// layers on top of each other, galaxy-home.js puts the names there. The owner can turn, tilt, zoom and move all of it; eyes() is where that happens.
// The slow parts (how light bends round the black hole, the dust, the planet in the corner) are worked out once.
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
const LEAN = 34, DISC = plane(LEAN, 4), SUNS = plane(42, 16), CLOSE = [norm([1, 0.12, 0.1]), norm([-0.1, 1, 0.52])], ROUND = [366, 372], NEAR = [162, 250];
// Where each agent has its place. orbit: how far from the sun, at: where on the circle, in degrees. up and roll: how its circle is tipped against
// the others, so that the galaxy has depth from every side. They were found by trying: as different as possible in space, but from the start view
// every circle still lies inside the next one. The Development system has seven distinct radii, including the Animation Agent's outer orbit. at was found by trying a whole turn, so that nobody covers another for long or meets the dust.
export const PLACES = {
  golem: { team: 'john' }, orchestrator: { team: 'productivity', lead: true }, titan: { team: 'development', lead: true },
  'assignment-bot': { team: 'productivity', look: 'land', seed: 3, size: 25, orbit: 128, up: -15, roll: -34, at: 148 },
  'calendar-bot': { team: 'productivity', look: 'gas', seed: 11, size: 27, ring: true, orbit: 228, up: 20, roll: -34, at: 72 },
  'rubric-chaser': { team: 'productivity', look: 'lava', seed: 21, size: 23, orbit: 178, up: -14, roll: -9, at: 188 },
  gradebot: { team: 'productivity', look: 'rock', seed: 31, size: 24, orbit: 153, up: -15, roll: -21, at: 20 },
  coach: { team: 'productivity', look: 'gas', seed: 47, size: 29, orbit: 253, up: 20, roll: 34, at: 272 },
  'progress-report-bot': { team: 'productivity', look: 'rock', seed: 53, size: 22, orbit: 203, up: 6, roll: 34, at: 228 },
  'investment-bot': { team: 'productivity', look: 'land', seed: 157, size: 24, orbit: 278, up: 28, roll: 0, at: 96 },
  researcher: { team: 'development', look: 'land', seed: 61, size: 27, orbit: 153, up: -15, roll: -22, at: 184 },
  writer: { team: 'development', look: 'gas', seed: 73, size: 28, ring: true, orbit: 253, up: 20, roll: -34, at: 320 },
  codebot: { team: 'development', look: 'lava', seed: 83, size: 23, orbit: 128, up: -15, roll: -34, at: 4 },
  planner: { team: 'development', look: 'rock', seed: 97, size: 22, orbit: 203, up: -1, roll: 34, at: 44 },
  reviewer: { team: 'development', look: 'gas', seed: 101, size: 26, orbit: 228, up: 20, roll: 34, at: 84 },
  operator: { team: 'development', look: 'land', seed: 113, size: 25, orbit: 178, up: 3, roll: 19, at: 228 },
  animation: { team: 'development', look: 'gas', seed: 149, size: 24, orbit: 278, up: 28, roll: -27, at: 272 },
  chronos: { team: 'staff', look: 'rock', seed: 127, size: 23, at: 68 },
  eshu: { team: 'staff', look: 'rock', seed: 131, size: 23, at: 260 },
  gidbot: { team: 'staff', look: 'rock', seed: 139, size: 23, at: 144 }
};
// Agents the owner added, and Hermes: they circle further out, on both sides, where no team passes. Side, distance and angle of each place,
// the emptiest first, found by trying a whole circle.
const OUTER = [[1, 460, 0.5], [-1, 460, -0.25], [1, 540, 0.15], [-1, 540, -0.55], [-1, 540, 0.05], [1, 300, 0.65], [1, 540, -0.65], [-1, 300, -0.25]];
export const GUESTS = OUTER.length;
const on = (c, [e1, e2], [r1, r2], a) => [0, 1, 2].map(i => c[i] + r1 * Math.cos(a) * e1[i] + r2 * Math.sin(a) * e2[i]);
export function place(agents, turn = 0) {
  const big = Math.PI + turn * TAU + 0.06, /* the systems lie flatter while they pass the black hole, so their planets keep clear of it */ open = Math.abs(Math.cos(big)), tilt = 38 + (50 - 38) * open * open, wide = 0.68 + (1 - 0.68) * open, own = 0.8 + 0.2 * open * open, tip = a => plane(tilt + (a.up || 0) * own, (a.team === 'productivity' ? -10 : 10) * open + (a.roll || 0) * own), suns = { productivity: on([0, 0, 0], SUNS, ROUND, big), development: on([0, 0, 0], SUNS, ROUND, big + Math.PI) };
  return agents.map(a => { if (a.team === 'john') return { a, w: [0, 0, 0], r: 38 }; if (a.lead) return { a, w: suns[a.team], r: 40 }; if (a.team === 'guest') { const [side, r, off] = OUTER[a.slot % OUTER.length], th = big + side * (Math.PI / 2 + off); return { a, w: on([0, 0, 0], DISC, [r, r], th), r: a.size * 1.02, c: [0, 0, 0], basis: DISC, rad: [r, r], th }; } const staff = a.team === 'staff', c = staff ? [0, 0, 0] : suns[a.team], basis = staff ? CLOSE : tip(a), rad = staff ? NEAR : [a.orbit * wide, a.orbit * wide], th = a.at * RAD + turn * TAU * (staff ? 1 : 2); return { a, w: on(c, basis, rad, th), r: a.size * 1.02, c, basis, rad, th }; });
}

// ---- the point of view ----
// yaw: turned round the galaxy's own axis. pitch: tilted, 0 is how it starts. zoom, and x and y: how far it was moved, in window points. sky: how far
// the stars behind it have turned; they turn less, because they are far away.
export const START = { yaw: 0, pitch: 0, zoom: 0.8, x: 0, y: 0, sky: 0 }, LIMITS = { pitch: [-116, 50], zoom: [0.5, 2.6] };
const AXIS = [-Math.sin(4 * RAD) * Math.cos(LEAN * RAD), Math.cos(4 * RAD) * Math.cos(LEAN * RAD), -Math.sin(LEAN * RAD)];
function spin(yaw, pitch) { // first round the axis, then tilted towards you or away
  const [x, y, z] = AXIS, c = Math.cos(yaw * RAD), s = Math.sin(yaw * RAD), t = 1 - c, a = [c + x * x * t, x * y * t - z * s, x * z * t + y * s], b = [y * x * t + z * s, c + y * y * t, y * z * t - x * s], d = [z * x * t - y * s, z * y * t + x * s, c + z * z * t], cp = Math.cos(pitch * RAD), sp = Math.sin(pitch * RAD);
  return [a, b.map((v, i) => v * cp + d[i] * sp), d.map((v, i) => v * cp - b[i] * sp)];
}
export function eyes(view = START, cx = 0, cy = 0) {
  const M = spin(-view.yaw, view.pitch), z = view.zoom, X = cx + view.x, Y = cy + view.y, go = v => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
  return { view, cx: X, cy: Y, zoom: z, up: LEAN + view.pitch, go, see: v => { const k = EYE / (EYE + v[2]) * z; return { x: X + v[0] * k, y: Y - v[1] * k, k, z: v[2] }; } };
}
// Everybody as you see them now: where on the screen, how large, how far away.
export const bodies = (agents, turn, E) => place(agents, turn).map(b => { const w = E.go(b.w), p = E.see(w); return { ...b, w, p, R: b.r * p.k, ...(b.c ? { c: E.go(b.c), basis: b.basis.map(E.go) } : {}) }; });

// Whether something passes in front of the black hole. Where you look at it through the flat dust round the hole, it has to be on your side of
// that dust. Everywhere else, and when you see the dust from its edge, what is nearer than the middle is in front.
const before = (w, E) => { const N = E.go(AXIS), s = N[0] * w[0] + N[1] * w[1] + N[2] * w[2], e = -EYE * N[2]; if (Math.abs(N[2]) < 0.12 || e === s) return w[2] < 0; const t = e / (e - s); return t > 0 && Math.hypot(w[0] * t, w[1] * t, (w[2] + EYE) * t - EYE) < 160 ? s * e > 0 : w[2] < 0; };
const overHole = (x, y, E, more = 0) => ((x - E.cx) / (HOLE * E.zoom * 0.95 + more)) ** 2 + ((y - E.cy) / (HOLE * E.zoom * (0.12 + Math.abs(Math.sin(E.up * RAD)) * 0.8) + more)) ** 2 < 1;
// Everybody in the order to draw them: the far ones first, and High John's black hole between those behind its dust and those in front of it.
export const order = (list, E) => { const front = b => b.a.team !== 'john' && (overHole(b.p.x, b.p.y, E, b.R) ? before(b.w, E) : b.w[2] < 0), far = (a, b) => b.w[2] - a.w[2], john = list.filter(b => b.a.team === 'john'), rest = list.filter(b => b.a.team !== 'john'); return [...rest.filter(b => !front(b)).sort(far), ...john, ...rest.filter(front).sort(far)]; };

// ---- worked out once ----
const HOLE = 131, GRAIN = 1.7, IN = 2.9, OUT = 12, paths = new Map();
// The paths of light round the black hole, seen from one height, in steps of three degrees. One for each point of a fine grid.
const height = up => Math.max(3, Math.min(84, Math.round(Math.abs(up) / 3) * 3));
export const bent = up => paths.has(height(up)); // worked out already
// Working one out takes a tenth of a second, so while the picture turns the nearest one that is there has to do.
const nearest = up => { const k = height(up); let best = null; for (const [q, v] of paths) if (!best || Math.abs(q - k) < Math.abs(best[0] - k)) best = [q, v]; return best && Math.abs(best[0] - k) <= 15 ? best[1] : bend(up); };
export function bend(up) {
  const key = height(up); if (paths.has(key)) return paths.get(key);
  const RS = 14, high = Math.min(HOLE, 50 + HOLE * Math.sin(key * RAD)), w = 2 * Math.round(HOLE / GRAIN), h = 2 * Math.round(high / GRAIN), hits = new Float32Array(w * h * 4), fell = new Uint8Array(w * h), u = key * RAD, D = 40, cam = [0, Math.sin(u) * D, -Math.cos(u) * D], f = [0, -Math.sin(u), Math.cos(u)], U = [0, Math.cos(u), Math.sin(u)], roll = -5 * RAD, cr = Math.cos(roll), sr = Math.sin(roll);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const sx = (i + 0.5 - w / 2) * GRAIN / RS, sy = -(j + 0.5 - h / 2) * GRAIN / RS, X = sx * cr - sy * sr, Y = sx * sr + sy * cr; let [px, py, pz] = cam, [vx, vy, vz] = norm([X / D, f[1] + Y / D * U[1], f[2] + Y / D * U[2]]), n = 0; const h2 = (py * vz - pz * vy) ** 2 + (pz * vx - px * vz) ** 2 + (px * vy - py * vx) ** 2;
    for (let s = 0; s < 600; s++) { const r2 = px * px + py * py + pz * pz, r = Math.sqrt(r2); if (r < 1) { fell[j * w + i] = 1; break; } if (r > D + 6 || (r > 14 && s > 40 && px * vx + py * vy + pz * vz > 0)) break; const dt = Math.max(0.02, Math.min(1.6, (r - 0.9) * 0.09)), q = -1.5 * h2 / (r2 * r2 * r) * dt; vx += px * q; vy += py * q; vz += pz * q; const ox = px, oy = py, oz = pz; px += vx * dt; py += vy * dt; pz += vz * dt;
      if (oy * py < 0 && n < 2) { const m = oy / (oy - py), x = ox + (px - ox) * m, z = oz + (pz - oz) * m, rr = Math.hypot(x, z); if (rr > IN && rr < OUT) { hits[(j * w + i) * 4 + n * 2] = rr; hits[(j * w + i) * 4 + n * 2 + 1] = Math.atan2(z, x); n++; } } }
  } const out = { w, h, hits, fell }; paths.set(key, out); return out;
}
const FAR = 800, TEX = 600, arm = r => -1.75 * Math.log(r / 366);
let cloth = null;
function dust() { // how thick the galaxy's dust is, seen from straight above, and which team's tone it has: 1 for one arm, 2 for the middle
  if (cloth) return cloth; const thick = new Uint8Array(TEX * TEX), tone = new Uint8Array(TEX * TEX); for (let j = 0; j < TEX; j++) for (let i = 0; i < TEX; i++) { const u = ((i + 0.5) / TEX * 2 - 1) * FAR, v = ((j + 0.5) / TEX * 2 - 1) * FAR, r = Math.hypot(u, v); if (r > FAR || r < 40) continue; const a = Math.atan2(v, u), off = a - arm(r), q = Math.abs(((off * 2) % TAU + TAU * 1.5) % TAU - Math.PI) / 2, cloud = fbm(u / 62 + 20, v / 62 + 20, 3, 4), fine = fbm(u / 21 + 50, v / 21 + 50, 8, 3);
    const d = (Math.exp(-((q / 0.5) ** 2)) * (0.15 + 1.5 * (cloud - 0.22)) + 0.18 * (cloud - 0.3)) * (0.55 + fine * 0.9) * (1 - step(480, FAR, r)) + 0.55 * Math.exp(-((r / 190) ** 2)) * (0.6 + fine * 0.6); thick[j * TEX + i] = clamp(d * 200, 0, 255); tone[j * TEX + i] = (Math.cos(off) > 0 ? 1 : 0) | (r < 165 ? 2 : 0); } return cloth = { thick, tone };
}
let once = null;
export function prepare(W, H, P) { // the sky for one size of the window: stars all round, and Golem's planet in the corner: dark water, silver land, gold rim, city lights
  if (once && once.W === W && once.H === H && once.P === P) return once; const w = Math.ceil(W / P), h = Math.ceil(H / P), R = rand(4242), F = Math.max(W, H) * 0.95, count = Math.round(0.0062 * w * h * 4 * Math.PI * F * F / (W * H)), sky = new Float32Array(count * 3), tone = new Uint8Array(count);
  for (let i = 0; i < count; i++) { const y = R() * 2 - 1, a = R() * TAU, q = Math.sqrt(1 - y * y), b = R(); sky[i * 3] = Math.cos(a) * q; sky[i * 3 + 1] = y; sky[i * 3 + 2] = Math.sin(a) * q; tone[i] = i % 78 === 0 ? 9 : b < 0.55 ? 3 : b < 0.85 ? 4 : b < 0.97 ? 5 : 7; }
  const pr = Math.round(Math.max(W * 0.36, H * 0.58) / P), n = pr * 2 + 1, land = new Uint8Array(n * n).fill(255); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const nx = (x - pr) / pr, ny = -(y - pr) / pr, q = nx * nx + ny * ny; if (q > 1) continue; const nz = Math.sqrt(1 - q), v = fbm(nx * 3.1 + 4, ny * 3.1 + 7, nz * 3.1 + 2, 5), deep = (1 - Math.sqrt(q)) * pr; let c = deep < 1.1 ? 10 : deep < 2.4 ? 9 : v > 0.53 ? (v + dith(x, y) * 0.05 > 0.585 ? 4 : 3) : v + dith(x, y) * 0.06 > 0.47 ? 2 : 1; if (deep > 6 && v > 0.54 && fbm(nx * 17, ny * 17, 5, 2) > 0.57 && R() < 0.13) c = 10; land[y * n + x] = c; }
  const S = rand(31), stars = Array.from({ length: 1500 }, (_, i) => { const r = 70 + 640 * Math.pow(S(), 0.8), loose = S() < 0.3; return { r, a: loose ? S() * TAU : arm(r) + (i % 2) * Math.PI + (S() + S() + S() - 1.5) * 0.55, y: (S() - 0.5) * (26 + 150 * Math.exp(-((r / 210) ** 2))), b: S() }; });
  return once = { W, H, P, w, h, F, sky, tone, land, pr, home: [W * 1.05, H * 0.79 + pr * P], stars, dust: dust(), out: new Uint8Array(w * h) };
}

// ---- the layers ----
// The sky, the dust and its stars, as one picture of w x h large pixels.
export function backdrop(O, E, { turn = 0, time = 0, cx = O.W / 2, cy = O.H / 2 } = {}) {
  const { w, h, P, out, sky, tone, F } = O, base = Math.PI + turn * TAU; out.fill(0);
  // The far stars. They turn less than the galaxy does.
  const M = spin(-E.view.sky, E.view.pitch * 0.3), sx = (cx + E.view.x * 0.12) / P, sy = (cy + E.view.y * 0.12) / P, f = F / P, put = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) out[y * w + x] = c; };
  for (let i = 0, k = 0; i < tone.length; i++, k += 3) { const a = sky[k], b = sky[k + 1], c = sky[k + 2], z = M[2][0] * a + M[2][1] * b + M[2][2] * c; if (z < 0.2) continue; const x = Math.floor(sx + (M[0][0] * a + M[0][1] * b + M[0][2] * c) / z * f), y = Math.floor(sy - (M[1][0] * a + M[1][1] * b + M[1][2] * c) / z * f); if (x < 0 || y < 0 || x >= w || y >= h) continue; if (tone[i] !== 9) { out[y * w + x] = tone[i]; continue; } put(x, y, 7); if (Math.sin(time * 0.35 + i) > -0.2) { put(x - 1, y, 5); put(x + 1, y, 5); put(x, y - 1, 5); put(x, y + 1, 5); } }
  // The dust lies on a flat disc. For each pixel: where on the disc it looks, then how thick the dust is there, mixed by a fixed pattern of pixels.
  const cb = Math.cos(base), sb = Math.sin(base), e1 = E.go(DISC[0]), e2 = E.go(DISC[1]), A = e1.map((v, i) => v * cb + e2[i] * sb), B = e1.map((v, i) => -v * sb + e2[i] * cb), N = E.go(AXIS), g = EYE * N[2], { thick, tone: side } = O.dust, q = TEX / (2 * FAR), half = TEX / 2;
  if (Math.abs(N[2]) > 0.03) for (let y = 0; y < h; y++) {
    const Y = (E.cy - (y + 0.5) * P) / E.zoom; let X = (0.5 * P - E.cx) / E.zoom; const dX = P / E.zoom;
    for (let x = 0, k = y * w; x < w; x++, k++, X += dX) { const s = N[0] * X + N[1] * Y, D = g + s, far = g / D; if (!(far > 0.2 && far < 4)) continue; const px = X * far, py = Y * far, pz = -s * EYE / D, i = ((px * A[0] + py * A[1] + pz * A[2]) * q + half) | 0, j = ((px * B[0] + py * B[1] + pz * B[2]) * q + half) | 0; if (i < 0 || j < 0 || i >= TEX || j >= TEX) continue; const t = j * TEX + i, v = thick[t]; if (v < 22) continue; const p = BAYER[(y & 3) * 4 + (x & 3)], d = v / 200 + p * 0.17; if (d < 0.2) continue; const m = side[t]; out[k] = d < 0.33 ? 1 : d < 0.52 ? 2 : d < 0.74 ? (m ? 8 : 3) : m & 2 ? (p > 0.2 ? 9 : 8) : m ? 8 : 3; }
  }
  for (const s of O.stars) { const c = Math.cos(s.a) * s.r, d = Math.sin(s.a) * s.r, p = E.see([A[0] * c + B[0] * d + N[0] * s.y, A[1] * c + B[1] * d + N[1] * s.y, A[2] * c + B[2] * d + N[2] * s.y]); put(Math.floor(p.x / P), Math.floor(p.y / P), s.b > 0.95 ? 6 : s.b > 0.7 ? 5 : 4); }
  // Golem's planet sets when you turn away, so that it is never behind the names, and it is back after a whole turn.
  const yaw = ((E.view.yaw + 180) % 360 + 360) % 360 - 180, n = O.pr * 2 + 1, X = Math.round((O.home[0] + E.view.x * 0.12 + yaw * 5) / P) - O.pr, Y = Math.round((O.home[1] + E.view.y * 0.12 + Math.abs(yaw) * 7 + Math.abs(E.view.pitch) * 9) / P) - O.pr; for (let y = Math.max(0, -Y); y < n && y + Y < h; y++) for (let x = Math.max(0, -X); x < n && x + X < w; x++) { const c = O.land[y * n + x]; if (c < 255) out[(y + Y) * w + x + X] = c; }
  return out;
}
const tones = a => a.state === 'off' ? GREY : a.state === 'idle' && REST[a.team] && !a.lead ? REST[a.team] : RAMP[a.team];
// The circles that everybody follows, as single large pixels: [x, y, color, in front]. In front means nearer than somebody it crosses, and nobody nearer covers it. Each circle has its grid on its own sun, so it moves along with it.
export function circles(list, E, turn, P) {
  const out = [], big = Math.PI + turn * TAU + 0.06, busy = new Set(), room = list.map(b => ({ x: b.p.x, y: b.p.y, z: b.w[2], q: (b.a.team === 'john' ? 46 * E.zoom : b.R + P) ** 2 }));
  const orbit = (c, basis, [r1, r2], th, ramp, { tail = 1.7, quiet = false } = {}) => {
    const o = E.see(c), [e1, e2] = basis, n = Math.min(1600, Math.ceil(TAU * Math.max(r1, r2) * o.k / P * 1.35)), pts = []; let z0 = -1e9, z1 = 1e9; busy.clear();
    for (let i = 0; i < n; i++) { const b = i / n * TAU, ca = Math.cos(th - b) * r1, sa = Math.sin(th - b) * r2, z = c[2] + ca * e1[2] + sa * e2[2], k = EYE / (EYE + z) * E.zoom; z0 = Math.max(z0, z); z1 = Math.min(z1, z); const x = Math.round((E.cx + (c[0] + ca * e1[0] + sa * e2[0]) * k - o.x) / P), y = Math.round((E.cy - (c[1] + ca * e1[1] + sa * e2[1]) * k - o.y) / P), key = (y + 2048) * 4096 + x + 2048; if (busy.has(key)) continue; busy.add(key); pts.push(x, y, z, b); }
    for (let i = 0; i < pts.length; i += 4) { const x = pts[i], y = pts[i + 1], z = pts[i + 2], t = tail ? 1 - pts[i + 3] / tail : -1, near = z < (z0 + z1) / 2; let c2; if (t > 0) c2 = ramp[t > 0.72 ? 3 : t > 0.38 ? 2 : 1]; else if (!quiet && (near || (x + y) % 3 === 0)) c2 = near ? ramp[0] : ramp[0] === 2 ? 3 : ramp[0]; else continue;
      const X = o.x + x * P, Y = o.y + y * P; if (X < -P || Y < -P || X > E.W + P || Y > E.H + P) continue; let front = false, under = false; for (const b of room) { const d = b.q - (X - b.x) ** 2 - (Y - b.y) ** 2; if (d <= 0) continue; if (z < b.z - Math.sqrt(d) / E.zoom) front = true; else { under = true; break; } } if (!under && !front && overHole(X, Y, E)) { const k = (EYE + z) / EYE / E.zoom; front = before([(X - E.cx) * k, (E.cy - Y) * k, z], E); } if (under) front = false; out.push([o.x, o.y, x, y, c2, front, z]); }
  };
  const O = E.go([0, 0, 0]), D = SUNS.map(E.go); orbit(O, D, ROUND, big, SILVER, { tail: 1.5 }); orbit(O, D, ROUND, big + Math.PI, SILVER, { tail: 1.5, quiet: true });
  for (const b of list) if (b.c) { const a = b.a, asks = a.state === 'asks', ramp = tones(a); if (asks) orbit(b.c, b.basis, b.rad, b.th, ramp, { tail: 0 }); orbit(b.c, b.basis, b.rad, b.th, asks ? [ASK, ASK, ASK, ASK] : ramp, { tail: ['idle', 'off'].includes(a.state) ? 0 : a.team === 'staff' ? 0.9 : a.team === 'guest' ? 0.35 : 1.6, quiet: asks || a.team === 'guest' || (a.team === 'staff' && a.id !== 'chronos') }); } return out;
}

// One small picture: half pixels to each side of its middle, 255 where nothing is.
class Tile {
  constructor(wide, high = wide) { this.hw = wide; this.hh = high; this.w = wide * 2 + 1; this.h = high * 2 + 1; this.cells = new Uint8Array(this.w * this.h).fill(255); }
  put(x, y, c) { x += this.hw; y += this.hh; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.cells[y * this.w + x] = c; }
  disc(n, fn) { const m = Math.ceil(n); for (let y = -m; y <= m; y++) for (let x = -m; x <= m; x++) { const u = x / n, v = -y / n; if (x * x + y * y > (n + 0.15) * (n + 0.15)) continue; const c = fn(u, v, Math.sqrt(Math.max(0, 1 - Math.min(1, u * u + v * v))), x, y); if (c >= 0) this.put(x, y, c); } }
  ring(r, c) { const n = Math.ceil(r * 9); for (let i = 0; i < n; i++) { const a = i / n * TAU; this.put(Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r), c); } }
  sprite(X, Y, rows, c) { rows.forEach((row, y) => [...row].forEach((q, x) => { if (q === '#') this.put(X + x, Y + y, c); })); }
}
const CALL = ['##', '##', '##', '..', '##'];
// The black hole, with dust that falls round it: loose grains on their own rings, the inner ones faster, in slow drifting clouds.
export function hole(E, P, time, glow = 0, quick = false) {
  const { w: tw, h: th, hits, fell } = quick ? nearest(E.up) : bend(E.up), below = E.up < 0, z = E.zoom, T = new Tile(Math.ceil(tw * GRAIN / 2 * z / P), Math.ceil(th * GRAIN / 2 * z / P)), yaw = E.view.yaw * RAD;
  for (let y = -T.hh; y <= T.hh; y++) for (let x = -T.hw; x <= T.hw; x++) {
    const i = Math.floor(x * P / z / GRAIN + tw / 2), j = Math.floor((below ? -y : y) * P / z / GRAIN + th / 2); if (i < 0 || j < 0 || i >= tw || j >= th) continue; const k = j * tw + i; let c = -1;
    for (let q = 0; q < 2 && c < 0; q++) { const r = hits[k * 4 + q * 2]; if (!r) break; const at = hits[k * 4 + q * 2 + 1], an = at - yaw, t = (r - IN) / 9.1, band = Math.floor(r * 5.2), cells = Math.round(band * 3.3), cell = ((Math.floor((an + time * 0.135 * Math.pow(band / 15.6, -1.5)) / TAU * cells) % cells) + cells) % cells, g = speck(band, cell), g2 = speck(cell + 7, band * 3 + 1);
      const a = an + time * 0.035, cloud = fbm(Math.cos(a) * r * 0.62 + 20, Math.sin(a) * r * 0.62 + 20, 4, 3), wisp = fbm(Math.cos(a) * r * 1.5 + 60, Math.sin(a) * r * 1.5 + 60, r * 0.8, 2), side = 1 - 0.3 * Math.cos(at);
      const thick = step(-0.02, 0.05, t) * (Math.exp(-((t / 0.44) ** 2)) * 0.86 + 0.13 * (1 - step(0.6, 1, t))) * (0.22 + 1.5 * step(0.26, 0.72, cloud * 0.62 + wisp * 0.38)) * side * (1 - step(0.7, 1, (x / T.hw) ** 2 + (y / T.hh) ** 2)); // how much dust is here
      if (g < thick) { const light = (1.12 + glow * 0.5 - t * 1.35) * side + (g2 - 0.5) * 1.05; c = light > 1.18 ? 12 : light > 0.72 ? 11 : light > 0.34 ? 10 : light > 0.02 ? 9 : 8; } else if (thick + dith(x + 64, y + 64) * 0.5 > 0.52) c = 8; }
    if (c >= 0) T.put(x, y, c); else if (fell[k]) T.put(x, y, 0);
  } return T;
}
// A sun or a planet. The size is a whole number of half pixels.
export function body(b, E, P, turn, time) {
  const { a } = b, ramp = tones(a), n = Math.max(3.5, Math.round(b.R / P * 2) / 2), asks = a.state === 'asks', yaw = E.view.yaw * RAD;
  if (a.lead) { // a sun: boiling light in flat tones, with short rays that breathe
    const T = new Tile(Math.ceil(n * 2.4) + (asks ? 4 : 1)), hot = [ramp[1], ramp[2], ramp[3], ramp[4]], m = Math.ceil(n * 2.4); for (let y = -m; y <= m; y++) for (let x = -m; x <= m; x++) { const d = Math.hypot(x, y); if (d < n || d > n * 2.35) continue; const g = Math.pow(1 - (d - n) / (n * 1.35), 1.7) + dith(x + 64, y + 64) * 0.5; if (g > 0.72) T.put(x, y, ramp[1]); else if (g > 0.3) T.put(x, y, ramp[0]); }
    const big = n / 10; for (let i = 0; i < 12; i++) { const an = i / 12 * TAU + 0.13, l = n + (2.5 + (i % 2 ? 2 : 4.5) + 1.5 * Math.sin(time * 0.25 + i * 2.1)) * big; for (let d = n + 1.6 * big; d < l; d++) T.put(Math.round(Math.cos(an) * d), Math.round(Math.sin(an) * d), d > l - 2 * big ? ramp[2] : ramp[3]); }
    const cs = Math.cos(turn * TAU * 2 - yaw), sn = Math.sin(turn * TAU * 2 - yaw); T.disc(n, (u, v, z, x, y) => { const g = fbm((u * cs + z * sn) * 3.6 + 6, v * 3.6 + 6, (z * cs - u * sn) * 3.6 + 6, 2), e = (g - 0.42) * 1.5 + z * 0.78 + dith(x + 64, y + 64) * 0.12; return hot[e < 0.36 ? 0 : e < 0.66 ? 1 : e < 0.94 ? 2 : 3]; }); if (asks) { T.ring(n + 6, ASK); T.sprite(Math.round(n) + 7, -Math.round(n) - 4, CALL, ASK); } return T;
  }
  // a planet: day and night in flat tones, its own surface, a dark edge that lifts it off the dust
  const T = new Tile(Math.ceil(Math.max(n * (a.ring ? 1.9 : 1) + 2, n + (asks || a.state === 'off' ? 11 : 2)))), L = norm([b.c[0] - b.w[0], b.c[1] - b.w[1], -(b.c[2] - b.w[2]) + b.r * 5]), S = a.seed * 1.7, sp = turn * TAU * 3 + a.seed - yaw, cs = Math.cos(sp), sn = Math.sin(sp), low = ['idle', 'off'].includes(a.state) ? 1 : 0;
  const flat = 0.3 * Math.sin(E.up * RAD) / Math.sin(LEAN * RAD), saturn = front => { const t = a.team === 'productivity' ? -0.4 : 0.36, c = Math.cos(t), s = Math.sin(t), m = Math.ceil(n * 14); for (const [f, k] of [[1.55, 3], [1.85, 2]]) for (let i = 0; i <= m; i++) { const q = (front ? 0 : Math.PI) + i / m * Math.PI, u = Math.cos(q) * n * f, v = Math.sin(q) * n * f * flat; T.put(Math.round(u * c - v * s), Math.round(u * s + v * c), ramp[front ? k : k - 1]); } };
  T.disc(n + 1.2, () => 0); if (a.ring) saturn(false);
  T.disc(n, (u, v, z, x, y) => { const vv = v * 0.94 - u * 0.34, uu = u * 0.94 + v * 0.34, U = uu * cs + z * sn, Z = z * cs - uu * sn; let t = 0;
    if (a.look === 'gas') { const q = Math.sin((vv * 5.4 + (fbm(U * 1.6 + S, vv * 2 + S, Z * 1.6, 2) - 0.5) * 1.6) * 1.75 + S); t = q > 0.35 ? 0.9 : q < -0.45 ? -0.8 : 0; } else if (a.look === 'land') { const q = fbm(U * 1.9 + S, vv * 1.9 + S, Z * 1.9 + S, 3); t = q > 0.52 ? 1.05 : q > 0.47 ? 0 : -0.75; } else if (a.look === 'lava') { const q = Math.abs(fbm(U * 2.1 + S, vv * 2.1 + S, Z * 2.1 + S, 3) - 0.5); t = q < 0.035 ? 1.5 : q < 0.08 ? 0 : -0.6; } else { const q = fbm(U * 2.7 + S, vv * 2.7 + S, Z * 2.7 + S, 2); t = q > 0.6 ? 0.9 : q < 0.37 ? -1 : 0; }
    const day = u * L[0] + v * L[1] + z * L[2] + dith(x + 64, y + 64) * 0.16, lit = day > 0.62 ? 2.7 : day > 0.22 ? 2 : day > -0.18 ? 1.2 : 0.55; return ramp[clamp(Math.round(lit + t * (day > -0.18 ? 0.8 : 0.45)), low, 4)]; }); if (a.ring) saturn(true);
  if (asks) { T.ring(n + 3, ASK); T.sprite(Math.round(n) + 5, -Math.round(n) - 3, CALL, ASK); }
  else if (a.state === 'off') { const up = Math.floor(time / 1.6 + a.seed) % 2; T.sprite(Math.round(n * 0.75), -Math.round(n) - 4 - up, ['####', '..#.', '.#..', '####'], 5); T.sprite(Math.round(n * 0.75) + 5, -Math.round(n) - 8 - up, ['###', '.#.', '###'], 4); }
  return T;
}
// A spaceship: one for each connection that is open right now. size: it grows while it arrives.
const SHIP = ['...oooo.......', '..oaaao.......', '..obbbaooooo..', 'offbbbbbbwwboo', 'offbbbbbbwwbbo', '..obbbaooooo..', '..oaaao.......', '...oooo.......'], SMALL = ['.oooo..', 'oabbao.', 'fbbbwbo', 'oabbao.', '.oooo..'];
export function ship(size, left, time, seed) { const rows = size > 0.66 ? SHIP : size > 0.3 ? SMALL : ['b'], T = new Tile(8, 5), C = { o: 0, a: 5, b: 7, w: 11, f: Math.floor(time * 5 + seed) % 2 ? 11 : 10 }, w0 = rows[0].length; rows.forEach((row, y) => [...row].forEach((q, x) => { if (q !== '.') T.put((left ? w0 - 1 - x : x) - (w0 >> 1), y - (rows.length >> 1), C[q]); })); return T; }
// The line from a planet to its ship, with light running along it, and the thin line to a name that had to move away. In large pixels from the planet's middle.
export function tether(b, dx, dy, P, part, time) { const out = [], X = Math.round(dx / P), Y = Math.round(dy / P), d = Math.hypot(X, Y) || 1, n0 = b.R / P + (b.a.team === 'john' ? 10 : b.a.ring ? 2 : 0.8), n1 = d - 5.5 * Math.abs(X / d) - 1.5 * Math.abs(Y / d), m = Math.ceil((n1 - n0) * 1.5), seen = new Set(); let q = 0; for (let i = 0; i <= m * part; i++) { const t = n0 + (n1 - n0) * i / m, x = Math.round(X / d * t), y = Math.round(Y / d * t), k = y * 4096 + x; if (seen.has(k)) continue; seen.add(k); const run = ((q++ - time * 5) % 7 + 7) % 7; out.push([x, y, run < 1.2 ? 7 : run < 2.6 ? 12 : 11]); } return out; }
export function pointer(b, dx, dy, P) { const out = [], asks = b.a.state === 'asks', d = Math.hypot(dx, dy) / P, c = asks ? ASK : tones(b.a)[2]; for (let t = b.R / P + (asks ? 5 : 2.5); t < d; t++) out.push([Math.round(dx / P / d * t), Math.round(dy / P / d * t), c]); return out; }

// ---- names ----
// Where each name goes. It hangs below its planet, tries other places round it when it would cover something, and only moves on when another
// place is clearly better. agents: with lines and w, the widths of name and lines. keep: what was picked before. Gives the middle of each name.
const STEPS = [0, 20, 44, 74, 110], ROUNDS = [[0, 1, 0], [0, -1, 260], [1, 0, 300], [-1, 0, 300], [0.55, 1, 160], [-0.55, 1, 160], [0.55, -1, 330], [-0.55, -1, 330], [1, 0.7, 280], [-1, 0.7, 280], [1, -0.7, 360], [-1, -0.7, 360]];
export function layout(W, H, { agents, turn = 0, cx, cy, view = START, list = null, keep = new Map(), top = 118, bottom = 842, left = 84 }) {
  const E = eyes(view, cx, cy), see = E.see, Z = Math.min(1.5, E.zoom), box = (c, X, Y) => [X - c.bw, Y - c.bh, X + c.bw, Y + c.bh], cover = (a, b, m = 0) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]) + m) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]) + m), had = id => { if (!keep.has(id)) keep.set(id, {}); return keep.get(id); };
  const all = list || bodies(agents, turn, E), out = all.filter(b => b.p.x < left - b.R || b.p.x > W + b.R || b.p.y < 40 - b.R || b.p.y > H + b.R), cards = all.filter(b => !out.includes(b)).map(b => ({ b, a: b.a, p: b.p, R: b.R, k: had(b.a.id), bw: b.a.bw, bh: b.a.bh, john: b.a.team === 'john' })), tall = 26 + 74 * Math.abs(Math.sin(E.up * RAD)) * 0.5, solid = cards.map(({ p, R, john }) => { const w = john ? 84 * Z : R + 3, h = john ? tall * Z * 0.62 : R + 3; return [p.x - w, p.y - h, p.x + w, p.y + h]; });
  for (const c of [...cards]) if (c.a.link) cards.push({ ...c, k: had(c.a.id + ' ship'), ship: true, bw: c.a.link.bw, under: Math.max(16, (c.a.link.nh || 8) + 6), bh: Math.max(24, (c.a.link.nh || 8) * 2 + 6), id: c.a.id });
  for (const c of cards) {
    const { p, R } = c, asks = c.a.state === 'asks', rx = c.john ? 92 * Z : R + (asks ? 17 : c.a.ring ? 20 : 11), ry = c.john ? (tall + 0) * Z * 0.76 + 9 : R + (asks ? 17 : 11); c.tries = [];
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
    const x = clamp(p.x, at.X - c.bw, at.X + c.bw) - p.x, y = clamp(p.y, at.Y - c.bh, at.Y + c.bh) - p.y; names.push({ id: c.a.id, X: at.X, Y: at.Y, x: p.x, y: p.y, R: c.john ? 60 * E.zoom : R, w: c.bw, h: c.bh, lead: !c.john && Math.hypot(x, y) > R + 21 ? { id: c.a.id, x, y } : null });
  }
  // From some points of view there is no room for everybody. Then who rests gives way to who works, and shows again when you point at the planet.
  const weight = c => c.john ? 9 : c.a.state === 'asks' ? 8 : c.a.state === 'working' ? 6 : c.a.lead ? 5 : 1, hidden = new Set(), sorted = [...cards].sort((a, b) => weight(b) - weight(a) || (a.ship ? 1 : 0) - (b.ship ? 1 : 0)); sorted.forEach((c, i) => { for (let j = 0; j < i; j++) { const o = sorted[j]; const A = c.at.b, B = o.at.b; if (!hidden.has(o) && Math.min(A[2], B[2]) - Math.max(A[0], B[0]) > 5 && Math.min(A[3], B[3]) - Math.max(A[1], B[1]) > 4) { hidden.add(c); break; } } });
  return { names, ships, touch, away: out.map(b => b.a.id), hidden: cards.filter(c => hidden.has(c)).map(c => c.a.id + (c.ship ? ' ship' : '')) };
}
