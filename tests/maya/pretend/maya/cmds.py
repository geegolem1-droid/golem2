import json, math, os, struct, zlib

KNOWN = json.load(open(os.path.join(os.path.dirname(__file__), '../../commands.json')))
PLACE = ['translate', 'rotate', 'scale'] + [a + b for a in ('translate', 'rotate', 'scale') for b in 'XYZ'] + ['visibility']
LIGHT = PLACE[-1:] + ['color', 'intensity', 'useDepthMapShadows', 'dmapResolution', 'dmapFilterSize', 'shadowColor']
HAS = {
    'transform': PLACE, 'mesh': ['castsShadows', 'receiveShadows', 'doubleSided', 'visibility'], 'directionalLight': LIGHT, 'spotLight': LIGHT + ['decayRate', 'coneAngle', 'penumbraAngle'],
    'camera': ['renderable', 'horizontalFilmAperture', 'verticalFilmAperture', 'filmFit', 'nearClipPlane', 'farClipPlane', 'focalLength', 'focusDistance', 'fStop', 'depthOfField'],
    'standardSurface': ['base', 'baseColor', 'specularRoughness', 'metalness', 'coat', 'coatRoughness', 'opacity', 'emission', 'emissionColor', 'normalCamera', 'outColor'], 'surfaceShader': ['outColor', 'outTransparency'], 'shadingEngine': ['surfaceShader'],
    'file': ['fileTextureName', 'colorSpace', 'ignoreColorSpaceFileRules', 'outColor', 'outAlpha', 'outTransparency', 'uvCoord', 'uvFilterSize'], 'place2dTexture': ['outUV', 'outUvFilterSize'], 'bump2d': ['bumpValue', 'bumpDepth', 'outNormal'],
    'renderGlobals': ['currentRenderer', 'imageFilePrefix', 'imageFormat', 'animation'], 'resolution': ['width', 'height', 'pixelAspect', 'deviceAspectRatio'],
    'hardwareRenderingGlobals': ['multiSampleEnable', 'multiSampleCount', 'ssaoEnable', 'ssaoAmount', 'ssaoRadius', 'ssaoFilterRadius', 'maxHardwareLights', 'transparencyAlgorithm', 'transparencyQuality', 'enableTextureMaxRes', 'motionBlurEnable', 'motionBlurShutterOpenFraction', 'renderDepthOfField', 'hwFogEnable', 'hwFogFalloff', 'hwFogStart', 'hwFogEnd', 'hwFogColorR', 'hwFogColorG', 'hwFogColorB', 'gammaCorrectionEnable', 'gammaValue'],
}
TEXT = {'fileTextureName', 'colorSpace', 'currentRenderer', 'imageFilePrefix'}
TRIPLE = {'translate', 'rotate', 'scale', 'color', 'shadowColor', 'baseColor', 'opacity', 'emissionColor', 'normalCamera', 'outColor', 'outTransparency'}


class Node:
    def __init__(self, kind, name, parent=None):
        self.kind, self.name, self.parents, self.kids, self.values, self.keys, self.links, self.group = kind, name, [parent] if parent else [], [], {}, {}, {}, {}


def known(fn):
    def call(*args, **flags):
        for f in flags:
            if f not in KNOWN[fn.__name__]:
                raise TypeError("Invalid flag '%s'" % f)
        return fn(*args, **flags)
    return call


def reset():
    global NODES, FRAME, FILE
    NODES, FRAME, FILE = [], 1, ''
    for kind, name in (('renderGlobals', 'defaultRenderGlobals'), ('resolution', 'defaultResolution'), ('hardwareRenderingGlobals', 'hardwareRenderingGlobals')):
        NODES.append(Node(kind, name))
    persp = Node('transform', 'persp')
    NODES.extend([persp, Node('camera', 'perspShape', persp)])
    persp.kids.append(NODES[-1])


def path(n):
    return (path(n.parents[0]) if n.parents else '') + '|' + n.name


def node(name):
    """By its whole way or the end of it. A name that two things have is refused, as Maya does."""
    found, leaf = [], name.split('|')[-1]
    for n in NODES:
        if n.name != leaf:
            continue
        ways = [path(n)] if len(n.parents) < 2 else [path(p) + '|' + n.name for p in n.parents]
        if any(w == name or w.endswith('|' + name) for w in ways):
            found.append(n)
    if not found:
        raise ValueError('No object matches name: ' + name)
    if len(found) > 1:
        raise ValueError('More than one object matches name: ' + name)
    return found[0]


def attribute(full):
    n, a = full.split('.')
    n = node(n)
    if a not in HAS[n.kind]:
        raise RuntimeError("setAttr: No object matches name: " + full)
    return n, a


ROOT = ''
reset()


@known
def file(*a, **k):
    global FILE
    if k.get('new'):
        assert k.get('force'), 'Unsaved changes'
        reset()
    elif 'rename' in k:
        FILE = k['rename']
    elif k.get('save'):
        assert k['type'] == 'mayaAscii'
        with open(FILE, 'w') as f:
            f.write('//Maya ASCII pretend scene\n')


@known
def about(**k):
    return '2027' if 'version' in k else 20270300 if 'apiVersion' in k else 'Autodesk Maya 2027.3'


@known
def upAxis(**k):
    assert k['axis'] == 'z'


@known
def currentUnit(**k):
    assert k == {'linear': 'cm', 'angle': 'deg', 'time': 'ntsc'}, k


@known
def playbackOptions(**k):
    pass


@known
def colorManagementPrefs(**k):
    if k.get('query'):
        for q, v in (('renderingSpaceNames', ['ACEScg', 'scene-linear Rec.709-sRGB']), ('renderingSpaceName', 'scene-linear Rec.709-sRGB'), ('viewTransformNames', ['ACES 1.0 SDR-video (sRGB)', 'Un-tone-mapped (sRGB)']), ('inputSpaceNames', ['ACEScg', 'sRGB', 'Raw'])):
            if k.get(q):
                return v
        raise RuntimeError('unknown question')
    assert k.get('edit')
    if 'outputUseViewTransform' in k or 'outputTransformEnabled' in k:
        assert k['outputTarget'] in ('renderer', 'playblast')


@known
def createNode(kind, **k):
    if kind not in HAS:
        raise RuntimeError("Unknown object type: " + kind)
    up = node(k['parent']) if k.get('parent') else None
    base = name = k.get('name') or kind + '1'
    i = 1
    while any(n.name == name and (not up and not n.parents or up in n.parents or kind != 'transform') for n in NODES):
        name, i = base + str(i), i + 1
    n = Node(kind, name, up)
    NODES.append(n)
    if up:
        up.kids.append(n)
    return path(n) if sum(x.name == name for x in NODES) > 1 else name


@known
def shadingNode(kind, **k):
    assert sum(bool(k.get(x)) for x in ('asShader', 'asTexture', 'asUtility')) == 1
    return createNode(kind, **({'name': k['name']} if k.get('name') else {}))


@known
def ls(*names, **k):
    found = [node(n) for n in names] if names else [n for n in NODES if n.kind == k.get('type', n.kind)]
    return [path(n) if k.get('long') else n.name for n in found]


@known
def listRelatives(name, **k):
    up = node(name)
    return [path(up) + '|' + n.name for n in up.kids if (n.kind != 'transform') == bool(k.get('shapes'))] or None


@known
def setAttr(full, *v, **k):
    n, a = attribute(full)
    if a in TEXT:
        assert k.get('type') == 'string' and isinstance(v[0], str), full
    elif a in TRIPLE:
        assert k.get('type') == 'double3' and len(v) == 3, full
    else:
        assert not k and len(v) == 1 and isinstance(v[0], (int, float, bool)), full
    assert all(isinstance(x, str) or math.isfinite(x) for x in v), full
    if a == 'fileTextureName':
        assert os.path.isfile(v[0]), 'no picture ' + v[0]
    n.values[a] = v if len(v) > 1 else v[0]


@known
def setKeyframe(name, **k):
    n, a = attribute(name + '.' + k['attribute'])
    assert k['inTangentType'] == 'linear' and k['outTangentType'] in ('linear', 'step') and math.isfinite(k['value'])
    n.keys.setdefault(a, []).append((k['time'], k['value'], k['outTangentType']))
    return 1


@known
def connectAttr(a, b, **k):
    (n, x), (m, y) = attribute(a), attribute(b)
    assert y not in m.links, b + ' is taken'
    m.links[y] = (n, x)


@known
def sets(*members, **k):
    if k.get('edit'):
        shape, group = members[0], node(k['forceElement'])
        node(shape).group[shape.rsplit('|', 1)[0]] = group
        return None
    assert k.get('renderable') and k.get('noSurfaceShader') and k.get('empty')
    return createNode('shadingEngine', name=k.get('name') or 'set')


@known
def parent(body, up, **k):
    assert k == {'shape': True, 'addObject': True, 'relative': True}
    s, u = node(body), node(up)
    s.parents.append(u)
    u.kids.append(s)


@known
def polySoftEdge(name, **k):
    assert k['constructionHistory'] is False
    node(name).mesh['angle'] = k['angle']


@known
def currentTime(f, **k):
    global FRAME
    FRAME = f


@known
def workspace(*where, **k):
    global ROOT
    if where:
        assert k == {'openWorkspace': True} and os.path.isdir(where[0])
        ROOT = where[0]
    else:
        assert k['fileRule'] == ('images', 'images')


def value(n, a, start):
    rows = n.keys.get(a)
    if not rows:
        for t in ('translate', 'rotate', 'scale'):
            if a[:-1] == t and t in n.values:
                return n.values[t]['XYZ'.index(a[-1])]
        return n.values.get(a, start)
    if FRAME <= rows[0][0]:
        return rows[0][1]
    for x, y in zip(rows, rows[1:]):
        if x[0] <= FRAME < y[0]:
            return x[1] if x[2] == 'step' else x[1] + (y[1] - x[1]) * (FRAME - x[0]) / (y[0] - x[0])
    return rows[-1][1]


def picture(w, h, rgb):
    raw = b''.join(b'\0' + bytes(rgb) * w for _ in range(h))
    part = lambda n, b: struct.pack('>I', len(b)) + n + b + struct.pack('>I', zlib.crc32(n + b))
    return b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + part(b'IDAT', zlib.compress(raw)) + part(b'IEND', b'')


def scene():
    """What stands where at this moment, for looking at it with another program."""
    mark = {id(n): i for i, n in enumerate(NODES)}
    out = []
    for n in NODES:
        if n.kind in ('shadingEngine', 'file', 'place2dTexture', 'bump2d', 'standardSurface', 'surfaceShader'):
            out.append({'i': mark[id(n)], 'kind': n.kind, 'values': n.values, 'links': {k: [mark[id(a)], b] for k, (a, b) in n.links.items()}})
            continue
        row = {'i': mark[id(n)], 'kind': n.kind, 'name': n.name, 'up': [mark[id(p)] for p in n.parents], 'values': {**n.values, **{a: value(n, a, 0) for a in n.keys}}}
        if n.kind == 'transform':
            row['place'] = [[value(n, t + a, 1 if t == 'scale' else 0) for a in 'XYZ'] for t in ('translate', 'rotate', 'scale')]
        if n.kind == 'mesh':
            row['mesh'], row['groups'] = n.mesh, [mark[id(n.group[path(p)])] for p in n.parents]
        out.append(row)
    return out


@known
def ogsRender(**k):
    assert k['currentFrame'] and k['noRenderView'] and node(k['camera']).kind == 'transform'
    for n in NODES:  # everything that is there has something it is made of
        assert n.kind != 'mesh' or len(n.group) == len(n.parents), n.name
    g = node('defaultRenderGlobals').values
    assert g['currentRenderer'] == 'mayaHardware2' and g['imageFormat'] == 32
    if os.environ.get('PRETEND_MAYA') == 'draws nothing':
        return False
    where = os.path.join(ROOT, 'images', 'tmp')
    os.makedirs(where, exist_ok=True)
    grey, gamma = 118, node('hardwareRenderingGlobals').values.get('gammaCorrectionEnable')
    if os.environ.get('PRETEND_MAYA') == 'plain light':
        grey = 118 if gamma else 46
    with open(os.path.join(where, 'picture.png'), 'wb') as f:
        f.write(picture(k['width'], k['height'], (grey, grey, grey)))
    if os.environ.get('PRETEND_SEE'):
        with open(os.environ['PRETEND_SEE'] % FRAME, 'w') as f:
            json.dump(scene(), f)
    return True
