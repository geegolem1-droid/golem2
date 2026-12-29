# The desk and what is on it: walnut with a leather pad and a gold edge, a laptop, a lamp, papers, a nameplate, and the things he takes in his hands.
from clay import *
def build(k):
    WOOD, METAL, PAPER, CLAY, LEATHER, GLOW, COFFEE, GOLD, PLATE, FELT = (k[n] for n in ('WOOD', 'METAL', 'PAPER', 'CLAY', 'LEATHER', 'GLOW', 'COFFEE', 'GOLD', 'PLATE', 'FELT'))
    # Flat things are laid out by hand, because clay would need far too many points for them.
    def block(name, c, s, e, color, stuff, bone='desk', tint=None, div=(1, 1, 1), shade=True, bend=None, field=True, sides=(1, 1, 1, 1, 1, 1)):
        c, s = V(*c), V(*s); f = lambda p: box(p, c, s, e); V_, N_, T_ = [], [], []; a = 0
        for ax in range(3):
            for sg in (-1, 1):
                if not sides[ax * 2 + (sg > 0)]: continue
                u, w = [(1, 2), (2, 0), (0, 1)][ax]; line = lambda i: np.concatenate([[-s[i]], np.linspace(-s[i] + e, s[i] - e, div[i] + 1), [s[i]]]); gu, gw = line(u), line(w); nu, nw = len(gu), len(gw)
                U, W = np.meshgrid(gu, gw, indexing='ij'); p = np.zeros((U.size, 3)); p[:, u] = U.ravel(); p[:, w] = W.ravel(); p[:, ax] = sg * s[ax]; inner = np.clip(p, -(s - e), s - e); n = p - inner; n /= np.maximum(length(n), 1e-9)[:, None]; V_.append(inner + n * e + c); N_.append(n)
                for i in range(nu - 1):
                    for j in range(nw - 1): q = a + i * nw + j; r = q + nw; T_ += [[q, r, r + 1], [q, r + 1, q + 1]] if sg > 0 else [[q, r + 1, r], [q, q + 1, r + 1]]
                a += U.size
        v, n, t = np.concatenate(V_), np.concatenate(N_), np.array(T_); t = t[length(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])) > 1e-6]; u, i = np.unique(t.ravel(), return_inverse=True); v, n, t = v[u], n[u], i.reshape(-1, 3)
        if bend: b = bend(v); n = bend(v + n) - b; n /= length(n)[:, None]; v = b
        col = np.tile(rgb(color), (len(v), 1)); col = np.clip(tint(v, n, col), 0, 255) if tint else col; PARTS.append(dict(name=name, v=v, n=n, t=t, c=col, stuff=stuff, bones=bone, shade=shade, field=(f, c - s, c + s) if field and not bend else None)); print(f'{name:14} {len(v):6} points {len(t):6} triangles')
    top = (0, 1, 1, 1, 1, 1); face = (0, 0, 0, 1, 0, 1)
    block('d-top', (0, -1.7, 14), (76, 1.7, 23), 0.5, '#4a2a19', WOOD, div=(10, 1, 6), sides=face)
    block('d-front', (0, -14.5, 33), (70, 11, 1.4), 0.3, '#331b10', WOOD, div=(6, 3, 1), sides=face)
    for x in (-46.5, 0, 46.5): block('d-panel', (x, -14.8, 34.4), (20.5, 8.0, 0.7), 0.45, '#41230f', WOOD, div=(3, 2, 1), sides=(1, 1, 1, 1, 0, 1))
    block('d-edge', (0, -1.7, 37.05), (76.1, 0.32, 0.3), 0.14, '#b98f45', GOLD, sides=face, shade=False)
    block('d-pad', (0, 0.16, 11), (26, 0.2, 13.5), 0.14, '#241712', LEATHER, div=(6, 1, 4), sides=(1, 1, 0, 1, 0, 1))
    # The nameplate. The page writes the name on it.
    lean = lambda c, a: (lambda v: turn(v, c, a, 0, 0)); block('d-foot', (0, 1.0, 31.6), (15.5, 1.0, 2.2), 0.3, '#3a1f11', WOOD, sides=top); block('d-plate', (0, 3.7, 31.8), (14.6, 2.3, 0.32), 0.12, '#c9a050', PLATE, bend=lean((0, 1.6, 31.8), 16), shade=False)
    # The laptop stands at his left, half turned to him. Its screen lights him a little.
    def lap(v): return turn(v, (0, 0, 0), 0, 24, 0) + V(40, 0, 8)     # turn() turns back, so the angles read the other way round
    block('d-base', (0, 0.55, 0), (15.5, 0.45, 10.5), 0.3, '#8d8a86', METAL, bend=lap, sides=(1, 1, 0, 1, 1, 1)); lid = lambda v: lap(turn(v, (0, 0.9, 10.5), -14, 0, 0)); block('d-lid', (0, 10.9, 10.7), (15.5, 10.0, 0.3), 0.25, '#8d8a86', METAL, bend=lid); block('d-screen', (0, 11.0, 10.36), (14.7, 9.1, 0.05), 0.02, '#7f98b4', GLOW, bend=lid, sides=(0, 0, 0, 0, 1, 0), shade=False); block('d-mark', (0, 11.4, 11.02), (1.25, 1.25, 0.03), 0.01, '#d8b25f', GOLD, bend=lambda v: lid(turn(v, (0, 11.4, 11), 0, 0, 45)), sides=(0, 0, 0, 0, 0, 1), shade=False)
    # A banker's lamp.
    L = (-50, 0, -4); lathe('d-lampfoot', [(0, 2.2), (2.2, 2.0), (6.4, 1.5), (7.2, 0.8), (7.2, 0)][::-1], L, 24, '#a9812f', GOLD, 'desk'); lathe('d-lamprod', [(0.75, 1.8), (0.55, 4), (0.55, 24), (1.1, 25), (1.1, 26.5), (0.3, 27.5)], L, 12, '#a9812f', GOLD, 'desk')
    def shadeline(u, w): x = mix(-13.5, 13.5, w); a = mix(-1.95, 1.95, u); r = 5.6 * np.sqrt(np.maximum(1 - (np.abs(w - .5) * 2) ** 8, 0.0)); return V(*L) + V(0, 23.5, 3) + np.stack([x, r * np.cos(a) * 0.92, r * np.sin(a) * 1.05], -1)
    sheet('d-lampshade', shadeline, 14, 0, '#17483a', CLAY, 'desk', ws=[0, .02, .06, .14, .3, .5, .7, .86, .94, .98, 1], front=False); lathe('d-bulb', [(0, -9.5), (1.6, -9), (1.8, 0), (1.6, 9), (0, 9.5)], tuple(V(*L) + V(0, 24.2, 3)), 8, '#ffdca0', GLOW, 'desk', axis=(1, 0, 0), shade=False)
    # A few books at the edge.
    for i, (w, c, r) in enumerate(((11.5, '#3b1512', 5), (10.6, '#1c2a33', -4), (9.6, '#4b3716', 9))): b = lambda v, r=r, i=i: turn(v, (0, 0, 0), 0, r, 0) + V(-38, i * 2.7, 25); block('d-book', (0, 1.35, 0), (w, 1.25, 7.6), 0.35, c, LEATHER, bend=b, sides=top); block('d-pages', (0, 1.35, 0.25), (w - .3, 0.95, 7.6), 0.05, '#cbbd9d', PAPER, bend=b, sides=(1, 1, 0, 0, 0, 0))

    # ---- what he takes in his hands. Each is made around its own middle: the mug and the page stand on y = 0 ----
    lathe('p-mug', [(0, 0.35), (3.3, 0.3), (3.75, 0.0), (4.0, 0.35), (4.15, 2), (4.25, 9.3), (4.1, 9.55), (3.85, 9.3), (3.8, 7.9)], (0, 0, 0), 26, '#b9af9c', CLAY, 'mug', field=None); lathe('p-coffee', [(3.82, 8.0), (0, 8.02)], (0, 0, 0), 18, '#1a0d07', COFFEE, 'mug', shade=False); lathe('p-mugband', [(4.24, 6.1), (4.3, 6.2), (4.32, 7.0), (4.27, 7.1)], (0, 0, 0), 26, '#b98f45', GOLD, 'mug', shade=False)
    def handle(u, w): a = mix(-1.75, 1.75, w); c = np.stack([-(4.1 + 2.7 * np.cos(a)), 4.9 + 2.9 * np.sin(a), 0 * a], -1); o = np.stack([-np.cos(a), np.sin(a), 0 * a], -1); t = u * 2 * np.pi; return c + 0.62 * np.cos(t)[:, None] * o + 0.75 * np.sin(t)[:, None] * V(0, 0, 1)
    sheet('p-handle', handle, 9, 12, '#b9af9c', CLAY, 'mug', ring=True, shade=False)
    # The pen lies along x, its tip at the middle.
    lathe('p-pen', [(0.05, 0), (0.22, 0.5), (0.42, 1.9), (0.56, 2.6), (0.6, 7.6), (0.6, 13.2), (0.45, 14), (0, 14.2)], (0, 0, 0), 10, '#120f10', CLAY, 'pen', axis=(1, 0, 0), shade=False); lathe('p-penring', [(0.62, 7.4), (0.68, 7.5), (0.68, 8.1), (0.62, 8.2)], (0, 0, 0), 10, '#c39a49', GOLD, 'pen', axis=(1, 0, 0), shade=False); lathe('p-pentip', [(0.05, -0.02), (0.24, 0.5), (0.4, 1.6)], (0, 0, 0), 8, '#c39a49', GOLD, 'pen', axis=(1, 0, 0), shade=False)
    # The watch: its face looks along +y, and its cover opens at the back.
    lathe('p-watch', [(0, -0.75), (1.9, -0.6), (2.6, -0.1), (2.6, 0.2), (2.4, 0.3), (2.25, 0.18)], (0, 0, 0), 24, '#c39a49', GOLD, 'watch', shade=False); lathe('p-dial', [(2.27, 0.16), (0, 0.17)], (0, 0, 0), 20, '#e9e1cd', PAPER, 'watch', shade=False)
    for a, l, w in ((60, 1.25, .16), (-52, 1.8, .11)): block('p-hands', (0, 0.22, -l / 2), (w, 0.02, l / 2), 0.01, '#1b1411', PAPER, 'watch', bend=lambda v, a=a: turn(v, (0, 0, 0), 0, a, 0), sides=(0, 0, 0, 1, 0, 0), shade=False)
    lathe('p-cover', [(2.5, 0), (2.62, 0.1), (2.3, 0.5), (1.4, 0.72), (0, 0.8)], (0, 0, 2.6), 22, '#c39a49', GOLD, 'cover', shade=False); lathe('p-crown', [(0.3, 2.5), (0.3, 3.0), (0.62, 3.1), (0.62, 3.6), (0, 3.7)], (0, -0.1, 0), 10, '#c39a49', GOLD, 'watch', axis=(0, 0, 1), shade=False)
    # The papers.
    for i, (x, z, r) in enumerate(((0.35, -0.2, 3), (-0.2, 0.15, -2), (0, 0, 0))): block('p-page', (0, 0.14 + i * 0.24, 0), (8.2, 0.11, 10.8), 0.05, ('#aea48f', '#b8ae99', '#c3b9a5')[i], PAPER, 'page', bend=lambda v, x=x, z=z, r=r: turn(v, (0, 0, 0), 0, r, 0) + V(x, 0, z), shade=False)
    for i in range(7): block('p-line', (-0.6 * (i % 3 == 2) * 2.2, 0.745, -7.4 + i * 1.75), (5.9 - 1.3 * (i % 3 == 2), 0.004, 0.13), 0.001, '#6c6157', PAPER, 'page', sides=(0, 0, 0, 1, 0, 0), shade=False)
