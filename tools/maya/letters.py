# Makes src/main/maya/letters.json: the outlines of the letters in Golem's own fonts, so that solid letters can be built without a font program.
# Run by hand when a font changes: pip install fonttools brotli skia-pathops, then python tools/maya/letters.py
import json, os
from fontTools.pens.basePen import BasePen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
import pathops

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, '../../src/renderer/assets/fonts')
NAMES = ['jost-latin-wght-normal', 'source-serif-4-latin-wght-normal', 'cinzel-latin-wght-normal', 'jersey-10-latin-400-normal', 'inter-latin-wght-normal']
CHARS = [chr(c) for c in [*range(32, 127), *range(0xA1, 0x100), 0x152, 0x153, 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x20AC] if c != 0xAD]


class Lines(BasePen):
    """One string for each letter: M and L with a point, Q with a control point and a point, all in whole units."""
    def __init__(self, glyphs):
        super().__init__(glyphs)
        self.out = []

    def put(self, sign, *points):
        self.out.append(sign + ' '.join(str(round(v)) for p in points for v in p))

    def _moveTo(self, p):
        self.put('M', p)

    def _lineTo(self, p):
        self.put('L', p)

    def _qCurveToOne(self, c, p):
        self.put('Q', c, p)

    def _curveToOne(self, a, b, p):
        self.put('C', a, b, p)

    def _closePath(self):
        pass


out = {}
for name in NAMES:
    font = TTFont(os.path.join(FONTS, name + '.woff2'))
    if 'fvar' in font:
        font = instancer.instantiateVariableFont(font, {a.axisTag: a.defaultValue for a in font['fvar'].axes})
    glyphs, cmap, rows = font.getGlyphSet(), font.getBestCmap(), {}
    for ch in CHARS:
        if ord(ch) not in cmap:
            continue
        g, path = glyphs[cmap[ord(ch)]], pathops.Path()
        rec = DecomposingRecordingPen(glyphs)
        g.draw(rec)
        rec.replay(path.getPen())
        path.simplify(fix_winding=True, keep_starting_points=False)
        pen = Lines(glyphs)
        path.draw(pen)
        rows[ch] = [round(g.width), ''.join(pen.out)]
    out[name] = {'em': font['head'].unitsPerEm, 'letters': rows}
with open(os.path.join(HERE, '../../src/main/maya/letters.json'), 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    f.write('\n')
