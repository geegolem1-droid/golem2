'use strict';
// Small sums in a scene, such as "cos(i / n * tau) * 3". They are read by this file and never run as code: only numbers, a few names and a
// few functions exist here, and nothing else can be reached. Also turning, easing and dice that always fall the same way.
const TAU = Math.PI * 2, RAD = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, smooth = k => { k = clamp(k); return k * k * (3 - 2 * k); };
const hash = n => { let x = Math.imul(Math.round(n * 7919) ^ 0x5bd1e995, 0x27d4eb2d); x = Math.imul(x ^ (x >>> 15), 0x85ebca6b); x ^= x >>> 13; return (x >>> 0) / 4294967296; };
const dice = seed => { let s = (seed * 2654435761) | 0; return () => { s = (s + 0x6D2B79F5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
const FN = { sin: [1, Math.sin], cos: [1, Math.cos], tan: [1, Math.tan], abs: [1, Math.abs], sqrt: [1, v => Math.sqrt(Math.max(0, v))], floor: [1, Math.floor], round: [1, Math.round], sign: [1, Math.sign], exp: [1, v => Math.exp(Math.min(v, 50))], min: [2, Math.min], max: [2, Math.max], pow: [2, (a, b) => Math.pow(a, b)], mod: [2, (a, b) => b ? ((a % b) + b) % b : 0], step: [2, (a, v) => v >= a ? 1 : 0], rand: [1, hash], smooth: [1, smooth], clamp: [3, clamp], lerp: [3, lerp] };
const NAMES = new Set(['t', 'i', 'n', 'p', 'pi', 'tau']);
const cache = new Map();
// Reads a sum once. Gives back a function of { t, i, n, p }, or throws with what is wrong.
function read(text) {
  if (cache.has(text)) return cache.get(text); const src = String(text); if (src.length > 200) throw new Error('is too long for one sum');
  const tokens = src.match(/\s*(?:\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[A-Za-z_]\w*|[-+*/%^(),])/gi) || []; if (tokens.join('').replace(/\s/g, '') !== src.replace(/\s/g, '')) throw new Error(`has a sign that a sum cannot have: "${src}"`);
  const list = tokens.map(x => x.trim()); let at = 0, deep = 0; const peek = () => list[at], take = v => { if (list[at] !== v) throw new Error(`needs a "${v}" in "${src}"`); at++; };
  const POWER = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 4 };
  const one = () => {
    if (++deep > 60) throw new Error('is nested too deeply'); try {
      const x = list[at++]; if (x === undefined) throw new Error(`ends too early: "${src}"`); if (x === '-') { const v = many(3); return e => -v(e); } if (x === '+') return many(3); if (x === '(') { const v = many(0); take(')'); return v; }
      if (/^[\d.]/.test(x)) { const v = Number(x); if (!Number.isFinite(v)) throw new Error(`has a number that cannot be read: ${x}`); return () => v; }
      const name = x.toLowerCase(); if (peek() === '(') { if (!Object.hasOwn(FN, name)) throw new Error(`uses "${x}", which does not exist. There are: ${Object.keys(FN).join(', ')}`); at++; const args = []; if (peek() !== ')') { args.push(many(0)); while (peek() === ',') { at++; args.push(many(0)); } } take(')'); const [need, f] = FN[name]; if (args.length < need || (args.length > need && !['min', 'max'].includes(name))) throw new Error(`gives ${name} ${args.length} values, it takes ${need}`); return e => f(...args.map(a => a(e))); }
      if (name === 'pi') return () => Math.PI; if (name === 'tau') return () => TAU; if (!NAMES.has(name)) throw new Error(`uses "${x}", which does not exist. There are: t (seconds), i (which copy), n (how many copies), pi, tau`); return e => e[name] || 0;
    } finally { deep--; }
  };
  const many = least => { let left = one(); for (let o; POWER[o = peek()] > least || (o === '^' && POWER[o] >= least);) { at++; const a = left, b = many(o === '^' ? POWER[o] - 1 : POWER[o]); left = o === '+' ? e => a(e) + b(e) : o === '-' ? e => a(e) - b(e) : o === '*' ? e => a(e) * b(e) : o === '/' ? e => { const d = b(e); return d ? a(e) / d : 0; } : o === '%' ? e => { const d = b(e); return d ? a(e) % d : 0; } : e => Math.pow(a(e), b(e)); } return left; };
  const f = many(0); if (at < list.length) throw new Error(`cannot be read from "${list.slice(at).join('')}" on: "${src}"`);
  const safe = e => { const v = f(e); return Number.isFinite(v) ? clamp(v, -1e5, 1e5) : 0; }; if (cache.size > 2000) cache.clear(); cache.set(text, safe); return safe;
}
const num = (v, e = {}) => typeof v === 'number' ? v : read(v)(e), varies = v => typeof v === 'string' && /\bt\b/i.test(v);

// ---- turning ---- quaternions as [w, x, y, z]; angles in degrees, turned round x first, then y, then z, like in Blender
const qmul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
const axis = (v, deg) => { const l = Math.hypot(...v) || 1, h = deg * RAD / 2, s = Math.sin(h) / l; return [Math.cos(h), v[0] * s, v[1] * s, v[2] * s]; };
const euler = ([x, y, z]) => qmul(axis([0, 0, 1], z), qmul(axis([0, 1, 0], y), axis([1, 0, 0], x)));
const rotate = (q, v) => { const [, x, y, z] = qmul(qmul(q, [0, ...v]), [q[0], -q[1], -q[2], -q[3]]); return [x, y, z]; };

// ---- easing ----
const EASE = {
  linear: k => k, smooth, in: k => k * k * k, out: k => 1 - (1 - k) ** 3, back: k => { const c = 1.70158; return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2; }, elastic: k => k <= 0 ? 0 : k >= 1 ? 1 : 2 ** (-9 * k) * Math.sin((k * 10 - 0.75) * TAU / 3) + 1,
  bounce: k => { const a = 7.5625, d = 2.75; return k < 1 / d ? a * k * k : k < 2 / d ? a * (k -= 1.5 / d) * k + 0.75 : k < 2.5 / d ? a * (k -= 2.25 / d) * k + 0.9375 : a * (k -= 2.625 / d) * k + 0.984375; }, jump: k => k >= 1 ? 1 : 0
};
module.exports = { read, num, varies, clamp, lerp, smooth, hash, dice, qmul, axis, euler, rotate, EASE, TAU, RAD, FN };
