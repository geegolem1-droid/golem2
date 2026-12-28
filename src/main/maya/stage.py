# Golem's own program inside Maya. It is the only code Golem ever runs there: no agent writes any of it, and nothing an agent wrote is run
# as code. It gets one file with plain numbers and names, worked out and checked by Golem, builds that set, and draws pictures of it with
# Maya's own Hardware 2.0 renderer. It works only in the folder it is given, never uses Arnold, and never touches anything of Autodesk's
# licence: Maya looks after that itself. Works with Maya 2022 and later.
#   mayapy stage.py <what> <folder>
import json, os, re, subprocess, sys, threading, time

FOLDER = ''
WAY = 'here'  # 'here': this program draws. 'render': Maya's own Render program does, where drawing in here does not work
RENDER = os.environ.get('GOLEM_RENDER') or os.path.join(os.path.dirname(sys.executable), 'Render.exe' if os.name == 'nt' else 'Render')
CHILD = None
AT = 'start'  # how far it came, for the message when something goes wrong


def say(kind, **more):
    sys.stdout.write('\nGOLEM ' + json.dumps({'t': kind, **more}) + '\n')
    sys.stdout.flush()


def step(name):
    global AT
    AT = name


def attempt(what, *args, **more):
    """For what makes a picture nicer, and what an older or newer Maya may not have. Without it the picture is still right."""
    try:
        return what(*args, **more)
    except Exception as e:
        say('note', text='%s: %s' % (str(args[0])[:80] if args else 'step', str(e).strip()[:160]))
        return None


# ---------------------------------------------------------------- numbers of a colour
class Colour:
    """Golem's colours are plain light in the usual red, green and blue. Maya may count in another space, and says which."""
    REC709_TO_ACESCG = ((0.61309740, 0.33952315, 0.04737945), (0.07019372, 0.91635388, 0.01345240), (0.02061559, 0.10956977, 0.86981463))
    wide = False

    @classmethod
    def of(cls, c):
        return tuple(sum(row[i] * c[i] for i in range(3)) for row in cls.REC709_TO_ACESCG) if cls.wide else tuple(c)


def pick(names, *wishes):
    for w in wishes:
        for n in names or []:
            if re.search(w, n, re.I):
                return n
    return ''


def colours():
    prefs = cmds.colorManagementPrefs
    attempt(prefs, edit=True, cmEnabled=True)
    space = pick(attempt(prefs, query=True, renderingSpaceNames=True), r'linear.*709', r'709.*linear')
    if space:
        attempt(prefs, edit=True, renderingSpaceName=space)
    Colour.wide = 'acescg' in (attempt(prefs, query=True, renderingSpaceName=True) or '').lower()
    view = pick(attempt(prefs, query=True, viewTransformNames=True), r'un-?tone-?mapped.*srgb', r'^srgb gamma', r'un-?tone-?mapped')
    if view:
        attempt(prefs, edit=True, viewTransformName=view)
    attempt(prefs, edit=True, outputTransformEnabled=True, outputTarget='renderer')
    attempt(prefs, edit=True, outputUseViewTransform=True, outputTarget='renderer')
    names = attempt(prefs, query=True, inputSpaceNames=True)
    return pick(names, r'^srgb$', r'srgb encoded rec\.?709', r'^srgb.*texture', r'^srgb'), pick(names, r'^raw$', r'^raw')


# ---------------------------------------------------------------- small helpers
RATES = {24: 'film', 25: 'pal', 30: 'ntsc', 48: 'show', 50: 'palf', 60: 'ntscf'}


def fresh(fps):
    cmds.file(new=True, force=True)
    cmds.upAxis(axis='z', rotateView=False)
    cmds.currentUnit(linear='cm', angle='deg', time=RATES[fps])


def thing(name, parent=None):
    """An empty place with a name, under another one or on its own. Gives back its whole way, which no other thing has."""
    name = re.sub(r'\W+', '_', name) or 'thing'
    name = ('_' + name if name[0].isdigit() else name)[:60]
    more = {'parent': parent} if parent else {}
    return cmds.ls(cmds.createNode('transform', name=name, skipSelect=True, **more), long=True)[0]


def last(path):
    return path.split('|')[-1]


def put(node, attribute, value):
    if isinstance(value, (tuple, list)):
        cmds.setAttr('%s.%s' % (node, attribute), *value, type='double3')
    elif isinstance(value, str):
        cmds.setAttr('%s.%s' % (node, attribute), value, type='string')
    else:
        cmds.setAttr('%s.%s' % (node, attribute), value)


def keys(node, names, rows, hold=()):
    """rows: [[frame, a, b, c], ...]. Straight lines between them; after a frame in hold nothing moves until the next one."""
    hold = set(hold)
    for i, name in enumerate(names):
        for r in rows:
            cmds.setKeyframe(node, attribute=name, time=r[0], value=r[i + 1], inTangentType='linear', outTangentType='step' if r[0] in hold else 'linear')


def move(node, name, rows, hold=()):
    if len(rows) == 1:
        put(node, name, rows[0][1:])
    else:
        keys(node, [name + a for a in 'XYZ'], rows, hold)


# ---------------------------------------------------------------- shapes and what they are made of
def mesh(node, m, name):
    """One body out of plain numbers."""
    p, up = m['p'], om.MSelectionList().add(node).getDependNode(0)
    points = om.MPointArray([om.MPoint(p[i], p[i + 1], p[i + 2]) for i in range(0, len(p), 3)])
    fn = om.MFnMesh()
    fn.create(points, m['n'], m['f'], parent=up)
    fn.setName(name)
    if m.get('uvs'):
        fn.setUVs(m['u'], m['v'])
        fn.assignUVs(m['n'], m['uvs'])
    shape = cmds.listRelatives(node, shapes=True, fullPath=True)[0]
    if m.get('up'):  # blades of grass take the light like the ground they stand on
        fn.setVertexNormals([om.MVector(0, 0, 1)] * len(points), list(range(len(points))))
    elif m['angle'] < 180:
        cmds.polySoftEdge(shape, angle=m['angle'], constructionHistory=False)
    return shape


class Stage:
    def __init__(self, plan):
        self.plan, self.shapes, self.groups, self.nodes = plan, {}, {}, {}
        fresh(plan['fps'])
        self.picture_space, self.plain_space = colours()
        cmds.playbackOptions(minTime=1, maxTime=plan['frames'], animationStartTime=1, animationEndTime=plan['frames'])
        step('things')
        for k, m in plan['materials'].items():
            self.groups[k] = self.material(k, m)
        for r in plan['rows']:
            self.row(r)
        step('light')
        for lamp in plan['lights']:
            self.lamp(lamp)
        step('camera')
        self.camera(plan['camera'])
        self.settings()
        cmds.currentTime(1)

    def picture(self, name, plain=False):
        f, where = cmds.shadingNode('file', asTexture=True, isColorManaged=True), cmds.shadingNode('place2dTexture', asUtility=True)
        cmds.connectAttr(where + '.outUV', f + '.uvCoord')
        cmds.connectAttr(where + '.outUvFilterSize', f + '.uvFilterSize')
        space = self.plain_space if plain else self.picture_space
        if space:
            attempt(put, f, 'colorSpace', space)
            attempt(put, f, 'ignoreColorSpaceFileRules', True)
        put(f, 'fileTextureName', os.path.join(FOLDER, name).replace('\\', '/'))
        return f

    def material(self, key, m):
        c = Colour.of(m['colour'])
        if m.get('plain'):  # shows its colour as it is, whatever the light does
            s = cmds.shadingNode('surfaceShader', asShader=True, name='plain_' + key)
            put(s, 'outColor', c)
            if m.get('picture'):
                f = self.picture(m['picture'])
                cmds.connectAttr(f + '.outColor', s + '.outColor')
                if m.get('veil'):
                    cmds.connectAttr(f + '.outTransparency', s + '.outTransparency')
        else:
            s = cmds.shadingNode('standardSurface', asShader=True, name='stuff_' + key)
            for name, v in (('base', 1.0), ('baseColor', c), ('specularRoughness', m['rough']), ('metalness', m['metal']), ('coat', m['coat']), ('coatRoughness', 0.1)):
                put(s, name, v)
            if m['clear'] < 1:
                put(s, 'opacity', (m['clear'],) * 3)
            if m['glow']:
                put(s, 'base', 0.2)
                put(s, 'emission', min(1.0, 0.6 + m['glow'] / 10))
                put(s, 'emissionColor', c)
            if m.get('picture'):
                f = self.picture(m['picture'])
                cmds.connectAttr(f + '.outColor', s + '.baseColor')
                if m['glow']:
                    cmds.connectAttr(f + '.outColor', s + '.emissionColor')
            if m.get('high'):
                b = cmds.shadingNode('bump2d', asUtility=True)
                cmds.connectAttr(self.picture(m['high'], True) + '.outAlpha', b + '.bumpValue')
                put(b, 'bumpDepth', m['deep'])
                cmds.connectAttr(b + '.outNormal', s + '.normalCamera')
        group = cmds.sets(renderable=True, noSurfaceShader=True, empty=True, name='group_' + key)
        cmds.connectAttr(s + '.outColor', group + '.surfaceShader')
        return group

    def row(self, r):
        node = self.nodes[r['id']] = thing(r['id'], self.nodes[r['parent']] if r['parent'] else None)
        move(node, 'translate', r['loc'], r.get('leaps', ()))
        move(node, 'rotate', r['rot'])
        move(node, 'scale', r['size'])
        if r['show']:
            a, b = r['show']
            rows = ([[1, 0]] if a > 1 else []) + [[a, 1]] + ([[b, 0]] if b <= self.plan['frames'] else [])
            if len(rows) > 1:
                keys(node, ['visibility'], rows, [x[0] for x in rows])
        if not r['mesh']:
            return
        kind = (r['mesh'], bool(r['shadow']))
        if kind not in self.shapes:
            self.shapes[kind] = mesh(node, self.plan['meshes'][r['mesh']], 'shape_%s_%d' % (r['mesh'], len(self.shapes)))
            put(self.shapes[kind], 'castsShadows', bool(r['shadow']) and not r.get('back'))
            if self.plan['meshes'][r['mesh']].get('up'):
                put(self.shapes[kind], 'doubleSided', False)  # each blade is there twice, once for each side
            if not r['shadow']:
                put(self.shapes[kind], 'receiveShadows', r['name'].startswith('Grass'))
        else:  # the same body again, without having it twice
            cmds.parent(self.shapes[kind], node, shape=True, addObject=True, relative=True)
        shape = cmds.listRelatives(node, shapes=True, fullPath=True)[0]
        cmds.sets(shape, edit=True, forceElement=self.groups[r['material']])

    def lamp(self, l):
        node = thing('light_' + l['name'])
        s = cmds.createNode('spotLight' if l['kind'] == 'spot' else 'directionalLight', name=last(node) + 'Shape', parent=node, skipSelect=True)
        put(node, 'translate', l.get('at', (0, 0, 0)))
        put(node, 'rotate', l['turn'])
        put(s, 'color', Colour.of(l['colour']))
        put(s, 'intensity', l['power'])
        if l['kind'] == 'spot':
            put(s, 'decayRate', 0)
            put(s, 'coneAngle', l['cone'])
            put(s, 'penumbraAngle', 10)
        if l.get('shadow'):
            put(s, 'useDepthMapShadows', True)
            for name, v in (('dmapResolution', 4096), ('dmapFilterSize', 4), ('shadowColor', (0.06, 0.07, 0.1))):
                attempt(put, s, name, v)

    def camera(self, c):
        node = self.eye = thing('GolemCamera')
        s = self.lens = cmds.createNode('camera', name=last(node) + 'Shape', parent=node, skipSelect=True)
        for old in cmds.ls(type='camera') or []:
            attempt(put, old, 'renderable', False)
        for name, v in (('renderable', True), ('horizontalFilmAperture', c['film'][0]), ('verticalFilmAperture', c['film'][1]), ('filmFit', 1), ('nearClipPlane', 5.0), ('farClipPlane', 400000.0)):
            put(s, name, v)
        cuts = c['cuts']
        move(node, 'translate', c['loc'], cuts)
        move(node, 'rotate', c['rot'], cuts)
        for name, rows in (('focalLength', c['lens']), ('focusDistance', c.get('focus')), ('fStop', c.get('stops'))):
            if rows:
                if len(rows) == 1:
                    attempt(put, s, name, rows[0][1])
                else:
                    attempt(keys, s, [name], rows, cuts if name == 'focusDistance' else [r[0] for r in rows])
        if c.get('focus'):
            attempt(put, s, 'depthOfField', True)

    def settings(self):
        w, h = self.plan['size']
        for name, v in (('defaultRenderGlobals.currentRenderer', 'mayaHardware2'), ('defaultRenderGlobals.imageFilePrefix', 'picture')):
            cmds.setAttr(name, v, type='string')
        for name, v in (('defaultRenderGlobals.imageFormat', 32), ('defaultRenderGlobals.animation', 0), ('defaultResolution.width', w), ('defaultResolution.height', h), ('defaultResolution.pixelAspect', 1.0), ('defaultResolution.deviceAspectRatio', float(w) / h)):
            cmds.setAttr(name, v)
        g, air = 'hardwareRenderingGlobals.', self.plan['air']
        nice = [('multiSampleEnable', True), ('multiSampleCount', 8), ('ssaoEnable', True), ('ssaoAmount', 0.9), ('ssaoRadius', self.plan['round']), ('ssaoFilterRadius', self.plan['round']), ('maxHardwareLights', 16), ('transparencyAlgorithm', 3), ('transparencyQuality', 0.6), ('enableTextureMaxRes', False), ('motionBlurEnable', self.plan['moving']), ('motionBlurShutterOpenFraction', 0.3), ('renderDepthOfField', True)]
        if air:
            nice += [('hwFogEnable', True), ('hwFogFalloff', 0), ('hwFogStart', air['from']), ('hwFogEnd', air['to'])] + [('hwFogColor' + a, v) for a, v in zip('RGB', Colour.of(air['colour']))]
        for name, v in nice:
            attempt(cmds.setAttr, g + name, v)
        gamma(self.plan.get('gamma'))


def gamma(on):
    if on:
        attempt(cmds.setAttr, 'hardwareRenderingGlobals.gammaCorrectionEnable', True)
        attempt(cmds.setAttr, 'hardwareRenderingGlobals.gammaValue', 2.2)


# ---------------------------------------------------------------- pictures
def drawer():
    where = os.path.join(FOLDER, 'drawn')
    os.makedirs(where, exist_ok=True)
    cmds.workspace(where.replace('\\', '/'), openWorkspace=True)
    cmds.workspace(fileRule=('images', 'images'))
    return where


def newest(where, since):
    found = [os.path.join(d, f) for d, _, files in os.walk(where) for f in files if f.lower().endswith('.png')]
    found = [f for f in found if os.path.getmtime(f) >= since - 2]
    return max(found, key=os.path.getmtime) if found else ''


def whole(path):
    """A PNG that is written to its end."""
    try:
        with open(path, 'rb') as f:
            f.seek(-12, 2)
            return f.read()[4:8] == b'IEND'
    except (OSError, ValueError):
        return False


def far(camera, size, first, final, out):
    """Draws a row of pictures with Render, the program Autodesk ships for that, from the scene as it is now. out(n) says where one goes."""
    global CHILD
    if not os.path.isfile(RENDER):
        raise RuntimeError('Maya has no Render program beside it')
    into = os.path.join(FOLDER, 'far')
    os.makedirs(into, exist_ok=True)
    for old in os.listdir(into):
        if old.endswith('.png'):
            os.remove(os.path.join(into, old))
    scene = os.path.join(FOLDER, 'draw.ma')
    cmds.file(rename=scene.replace('\\', '/'))
    cmds.file(save=True, type='mayaAscii', force=True)
    with open(os.path.join(FOLDER, 'render.log'), 'wb') as log:
        CHILD = subprocess.Popen(([sys.executable] if RENDER.endswith('.py') else []) + [RENDER, '-r', 'hw2', '-proj', FOLDER, '-rd', into, '-im', 'picture', '-fnc', '3', '-pad', '5', '-s', str(first), '-e', str(final), '-b', '1', '-x', str(size[0]), '-y', str(size[1]), '-cam', last(camera), scene], stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, cwd=FOLDER)
        left, at = set(range(first, final + 1)), time.time()
        while left:
            over = CHILD.poll() is not None  # asked before looking, so nothing it wrote last is missed
            for d, _, files in os.walk(into):
                for f in sorted(files):
                    m = re.search(r'(\d+)\.png$', f, re.I)
                    n = int(m.group(1)) if m else first if first == final and f.lower().endswith('.png') else None
                    if n in left and whole(os.path.join(d, f)):
                        os.replace(os.path.join(d, f), out(n))
                        left.discard(n)
                        yield n, time.time() - at
                        at = time.time()
            if over:
                break
            time.sleep(0.2)
        CHILD.wait()
    CHILD = None
    if left:
        with open(os.path.join(FOLDER, 'render.log'), encoding='utf-8', errors='replace') as f:
            told = [l.strip() for l in f if re.search(r'error|fail|licen|cannot|unable', l, re.I)]
        raise RuntimeError('Maya drew nothing. Its Hardware 2.0 renderer needs a graphics card that works on this PC' + ('. It said: ' + told[-1][:200] if told else ''))


def shoot(camera, size, path, where, frame=None):
    if WAY == 'render':
        for _ in far(camera, size, frame or 1, frame or 1, lambda n: path):
            pass
        return
    if frame is not None:
        cmds.currentTime(frame)
    since = time.time()
    told = cmds.ogsRender(camera=camera, width=size[0], height=size[1], currentFrame=True, noRenderView=True)
    made = told if isinstance(told, str) and os.path.isfile(told) else newest(where, since)
    if not made:
        raise RuntimeError('Maya drew nothing. Its Hardware 2.0 renderer needs a graphics card that works on this PC')
    os.replace(made, path)  # so a picture that is there is always whole


def card(where):
    """A flat grey card, to see whether this Maya writes pictures the way screens show them."""
    for name, on in (('card-0.png', False), ('card-1.png', True)):
        fresh(30)
        colours()
        node, p = thing('Card'), [-100, 0, -100, 100, 0, -100, 100, 0, 100, -100, 0, 100]
        shape = mesh(node, {'p': p, 'n': [4], 'f': [0, 1, 2, 3], 'angle': 180}, 'CardShape')
        s = cmds.shadingNode('surfaceShader', asShader=True)
        put(s, 'outColor', Colour.of((0.18, 0.18, 0.18)))
        group = cmds.sets(renderable=True, noSurfaceShader=True, empty=True)
        cmds.connectAttr(s + '.outColor', group + '.surfaceShader')
        cmds.sets(shape, edit=True, forceElement=group)
        eye = thing('CardCamera')
        cmds.createNode('camera', name=last(eye) + 'Shape', parent=eye, skipSelect=True)
        put(eye, 'translate', (0, -100, 0))
        put(eye, 'rotate', (90, 0, 0))
        cmds.setAttr('defaultRenderGlobals.currentRenderer', 'mayaHardware2', type='string')
        cmds.setAttr('defaultRenderGlobals.imageFormat', 32)
        gamma(on)
        shoot(eye, (64, 64), os.path.join(FOLDER, name), where)


# ---------------------------------------------------------------- what Golem asks for
def load():
    global WAY
    with open(os.path.join(FOLDER, 'set.json'), encoding='utf-8') as f:
        plan = json.load(f)
    WAY = plan.get('way') or WAY
    return plan


def do_hello():
    pass  # Maya has already said who it is


def do_try():
    step('draw')
    global WAY
    where = drawer()
    try:
        card(where)
    except Exception as e:  # not every Maya draws inside another program; then its Render program is asked
        say('note', text='drawing here: ' + str(e)[:300])
        WAY = 'render'
        try:
            card(where)
        except Exception as f:
            raise RuntimeError('%s (and before that: %s)' % (f, e))
    say('card')
    plan = load()
    st = Stage(plan)
    step('draw')
    shoot(st.eye, plan['size'], os.path.join(FOLDER, 'still-0.png'), where, 1)
    at = time.time()
    shoot(st.eye, plan['size'], os.path.join(FOLDER, 'still-1.png'), where, plan['frames'])
    say('speed', seconds=round(time.time() - at, 3), way=WAY)


def do_stills():
    at, plan = time.time(), load()
    where, st = drawer(), Stage(plan)
    say('built', seconds=round(time.time() - at, 2), things=len(st.nodes))
    step('draw')
    for i, f in enumerate(plan['stills']):
        at = time.time()
        shoot(st.eye, plan['size'], os.path.join(FOLDER, 'still-%d.png' % i), where, f)
        say('still', n=i, seconds=round(time.time() - at, 2))


def do_frames():
    plan = load()
    n = plan['frames']
    where, st = drawer(), Stage(plan)
    todo = [f for f in range(1, n + 1) if not os.path.exists(os.path.join(FOLDER, 'f%05d.png' % f))]
    say('begin', all=n, todo=len(todo))
    step('draw')
    if WAY == 'render':
        while todo:
            row = [f for i, f in enumerate(todo) if f == todo[0] + i]
            for f, seconds in far(st.eye, plan['size'], row[0], row[-1], lambda n: os.path.join(FOLDER, 'f%05d.png' % n)):
                say('frame', n=f, seconds=round(seconds, 3))
            todo = todo[len(row):]
        return
    for f in todo:
        at = time.time()
        shoot(st.eye, plan['size'], os.path.join(FOLDER, 'f%05d.png' % f), where, f)
        say('frame', n=f, seconds=round(time.time() - at, 3))


def do_scene():
    Stage(load())
    step('save')
    cmds.file(rename=os.path.join(FOLDER, 'scene.ma').replace('\\', '/'))
    cmds.file(save=True, type='mayaAscii', force=True)


def leash():
    """Golem holds the other end of this program's input. When Golem is gone, however that happened, this ends too."""
    def wait():
        try:
            while os.read(0, 64):
                pass
        except OSError:
            pass
        if CHILD and CHILD.poll() is None:
            if os.name == 'nt':
                subprocess.call([os.path.join(os.environ.get('SystemRoot', 'C:\\Windows'), 'System32', 'taskkill.exe'), '/T', '/F', '/PID', str(CHILD.pid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            else:
                CHILD.kill()
        os._exit(3)
    threading.Thread(target=wait, daemon=True).start()


def end(code):
    """Maya says goodbye by itself, so that it gives back what it holds. It gets half a minute for that."""
    sys.stdout.flush()
    t = threading.Timer(30, lambda: os._exit(code))
    t.daemon = True
    t.start()
    try:
        maya.standalone.uninitialize()
    except Exception:
        pass
    os._exit(code)


if __name__ == '__main__':
    what, FOLDER = sys.argv[1:3]
    if os.environ.get('GOLEM_LEASH'):
        leash()
    try:
        say('starting')
        import maya.standalone
        maya.standalone.initialize(name='python')
        import maya.cmds as cmds
        import maya.api.OpenMaya as om
        if not hasattr(cmds, 'about'):
            raise RuntimeError('Maya started without its commands')
        say('hello', version=str(cmds.about(version=True)), name=str(cmds.about(installedVersion=True)), api=int(cmds.about(apiVersion=True)))
        step('build')
        {'hello': do_hello, 'try': do_try, 'stills': do_stills, 'frames': do_frames, 'scene': do_scene}[what]()
        say('done')
    except BaseException as e:  # Golem gets one line, and the rest goes to its own notes
        import traceback
        traceback.print_exc()
        say('failed', text=('%s' % (e or type(e).__name__)).strip()[:400], at=AT)
        sys.stdout.flush()
        os._exit(1)
    end(0)
