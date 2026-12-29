# High John: an original character in a wide dark hat, a three-piece suit and a light scarf, at a big desk. Everything is made here from simple shapes.
# Centimetres. The top of the desk is y = 0, he looks along +z, and his right hand is at -x. Both arms are modelled once, stretched to -x, and mirrored.
#   python3 tools/figure/john.py          writes src/main/texts/live/figure/john.txt
import os, sys
sys.dont_write_bytecode = True
from clay import *
SKIN, LIP, HAIR, FELT, SUIT, VEST, LINEN, SILK, GOLD, EYE, TOOTH, MOUTH, WOOD, METAL, PAPER, CLAY, LEATHER, GLOW, COFFEE, PLATE, SLEEVE = range(21)
EYE_AT = (3.4, 0.6, 6.6); R = 2.05
H = V(0, 57, -13)                       # the middle of the head
BONES = {'hips': (None, (0, -6, -17)), 'spine': ('hips', (0, 2, -18)), 'chest': ('spine', (0, 19, -18.5)), 'neck': ('chest', (0, 40, -17.5)), 'head': ('neck', (0, 47, -15.5)), 'jaw': ('head', H + V(0, -2.4, -0.5)),
  'lipR': ('head', H + V(-2.7, -7.3, 8.6)), 'lipL': ('head', H + V(2.7, -7.3, 8.6)), 'lipU': ('head', H + V(0, -6.4, 9.6)), 'browR': ('head', H + V(-3.6, 3.2, 7.6)), 'browL': ('head', H + V(3.6, 3.2, 7.6)),
  'eyeR': ('head', H + V(-3.4, 0.6, 6.6)), 'eyeL': ('head', H + V(3.4, 0.6, 6.6)), 'lidR': ('head', H + V(-3.4, 0.6, 6.6)), 'lidL': ('head', H + V(3.4, 0.6, 6.6)), 'lowR': ('head', H + V(-3.4, 0.6, 6.6)), 'lowL': ('head', H + V(3.4, 0.6, 6.6)), 'hat': ('head', H + V(0, 6.5, -1))}
S, E_, W_ = V(-18.2, 34.5, -17.5), V(-44, 34.5, -17.5), V(-68, 34.5, -17.5)     # shoulder, elbow, wrist
FING = {'one': (3.15, 8.6, 0.98), 'two': (1.05, 9.5, 1.02), 'three': (-1.05, 8.9, 0.97), 'four': (-3.0, 7.0, 0.86)}   # each finger: place across, length, thickness
for s, m in (('R', 1), ('L', -1)):
    f = lambda p: V(p[0] * m, p[1], p[2]); BONES['arm' + s] = ('chest', f(S)); BONES['bend' + s] = ('arm' + s, f(E_)); BONES['fore' + s] = ('arm' + s, f(E_)); BONES['hand' + s] = ('fore' + s, f(W_))
    for n, (z, l, r) in FING.items(): BONES[n + s] = ('hand' + s, f(W_ + V(-9.6 - (0.5 if n in ('two', 'three') else 0), 0.35, z))); BONES[n + 's' + s] = (n + s, f(W_ + V(-9.6 - (0.5 if n in ('two', 'three') else 0) - l * 0.48, 0.2, z * 1.04)))
    BONES['thumb' + s] = ('hand' + s, f(W_ + V(-2.6, -0.5, 3.2))); BONES['thumbs' + s] = ('thumb' + s, f(W_ + V(-6.4, -0.9, 6.0)))
for k in ('desk', 'mug', 'pen', 'watch', 'cover', 'page'): BONES[k] = (None, (0, 0, 0))   # things he takes in his hands, each around its own middle

# ---- the head ----
def h(p): return p - H
def side(q): r = q.copy(); r[:, 0] = np.abs(r[:, 0]); return r          # both halves of a face at once
def skull(p):
    q = side(h(p)); d = egg(q, (0, 3.4, -1.3), (8.7, 9.3, 10.0)); d = join(d, egg(q, (0, -2.6, 1.4), (7.5, 9.0, 7.9)), 3.0); d = join(d, box(q, (0, -7.6, 1.8), (5.4, 3.9, 5.4), 3.4), 3.0); d = join(d, egg(q, (0, -10.8, 6.2), (3.0, 2.3, 2.3)), 2.2)
    d = join(d, egg(q, (5.2, -2.1, 5.2), (2.5, 1.7, 2.6)), 2.0); d = join(d, path(q, [(0.9, 2.7, 8.3, 1.15), (3.6, 3.3, 7.7, 1.3), (6.3, 2.2, 5.0, 1.0)], 1), 1.5)
    d = cut(d, egg(q, (3.4, 0.5, 9.0), (2.6, 1.7, 1.9)), 1.2)
    d = join(d, path(q, [(0, 2.6, 8.1, 0.8), (0, -0.8, 9.5, 0.85), (0, -3.0, 10.6, 1.0)], 1, 0.4), 1.0); d = join(d, egg(q, (0, -3.55, 10.5), (1.3, 1.05, 1.35)), 0.8); d = join(d, egg(q, (1.45, -3.95, 9.5), (0.95, 0.8, 1.35)), 0.7)
    d = cut(d, egg(q, (0.75, -4.75, 10.1), (0.42, 0.4, 0.7)), 0.3)
    d = join(d, egg(q, (0, -7.2, 6.9), (4.0, 2.9, 3.1)), 1.6); d = cut(d, rod(q, (0, -5.0, 10.3), (0, -5.9, 10.4), 0.3), 0.6)
    return d
def lips(q):  # upper and lower, a calm mouth
    up = path(q, [(2.35, -7.27, 8.75, 0.20), (1.3, -7.0, 9.55, 0.33), (0.4, -6.86, 9.85, 0.36), (0, -6.9, 9.85, 0.34)], 1, 0.3); lo = path(q, [(2.25, -7.4, 8.75, 0.22), (1.2, -7.66, 9.5, 0.38), (0, -7.74, 9.75, 0.44)], 1, 0.3); return up, lo
def slit(q): return box(q, (0, -7.3, 8.4), (2.3, 0.13, 3.6), 0.1)
def ear(q):
    d = egg(turn(q, (8.7, -0.2, -0.6), 0, 22, -8), (8.7, -0.2, -0.6), (0.95, 2.9, 1.9)); d = cut(d, egg(q, (9.7, 0.1, -0.2), (0.9, 1.9, 1.15)), 0.5); return join(d, egg(q, (8.5, -2.6, -0.1), (0.75, 0.95, 0.8)), 0.6)
def face(p):
    q = side(h(p)); d = skull(p); u, l = lips(q); d = join(d, u, 0.45); d = join(d, l, 0.45); d = join(d, ear(q), 0.7); d = join(d, rod(p, (0, 34, -18.5), tuple(H + V(0, -7, -2.5)), 6.1, 5.7), 2.4)
    e = q - V(*EYE_AT); lens = np.maximum(np.hypot(e[:, 0] - 0.05, e[:, 1] + 1.45 - 0.08 * e[:, 0]) - 2.42, np.hypot(e[:, 0], e[:, 1] - 2.75 - 0.08 * e[:, 0]) - 3.33); d = join(d, length(e) - R - 0.34, 0.8); d = cut(d, np.maximum(lens, -(e[:, 2] - 0.2)), 0.16)
    d = cut(d, slit(q), 0.12); return cut(d, egg(q, (0, -7.4, 6.6), (2.7, 1.5, 2.6)), 0.2)
def beardline(q):                       # below zero: where the beard grows
    x, y, z = q[:, 0], q[:, 1], q[:, 2]; top = mix(-6.1, -1.0, step(3.4, 7.6, x)); d = (y - top) * 0.75; d = np.maximum(d, -(z + 0.5) * 0.8 - 0.4 * (y < -3)); mu = path(q, [(0, -5.6, 10.6, 0.55), (1.9, -5.85, 9.7, 0.75), (3.6, -7.0, 8.0, 0.75), (4.0, -8.6, 7.3, 0.9)], 1, 0.4); return np.minimum(d, mu * 2.2)
def jaws(v):
    q = h(v); front = step(0.5, 5.0, q[:, 2]); soft = mix(0.05, 1.1, step(1.7, 3.4, np.abs(q[:, 0]))); below = step(-7.3 + soft, -7.3 - soft, q[:, 1]) * step(-3.0, 3.5, q[:, 2]); low = step(-2.0, -8.5, q[:, 1]) * step(-5, 4, q[:, 2]); inner = step(4.6, 2.7, np.abs(q[:, 0])) * step(4.0, 6.5, q[:, 2]); j = mix(low * mix(0.45, 1.0, front), below, inner); j *= step(-17.0, -12.5, q[:, 1])
    corner = lambda s: np.exp(-(((q[:, 0] - s * 2.7) / 1.7) ** 2 + ((q[:, 1] + 7.3) / 1.9) ** 2 + ((q[:, 2] - 8.6) / 2.8) ** 2)); up = np.exp(-((q[:, 0] / 1.9) ** 2 + ((q[:, 1] + 6.3) / 0.95) ** 2 + ((q[:, 2] - 9.8) / 1.6) ** 2)) * (q[:, 1] > -7.32)
    r, l, u = corner(-1) * 0.85, corner(1) * 0.85, up * 0.8; rest = clamp(1 - r - l - u); nk = step(44.5, 38.5, v[:, 1]); hd = step(-20, -11, q[:, 1])
    return {'lipR': r, 'lipL': l, 'lipU': u, 'jaw': rest * j, 'head': rest * (1 - j) * hd, 'neck': rest * (1 - j) * (1 - hd) * (1 - nk), 'chest': rest * (1 - j) * nk}
def paint(v, n, c):
    q = side(h(v)); u, l = lips(q); m = step(0.42, 0.05, np.minimum(u, l)) * step(5.5, 7.5, q[:, 2]); warm = np.exp(-length((q - V(5.0, -2.6, 6.5)) / V(2.6, 2.0, 3.0)) ** 2) * 0.5 + np.exp(-length((q - V(0, -3.7, 11.0)) / V(1.8, 1.4, 1.6)) ** 2) * 0.35
    dark = np.exp(-length((q - V(3.4, 0.5, 8.0)) / V(2.6, 1.9, 2.4)) ** 2) * 0.32; c = c * (1 - dark)[:, None]; c = mix(c, c * V(1.14, 0.98, 0.94), warm[:, None]); c = mix(c, rgb('#472b20'), (m * 0.7)[:, None]); st = step(0.9, -0.5, beardline(q) + 0.25 * wave(v * 2.3)) * step(0.0, 0.5, np.minimum(u, l)) * step(-1, 2, q[:, 2]); c = mix(c, rgb('#1c1410'), (st * 0.8)[:, None]); return c * (1 + 0.03 * wave(v * 0.8))[:, None]
part('face', face, H + V(-11, -19, -13), H + V(11, 13.5, 13.5), 0.24, '#48301f', SKIN, jaws, keep=0.055, tint=paint, drop=lambda c, n: (h(c)[:, 1] > 7.5) | ((h(c)[:, 2] < -3.5) & (np.abs(h(c)[:, 0]) < 8.6)) | ((h(c)[:, 1] < -12) & (h(c)[:, 2] < -4)) | (h(c)[:, 1] < -18.6) | ((np.abs(h(c)[:, 0]) < 2.9) & (np.abs(h(c)[:, 1] + 7.4) < 1.8) & (skull(c) < -0.75) & (h(c)[:, 2] > 3)))

# A short full beard and mustache, and the hair that shows below the hat.
def beard(p):                           # thin where it begins, so that it grows out of the skin instead of lying on it
    q = side(h(p)); u, l = lips(q); line = beardline(q); line = np.maximum(line, 0.45 - 1.6 * np.minimum(u, l)); line = np.maximum(line, 0.5 - 1.6 * box(q, (0, -7.3, 9.5), (2.35, 0.12, 4), 0.1))
    grain = 0.05 * np.sin(q[:, 0] * 2.6 + 1.5 * np.sin(q[:, 1] * 1.1)) * np.sin(q[:, 1] * 1.9 + q[:, 2] * 1.6); full = mix(0.30, 0.72, step(-4.0, -10.5, q[:, 1])) + 0.22 * np.exp(-((q[:, 0] / 2.6) ** 2 + ((q[:, 1] + 11.4) / 2.0) ** 2)); t = step(0.35, -1.5, line); return skull(p) - mix(-0.25, 1, t) * full - grain * t
grizzle = lambda v, n, c: mix(c, rgb('#3a312b'), (0.4 * np.exp(-((h(v)[:, 0] / 2.4) ** 2 + ((h(v)[:, 1] + 11.6) / 2.4) ** 2)) + 0.10 * (1 + wave(v * 3)))[:, None])
part('beard', beard, H + V(-9.5, -15.5, -3), H + V(9.5, 1.5, 13), 0.24, '#130e0c', HAIR, jaws, keep=0.10, tint=lambda v, n, c: mix(grizzle(v, n, c), rgb('#2c1d15'), step(-0.9, 0.1, beardline(side(h(v))))[:, None] * 0.7), drop=lambda c, n: skull(c) < -0.12)
def hair(p):
    q = side(h(p)); d = skull(p) - 0.45 - 0.08 * wave(p * 4); d = both(d, -(q[:, 1] + 6.0), 0.6); d = both(d, q[:, 2] - mix(2.2, 1.4, step(-3, 3, q[:, 1])), 0.6); d = both(d, q[:, 1] - 8.0); return cut(d, egg(q, (9.0, -0.5, -0.2), (2.4, 3.3, 2.3)), 0.4)
part('hair', hair, H + V(-10.5, -7.5, -13), H + V(10.5, 8.5, 4), 0.4, '#17110f', HAIR, 'head', keep=0.12, drop=lambda c, n: n[:, 2] < -0.75)
def brow(p):                            # short hair on the ridge above the eye, thin at both ends
    q = side(h(p)); f = np.stack([q[:, 0], q[:, 1], 0 * q[:, 0]], -1); line = path(f, [(1.55, 2.35, 0, 0.30), (2.9, 3.0, 0, 0.44), (4.3, 3.15, 0, 0.36), (5.7, 2.35, 0, 0.12)], 1, 0.3); return np.maximum(skull(p) - mix(-0.3, 0.30, step(0.16, -0.22, line)), -q[:, 2])
part('brows', brow, H + V(-6.6, 1.4, 4.5), H + V(6.6, 4.4, 10.6), 0.15, '#120c0a', HAIR, lambda v: {'browR': (v[:, 0] < 0) * 1.0, 'browL': (v[:, 0] >= 0) * 1.0}, keep=0.10, solid=False, drop=lambda c, n: skull(c) < -0.05)
def lid(up):                             # an eyelid: a piece of a ball between the eye and the skin, that turns down when he blinks
    def at(u, w):
        lon = np.radians(-78 + 156 * u); lat = np.radians(mix(2, 88, w) if up else mix(-24, -88, w)); r = R + 0.13; return np.stack([r * np.cos(lat) * np.sin(lon), r * np.sin(lat), r * np.cos(lat) * np.cos(lon)], -1)
    return at
for s, m in (('R', -1), ('L', 1)):
    c = H + V(EYE_AT[0] * m, EYE_AT[1], EYE_AT[2]); sheet('lids', lambda u, w, c=c: lid(True)(u, w) + c, 10, 5, '#432b1d', SKIN, 'lid' + s, shade=False, ws=[0, .04, .2, .5, .8, 1]); sheet('lows', lambda u, w, c=c: lid(False)(u, w) + c, 8, 3, '#432b1d', SKIN, 'low' + s, shade=False, flip=True)
    a = np.radians([0, 11.8, 12.2, 19, 27.2, 28.2, 31, 45, 62, 85]) / np.pi
    def white(v, n, col, c=c): g = np.degrees(np.arccos(clamp((v - c)[:, 2] / R, -1, 1))); col = np.where((g < 28.4)[:, None], rgb('#20100a'), col); col = np.where((g < 27.5)[:, None], rgb('#2f190d'), col); col = np.where((g < 12)[:, None], rgb('#040202'), col); return col * (1 - 0.45 * step(0.05, 0.75, (v - c)[:, 1] / R))[:, None]
    sheet('eyes', lambda u, w, c=c: c + R * np.stack([np.sin(w * np.pi) * np.cos(u * 2 * np.pi), np.sin(w * np.pi) * np.sin(u * 2 * np.pi), np.cos(w * np.pi)], -1), 18, 0, '#9c9081', EYE, 'eye' + s, ring=True, ws=a, tint=white, shade=False, flip=True)
sheet('throat', lambda u, w: H + np.stack([3.0 * w * np.cos(u * 2 * np.pi), -7.3 + 2.6 * w * np.sin(u * 2 * np.pi), 8.2 - 1.6 * w * w], -1), 14, 3, '#0d0504', MOUTH, lambda v: {'jaw': (v[:, 1] < H[1] - 7.3) * 1.0, 'head': (v[:, 1] >= H[1] - 7.3) * 1.0}, ring=True, front=True, shade=False)
part('teeth', lambda p: both(np.abs(egg(h(p), (0, -7.0, 6.2), (2.55, 4, 3.05))) - 0.2, np.abs(h(p)[:, 1] + 7.1) - 0.72, 0.1), H + V(-3.5, -8.2, 5), H + V(3.5, -6, 10), 0.18, '#a89f90', TOOTH, 'head', keep=0.1, solid=False, shade=False)
part('tongue', lambda p: join(egg(h(p), (0, -8.6, 7.0), (1.9, 0.6, 2.1)), both(np.abs(egg(h(p), (0, -8.2, 6.3), (2.7, 4, 2.9))) - 0.2, np.abs(h(p)[:, 1] + 8.25) - 0.3, 0.1), 0.05), H + V(-3.4, -9.6, 4), H + V(3.4, -7.5, 10), 0.2, '#3a1a17', MOUTH, 'jaw', keep=0.07, solid=False)

# The hat: wide, dark felt, with a pinched crown and a ribbon.
def hatspace(p): return turn(p, H + V(0, 6.7, -1.4), 2.5, 0, 2.5) - (H + V(0, 6.7, -1.4))
def hat(p):
    q = hatspace(p); a = np.hypot(q[:, 0] / 0.93, q[:, 2]); s = np.abs(q[:, 0]) / 17.5; bend = 2.0 * s ** 2.2 - 0.9 * np.maximum(q[:, 2] / 18, 0) ** 2 + 0.5 * np.maximum(-q[:, 2] / 18, 0) ** 2
    brim = np.maximum(np.abs(q[:, 1] - bend + 0.1) - 0.30, a - 18.2); brim = np.maximum(brim, 8.0 - a); top = 9.6 - 0.10 * q[:, 2]; r = 9.7 - 0.17 * clamp(q[:, 1], 0, 12); crown = np.maximum(np.hypot(q[:, 0] / 0.88, q[:, 2] * 0.94) - r, q[:, 1] - top); crown = np.maximum(crown, -q[:, 1] - 0.2)
    crown = both(np.hypot(q[:, 0] / 0.88, q[:, 2] * 0.94) - r, q[:, 1] - top, 2.4); crown = np.maximum(crown, -q[:, 1] - 0.2); crown = cut(crown, egg(q, (0, 11.4, -0.8), (2.3, 3.0, 8.5)), 1.8); crown = cut(crown, egg(side(q), (6.6, 8.6, 7.0), (2.6, 3.6, 3.2)), 2.0); return join(crown, brim, 0.9)
RX, RZ, LIFT = np.radians(2.5), np.radians(2.5), 6.7
def outhat(q):                          # from the hat's own space to the room
    M = np.array([[np.cos(RZ), -np.sin(RZ), 0], [np.sin(RZ), np.cos(RZ), 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, np.cos(RX), -np.sin(RX)], [0, np.sin(RX), np.cos(RX)]]); return q @ M.T + H + V(0, LIFT, -1.4)
def crownline(a, y): r = (9.7 - 0.17 * clamp(y, 0, 12)); return r / np.sqrt((np.cos(a) / 0.88) ** 2 + (np.sin(a) * 0.94) ** 2)
def bend_(x, z): s = np.abs(x) / 17.5; return 2.3 * s ** 2.2 - 0.9 * np.maximum(z / 18, 0) ** 2 + 0.5 * np.maximum(-z / 18, 0) ** 2
def hatline(u, w):                      # w: 0 under the brim at the head, .3 the edge, .55 back at the crown, .8 the top edge, 1 the middle of the top
    a = u * 2 * np.pi; ca, sa = np.cos(a), np.sin(a); rim = 18.3 / np.sqrt((ca / 0.96) ** 2 + sa ** 2); out = np.zeros((len(u), 3)); r0 = crownline(a, np.zeros_like(a))
    k = [0, .28, .30, .32, .52, .56, .60, .80, .86, .92, 1]; R0 = [r0 - 1.2, rim - .35, rim, rim - .35, r0 + 1.1, r0 + .15, crownline(a, 1.2), crownline(a, 8.2), crownline(a, 9.4) - 1.1, crownline(a, 9.4) * .62, 0 * r0]; Y0 = [-.35, -.33, 0, .33, .35, .75, 1.6, 7.8, 9.8, 10.3, 9.9]
    r = sum(np.where((w >= k[i]) & (w <= k[i + 1] + (1e-9 if i == 9 else -1e-12)), mix(R0[i], R0[i + 1], clamp((w - k[i]) / (k[i + 1] - k[i]))), 0) for i in range(10)); y = np.interp(w, k, Y0); out[:, 0], out[:, 2] = r * ca, r * sa
    top = step(3, 9.5, y); x, z = out[:, 0], out[:, 2]; y = np.where(w <= .56, y + bend_(x, z) * step(8.5, 11, r), y); y = y - 0.10 * z * top - 2.5 * np.exp(-(x / 2.3) ** 2) * np.exp(-((z + .5) / 7.5) ** 2) * step(.84, .93, w); pin = np.exp(-((np.abs(a - np.pi / 2) - .78) / .30) ** 2) * step(2.5, 7.5, y) * step(1.0, .80, w); out[:, 0] *= 1 - .20 * pin; out[:, 2] *= 1 - .14 * pin; out[:, 1] = y; return outhat(out)
sheet('hat', hatline, 44, 0, '#1d1714', FELT, 'hat', ring=True, field=hat, ws=[0, .14, .27, .285, .30, .315, .33, .42, .50, .53, .56, .60, .68, .75, .80, .815, .83, .845, .86, .88, .90, .92, .96, 1], tint=lambda v, n, c: c * (1 + 0.08 * wave(v * 0.35))[:, None])
def band(u, w): a = u * 2 * np.pi; y = np.interp(w, [0, .08, .92, 1], [-.1, .9, 3.5, 3.55]); r = crownline(a, y) + np.interp(w, [0, .08, .92, 1], [.36, .32, .24, -.05]); return outhat(np.stack([r * np.cos(a), y, r * np.sin(a)], -1))
sheet('ribbon', band, 40, 0, '#3c1812', SILK, 'hat', ring=True, ws=[0, .08, .5, .92, 1])
def bow(u, w): a = np.pi + 0.35 + (u - .5) * .62; y = np.interp(w, [0, .1, .9, 1], [.75, .8, 3.3, 3.35]); pinch = 1 - .42 * np.exp(-((u - .5) / .13) ** 2); y = 2.05 + (y - 2.05) * pinch; r = crownline(a, y) + .30 + .42 * np.sin(np.pi * clamp(np.abs(u - .5) * 2)) * np.interp(w, [0, .1, .9, 1], [0, 1, 1, 0]); return outhat(np.stack([r * np.cos(a), y, r * np.sin(a)], -1))
sheet('ribbon', bow, 14, 0, '#451d16', SILK, 'hat', ws=[0, .1, .5, .9, 1])

# ---- the body ----
BACK = -17.8
def trunk(p):
    q = side(p); d = egg(q, (0, 22, BACK + 0.6), (16.0, 18.5, 10.8)); d = join(d, egg(q, (0, 1, BACK + 0.6), (14.6, 17, 10.6)), 5); d = join(d, rod(q, (0, 36.2, BACK - 0.5), (15.4, 34.0, BACK - 0.2), 5.6, 5.4), 5); d = join(d, egg(q, (7.5, 27, BACK + 6.2), (6.5, 6.5, 4.6)), 4); return join(d, rod(q, (0, 41.5, BACK), (0, 36, BACK), 6.6, 8.5), 3.0)
def vee(p, top, wide, low, thin=0.45):  # below zero: inside the opening at the front
    w = mix(thin, wide, clamp((p[:, 1] - low) / (top - low)) ** 0.85); return np.maximum(np.abs(p[:, 0]) - w, -(p[:, 2] - BACK - 2))
def spine(v): c = step(8, 26, v[:, 1]); a = step(-8, 8, v[:, 1]); return {'chest': c, 'spine': (1 - c) * a, 'hips': (1 - c) * (1 - a)}
FLOOR = -13
def edge(y): return np.interp(y, [-13, 0, 10, 16, 26, 38], [7.4, 5.2, 4.3, 4.5, 5.4, 7.6])   # how far the coat is open
fold = lambda p: 0.22 * np.sin(p[:, 1] * 0.55 + p[:, 0] * 0.35 + 1.5 * np.sin(p[:, 1] * 0.2)) * step(26, 6, p[:, 1])
def coat(p): d = trunk(p) - 1.15 - fold(side(p)); d = cut(d, np.maximum(np.abs(p[:, 0]) - edge(p[:, 1]), -(p[:, 2] - BACK - 2)), 0.35); d = np.maximum(d, p[:, 1] - 43.2); return np.maximum(d, FLOOR - p[:, 1])
cloth = lambda v, n, c: c * (1 + 0.05 * wave(v * 0.5))[:, None]
part('coat', coat, (-23, FLOOR - 0.6, -32), (23, 44, -2), 0.6, '#221b17', SUIT, spine, keep=0.12, tint=cloth, drop=lambda c, n: (n[:, 2] < -0.35) | (c[:, 1] < -5) | (np.abs(c[:, 0]) < 0.9 * np.abs(c[:, 0]).min()))
def on(x, y, out):                      # the place on his front at (x, y), so far out
    z = np.full(len(x), -1.0)
    for _ in range(60): z = z - (trunk(np.stack([x, y, z], -1)) - out) * 0.8
    return np.stack([x, y, z], -1)
LAP = ([-13, 6.5, 7.6, 14, 21, 28.2, 28.5, 30.0, 31.2, 31.5, 35.5, 39.6], [8.1, 5.6, 5.4, 7.2, 9.2, 11.4, 11.3, 9.9, 11.9, 12.0, 10.8, 9.2])
def lapel(u, w): y = np.interp(w, np.linspace(0, 1, len(LAP[0])), LAP[0]); a = edge(y) - 0.45; x = a + (np.interp(y, *LAP) - a) * u; return on(x, y, np.interp(u, [0, .05, .12, .88, .96, 1], [.6, 1.62, 1.85, 1.95, 1.8, 1.0]) - 0.35 * step(9, 5, y) + 0.5 * step(8, 20, y) * u * (1 - u))
def both_(name, at, *a, **k):            # the same on the other side
    sheet(name, at, *a, **k); m = {**k, 'flip': not k.get('flip', False)}; sheet(name, lambda u, w: at(u, w) * V(-1, 1, 1), *a, **m)
YS = np.unique(np.concatenate([np.linspace(0, 1, 12), np.linspace(0, 1, 34)]))
both_('lapel', lapel, 0, 0, '#292019', SUIT, spine, us=[0, .05, .12, .5, .88, .96, 1], ws=YS, tint=cloth, shade=False)
def rim(u, w): y = mix(20.6, 36.8, w ** 0.9); x = mix(0.02, 5.8, clamp((y - 20.5) / 17.5) ** 0.85); return on(x - 0.12 + 0.95 * u, y, np.interp(u, [0, .15, .85, 1], [.1, .72, .72, .4]))
both_('vest', rim, 0, 16, '#2b1d16', VEST, spine, us=[0, .15, .85, 1], shade=False)
def collar(p): q = turn(p, (0, 41, BACK), -14, 0, 0); a = np.hypot(q[:, 0], (q[:, 2] - BACK)); d = np.abs(a - 8.2 + (q[:, 1] - 41) * 0.28) - 0.45; d = both(d, np.abs(q[:, 1] - 40.6) - 1.9, 0.3); return np.maximum(d, p[:, 2] - BACK - 3.5)
part('collar', collar, (-11, 36, -30), (11, 46, -12), 0.4, '#292019', SUIT, 'chest', keep=0.14, tint=cloth)
def waist(p): d = trunk(p) - 0.45; d = cut(d, vee(p, 38, 5.8, 20.5, 0.02), 0.25); d = np.maximum(d, np.abs(p[:, 0]) - 11); d = np.maximum(d, -(p[:, 2] - BACK - 2)); return np.maximum(np.maximum(d, FLOOR - p[:, 1]), p[:, 1] - 37)
part('vest', waist, (-11.5, FLOOR - 0.6, -18), (11.5, 42, -2), 0.38, '#2b1d16', VEST, spine, keep=0.13, tint=cloth, drop=lambda c, n: (n[:, 2] < -0.35) | (c[:, 1] < -5) | (np.abs(c[:, 0]) > 10.6))
def front(p): d = trunk(p) + 0.1; d = np.maximum(d, -(d + 1)); d = np.maximum(d, np.abs(p[:, 0]) - 8); d = np.maximum(d, 17 - p[:, 1]); return np.maximum(np.maximum(d, -(p[:, 2] - BACK - 2)), p[:, 1] - 41)
part('shirt', front, (-8.5, 16, -17), (8.5, 42, -2), 0.5, '#b3a993', LINEN, 'chest', keep=0.05, drop=lambda c, n: (n[:, 2] < -0.35) | (c[:, 1] < -5))
def neckband(p): q = turn(p, (0, 43, BACK), -12, 0, 0); a = np.hypot(q[:, 0], q[:, 2] - BACK + 0.2); d = np.abs(a - 6.9) - 0.32; return both(d, np.abs(q[:, 1] - 43.0) - 2.3, 0.25)
part('neckband', neckband, (-9, 38, -27), (9, 48, -9), 0.36, '#b8ae9b', LINEN, 'chest', keep=0.07, drop=lambda c, n: c[:, 2] < BACK - 2)
def scarf(p):                           # a soft wide tie: a knot, two tails, folds
    q = turn(p, (0, 39, -9.5), 10, 0, 0); knot = egg(q, (0, 38.8, -8.6), (2.7, 2.2, 2.0)); wrapR = path(side(p), [(1.4, 39.4, -9.0, 1.5), (4.4, 41.4, -11.2, 1.4), (6.6, 43.0, -15.5, 1.2)], 1, 0.6); y = p[:, 1]; t = clamp((39 - y) / 17)
    d = None
    for c, w, lo, z, a in ((-1.5, 2.7, 24.5, 0.0, 0.10), (1.6, 2.5, 27.5, 0.55, -0.12)):
        x = p[:, 0] - c * (0.35 + t * 1.0) - a * (39 - y) * 0.25; half = mix(1.5, w, t ** 0.7); s = trunk(p) - 1.15 - z - 0.9 * np.exp(-((y - 33) / 5) ** 2) - 0.28 * np.cos(x * 2.6); e = both(np.abs(s) - 0.42, np.maximum(np.maximum(np.abs(x) - half, lo + 0.35 * np.abs(x) - y), np.maximum(y - 39, -(p[:, 2] - BACK - 3))), 0.3); d = e if d is None else np.minimum(d, e)
    fold = 0.16 * np.sin(q[:, 0] * 2.4 + q[:, 1] * 0.8); return join(join(knot - fold, wrapR - 0.12 * np.sin(p[:, 1] * 3.2 + p[:, 0]), 0.6), d, 0.7)
part('scarf', scarf, (-9.5, 23, -19), (9.5, 46, -3), 0.32, '#b3a588', SILK, 'chest', keep=0.16, tint=lambda v, n, c: c * (0.94 + 0.08 * wave(v * 1.3))[:, None])
def buttons(p):
    d = None
    for y in (18.2, 12.6, 7.0, 1.4): s = trunk(p) - 0.75; e = both(np.abs(s) - 0.28, np.hypot(p[:, 0], p[:, 1] - y) - 0.72, 0.15); e = np.maximum(e, -(p[:, 2] - BACK)); d = e if d is None else np.minimum(d, e)
    return d
part('buttons', buttons, (-1.2, 0, -10), (1.2, 19.5, -3), 0.16, '#b48a3c', GOLD, spine, keep=0.2, solid=False)
def chain(u, w):                        # from a button of the vest to its pocket
    x = 0.5 + 5.6 * w; y = 12.3 - 3.2 * np.sin(np.pi * w ** 0.8) - 0.4 * w; c = on(x, y, 1.0); a = u * 2 * np.pi; r = 0.20 + 0.07 * np.sin(w * 95); return c + np.stack([0 * a, r * np.cos(a), r * np.sin(a)], -1)
sheet('chain', chain, 6, 40, '#c39a49', GOLD, spine, ring=True, shade=False)
def pocket(p): d = both(np.abs(trunk(p) - 1.55) - 0.35, poly(p[:, 0], p[:, 1], [(9.6, 24.6), (14.0, 25.4), (13.9, 26.6), (9.5, 25.8)]), 0.1); s = both(np.abs(trunk(p) - 1.6) - 0.28, poly(p[:, 0], p[:, 1], [(9.9, 25.2), (13.6, 25.8), (13.2, 28.0), (12.0, 26.9), (11.0, 28.6), (10.4, 26.8)]), 0.1); return np.maximum(np.minimum(d + 9, s), -(p[:, 2] - BACK))
part('square', pocket, (9, 24, -14), (14.5, 29.2, -3), 0.2, '#b3a588', SILK, 'chest', keep=0.2, solid=False)

# ---- one arm and one hand, stretched to -x. The other side is its mirror. ----
def sleeve(p):
    x = -(p[:, 0] - S[0]); t = clamp(x / 50.0); r = mix(6.1, 5.0, clamp(x / 26)); r = np.where(x > 26, mix(5.0, 3.9, clamp((x - 26) / 24)), r); c = V(0, S[1], S[2]); rad = np.hypot((p[:, 1] - c[1]) * 1.0, (p[:, 2] - c[2]) * 1.04); near = np.exp(-((x - 25.5) / 5.5) ** 2); f = 0.30 * near * np.sin(x * 1.5 + 0.5 * p[:, 1]) + 0.14 * np.sin(x * 0.7 + p[:, 2] * 0.5) + 0.12 * np.exp(-((x - 45) / 4) ** 2) * np.sin(x * 2.1)
    d = rad - r - f; d = both(d, x - 47.4, 0.5); cap = length((p - S) / V(1.0, 1.02, 1.0)) - 6.15; d = np.where(x < 0, cap, d); return cut(d, both(rad - 3.0, -(x - 43)), 0.2)
def armbones(v): x = -(v[:, 0] - S[0]); e = 25.8; a = step(e - 4.6, e - 0.4, x); b = step(e + 0.4, e + 4.6, x); return {'armR': 1 - a, 'bendR': a - b, 'foreR': b}
def sleeveline(u, w):
    x = np.interp(w, [0, .05, .11, .985, 1], [-6.0, -4.6, 0, 47.6, 47.7]); a = -u * 2 * np.pi; near = np.exp(-((x - 25.5) / 5.5) ** 2); r = np.where(x > 26, mix(5.0, 3.95, clamp((x - 26) / 22)), mix(6.1, 5.0, clamp(x / 26))); r = np.where(x < 0, np.sqrt(np.maximum(6.1 ** 2 - (x * 1.0) ** 2, 0.01)), r); y, z = np.cos(a), np.sin(a)
    r = r + 0.34 * near * np.sin(x * 1.35 + 2.2 * z) + 0.16 * np.sin(x * 0.7 + 2.2 * z) * step(2, 8, x) + 0.16 * np.exp(-((x - 44) / 4) ** 2) * np.sin(x * 1.9 + z); r = np.where(w >= .9999, 3.3, r); return S + np.stack([-x, r * y, r * z / 1.04], -1)
sheet('sleeve', sleeveline, 22, 0, '#221b17', SLEEVE, armbones, ring=True, field=sleeve, tint=cloth, ws=np.concatenate([[0, .02, .05, .08], np.linspace(.11, .42, 7), np.linspace(.46, .72, 14), np.linspace(.76, .975, 7), [.985, .992, 1]]))
lathe('cuff', [(3.0, 5.0), (3.42, 4.6), (3.42, 0.9), (3.25, 0.7), (2.7, 0.8), (2.6, 3)], tuple(W_), 22, '#b8ae9b', LINEN, 'foreR', axis=(1, 0, 0), field=lambda p: drum(p, tuple(W_ + V(2.7, 0, 0)), 3.4, 2, 0.2, 0), flip=False)
lathe('link', [(0.0, 0.42), (0.5, 0.36), (0.62, 0.2), (0.62, 0)][::-1], tuple(W_ + V(2.2, 0.3, 3.25)), 12, '#c39a49', GOLD, 'foreR', axis=(0, 0, 1), shade=False)
def digits(q):                          # each finger as its own shape, so that every point knows whose it is
    out = {}
    for n, (z, l, r) in FING.items():
        x = -9.6 - (0.5 if n in ('two', 'three') else 0); out[n] = path(q, [(x + 2.2, 0.2, z * 0.97, r * 1.12), (x - l * 0.46, 0.25, z * 1.04, r * 1.0), (x - l * 0.76, 0.0, z * 1.06, r * 0.92), (x - l + r * 0.5, -0.25, z * 1.07, r * 0.8)], 1, 0.25)
    out['thumb'] = path(q, [(-2.4, -0.7, 2.6, 1.75), (-6.3, -0.95, 5.9, 1.25), (-9.6, -0.95, 7.7, 1.02)], 1, 0.4); return out
def hand(p):
    q = p - W_; d = box(q, (-5.9, 0.1, 0), (4.2, 1.35, 3.95), 1.3); d = join(d, egg(q, (-4.2, -0.9, 2.3), (3.6, 1.5, 2.0)), 1.0); d = join(d, rod(q, (3.0, 0, 0), (-2.4, 0, 0), 2.35, 2.2), 1.6)
    for n, e in digits(q).items(): d = join(d, e, 0.75 if n == 'thumb' else 0.32)
    return d
def handbones(v):
    q = v - W_; g = digits(q); names = list(g); near = np.stack([g[n] for n in names], 1); own = near.argmin(1); W = {}
    for i, n in enumerate(names):
        z, l, r = FING.get(n, (0, 0, 0)); x0 = -9.6 - (0.5 if n in ('two', 'three') else 0)
        if n == 'thumb': d = ((q - V(-2.6, -0.5, 3.2)) @ V(-3.8, -0.4, 2.8)) / 4.74; a = step(-0.6, 2.2, d); b = step(3.7, 5.8, d)
        else: d = -(q[:, 0] - x0); a = step(-1.1, 1.1, d); b = step(l * 0.48 - 0.9, l * 0.48 + 0.9, d)
        o = (own == i) * 1.0; W[n + 'R'] = o * a * (1 - b); W[n + 'sR'] = o * a * b
    rest = 1 - sum(W.values()); f = step(-0.6, 2.2, q[:, 0]); W['handR'] = rest * (1 - f); W['foreR'] = rest * f; return W
def palm(v, n, c):
    q = v - W_; under = step(0.1, -0.7, n[:, 1]) * 0.55; c = mix(c, rgb('#7d5744'), under[:, None])
    for nm, (z, l, r) in FING.items(): x = -9.6 - (0.5 if nm in ('two', 'three') else 0) - l + r * 0.75; k = np.exp(-(((q[:, 0] - x) / 0.85) ** 4 + ((q[:, 2] - z * 1.07) / 0.62) ** 4)) * (n[:, 1] > 0.25); c = mix(c, rgb('#8f6a56'), (k * 0.7)[:, None])
    return c
part('hand', hand, W_ + V(-21, -4, -6), W_ + V(3.4, 3.2, 10), 0.25, '#48301f', SKIN, handbones, keep=0.10, tint=palm)
part('ring', lambda p: both(np.abs(rod(p - W_, (-11.4, 0.25, -3.05), (-12.6, 0.25, -3.1), 1.02)) - 0.16, np.abs(p[:, 0] - W_[0] + 12.0) - 0.42, 0.1), W_ + V(-13, -1.6, -4.8), W_ + V(-11, 2, -1.4), 0.13, '#c39a49', GOLD, 'fourR', keep=0.25, solid=False)

import desk  # noqa: E402  the desk and what is on it
desk.build(globals())
HEAD = ('face', 'beard', 'hair', 'brows', 'lids', 'lows', 'eyes', 'throat', 'teeth', 'tongue', 'hat', 'ribbon'); ARM = ('sleeve', 'cuff', 'link'); HAND = ('hand', 'ring')
def group(n): return 'head' if n in HEAD else 'arm' if n in ARM else 'hand' if n in HAND else 'desk' if n.startswith('d-') else n if n.startswith('p-') else 'body'
# His head is a little larger than in life, so that his face can be read when he is small on a phone.
BIG, NECK = 0.15, V(0, 43.5, -16.5)
def grow(v): k = 1 + BIG * step(42.5, 47.5, v[:, 1]); return NECK + (v - NECK) * k[:, None]
for q in PARTS:
    if q['name'] in HEAD:
        old = q['field']; q['bones'] = (lambda v, w=q['bones'](q['v']): w) if callable(q['bones']) else q['bones']; q['v'] = grow(q['v'])
        if old: f0, lo0, hi0 = old; q['field'] = (lambda p, f0=f0: f0(NECK + (p - NECK) / (1 + BIG)) * (1 + BIG), grow(np.array([lo0]))[0] - 2, grow(np.array([hi0]))[0] + 2)
KIN = {'head'}
for n, (up, at) in list(BONES.items()):
    if n == 'head' or up in KIN: KIN.add(n); BONES[n] = (up, grow(np.array([at], float))[0])
save(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/main/texts/live/figure/john.txt'), BONES, group, lambda n: n in ARM + ('hand',))
