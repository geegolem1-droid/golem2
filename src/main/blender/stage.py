# Golem's own program inside Blender. It is the only code Golem ever runs there: no agent writes any of it, and nothing an agent wrote is
# run as code. It gets one file with plain numbers and names, made and checked by scene.cjs, builds that scene, and makes pictures, a film
# or a model from it. It reads and writes only in the folder it is given. Works with Blender 4.2 and later.
#   blender -b --factory-startup ... --python stage.py -- <what> <folder>
import json, math, os, re, sys, threading, time
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Quaternion, Vector, noise

V = bpy.app.version
import warnings
warnings.simplefilter('ignore', DeprecationWarning)
RAD = math.pi / 180


FINE = 1.0  # how many corners round things get; models for games have fewer, photos more


def sides(n):
    return max(8, int(n * FINE) // 2 * 2)


def say(kind, **more):
    print('\nGOLEM ' + json.dumps({'t': kind, **more}), flush=True)


# ---------------------------------------------------------------- small helpers
def rgb(hex_color):
    h = hex_color.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def mix(a, b, k):
    return tuple(a[i] + (b[i] - a[i]) * k for i in range(3)) + (1.0,)


def fresh():
    FONTS.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system = 'METRIC'
    return s


def put(name, data, parent=None):
    o = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(o)
    if parent is not None:
        o.parent = parent
    return o


# Curves of an action, in the way Blender before 4.4 and after it keeps them.
def curve_maker(thing):
    ad = thing.animation_data or thing.animation_data_create()
    act = ad.action or bpy.data.actions.new(thing.name)
    ad.action = act
    if hasattr(act, 'slots'):
        slot = ad.action_slot or (act.slots[0] if len(act.slots) else act.slots.new(thing.id_type, thing.name))
        ad.action_slot = slot
        layer = act.layers[0] if len(act.layers) else act.layers.new('Layer')
        strip = layer.strips[0] if len(layer.strips) else layer.strips.new(type='KEYFRAME')
        bag = strip.channelbag(slot, ensure=True)
        return lambda path, index: bag.fcurves.new(path, index=index)
    return lambda path, index: act.fcurves.new(path, index=index)


INTERPOLATION = {'CONSTANT': 0, 'LINEAR': 1}


def keys(thing, path, rows, hold=()):
    """rows: [[frame, a, b, c], ...]. Straight lines between them; after a frame in hold nothing moves until the next one."""
    rows = np.asarray(rows, dtype=np.float32)
    make = curve_maker(thing)
    for i in range(rows.shape[1] - 1):
        fc = make(path, i)
        fc.keyframe_points.add(len(rows))
        fc.keyframe_points.foreach_set('co', rows[:, [0, i + 1]].ravel())
        kind = np.full(len(rows), INTERPOLATION['LINEAR'], dtype=np.int32)
        for h in hold:
            kind[rows[:, 0] == h] = INTERPOLATION['CONSTANT']
        fc.keyframe_points.foreach_set('interpolation', kind)
        fc.update()


def value(thing, path, rows):
    v = rows[0][1:]
    setattr(thing, path, v if len(v) > 1 else v[0])


# ---------------------------------------------------------------- shapes
def finish(bm, name, smooth=True, angle=38):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    if smooth and len(me.polygons):
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), dtype=bool))
        me.set_sharp_from_angle(angle=angle * RAD)
    return me


def rounded(bm, by, segments=4, angle=30):
    segments = segments if FINE >= 1 else 2
    if by <= 0:
        return
    edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > angle * RAD]
    if edges:
        bmesh.ops.bevel(bm, geom=edges, offset=by, segments=segments, profile=0.5, affect='EDGES', clamp_overlap=True)


def shape_box(p):
    w, d, h = p['size']
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    rounded(bm, min(p['round'], min(w, d, h) * 0.49))
    return finish(bm, 'box')


def shape_ball(p):
    bm = bmesh.new()
    if p.get('low'):
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
    else:
        bmesh.ops.create_uvsphere(bm, u_segments=sides(48), v_segments=sides(24), radius=1)
    bmesh.ops.scale(bm, vec=p['size'], verts=bm.verts)
    return finish(bm, 'ball', angle=60)


def shape_cylinder(p):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=8 if p.get('low') else p.get('sides') or sides(64), radius1=max(p['r'], 1e-4), radius2=max(p['r2'], 1e-4), depth=p['h'])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    rounded(bm, min(p['round'], p['h'] * 0.49, max(p['r'], p['r2']) * 0.49), 3, 35)
    return finish(bm, 'cylinder')


def shape_capsule(p):
    r, r2, h = p['r'], p['r2'], p['h']
    rows = [(r * math.sin(a), -h / 2 - r * math.cos(a)) for a in np.linspace(0, math.pi / 2, 9 if FINE >= 1 else 4)] + [(r2 * math.cos(a), h / 2 + r2 * math.sin(a)) for a in np.linspace(0, math.pi / 2, 9 if FINE >= 1 else 4)]
    return lathe(rows, sides(32), 'capsule', 60)


def lathe(rows, around, name, angle=38):
    bm = bmesh.new()
    rings = []
    for r, z in rows:
        if r < 1e-5:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in np.linspace(0, 2 * math.pi, around, endpoint=False)])
    for a, b in zip(rings, rings[1:]):
        for i in range(around):
            j = (i + 1) % around
            q = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            f = list(dict.fromkeys(q))
            if len(f) > 2:
                try:
                    bm.faces.new(f)
                except ValueError:
                    pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(bm, name, angle=angle)


def smooth_line(points, per, closed=False):
    """A soft line through all points (Catmull-Rom)."""
    P = [Vector(p) for p in points]
    n = len(P)
    if n < 3 and not closed:
        return P
    out = []
    for i in range(n if closed else n - 1):
        a, b, c, d = (P[(i + k) % n] if closed else P[min(max(i + k, 0), n - 1)] for k in (-1, 0, 1, 2))
        for s in range(per):
            t = s / per
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed:
        out.append(P[-1])
    return out


def shape_lathe(p):
    rows = [(max(0, r), z) for r, z in p['outline']]
    if p['soft'] and len(rows) > 2:
        rows = [(max(0, v.x), v.y) for v in smooth_line([(r, z, 0) for r, z in rows], 16 if FINE > 1 else 6)]
    me = lathe(rows, sides(64), 'lathe')
    if p.get('flat'):
        me.transform(Matrix.Diagonal((1, p['flat'], 1, 1)))
    return me


def shape_tube(p):
    pts = p['points']
    line = smooth_line(pts, 18 if FINE > 1 else 8 if FINE == 1 else 4, p['closed']) if p['soft'] else [Vector(q) for q in pts]
    r, around, n = p['r'], sides(16), len(line)
    r2 = p.get('r2', r)
    bm = bmesh.new()
    rings, side = [], None
    for i, c in enumerate(line):
        a = line[(i - 1) % n] if p['closed'] or i else c
        b = line[(i + 1) % n] if p['closed'] or i < n - 1 else c
        d = (b - a)
        d = d.normalized() if d.length > 1e-9 else Vector((0, 0, 1))
        if side is None:
            side = d.orthogonal().normalized()
        side = (side - d * side.dot(d))
        side = side.normalized() if side.length > 1e-6 else d.orthogonal().normalized()
        up = d.cross(side)
        k = i / max(1, n - 1)
        rr = r + (r2 - r) * k
        rings.append([bm.verts.new(c + (side * math.cos(t) + up * math.sin(t)) * rr) for t in np.linspace(0, 2 * math.pi, around, endpoint=False)])
    pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if p['closed'] else [])
    for a, b in pairs:
        for i in range(around):
            bm.faces.new((a[i], a[(i + 1) % around], b[(i + 1) % around], b[i]))
    if not p['closed']:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(bm, 'tube', angle=50)


def shape_ring(p):
    line = [(math.cos(a) * p['r'], math.sin(a) * p['r'], 0) for a in np.linspace(0, 2 * math.pi, sides(72), endpoint=False)]
    return shape_tube({'points': line, 'r': p['thick'], 'closed': True, 'soft': False})


def curve_mesh(cu, name):
    o = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
    bpy.data.objects.remove(o)
    bpy.data.curves.remove(cu)
    if len(me.polygons):
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), dtype=bool))
        me.set_sharp_from_angle(angle=32 * RAD)
    return me


def stand_up(me, middle=True):
    """Flat outlines are drawn in x and y. This turns them upright, facing the front, with their middle at 0."""
    me.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
    if middle and len(me.vertices):
        co = np.empty(len(me.vertices) * 3, dtype=np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        me.transform(Matrix.Translation(-Vector((co.min(0) + co.max(0)).tolist()) / 2))
    return me


def shape_cut(p):
    cu = bpy.data.curves.new('cut', 'CURVE')
    cu.dimensions = '2D'
    cu.fill_mode = 'BOTH'
    r = p['round']
    cu.extrude = max(0.0005, p['depth'] / 2 - r)
    cu.bevel_depth, cu.bevel_resolution, cu.offset = r, 3, -r
    for outline in p['outlines']:
        pts = smooth_line([(x, y, 0) for x, y in outline], 8, True) if p['soft'] else [Vector((x, y, 0)) for x, y in outline]
        sp = cu.splines.new('POLY')
        sp.points.add(len(pts) - 1)
        for q, c in zip(sp.points, pts):
            q.co = (c.x, c.y, 0, 1)
        sp.use_cyclic_u = True
    return stand_up(curve_mesh(cu, 'cut'), p['middle'])


FONTS = {}


def font(name):
    if name not in FONTS:
        f = os.path.join(FOLDER, name + '.woff2')
        try:
            FONTS[name] = bpy.data.fonts.load(f) if os.path.exists(f) else None
        except RuntimeError:
            FONTS[name] = None
    return FONTS[name]


def shape_text(p):
    cu = bpy.data.curves.new('text', 'FONT')
    f = font(p['font'])
    if f:
        cu.font = f
    cu.body = p['text']
    cu.align_x = 'CENTER'
    cu.size = p['h'] / 0.7
    r = min(p['round'], p['h'] * 0.05, p['depth'] * 0.45)
    cu.extrude = max(0.0005, p['depth'] / 2 - r)
    cu.bevel_depth, cu.bevel_resolution = r, 2
    cu.space_line = 0.9
    cu.resolution_u = 16 if FINE > 1 else 8
    return stand_up(curve_mesh(cu, 'text'))


def shape_rock(p):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2 if p['low'] else 5 if FINE >= 1 else 3, radius=1)
    s = p['seed'] * 7.13
    for v in bm.verts:
        c = v.co.copy()
        k = 0.34 * noise.noise(c * 0.9 + Vector((s, 0, 0))) + (0 if p['low'] else 0.12 * noise.noise(c * 2.7 + Vector((0, s, 0))) + 0.03 * noise.noise(c * 9))
        cell = noise.voronoi(c * 1.3 + Vector((s, s, 0)))[0]
        v.co = c * (0.86 + k + 0.16 * cell[0])
    bmesh.ops.scale(bm, vec=p['size'], verts=bm.verts)
    return finish(bm, 'rock', smooth=not p['low'], angle=45)


def shape_cloud(p):
    rng = np.random.default_rng(p['seed'])
    bm = bmesh.new()
    w, d, h = p['size']
    for i in range(9):
        a = i / 8 * 2 - 1
        r = (0.55 - 0.32 * a * a) * (0.8 + 0.4 * rng.random())
        m = Matrix.Translation((a * 0.75, (rng.random() - 0.5) * 0.5, r * 0.45)) @ Matrix.Scale(r, 4)
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1, matrix=m)
    me = finish(bm, 'cloud')
    o = put('cloud-tmp', me)
    mod = o.modifiers.new('r', 'REMESH')
    mod.mode, mod.voxel_size = 'VOXEL', 0.06 if not p['low'] and FINE >= 1 else 0.16
    sm = o.modifiers.new('s', 'SMOOTH')
    sm.factor, sm.iterations = 0.6, 3 if p['low'] else 10
    dg = bpy.context.evaluated_depsgraph_get()
    out = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
    bpy.data.objects.remove(o)
    out.transform(Matrix.Diagonal((w / 1.9, d / 1.2, h / 0.95, 1)))
    out.polygons.foreach_set('use_smooth', np.full(len(out.polygons), not p['low'], dtype=bool))
    return out


def shape_hills(p):
    w, d, h = p['size']
    n = 40 if p['low'] else 150
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=n, y_segments=n, size=0.5)
    s = p['seed'] * 3.7
    keep = p['flat']
    for v in bm.verts:
        x, y = v.co.x * w, v.co.y * d
        q = Vector((x / max(w, d) * 5 + s, y / max(w, d) * 5, s))
        z = noise.fractal(q, 0.9, 2.1, 2 if p['low'] else 6) * 0.5 + 0.45
        far = min(1, max(0, (math.hypot(x, y) - keep) / max(0.01, keep * 0.9))) if keep else 1
        v.co = (x, y, max(0, z) * h * far * far * (3 - 2 * far))
    return finish(bm, 'hills', smooth=not p['low'], angle=70)


def shape_plane(p):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    bmesh.ops.scale(bm, vec=(p['size'][0], p['size'][1], 1), verts=bm.verts)
    return finish(bm, 'plane')


def shape_net(p):
    """A net between corners, as thin strings. rows of points, each row a string, and the strings across them."""
    bm = bmesh.new()
    G = [[Vector(q) for q in row] for row in p['grid']]
    lines = G + [list(c) for c in zip(*G)]
    for line in lines:
        for a, b in zip(line, line[1:]):
            d = b - a
            if d.length < 1e-6:
                continue
            m = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
            bmesh.ops.create_cone(bm, cap_ends=False, segments=5 if FINE >= 1 else 3, radius1=p['r'], radius2=p['r'], depth=d.length, matrix=m)
    return finish(bm, 'net', angle=80)


SHAPES = {'box': shape_box, 'ball': shape_ball, 'cylinder': shape_cylinder, 'capsule': shape_capsule, 'ring': shape_ring, 'tube': shape_tube, 'lathe': shape_lathe, 'cut': shape_cut, 'text': shape_text, 'rock': shape_rock, 'cloud': shape_cloud, 'hills': shape_hills, 'plane': shape_plane, 'net': shape_net}


# ---------------------------------------------------------------- materials
class Nodes:
    def __init__(self, tree):
        self.tree = tree

    def add(self, kind, **inputs):
        n = self.tree.nodes.new(kind)
        for k, v in inputs.items():
            if hasattr(n, k) and not k[0].isupper():
                setattr(n, k, v)
        return n

    def join(self, a, b):
        self.tree.links.new(a, b)


def socket(node, *names):
    for n in names:
        if n in node.inputs:
            return node.inputs[n]
    return None


def out(node, *names):
    for n in names:
        if n in node.outputs:
            return node.outputs[n]
    return node.outputs[0]


# kind: roughness, metal, more
KINDS = {
    'plastic': {'rough': 0.32, 'coat': 0.25}, 'metal': {'rough': 0.22, 'metal': 1}, 'glass': {'rough': 0.03, 'glass': 1}, 'rubber': {'rough': 0.75}, 'wood': {'rough': 0.5, 'coat': 0.12, 'pattern': 'wood'},
    'stone': {'rough': 0.85, 'pattern': 'stone', 'bump': 0.5}, 'fabric': {'rough': 0.9, 'sheen': 0.5, 'bump': 0.12}, 'skin': {'rough': 0.5, 'under': 0.12}, 'glow': {'rough': 0.5, 'glow': 6}, 'water': {'rough': 0.04, 'coat': 0.6, 'pattern': 'waves', 'bump': 0.35},
    'clay': {'rough': 0.62, 'bump': 0.1, 'under': 0.06}, 'paint': {'rough': 0.38, 'coat': 0.7}, 'gem': {'rough': 0.05, 'glass': 0.75, 'coat': 0.5}, 'leather': {'rough': 0.55, 'pattern': 'grain', 'bump': 0.35}, 'leaf': {'rough': 0.6, 'under': 0.08, 'pattern': 'noise'}, 'cloud': {'rough': 1, 'under': 0.3}, 'flat': {'rough': 1}
}


def material(name, m, fast=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    N = Nodes(mat.node_tree)
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    k = {**KINDS[m['kind']], **{a: b for a, b in m.items() if b is not None}}
    base = rgb(m['color'])
    second = rgb(m['color2']) if m.get('color2') else mix(base, (0.02, 0.02, 0.02), 0.45)
    bsdf.inputs['Base Color'].default_value = base
    mat.diffuse_color = base
    bsdf.inputs['Roughness'].default_value = k['rough']
    bsdf.inputs['Metallic'].default_value = k.get('metal', 0)
    if k.get('coat'):
        socket(bsdf, 'Coat Weight', 'Clearcoat').default_value = k['coat']
        socket(bsdf, 'Coat Roughness', 'Clearcoat Roughness').default_value = 0.08
    if k.get('glass'):
        socket(bsdf, 'Transmission Weight', 'Transmission').default_value = k['glass']
        bsdf.inputs['IOR'].default_value = 1.45
        for flag in ('use_raytrace_refraction', 'use_screen_refraction'):
            if hasattr(mat, flag):
                setattr(mat, flag, True)
    if k.get('under') and not fast:
        socket(bsdf, 'Subsurface Weight', 'Subsurface').default_value = k['under']
        bsdf.inputs['Subsurface Radius'].default_value = (0.12, 0.05, 0.03)
        if 'Subsurface Scale' in bsdf.inputs:
            bsdf.inputs['Subsurface Scale'].default_value = 0.3
    if k.get('sheen'):
        socket(bsdf, 'Sheen Weight', 'Sheen').default_value = k['sheen']
    if k.get('glow'):
        socket(bsdf, 'Emission Color', 'Emission').default_value = base
        bsdf.inputs['Emission Strength'].default_value = k['glow']
    if m.get('clear') is not None and m['clear'] < 1:
        bsdf.inputs['Alpha'].default_value = m['clear']
        if hasattr(mat, 'surface_render_method'):
            mat.surface_render_method = 'BLENDED' if m['clear'] < 0.99 else 'DITHERED'
    pattern = k.get('pattern', '')
    if fast or (not pattern and not k.get('bump')):
        return mat
    where = N.add('ShaderNodeTexCoord')
    fit = N.add('ShaderNodeMapping')
    N.join(where.outputs['Object'], fit.inputs['Vector'])
    s = k.get('scale') or 1
    fit.inputs['Scale'].default_value = (s, s, s)
    at = fit.outputs['Vector']
    height = colour = None
    ramp = None

    def ramped(value_out, a=0.35, b=0.65, soft=True):
        r = N.add('ShaderNodeValToRGB')
        r.color_ramp.interpolation = 'EASE' if soft else 'CONSTANT'
        r.color_ramp.elements[0].position, r.color_ramp.elements[0].color = a, base
        r.color_ramp.elements[1].position, r.color_ramp.elements[1].color = b, second
        N.join(value_out, r.inputs['Fac'])
        return r.outputs['Color']

    def noisy(scale, detail=4, rough=0.55, twist=0):
        n = N.add('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value, n.inputs['Roughness'].default_value, n.inputs['Distortion'].default_value = scale, detail, rough, twist
        N.join(at, n.inputs['Vector'])
        return out(n, 'Fac', 'Factor')

    def wave(scale, twist, kind='BANDS'):
        n = N.add('ShaderNodeTexWave')
        n.wave_type = kind
        n.inputs['Scale'].default_value, n.inputs['Distortion'].default_value, n.inputs['Detail'].default_value = scale, twist, 2
        N.join(at, n.inputs['Vector'])
        return out(n, 'Fac', 'Factor')

    if pattern in ('noise', 'camo'):
        f = noisy(3, 3)
        colour, height = ramped(f, 0.45 if pattern == 'camo' else 0.3, 0.55 if pattern == 'camo' else 0.75, pattern != 'camo'), f
    elif pattern == 'marble':
        colour = ramped(noisy(1.6, 8, 0.6, 2.2), 0.47, 0.6)
    elif pattern == 'stone':
        f = noisy(5, 9, 0.62)
        colour, height = ramped(f, 0.25, 0.8), f
    elif pattern == 'wood':  # the grain runs along the height
        long = N.add('ShaderNodeMapping')
        long.inputs['Scale'].default_value = (9, 9, 0.7)
        N.join(at, long.inputs['Vector'])
        at = long.outputs['Vector']
        f = noisy(1.1, 5, 0.6, 1.2)
        colour, height = ramped(f, 0.3, 0.78), f
    elif pattern == 'planks':  # long boards side by side, each a little different, with the grain running along them
        c = N.add('ShaderNodeTexBrick')
        if name != 'Ground':  # upright on anything that is no floor
            turn = N.add('ShaderNodeMapping')
            turn.inputs['Rotation'].default_value = (math.pi / 2, 0, 0)
            N.join(at, turn.inputs['Vector'])
            at = turn.outputs['Vector']
        for part, v in (('Scale', 1), ('Mortar Size', 0.0025), ('Mortar Smooth', 0.3), ('Bias', 0), ('Brick Width', 1.9), ('Row Height', 0.11)):
            c.inputs[part].default_value = v
        c.offset, c.offset_frequency = 0.37, 3
        c.inputs['Color1'].default_value, c.inputs['Color2'].default_value, c.inputs['Mortar'].default_value = base, second, mix(second, (0, 0, 0), 0.55)
        N.join(at, c.inputs['Vector'])
        long = N.add('ShaderNodeMapping')
        long.inputs['Scale'].default_value = (0.9, 16, 1)
        N.join(at, long.inputs['Vector'])
        grain = N.add('ShaderNodeTexNoise')
        grain.inputs['Scale'].default_value, grain.inputs['Detail'].default_value, grain.inputs['Distortion'].default_value = 2.2, 4, 0.8
        N.join(long.outputs['Vector'], grain.inputs['Vector'])
        dim = N.add('ShaderNodeHueSaturation')
        level = N.add('ShaderNodeMapRange')
        level.inputs['From Min'].default_value, level.inputs['From Max'].default_value, level.inputs['To Min'].default_value, level.inputs['To Max'].default_value = 0.3, 0.7, 0.8, 1.12
        N.join(out(grain, 'Fac', 'Factor'), level.inputs['Value'])
        N.join(level.outputs['Result'], dim.inputs['Value'])
        N.join(c.outputs['Color'], dim.inputs['Color'])
        colour = dim.outputs['Color']
    elif pattern == 'stripes':
        colour = ramped(wave(1.0, 0), 0.5, 0.5, False)
    elif pattern == 'rings':
        colour = ramped(wave(1.0, 0, 'RINGS'), 0.5, 0.5, False)
    elif pattern == 'checker':
        c = N.add('ShaderNodeTexChecker')
        c.inputs['Scale'].default_value = 2
        c.inputs['Color1'].default_value, c.inputs['Color2'].default_value = base, second
        N.join(at, c.inputs['Vector'])
        colour = c.outputs['Color']
    elif pattern == 'bricks':
        c = N.add('ShaderNodeTexBrick')
        c.inputs['Scale'].default_value = 3
        c.inputs['Color1'].default_value, c.inputs['Color2'].default_value, c.inputs['Mortar'].default_value = base, mix(base, (0, 0, 0), 0.2), second
        turn = N.add('ShaderNodeMapping')
        turn.inputs['Rotation'].default_value = (math.pi / 2, 0, 0)
        N.join(at, turn.inputs['Vector'])
        N.join(turn.outputs['Vector'], c.inputs['Vector'])
        colour, height = c.outputs['Color'], out(c, 'Fac', 'Factor')
    elif pattern in ('dots', 'cells'):
        v = N.add('ShaderNodeTexVoronoi')
        v.inputs['Scale'].default_value = 4
        if pattern == 'dots':
            v.inputs['Randomness'].default_value = 0
        N.join(at, v.inputs['Vector'])
        colour = ramped(v.outputs['Distance'], 0.28, 0.32) if pattern == 'dots' else ramped(v.outputs['Distance'], 0.1, 0.8)
        height = v.outputs['Distance'] if pattern == 'cells' else None
    elif pattern == 'grain':
        height = noisy(60, 2)
    elif pattern == 'waves':
        height = noisy(3, 3, 0.5, 0.6)
    elif pattern == 'worn':
        f = noisy(4, 10, 0.7)
        colour, height = ramped(f, 0.52, 0.62), None
    if colour is not None:
        N.join(colour, bsdf.inputs['Base Color'])
        if k.get('glow'):
            N.join(colour, socket(bsdf, 'Emission Color', 'Emission'))
    if k.get('bump'):
        b = N.add('ShaderNodeBump')
        b.inputs['Strength'].default_value = k['bump']
        b.inputs['Distance'].default_value = 0.05 / s
        N.join(height if height is not None else noisy({'fabric': 90, 'clay': 7}.get(m['kind'], 14), 3), b.inputs['Height'])
        N.join(b.outputs['Normal'], bsdf.inputs['Normal'])
    return mat


# ---------------------------------------------------------------- light, sky and ground
def aim(o, at):
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = (Vector(at) - o.location).to_track_quat('-Z', 'Y')


def lamp(kind, name, where, at, power, colour='#ffffff', size=1.0):
    d = bpy.data.lights.new(name, kind)
    d.energy, d.color = power, rgb(colour)[:3]
    if kind == 'AREA':
        d.shape, d.size = 'DISK', size
    elif kind == 'SUN':
        d.angle = size * RAD
    else:
        d.shadow_soft_size = size
    o = put(name, d)
    o.location = where
    aim(o, at)
    return o


def world(rows, strength=1.0, stars=0):
    """A sky from the ground (0) to straight up (1), as a soft run of colours."""
    w = bpy.data.worlds.new('Sky')
    bpy.context.scene.world = w
    w.use_nodes = True
    N = Nodes(w.node_tree)
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    tc, sep, ramp = N.add('ShaderNodeTexCoord'), N.add('ShaderNodeSeparateXYZ'), N.add('ShaderNodeValToRGB')
    N.join(tc.outputs['Generated'], sep.inputs['Vector'])
    half = N.add('ShaderNodeMapRange')
    half.inputs['From Min'].default_value, half.inputs['From Max'].default_value = -1, 1
    N.join(sep.outputs['Z'], half.inputs['Value'])
    N.join(half.outputs['Result'], ramp.inputs['Fac'])
    e = ramp.color_ramp.elements
    ramp.color_ramp.interpolation = 'EASE'
    while len(e) < len(rows):
        e.new(0.5)
    for el, (at, c) in zip(e, rows):
        el.position, el.color = 0.5 + at / 2, rgb(c)
    colour = ramp.outputs['Color']
    if stars:
        v = N.add('ShaderNodeTexVoronoi')
        v.inputs['Scale'].default_value = 170
        N.join(tc.outputs['Generated'], v.inputs['Vector'])
        dot = N.add('ShaderNodeMapRange')
        dot.inputs['From Min'].default_value, dot.inputs['From Max'].default_value, dot.inputs['To Min'].default_value, dot.inputs['To Max'].default_value = 0.0, 0.09, 1, 0
        N.join(v.outputs['Distance'], dot.inputs['Value'])
        few = N.add('ShaderNodeSeparateColor')
        N.join(v.outputs['Color'], few.inputs['Color'])
        pick = N.add('ShaderNodeMapRange')
        pick.inputs['From Min'].default_value, pick.inputs['From Max'].default_value = 0.55, 1
        N.join(few.outputs[0], pick.inputs['Value'])
        mul = N.add('ShaderNodeMath', operation='MULTIPLY')
        N.join(dot.outputs['Result'], mul.inputs[0])
        N.join(pick.outputs['Result'], mul.inputs[1])
        gain = N.add('ShaderNodeMath', operation='MULTIPLY')
        gain.inputs[1].default_value = stars
        N.join(mul.outputs[0], gain.inputs[0])
        add = N.add('ShaderNodeVectorMath', operation='ADD')
        N.join(colour, add.inputs[0])
        N.join(gain.outputs[0], add.inputs[1])
        colour = add.outputs[0]
    N.join(colour, bg.inputs['Color'])
    bg.inputs['Strength'].default_value = strength


# sky: colours from below the horizon to straight up. key, fill, rim: light from the front, the other side and behind; power for a scene 2 m wide.
LOOKS = {
    'studio': {'sky': [(-1, '#9ea3aa'), (0, '#c3c7cc'), (1, '#e2e5e8')], 'power': 0.42, 'ground': 'studio', 'tint': '#c9ccd0', 'key': (430, '#fff1df', 2.6), 'fill': (60, '#dbe8ff', 4.0), 'rim': (260, '#ffffff', 1.6), 'bloom': 0.05},
    'dark': {'sky': [(-1, '#050507'), (0, '#101116'), (1, '#1d2029')], 'power': 0.6, 'ground': 'studio', 'tint': '#17181d', 'key': (900, '#ffe7c9', 2.2), 'fill': (110, '#9fb8ff', 4.0), 'rim': (850, '#cfdcff', 1.4), 'bloom': 0.35},
    'day': {'sky': [(-1, '#8c9a86'), (-0.02, '#e4f0f8'), (0.1, '#b4d8f5'), (0.4, '#5aa2ea'), (1, '#2a6cc4')], 'power': 1.2, 'ground': 'grass', 'sun': (5.2, '#fff1d8', (0.45, -0.62, 0.72), 1.2), 'bloom': 0.06},
    'sunset': {'sky': [(-1, '#5a3a34'), (-0.02, '#ffb768'), (0.05, '#ff8f4d'), (0.16, '#e8607c'), (0.45, '#7a55a8'), (1, '#33458f')], 'power': 1.05, 'ground': 'grass', 'sun': (6.5, '#ff9a4d', (0.8, -0.3, 0.27), 2.0), 'fill': (110, '#c9b6ff', 5.0), 'bloom': 0.3},
    'night': {'sky': [(-1, '#04050a'), (0, '#1d2a55'), (0.3, '#101a3d'), (1, '#060a1c')], 'power': 1.3, 'stars': 4, 'ground': 'grass', 'shade': '#35614f', 'sun': (4.0, '#8fb0ff', (-0.5, -0.35, 0.7), 1.0), 'key': (430, '#ffcf94', 1.2), 'bloom': 0.45},
    'space': {'sky': [(-1, '#010104'), (0, '#04050f'), (1, '#010104')], 'power': 1.0, 'stars': 7, 'ground': 'none', 'sun': (4.6, '#fff6e8', (0.55, -0.75, 0.4), 0.6), 'fill': (200, '#7f97ff', 4.0), 'rim': (900, '#5d7cff', 3.0), 'bloom': 0.4},
    'neon': {'sky': [(-1, '#050309'), (0, '#1a0f2e'), (1, '#07060f')], 'power': 0.8, 'ground': 'wet', 'key': (700, '#ff3fa4', 1.6), 'fill': (650, '#23d5ff', 1.8), 'rim': (900, '#7a5cff', 1.4), 'bloom': 0.75},
    'snow': {'sky': [(-1, '#cfd8e2'), (0, '#eaf0f6'), (0.4, '#b9cfe8'), (1, '#86abd4')], 'power': 1.15, 'ground': 'snow', 'sun': (3.4, '#fff0dc', (-0.55, -0.5, 0.42), 3.0), 'bloom': 0.08},
    'underwater': {'sky': [(-1, '#021a2b'), (0, '#0f6f94'), (0.6, '#2fa6c4'), (1, '#b4f4f4')], 'power': 1.0, 'ground': 'sand', 'air': ('#0f6f94', 1.6, 9.0), 'sun': (4.2, '#c8fbff', (0.2, -0.35, 0.9), 5.0), 'fill': (120, '#58d3ff', 4.0), 'bloom': 0.3}
}
GROUNDS = {
    'studio': None, 'grass': ('#76a544', '#5d8d35'), 'field': ('#5d9a45', '#498638'), 'sand': ('#d9bd8a', '#c2a06a'), 'snow': ('#f1f5fa', '#dfe8f2'), 'wet': ('#0d0d12', '#17171e'), 'concrete': ('#8d8f92', '#74777b'), 'wood': ('#a9743f', '#7c5129'), 'court': ('#d49a5b', '#c4874a'), 'ice': ('#cfe6f2', '#a9cde0'), 'dirt': ('#6d4f36', '#4c3625'), 'water': ('#12506b', '#0c3a52')
}


def far_away(mat, colour, start, end):
    """What is far away takes the colour of the sky at the horizon, as in real air."""
    N = Nodes(mat.node_tree)
    end_ = next(n for n in mat.node_tree.nodes if n.type == 'OUTPUT_MATERIAL')
    old = end_.inputs['Surface'].links[0].from_socket
    view, fit, air, blend = N.add('ShaderNodeCameraData'), N.add('ShaderNodeMapRange'), N.add('ShaderNodeEmission'), N.add('ShaderNodeMixShader')
    fit.inputs['From Min'].default_value, fit.inputs['From Max'].default_value = start, end
    fit.interpolation_type = 'SMOOTHSTEP'
    air.inputs['Color'].default_value = rgb(colour)
    N.join(view.outputs['View Distance'], fit.inputs['Value'])
    N.join(fit.outputs['Result'], blend.inputs[0])
    N.join(old, blend.inputs[1])
    N.join(air.outputs['Emission'], blend.inputs[2])
    N.join(blend.outputs[0], end_.inputs['Surface'])
    return air


def ground(kind, tint, spread, fast):
    if kind == 'none':
        return None
    if kind == 'studio':  # a floor that runs up into a wall without an edge
        s = max(6, spread * 3)
        rows = [(-s * 3, 0), (s * 0.7, 0)] + [(s * 0.7 + math.sin(a) * s * 0.55, s * 0.55 - math.cos(a) * s * 0.55) for a in np.linspace(0, math.pi / 2, 24)[1:]] + [(s * 1.25, s * 4)]
        bm = bmesh.new()
        L = [[bm.verts.new((x, y, z)) for y, z in rows] for x in (-s * 5, s * 5)]
        for i in range(len(rows) - 1):
            bm.faces.new((L[0][i], L[0][i + 1], L[1][i + 1], L[1][i])).normal_flip()
        o = put('Ground', finish(bm, 'ground', angle=80))
        o.data.materials.append(material('Ground', {'kind': 'flat', 'color': tint, 'rough': 0.55}, True))
        return o
    size = max(120, spread * 30)
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=2, y_segments=2, size=size)
    o = put('Ground', finish(bm, 'ground'))
    a, b = GROUNDS[kind] if tint is None else (tint, '#%02x%02x%02x' % tuple(int(int(tint[i:i + 2], 16) * 0.72) for i in (1, 3, 5)))
    more = {'grass': {'kind': 'flat', 'pattern': 'noise', 'scale': 0.6}, 'field': {'kind': 'flat', 'pattern': 'stripes', 'scale': 0.32, 'rough': 0.95}, 'sand': {'kind': 'flat', 'pattern': 'noise', 'scale': 1.2, 'bump': 0.6, 'rough': 0.95}, 'snow': {'kind': 'cloud', 'pattern': 'noise', 'scale': 0.8, 'bump': 0.5, 'rough': 0.7},
            'wet': {'kind': 'paint', 'pattern': 'noise', 'scale': 0.8, 'rough': 0.12, 'coat': 0.8}, 'concrete': {'kind': 'stone', 'scale': 0.5, 'bump': 0.25, 'rough': 0.8}, 'wood': {'kind': 'wood', 'pattern': 'planks', 'scale': 0.8, 'rough': 0.42}, 'court': {'kind': 'paint', 'pattern': 'planks', 'scale': 1.3, 'rough': 0.2, 'coat': 0.7}, 'ice': {'kind': 'paint', 'pattern': 'marble', 'scale': 0.3, 'rough': 0.08}, 'dirt': {'kind': 'stone', 'scale': 0.9, 'bump': 0.7, 'rough': 0.95}, 'water': {'kind': 'water', 'scale': 0.5}}[kind]
    o.data.materials.append(material('Ground', {'color': a, 'color2': b, **more}, fast))
    return o


def grass(kind, spread, tint, far=11, seed=3):
    """Real blades near the middle: a few tiles of them, laid next to each other in different directions."""
    rng = np.random.default_rng(seed)
    tall, wide, step, count = (0.075, 0.007, 1.0, 5200) if kind == 'grass' else (0.028, 0.006, 1.0, 5200)
    reach = min(far, max(6 * far / 11, spread * 2.4))
    a, b = (GROUNDS[kind] if tint is None else (tint, tint))
    mats = [material('Blade', {'kind': 'leaf', 'color': a, 'color2': b, 'pattern': ''}, True), material('Blade 2', {'kind': 'leaf', 'color': '#8ab04c' if tint is None else tint, 'pattern': ''}, True)]
    tiles = []
    for t in range(9):  # three tiles, each full, half full and thin, so that the blades have no edge
        bm = bmesh.new()
        for i in range(int(count * (1, 0.4, 0.1)[t // 3])):
            x, y = rng.random() - 0.5, rng.random() - 0.5
            h, w, d, lean = tall * (0.5 + rng.random()), wide * (0.7 + 0.6 * rng.random()), rng.random() * math.tau, rng.random() * 0.7
            c, s = math.cos(d), math.sin(d)
            v = [bm.verts.new((x - c * w / 2, y - s * w / 2, 0)), bm.verts.new((x + c * w / 2, y + s * w / 2, 0)), bm.verts.new((x - s * h * lean, y + c * h * lean, h))]
            bm.faces.new(v).material_index = int(rng.random() < 0.25)
        me = finish(bm, 'grass', smooth=False)
        for m in mats:
            me.materials.append(m)
        tiles.append(me)
    n = int(math.ceil(reach / step))
    for i in range(-n, n + 1):
        for j in range(-n, n + 1):
            away = math.hypot(i, j) / (n + 0.3)
            if away <= 1:
                o = put('Grass', tiles[int(rng.integers(3)) + (6 if away > 0.8 else 3 if away > 0.55 else 0)])
                o.location, o.rotation_euler = (i * step, j * step, 0), (0, 0, int(rng.integers(4)) * math.pi / 2)


def light(plan, box):
    L = {**LOOKS[plan['look']]}
    lo, hi = box
    mid, spread = (lo + hi) / 2, max(1.0, (hi - lo).length / 2)
    world(L['sky'], L['power'], L.get('stars', 0))
    g = plan['ground']
    kind = g['kind'] or L['ground']
    near = min(spread, 12)
    floor = None
    if kind != 'none':
        floor = ground(kind, g['color'] or (L.get('tint', '#c9ccd0') if kind == 'studio' else L.get('shade') if kind in ('grass', 'field') else None), near, plan['fast'])
    if floor and kind != 'studio' and not plan['fast']:
        horizon = min((c for c in L['sky'] if c[0] >= -0.05), key=lambda c: abs(c[0]))[1]
        far_away(floor.data.materials[0], horizon, *((near * L['air'][1], near * L['air'][2]) if L.get('air') else (near * 5 + 6, near * 22 + 60))).inputs['Strength'].default_value = L['power']
    if kind in ('grass', 'field') and not plan['fast']:
        grass(kind, near, g['color'] or L.get('shade'), 28 if plan.get('photo') else 11)
    if L.get('air') and not plan['fast']:  # water between you and everything
        colour, a, b = L['air']
        for m in bpy.data.materials:
            if m.name not in ('Ground', 'Dots Stroke'):
                far_away(m, colour, near * a, near * b * 2).inputs['Strength'].default_value = L['power']
    s = near / 1.2
    for name, side in (('key', (-0.75, -0.8, 0.95)), ('fill', (0.95, -0.55, 0.45)), ('rim', (0.35, 1.0, 0.85))):
        if L.get(name):
            power, colour, size = L[name]
            where = mid + Vector(side) * near * 2.4
            where.z = max(where.z, 0.6 * near)
            lamp('AREA', name.title(), where, mid, power * s * s * 0.55 * plan['light'], colour, size * s)
    if L.get('sun'):
        power, colour, way, size = L['sun']
        lamp('SUN', 'Sun', mid + Vector(way) * 30, mid, power * plan['light'], colour, size)
    return L


# ---------------------------------------------------------------- the scene
class Stage:
    def __init__(self, plan):
        self.plan, self.scene = plan, fresh()
        self.things, self.meshes, self.mats = {}, {}, {}
        s = self.scene
        s.frame_start, s.frame_end = 1, plan['frames']
        s.render.fps = plan['fps']
        s.render.resolution_x, s.render.resolution_y = plan['size']
        s.render.resolution_percentage = 100

    def mat(self, name):
        if name not in self.mats:
            self.mats[name] = material(name, self.plan['materials'][name], self.plan['fast'])
        return self.mats[name]

    def mesh(self, t):
        key = json.dumps(t['shape'], sort_keys=True) + '|' + (t['material'] or '')
        if key not in self.meshes:
            me = SHAPES[t['shape']['kind']](t['shape'])
            if t['material']:
                me.materials.clear()
                me.materials.append(self.mat(t['material']))
                me.polygons.foreach_set('material_index', np.zeros(len(me.polygons), dtype=np.int32))
            self.meshes[key] = me
        return self.meshes[key]

    def build(self):
        for t in self.plan['things']:
            o = put(t['id'], self.mesh(t) if t['shape'] else None, self.things.get(t['parent']) if t['parent'] else None)
            o.rotation_mode = 'QUATERNION'
            if not t['shape']:
                o.empty_display_size = 0.05
            self.things[t['id']] = o
            loc, rot, size = t['loc'], t['rot'], t['scale']
            if t['rest']:  # stands on the ground: lifted by what lies below its middle
                low = self.lowest(t, Matrix.LocRotScale(None, Quaternion(rot[0][1:]), Vector(size[0][1:])))
                loc = [[r[0], r[1], r[2], r[3] - low] for r in loc]
            for path, rows in (('location', loc), ('rotation_quaternion', rot), ('scale', size)):
                value(o, path, rows)
                if len(rows) > 1:
                    leaps = [a[0] for a, b in zip(rows, rows[1:]) if max(abs(x - y) for x, y in zip(a[1:], b[1:])) > 1.2] if t.get('leaps') and path == 'location' else ()
                    keys(o, path, rows, leaps)
            if t['show'] and t['shape']:
                a, b = t['show']
                rows = ([[1, 1.0]] if a > 1 else []) + [[a, 0.0]] + ([[b, 1.0]] if b <= self.plan['frames'] else [])
                if len(rows) > 1:
                    keys(o, 'hide_render', rows, hold=[r[0] for r in rows])
        self.scene.frame_set(1)
        self.fall()

    def lowest(self, t, turn):
        """The lowest point of a thing with all its parts, when it stands at 0."""
        low = [1e9]

        def walk(tid, m):
            for q in self.plan['things']:
                if (tid is None and q is t) or (tid is not None and q['parent'] == tid):
                    here = m @ (Matrix.Identity(4) if tid is None else Matrix.LocRotScale(Vector(q['loc'][0][1:]), Quaternion(q['rot'][0][1:]), Vector(q['scale'][0][1:])))
                    if q['shape']:
                        me = self.mesh(q)
                        co = np.empty(len(me.vertices) * 3, dtype=np.float32)
                        me.vertices.foreach_get('co', co)
                        if len(co):
                            M = np.array(here)
                            low[0] = min(low[0], float((co.reshape(-1, 3) @ M[2, :3] + M[2, 3]).min()))
                    if q['id'] in self.kids:
                        walk(q['id'], here)
        self.kids = {q['parent'] for q in self.plan['things'] if q['parent']}
        walk(None, turn)
        return low[0] if low[0] < 1e8 else 0

    # Things that fall and bump into each other. It is worked out once and then written down as plain movement.
    def fall(self):
        rows = [t for t in self.plan['things'] if t['physics']]
        moving = [t for t in rows if t['physics']['kind'] == 'falls']
        if not moving:
            return
        s = self.scene
        with bpy.context.temp_override(scene=s):
            bpy.ops.rigidbody.world_add()
        w = s.rigidbody_world
        w.collection = bpy.data.collections.new('Bodies')
        w.substeps_per_frame, w.solver_iterations = 12, 20
        w.point_cache.frame_start, w.point_cache.frame_end = 1, self.plan['frames']
        floor = None
        if self.plan['floor']:
            floor = put('Floor', shape_box({'size': (400, 400, 2), 'round': 0}))
            floor.location.z = -1
        made = {'ball': 'SPHERE', 'box': 'BOX'}
        for t in rows + ([{'id': None, 'physics': {'kind': 'solid', 'bounce': 0.5, 'grip': 0.6}, 'shape': {'kind': 'box'}, 'loc': [0], 'rot': [0]}] if floor else []):
            o = floor if t['id'] is None else self.things[t['id']]
            w.collection.objects.link(o)
            b = o.rigid_body
            f = t['physics']
            b.type = 'ACTIVE' if f['kind'] == 'falls' else 'PASSIVE'
            b.collision_shape = made.get(t['shape']['kind'], 'CONVEX_HULL' if f['kind'] == 'falls' else 'MESH')
            if t['shape']['kind'] == 'ball' and len(set(t['shape']['size'])) > 1:
                b.collision_shape = 'CONVEX_HULL'
            b.restitution, b.friction = f['bounce'], f['grip']
            b.use_margin, b.collision_margin = True, 0.001 if t['shape']['kind'] in ('ball', 'box') else 0.004
            if f['kind'] == 'falls':
                b.mass = f['mass']
                b.linear_damping, b.angular_damping = 0.03, 0.08
                if f['at'] > 1 or any(f['push']):  # moved by hand until it is let go, which also gives it its push
                    self.throw(o, f, t)
            elif len(t['loc']) > 1 or len(t['rot']) > 1:
                b.kinematic = True
        N = self.plan['frames']
        seen = {t['id']: [] for t in moving}
        for f in range(1, N + 1):
            s.frame_set(f)
            for t in moving:
                m = self.things[t['id']].matrix_world
                seen[t['id']].append((f, *m.translation, *m.to_quaternion()))
        s.frame_set(1)
        for t in rows:
            o = self.things[t['id']]
            w.collection.objects.unlink(o)
        with bpy.context.temp_override(scene=s):
            bpy.ops.rigidbody.world_remove()
        if floor:
            bpy.data.objects.remove(floor)
        for t in moving:
            o = self.things[t['id']]
            size = o.scale.copy()
            o.animation_data_clear()
            o.rotation_mode = 'QUATERNION'
            o.scale = size
            r = np.array(seen[t['id']])
            for i in range(1, len(r)):  # the same turn can be written in two ways; keep to one
                if (r[i, 4:] * r[i - 1, 4:]).sum() < 0:
                    r[i, 4:] *= -1
            keys(o, 'location', r[:, :4])
            keys(o, 'rotation_quaternion', r[:, [0, 4, 5, 6, 7]])

    def throw(self, o, f, t):
        fps, at = self.plan['fps'], max(3, f['at'])
        base = Vector(t['loc'][0][1:])
        if t['rest']:
            base = o.location.copy()
        push = Vector(f['push']) / fps
        o.animation_data_clear()
        rows = [[1, *base], [at - 2, *base]] if at > 3 else [[1, *base]]
        rows += [[at, *(base + push * (2 if at > 3 else at - 1))]]
        keys(o, 'location', rows)
        b = o.rigid_body
        b.kinematic = True
        b.keyframe_insert('kinematic', frame=1)
        b.keyframe_insert('kinematic', frame=at)
        b.kinematic = False
        b.keyframe_insert('kinematic', frame=at + 1)

    # ---- where things are ----
    def under(self, names):
        """The things of the scene that carry these names, with their parts."""
        want = {t['id'] for t in self.plan['things'] if not names or t['name'] in names or t['id'] in names}
        return [self.things[t['id']] for t in self.plan['things'] if t['shape'] and (t['id'] in want or t['name'] in (names or []))]

    def corners(self, objects):
        out_ = []
        for o in objects:
            if o.hide_render:
                continue
            m = np.array(o.matrix_world)
            c = np.array([[*q, 1] for q in o.bound_box])
            out_.append((c @ m.T)[:, :3])
        return np.concatenate(out_) if out_ else np.zeros((1, 3))

    def spread(self):
        names = [t['name'] for t in self.plan['things'] if t['counts']]
        objects = self.under(names) or self.under([])
        lo, hi = np.full(3, 1e9), np.full(3, -1e9)
        N = self.plan['frames']
        for f in sorted({1, N // 4 + 1, N // 2 + 1, N * 3 // 4 + 1, N}):
            self.scene.frame_set(f)
            c = self.corners(objects)
            lo, hi = np.minimum(lo, np.percentile(c, 1, axis=0)), np.maximum(hi, np.percentile(c, 99, axis=0))
        return Vector(lo.tolist()), Vector(hi.tolist())

    # ---- the camera ----
    def camera(self):
        s, plan = self.scene, self.plan
        d = bpy.data.cameras.new('Camera')
        cam = put('Camera', d)
        s.camera = cam
        cam.rotation_mode = 'QUATERNION'
        d.clip_start, d.clip_end = 0.03, 3000
        d.sensor_width = d.sensor_height = 36  # the long side of the picture, also when it stands upright
        d.sensor_fit = 'HORIZONTAL' if plan['size'][0] >= plan['size'][1] else 'VERTICAL'
        wide = plan['size'][0] / plan['size'][1]
        places, turns, lenses, sharp, cuts = [], [], [], [], []
        for shot in plan['shots']:
            a, b = shot['f0'], shot['f1']
            who = self.under(shot['on'])
            half = 18 / shot['lens']
            tx, ty = (half, half / wide) if wide >= 1 else (half * wide, half)
            if shot['at']:
                P = [Vector(shot['at'][min(1, k)]) for k in range(len(shot['at']))]
            follow = shot['move'] == 'follow'
            step = 3 if follow else max(1, (b - a) // 6)
            look = {}
            for f in sorted({*range(a, b + 1, step), b}):
                s.frame_set(f)
                look[f] = self.corners(who)
            fs = sorted(look)
            whole = np.concatenate(list(look.values()))
            centre = lambda c: (c.min(0) + c.max(0)) / 2
            mids = np.array([centre(look[f]) for f in fs])
            still = centre(whole)
            size = whole if not follow else np.concatenate([look[f] - centre(look[f]) for f in fs])
            origin = still if not follow else np.zeros(3)

            def spot(side, height, target, dist):
                e, h = side * RAD, height * RAD
                way = Vector((math.sin(e) * math.cos(h), -math.cos(e) * math.cos(h), math.sin(h)))
                return Vector(target.tolist()) + way * dist

            def fit(side, height):  # how far away everything just fills the wanted part of the picture
                q = (Vector((0, 0, 0)) - spot(side, height, np.zeros(3), 1)).to_track_quat('-Z', 'Y').inverted().to_matrix()
                p = (size - origin) @ np.array(q).T
                need = np.maximum(np.abs(p[:, 0]) / tx, np.abs(p[:, 1]) / ty) / shot['fills'] + p[:, 2]
                return max(0.25, float(need.max()))

            span = shot['amount']
            n = b - a
            base = fit(shot['side'], shot['height'])
            if shot['move'] == 'orbit':
                base = max(fit(shot['side'] + span * k, shot['height']) for k in (-0.5, -0.25, 0, 0.25, 0.5))
            for f in range(a, b + 1):
                k = (f - a) / max(1, n)
                e = k * k * (3 - 2 * k) if shot['soft'] else k
                m = np.array([np.interp(f, fs, mids[:, i]) for i in range(3)]) if follow else still
                side, height, dist, shift = shot['side'], shot['height'], base, 0
                if shot['move'] == 'orbit':
                    side += span * (k - 0.5)
                elif shot['move'] == 'push':
                    dist *= 1 + span * (1 - e)
                elif shot['move'] == 'pull':
                    dist *= 1 + span * e
                elif shot['move'] == 'rise':
                    height += span * (e - 0.5)
                elif shot['move'] == 'slide':
                    shift = base * span * (k - 0.5)
                p = spot(side, height, m, dist)
                target = Vector(m.tolist())
                if shift:
                    right = Vector((math.cos(side * RAD), math.sin(side * RAD), 0))
                    p += right * shift
                    target += right * shift * 0.55
                if shot['at']:
                    p = P[0].lerp(P[-1], e)
                    if shot['to']:
                        target = Vector(shot['to'])
                if self.plan['floor']:
                    p.z = max(p.z, 0.12)
                if shot['shake']:
                    q = Vector((f * 0.09, a * 1.7, 0))
                    p += Vector((noise.noise(q), noise.noise(q + Vector((9, 0, 0))), noise.noise(q + Vector((0, 9, 0))))) * shot['shake'] * dist * 0.05
                gap = target - p
                r = (gap if gap.length > 1e-6 else Vector((0, 1, 0))).to_track_quat('-Z', 'Y')
                if turns and sum(x * y for x, y in zip(turns[-1][1:], r)) < 0:
                    r.negate()
                places.append([f, *p])
                turns.append([f, *r])
                lenses.append([f, shot['lens']])
                sharp.append([f, max(0.05, gap.length - (0 if not who else 0))])
            cuts.append(b)
        keys(cam, 'location', places, cuts)
        keys(cam, 'rotation_quaternion', turns, cuts)
        if len({r[1] for r in lenses}) > 1:
            keys(d, 'lens', [r for i, r in enumerate(lenses) if i in (0, len(lenses) - 1) or r[1] != lenses[i - 1][1]], [r[0] for r in lenses])
        else:
            d.lens = lenses[0][1]
        blur = [x['blur'] for x in plan['shots']]
        if any(blur):
            d.dof.use_dof = True
            wide_open = 1.1 if plan.get('photo') else 2.4  # a photo has time for a really soft background
            stops = [[x['f0'], wide_open / x['blur'] if x['blur'] else 128] for x in plan['shots']]
            d.dof.aperture_fstop = stops[0][1]
            make = curve_maker(d)
            for path, rows in (('dof.focus_distance', sharp), ('dof.aperture_fstop', stops)):
                fc = make(path, 0)
                fc.keyframe_points.add(len(rows))
                fc.keyframe_points.foreach_set('co', np.asarray(rows, dtype=np.float32).ravel())
                fc.keyframe_points.foreach_set('interpolation', np.array([0 if path.endswith('stop') or r[0] in cuts else 1 for r in rows], dtype=np.int32))
                fc.update()

    # ---- pictures ----
    def engine(self, name, samples, look):
        s, r = self.scene, self.scene.render
        bright = self.plan['look'] in ('day', 'studio', 'snow', 'underwater', 'sunset')
        s.view_settings.view_transform = 'Khronos PBR Neutral' if bright else 'AgX'
        s.view_settings.look = 'None' if bright else 'AgX - Medium High Contrast'
        s.view_settings.exposure = self.plan['exposure']
        if name == 'eevee':
            r.engine = 'BLENDER_EEVEE' if V >= (5, 0, 0) else 'BLENDER_EEVEE_NEXT'
            e = s.eevee
            e.taa_render_samples = samples
            for k, v in (('use_raytracing', True), ('use_shadows', True), ('shadow_ray_count', 1), ('shadow_step_count', 4)):
                if hasattr(e, k):
                    setattr(e, k, v)
        else:
            r.engine = 'CYCLES'
            c = s.cycles
            c.device = 'CPU'
            c.samples, c.use_adaptive_sampling, c.adaptive_threshold = samples, True, 0.1
            c.use_light_tree = False  # with three lamps, trying each of them is quicker
            c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 5, 1, 2, 5, 6
            c.caustics_reflective = c.caustics_refractive = False
            c.sample_clamp_indirect = 4
            c.use_denoising = True
            c.denoiser = 'OPENIMAGEDENOISE'
            for k, v in (('denoising_prefilter', 'FAST'), ('denoising_quality', 'BALANCED')):
                try:
                    setattr(c, k, v)
                except (AttributeError, TypeError):
                    pass
            if self.plan.get('photo'):  # one picture that is looked at for longer than a moment: more light, and nothing smoothed away
                c.adaptive_threshold, c.sample_clamp_indirect, c.time_limit = 0.04, 8, self.plan['photo']
                c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 8, 3, 4, 8, 12
                for k, v in (('denoising_prefilter', 'ACCURATE'), ('denoising_quality', 'HIGH')):
                    try:
                        setattr(c, k, v)
                    except (AttributeError, TypeError):
                        pass
        r.use_motion_blur = self.plan['motion'] and name != 'eevee'
        r.motion_blur_shutter = 0.4
        r.use_persistent_data = True
        if self.plan['threads']:
            r.threads_mode, r.threads = 'FIXED', self.plan['threads']
        r.film_transparent = False
        picture(s, 'PNG')
        try:
            self.bloom(look.get('bloom', 0))
        except (AttributeError, KeyError, TypeError, RuntimeError) as e:
            say('note', text='No bloom: ' + str(e)[:120])

    def bloom(self, much):
        if not much:
            return
        s = self.scene
        if V >= (5, 0, 0):
            tree = bpy.data.node_groups.new('Finish', 'CompositorNodeTree')
            tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
            s.compositing_node_group = tree
            end = tree.nodes.new('NodeGroupOutput')
        else:
            s.use_nodes = True
            tree = s.node_tree
            tree.nodes.clear()
            end = tree.nodes.new('CompositorNodeComposite')
        layer, glare = tree.nodes.new('CompositorNodeRLayers'), tree.nodes.new('CompositorNodeGlare')
        if 'Type' in glare.inputs:
            glare.inputs['Type'].default_value = 'Bloom'
        else:
            glare.glare_type = 'BLOOM' if V >= (4, 2, 0) else 'FOG_GLOW'
        for k, v in (('Threshold', 1.0), ('Strength', much), ('Size', 0.55)):
            if k in glare.inputs:
                glare.inputs[k].default_value = v
        if 'Strength' not in glare.inputs:
            glare.threshold, glare.size, glare.mix = 1.0, 7, much * 1.2 - 1
        if 'Quality' in glare.inputs:
            glare.inputs['Quality'].default_value = 'Medium'
        tree.links.new(layer.outputs['Image'], glare.inputs['Image'])
        tree.links.new(glare.outputs['Image'], end.inputs['Image'])
        s.render.use_compositing = True
        if hasattr(s.render, 'compositor_device'):
            s.render.compositor_device = 'CPU'  # works on every PC, also one without a graphics card


def picture(s, kind):
    i = s.render.image_settings
    if hasattr(i, 'media_type'):
        i.media_type = 'IMAGE'
    i.file_format = kind
    i.color_mode = 'RGB'
    if kind == 'PNG':
        i.color_depth, i.compression = '8', 30
    if kind == 'JPEG':
        i.quality = 86


def shoot(s, frame, path):
    s.frame_set(frame)
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    if not os.path.exists(path):
        raise RuntimeError('Blender made no picture.')


# What can be seen in a still, in per cent of the picture, from the lower left corner. The agent gets this in words next to the pictures.
def facts(stage, frame, path):
    s = stage.scene
    s.frame_set(frame)
    cam, dg = s.camera, bpy.context.evaluated_depsgraph_get()
    M = np.array(cam.calc_matrix_camera(dg, x=s.render.resolution_x, y=s.render.resolution_y) @ cam.matrix_world.inverted())
    seen, eye = [], cam.matrix_world.translation
    for name in dict.fromkeys(t['name'] for t in stage.plan['things'] if t['counts']):
        objects = [o for o in stage.under([name]) if not o.hide_render]
        if not objects:
            continue
        c = np.concatenate([stage.corners([o]) for o in objects])
        p = np.c_[c, np.ones(len(c))] @ M.T
        ahead = p[:, 3] > 0.01
        if not ahead.any():
            seen.append({'id': name, 'out': 'behind the camera'})
            continue
        q = p[ahead, :2] / p[ahead, 3:4]
        x0, y0 = ((q.min(0) + 1) * 50).round().astype(int).tolist()
        x1, y1 = ((q.max(0) + 1) * 50).round().astype(int).tolist()
        row = {'id': name, 'x': [x0, x1], 'y': [y0, y1]}
        if x1 < 0 or y1 < 0 or x0 > 100 or y0 > 100:
            row = {'id': name, 'out': 'outside the picture'}
        else:
            mine, best = {o.name for o in objects}, None
            for o in sorted(objects, key=lambda o: -max(o.dimensions))[:4]:
                mid = o.matrix_world @ (sum((Vector(b) for b in o.bound_box), Vector()) / 8)
                ok, _, _, _, hit, _ = s.ray_cast(dg, eye, (mid - eye).normalized())
                best = None if not ok or hit.name in mine else hit.name
                if best is None:
                    break
            if best and best.split('.')[0] not in ('Ground', 'Grass'):
                row['hidden'] = next((t['name'] for t in stage.plan['things'] if t['id'] == best), best)
        seen.append(row)
    img = bpy.data.images.load(path)
    px = np.empty(len(img.pixels), dtype=np.float32)
    img.pixels.foreach_get(px)
    grey = px.reshape(-1, img.channels)[:, :3].mean(1)
    bpy.data.images.remove(img)
    return {'frame': frame, 'seen': seen, 'light': round(float(grey.mean()), 3), 'white': round(float((grey > 0.985).mean()), 3), 'black': round(float((grey < 0.012).mean()), 3)}


# ---------------------------------------------------------------- films from pictures
def cutter(plan, files):
    """A strip of finished pictures with the words on top."""
    s = fresh()
    s.view_settings.view_transform = 'Standard'
    s.view_settings.look = 'None'
    s.view_settings.exposure = 0
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = *plan['size'], 100
    s.render.fps = plan['fps']
    s.frame_start, s.frame_end = 1, len(files)
    ed = s.sequence_editor_create()
    strips = ed.strips if hasattr(ed, 'strips') else ed.sequences
    show = strips.new_image('Pictures', files[0], 1, 1, fit_method='FIT')
    for f in files[1:]:
        show.elements.append(os.path.basename(f))
    if hasattr(show, 'frame_final_duration'):
        show.frame_final_duration = len(files)
    s.render.use_sequencer = True
    return s, strips


PLACES = {'bottom': (0.5, 0.12), 'top': (0.5, 0.88), 'middle': (0.5, 0.5), 'lower left': (0.06, 0.14), 'upper left': (0.06, 0.86)}


def words(plan, s, strips, first=1, frames=None):
    w, h = plan['size']
    for i, t in enumerate(plan['words']):
        a, b = max(1, t['f0'] - first + 1), t['f1'] - first + 1
        if b < 1 or (frames and a > frames):
            continue
        # The strip starts later than the picture needs, so its length is given in the way each version of Blender wants it.
        try:
            x = strips.new_effect(name=f'Words {i}', type='TEXT', channel=3 + i, frame_start=a, length=max(1, b - a + 1))
        except TypeError:
            x = strips.new_effect(name=f'Words {i}', type='TEXT', channel=3 + i, frame_start=a, frame_end=b + 1)
        x.text = t['text']
        f = font(t['font'])
        if f:
            x.font = f
        x.font_size = max(12, int(h * t['size'] if w >= h else w * t['size'] * 1.2))
        x.color = (*[c for c in srgb(t['color'])], 1)
        x.use_shadow, x.shadow_color = True, (0, 0, 0, 0.55)
        x.location = PLACES[t['place']]
        left = t['place'].endswith('left')
        for k in ('anchor_x', 'alignment_x', 'align_x'):
            if hasattr(x, k):
                setattr(x, k, 'LEFT' if left else 'CENTER')
        for k in ('anchor_y', 'align_y'):
            if hasattr(x, k):
                setattr(x, k, 'CENTER')
        x.wrap_width = 0.9
        x.blend_type = 'ALPHA_OVER'
        soft = min(8, max(1, (b - a) // 4))
        for fr, v in ((a, 0 if a > 1 else 1), (a + soft, 1), (b - soft, 1), (b, 0 if not frames or b < frames else 1)):
            if fr >= a:
                x.blend_alpha = v
                x.keyframe_insert('blend_alpha', frame=fr)


def srgb(h):
    return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]


def lay_words(plan, files, frames):
    """Puts the words on single pictures, each at its own moment."""
    if not plan['words']:
        return
    for f, frame in zip(files, frames):
        if not any(t['f0'] <= frame <= t['f1'] for t in plan['words']):
            continue
        s, strips = cutter(plan, [f])
        words({**plan, 'words': [{**t, 'f0': 1, 'f1': 1} for t in plan['words'] if t['f0'] <= frame <= t['f1']]}, s, strips, 1, 1)
        picture(s, 'PNG')
        done = f + '.w.png'
        shoot(s, 1, done)
        os.replace(done, f)


def film(plan, files, path):
    s, strips = cutter(plan, files)
    words(plan, s, strips, 1, len(files))
    i = s.render.image_settings
    if hasattr(i, 'media_type'):
        i.media_type = 'VIDEO'
    i.file_format = 'FFMPEG'
    x = s.render.ffmpeg
    x.format, x.codec = 'MPEG4', 'H264'
    x.constant_rate_factor, x.ffmpeg_preset, x.gopsize = 'HIGH', 'GOOD', plan['fps']
    x.audio_codec = 'NONE'
    s.render.use_file_extension = False
    s.render.filepath = path
    bpy.ops.render.render(animation=True)
    if not os.path.exists(path) or os.path.getsize(path) < 500:
        raise RuntimeError('Blender could not write the film.')


# ---------------------------------------------------------------- what Golem asks for
def ready(plan, camera=True):
    st = Stage(plan)
    st.build()
    box = st.spread()
    look = light(plan, box)
    if camera:
        st.camera()
    st.engine(plan['engine'], plan['samples'], look)
    return st


def do_stills(plan):
    t = time.time()
    st = ready(plan)
    say('built', seconds=round(time.time() - t, 2), things=len(st.things))
    files, rows = [], []
    for i, f in enumerate(plan['stills']):
        path = os.path.join(FOLDER, f'still-{i}.png')
        at = time.time()
        shoot(st.scene, f, path)
        files.append(path)
        rows.append({**facts(st, f, path), 'seconds': round(time.time() - at, 2)})
        say('still', n=i, seconds=rows[-1]['seconds'])
    lay_words(plan, files, plan['stills'])
    say('stills', rows=rows)


# One finished picture. While it is drawn, Golem hears how far it is.
def do_photo(plan):
    global FINE
    FINE = 2
    t = time.time()
    st = ready(plan)
    say('built', seconds=round(time.time() - t, 2), things=len(st.things))
    at, last = time.time(), [0]

    def heard(*what):
        text = ' '.join(x for x in what if isinstance(x, str))
        m, part = re.search(r'Sample\D{0,3}(\d+)\s*/\s*(\d+)', text), re.search(r'(\d+)\s*/\s*(\d+) Tiles', text)
        if m and time.time() - last[0] > 0.7:
            last[0] = time.time()
            done, of = (int(part[1]), int(part[2])) if part else (0, 1)  # a very large photo is drawn in a few parts, one after the other
            say('sample', n=round(1000 * (done + int(m[1]) / max(1, int(m[2]))) / of), all=1000)
    bpy.app.handlers.render_stats.append(heard)
    path = os.path.join(FOLDER, 'photo.png')
    shoot(st.scene, plan['frames'], path)
    bpy.app.handlers.render_stats.clear()
    say('drawn', seconds=round(time.time() - at, 2))
    lay_words(plan, [path], [plan['frames']])
    # A small copy for lists and cards.
    img = bpy.data.images.load(path)
    w, h = img.size
    k = min(1, 960 / max(w, h))
    img.scale(max(1, round(w * k)), max(1, round(h * k)))
    img.filepath_raw, img.file_format = os.path.join(FOLDER, 'small.png'), 'PNG'
    img.save()
    say('photo', bytes=os.path.getsize(path))


def do_frames(plan):
    st = ready(plan)
    N = plan['frames']
    todo = [f for f in range(1, N + 1) if not os.path.exists(os.path.join(FOLDER, f'f{f:05d}.png'))]
    say('begin', all=N, todo=len(todo))
    for f in todo:
        at = time.time()
        half = os.path.join(FOLDER, 'half.png')
        shoot(st.scene, f, half)
        os.replace(half, os.path.join(FOLDER, f'f{f:05d}.png'))  # so a picture that is there is always whole
        say('frame', n=f, seconds=round(time.time() - at, 3))


def do_film(plan):
    files = [os.path.join(FOLDER, f'f{f:05d}.png') for f in range(1, plan['frames'] + 1)]
    film(plan, files, os.path.join(FOLDER, 'film.mp4'))


def do_model(plan):
    global FINE
    FINE = 0.4
    st = Stage({**plan, 'fast': True})
    st.build()
    # Each named thing is one node with that name, so a game can pick it up.
    path = os.path.join(FOLDER, 'model.glb')
    moving = plan['frames'] > 1
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=False, export_animations=moving, **({'export_animation_mode': 'SCENE', 'export_force_sampling': True, 'export_frame_step': 2, 'export_optimize_animation_size': True} if moving else {}), export_yup=True, export_cameras=False, export_lights=False, export_texcoords=False)
    lo, hi = st.spread()
    st.scene.frame_set(1)
    count = sum(len(o.data.polygons) for o in st.things.values() if o.data)
    say('model', bytes=os.path.getsize(path), faces=count, size=[round(v, 3) for v in (hi - lo)], names=list(dict.fromkeys(t['name'] for t in plan['things'] if t['counts'])))


def do_blend(plan):
    ready(plan)
    bpy.context.scene.render.filepath = '//'
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(FOLDER, 'scene.blend'), compress=True)


# How fast this PC is with each of the two ways to make pictures.
def do_speed(plan):
    for name in ('cycles', 'eevee'):
        say('trying', engine=name)
        p = {**plan, 'engine': name, 'samples': plan['speed'][name]}
        st = ready(p)
        path = os.path.join(FOLDER, f'speed-{name}.png')
        shoot(st.scene, 1, path)
        at = time.time()
        shoot(st.scene, 2, path)
        say('speed', engine=name, seconds=round(time.time() - at, 3))


FOLDER = ''


def main():
    global FOLDER
    what, FOLDER = sys.argv[sys.argv.index('--') + 1:][:2]
    if what == 'hello':
        say('hello', version=bpy.app.version_string, film=bool(bpy.app.build_options.codec_ffmpeg))
        say('done')
        return
    with open(os.path.join(FOLDER, 'plan.json'), encoding='utf-8') as f:
        plan = json.load(f)
    {'stills': do_stills, 'photo': do_photo, 'frames': do_frames, 'film': do_film, 'model': do_model, 'blend': do_blend, 'speed': do_speed}[what](plan)
    say('done')


def leash():
    """Golem holds the other end of this program's input. When Golem is gone, however that happened, this ends too."""
    def wait():
        try:
            while os.read(0, 64):
                pass
        except OSError:
            pass
        os._exit(3)
    threading.Thread(target=wait, daemon=True).start()


if __name__ == '__main__':
    if os.environ.get('GOLEM_LEASH'):
        leash()
    try:
        main()
    except Exception as e:  # Golem gets one line, and the rest goes to its own notes
        import traceback
        traceback.print_exc()
        say('failed', text=f'{type(e).__name__}: {e}'[:400])
        sys.stdout.flush()
        os._exit(1)
