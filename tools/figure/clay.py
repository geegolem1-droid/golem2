# Clay for the figures of the call page: shapes as distance fields, made into light meshes with colour, shade and bones.
# Needs numpy, scipy, scikit-image and fast-simplification. None of them is part of Golem; only the finished file is.
import base64, json, zlib
import numpy as np
from skimage.measure import marching_cubes
import fast_simplification

V = lambda *a: np.array(a, float)
length = lambda p: np.sqrt((p * p).sum(-1))
mix = lambda a, b, t: a + (b - a) * t
clamp = lambda x, a=0.0, b=1.0: np.minimum(np.maximum(x, a), b)
def step(a, b, x):
    t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t)
def join(a, b, k):                      # smooth union
    h = clamp(0.5 + 0.5 * (b - a) / k); return mix(b, a, h) - k * h * (1 - h)
def cut(a, b, k):                       # a without b, smooth
    h = clamp(0.5 - 0.5 * (a + b) / k); return mix(a, -b, h) + k * h * (1 - h)
def both(a, b, k=0.0):                  # where a and b are
    if k <= 0: return np.maximum(a, b)
    h = clamp(0.5 - 0.5 * (b - a) / k); return mix(b, a, h) + k * h * (1 - h)

def ball(p, c, r): return length(p - V(*c)) - r
def egg(p, c, r):
    q, r = p - V(*c), V(*r); a, b = length(q / r), length(q / (r * r)); return a * (a - 1) / np.maximum(b, 1e-9)
def rod(p, a, b, r1, r2=None):          # a rod with round ends, thicker at one end if wanted
    a, b = V(*a), V(*b); r2 = r1 if r2 is None else r2; ab = b - a; t = clamp(((p - a) @ ab) / (ab @ ab)); return length(p - a - t[:, None] * ab) - mix(r1, r2, t)
def path(p, pts, r, k=0.0):             # rods one after the other. pts: (x, y, z, radius)
    d = None
    for a, b in zip(pts, pts[1:]):
        e = rod(p, a[:3], b[:3], a[3] if len(a) > 3 else r, b[3] if len(b) > 3 else r); d = e if d is None else (join(d, e, k) if k else np.minimum(d, e))
    return d
def box(p, c, s, r=0.0):
    q = np.abs(p - V(*c)) - V(*s) + r; return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def drum(p, c, r, hh, e=0.0, axis=1):   # a standing cylinder with soft edges
    q = p - V(*c); o = [i for i in range(3) if i != axis]; a = np.sqrt(q[:, o[0]] ** 2 + q[:, o[1]] ** 2) - r + e; b = np.abs(q[:, axis]) - hh + e; return np.minimum(np.maximum(a, b), 0) + np.sqrt(np.maximum(a, 0) ** 2 + np.maximum(b, 0) ** 2) - e
def poly(x, y, pts):                    # distance to a flat outline
    pts = np.array(pts, float); d = np.full(len(x), 1e9); s = np.ones(len(x)); j = len(pts) - 1
    for i in range(len(pts)):
        e = pts[j] - pts[i]; wx, wy = x - pts[i][0], y - pts[i][1]; t = clamp((wx * e[0] + wy * e[1]) / (e @ e)); bx, by = wx - e[0] * t, wy - e[1] * t; d = np.minimum(d, bx * bx + by * by)
        c1, c2, c3 = y >= pts[i][1], y < pts[j][1], e[0] * wy > e[1] * wx; f = (c1 & c2 & c3) | (~c1 & ~c2 & ~c3); s = np.where(f, -s, s); j = i
    return s * np.sqrt(d)
def turn(p, c, rx=0, ry=0, rz=0):       # the point as seen by something that is turned around c, in degrees
    q = p - V(*c); rx, ry, rz = np.radians([rx, ry, rz])
    X = np.array([[1, 0, 0], [0, np.cos(rx), -np.sin(rx)], [0, np.sin(rx), np.cos(rx)]]); Y = np.array([[np.cos(ry), 0, np.sin(ry)], [0, 1, 0], [-np.sin(ry), 0, np.cos(ry)]]); Z = np.array([[np.cos(rz), -np.sin(rz), 0], [np.sin(rz), np.cos(rz), 0], [0, 0, 1]])
    return q @ (Z @ Y @ X) + V(*c)      # points times the matrix is the turn back
def wave(p, seed=0):                    # soft noise between -1 and 1
    q = p + seed * 17.3; return (np.sin(q[:, 0] * 1.7 + 1.3 * np.sin(q[:, 1] * 1.1)) + np.sin(q[:, 1] * 1.9 + 1.7 * np.sin(q[:, 2] * 1.3)) + np.sin(q[:, 2] * 2.1 + 1.1 * np.sin(q[:, 0] * 0.9))) / 3

def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
PARTS = []
def slope(f, p, e=0.02):
    g = np.stack([f(p + V(*(e if i == j else 0 for j in range(3)))) - f(p - V(*(e if i == j else 0 for j in range(3)))) for i in range(3)], -1); return g / np.maximum(length(g), 1e-9)[:, None]
# f: the shape. lo, hi, cell: where to look, and how finely. keep: share of the triangles that stays. bones: name, or p -> {name: weight}.
def part(name, f, lo, hi, cell, color, stuff, bones, keep=0.3, shade=True, tint=None, solid=True, drop=None):
    lo, hi = V(*lo), V(*hi); n = np.ceil((hi - lo) / cell).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * cell for i in range(3)]; g = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    d = np.concatenate([f(g[i:i + 400000]) for i in range(0, len(g), 400000)]).reshape(n); v, t, _, _ = marching_cubes(d, 0, spacing=(cell,) * 3); v = v + lo; t = t[:, ::-1]
    if keep < 1: v, t = fast_simplification.simplify(v.astype(np.float32), t.astype(np.int32), target_reduction=1 - keep, agg=4); v = v.astype(float)
    for _ in range(3): v = v - (clamp(f(v), -cell, cell))[:, None] * slope(f, v) * 0.9
    nrm = slope(f, v, cell * 0.35); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    if (np.sum(fn * nrm[t[:, 0]], -1) > 0).mean() < 0.5: t = t[:, ::-1]
    if drop:                             # what nobody can see is left out
        t = t[~drop(v[t].mean(1), nrm[t].mean(1))]; u, i = np.unique(t.ravel(), return_inverse=True); v, nrm, t = v[u], nrm[u], i.reshape(-1, 3)
    c = np.tile(rgb(color) if isinstance(color, str) else color, (len(v), 1))
    if tint: c = clamp(tint(v, nrm, c), 0, 255)
    PARTS.append(dict(name=name, v=v, n=nrm, t=t, c=c, stuff=stuff, bones=bones, shade=shade, field=(f, lo, hi) if solid else None)); print(f'{name:14} {len(v):6} points {len(t):6} triangles'); return f
# A bent sheet: at(u, w) gives the points for u and w from 0 to 1. Smooth and light, for hats, sleeves, cups and everything else that is round.
def sheet(name, at, nu, nw, color, stuff, bones, ring=False, tint=None, field=None, flip=False, us=None, ws=None, shade=True, front=None):
    us = np.linspace(0, 1, nu + 1) if us is None else np.array(us, float); ws = np.linspace(0, 1, nw + 1) if ws is None else np.array(ws, float); U, W = (a.ravel() for a in np.meshgrid(us, ws, indexing='ij')); e = 2e-3; m = len(ws)
    v = at(U, W); cu = lambda x: x % 1.0 if ring else clamp(x); a = at(cu(U + e), W) - at(cu(U - e), W); b = at(U, clamp(W + e)) - at(U, clamp(W - e)); n = np.cross(a, b) * (-1 if flip else 1); l = length(n)
    bad = l < 1e-9                       # a pole: take the way the next ring faces
    if bad.any(): c = v.mean(0); near = at(U, clamp(W + np.where(W < 0.5, 0.02, -0.02))); a2 = at(cu(U + e), clamp(W + np.where(W < 0.5, 0.02, -0.02))) - at(cu(U - e), clamp(W + np.where(W < 0.5, 0.02, -0.02))); b2 = (near - v) * np.where(W < 0.5, 1, -1)[:, None]; n2 = np.cross(a2, b2) * (-1 if flip else 1); g = (W < 0.5) & bad; n[g] = n2[g].mean(0) if g.any() else 0; g = (W >= 0.5) & bad; n[g] = n2[g].mean(0) if g.any() else 0; l = length(n)
    n = n / np.maximum(l, 1e-12)[:, None]; i, j = (x.ravel() for x in np.meshgrid(np.arange(len(us) - 1), np.arange(m - 1), indexing='ij')); q = i * m + j; r = q + m; t = np.concatenate([np.stack([q, r, r + 1], 1), np.stack([q, r + 1, q + 1], 1)]); t = t[:, ::-1] if flip else t; ar = length(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])); t = t[ar > 1e-7]
    # A round thing looks away from its middle, a flat one to the front.
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); f *= np.sign(np.sum(f * n[t].sum(1), -1))[:, None]; n = n * (1 if (f[:, 2].sum() if (not ring if front is None else front) else np.sum(f * (v[t].mean(1) - (v.min(0) + v.max(0)) / 2))) >= 0 else -1)
    c = np.tile(rgb(color) if isinstance(color, str) else color, (len(v), 1))
    if tint: c = clamp(tint(v, n, c), 0, 255)
    PARTS.append(dict(name=name, v=v, n=n, t=t, c=c, stuff=stuff, bones=bones, shade=shade, field=(field, v.min(0) - 0.5, v.max(0) + 0.5) if field else None)); print(f'{name:14} {len(v):6} points {len(t):6} triangles')
def lathe(name, line, c, n, color, stuff, bones, axis=(0, 1, 0), bend=None, **k):   # line: (radius, height) from the bottom up, on the outside
    line = np.array(line, float); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))]); s /= s[-1]; ax = V(*axis) / np.linalg.norm(axis); x = np.cross(ax, V(0, 0, 1) if abs(ax[2]) < 0.9 else V(1, 0, 0)); x /= np.linalg.norm(x); z = np.cross(x, ax)
    def at(u, w): r, h = np.interp(w, s, line[:, 0]), np.interp(w, s, line[:, 1]); a = u * 2 * np.pi; p = V(*c) + (r * np.cos(a))[:, None] * x + (r * np.sin(a))[:, None] * z + h[:, None] * ax; return bend(p) if bend else p
    sheet(name, at, n, 0, color, stuff, bones, ring=True, ws=s, **k)

# How much of the sky each point sees, from everything that belongs to the same group.
def shades(fields, v, n, far=5.0):
    o = np.ones(len(v)); k = 1.0
    for h in far * np.array([0.06, 0.16, 0.34, 0.62, 1.0]):
        q = v + n * h; d = np.full(len(v), 1e3)
        for f, lo, hi in fields:
            near = ((q > lo - far) & (q < hi + far)).all(-1)
            if near.any(): d[near] = np.minimum(d[near], f(q[near]))
        o -= k * clamp((h - d) / h) * 0.30; k *= 0.82
    return clamp(o, 0.12, 1)
def octa(n):
    m = n / np.abs(n).sum(-1, keepdims=True); x, y = m[:, 0], m[:, 1]; f = m[:, 2] < 0; sx, sy = np.where(x >= 0, 1, -1), np.where(y >= 0, 1, -1); return np.stack([np.where(f, (1 - np.abs(y)) * sx, x), np.where(f, (1 - np.abs(x)) * sy, y)], -1)
# One file: a line of words about the parts, then the numbers, packed. Points are kept in 16 bits, everything else in 8.
def save(out, bones, groups, mirror):
    names = list(bones); pos, nor, col, bon, tri, table, at = [], [], [], [], [], [], 0; allv = np.concatenate([p['v'] for p in PARTS]); lo, hi = allv.min(0) - 0.01, allv.max(0) + 0.01
    for p in PARTS:
        v, m = p['v'], len(p['v']); ao = np.ones(m)
        if p['shade']: ao = shades([q['field'] for q in PARTS if q['field'] and groups(q['name']) == groups(p['name'])], v, p['n'])
        w = p['bones'](v) if callable(p['bones']) else {p['bones']: np.ones(m)}; W = np.zeros((m, len(names)))
        for k, x in w.items(): W[:, names.index(k)] = np.maximum(x, 0)
        idx = np.argsort(-W, 1)[:, :3]; w3 = np.take_along_axis(W, idx, 1); w3 /= w3.sum(1, keepdims=True); q = np.round(w3 * 255).astype(int); q[:, 0] = 255 - q[:, 1] - q[:, 2]
        # Every triangle faces outwards, so that the page can leave out what looks away.
        # Triangles in an order that packs well: by their first point, and the points in the order they are first used.
        t = p['t']; g = np.sum(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]) * p['n'][t].sum(1), -1); t = np.where((g < 0)[:, None], t[:, ::-1], t); order = np.argsort(v[t].mean(1) @ V(1, 40, 0.02)); t = t[order]; seen, inv = np.unique(t.ravel(), return_index=True); rank = np.empty(m, int); rank[:] = -1; rank[seen[np.argsort(inv)]] = np.arange(len(seen)); back = seen[np.argsort(inv)]; t = rank[t]; v = v[back]
        pos.append(np.round((v - lo) / (hi - lo) * 65535).astype('<u2')); nor.append(np.round(octa(p['n'][back]) * 127).astype('i1')); col.append(np.concatenate([np.round(p['c'][back]), np.round(ao[back] * 255)[:, None]], 1).astype('u1')); bon.append(np.concatenate([idx[back], np.full((len(back), 1), p['stuff']), q[back], np.zeros((len(back), 1), int)], 1).astype('u1')); tri.append(t.astype('<u2')); table.append([p['name'], len(back), len(t) * 3, int(mirror(p['name']))]); at += len(back)
    P, N, C, B = (np.concatenate(a) for a in (pos, nor, col, bon)); d = np.diff(P.astype(int), axis=0, prepend=np.zeros((1, 3), int)) & 0xffff
    I = np.concatenate([np.concatenate([[0], np.diff(t.astype(int).ravel())]) & 0xffff for t in tri]) if tri else []
    raw = b''.join([(d & 255).astype('u1').T.tobytes(), (d >> 8).astype('u1').T.tobytes(), N.T.tobytes(), C.T.tobytes(), B.T.tobytes(), (I & 255).astype('u1').tobytes(), (I >> 8).astype('u1').tobytes()])
    head = json.dumps(dict(lo=[round(x, 4) for x in lo], hi=[round(x, 4) for x in hi], parts=table, bones={k: [v[0], *[round(float(x), 3) for x in v[1]]] for k, v in bones.items()}, points=int(len(P)), corners=int(len(I))), separators=(',', ':')); z = zlib.compressobj(9, zlib.DEFLATED, -15); pack = z.compress(raw) + z.flush()
    with open(out, 'w') as f: f.write(head + '\n' + base64.b64encode(pack).decode() + '\n')
    print(f'{len(P)} points, {len(I) // 3} triangles, {len(raw) // 1024} KB plain, {len(pack) // 1024} KB packed')
