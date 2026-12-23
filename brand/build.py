"""Draws every logo file. Text is converted to outlines, so no fonts are needed to use them."""
import math, os, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
HERE = os.path.dirname(os.path.abspath(__file__)); MOD = os.path.join(HERE, '..', 'node_modules')
COL = ['#3B82F6', '#10B981', '#EF4444', '#F59E0B', '#6366F1']
n = lambda v: f'{v:.2f}'.rstrip('0').rstrip('.')
def stripe(i, k=5, gap=-0.6):
    # Colour stripes tuck slightly under the next one, so no hairline shows between them.
    h = 56 / k; a = 4 + i * h + (max(gap, 0) / 2 if i else 0); b = 4 + (i + 1) * h - (gap / 2 if i < k - 1 else 0)
    x = lambda y: 34 + math.sqrt(max(0, 784 - (y - 32) ** 2))
    return f'M34 {n(a)}H{n(x(a))}A28 28 0 0 1 {n(x(b))} {n(b)}H34Z'
LEFT = 'M30 4A28 28 0 0 0 30 60Z'
def mark(ink, mono=False):
    if mono: return f'<path d="{LEFT}{"".join(stripe(i, 5, 3.2) for i in range(5))}" fill="{ink}"/>'
    return f'<path d="{LEFT}" fill="{ink}"/>' + ''.join(f'<path d="{stripe(i)}" fill="{c}"/>' for i, c in enumerate(COL))
sans = instantiateVariableFont(TTFont(f'{MOD}/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'), {'wght': 600})
serif = TTFont(f'{MOD}/@fontsource/gelasio/files/gelasio-latin-700-italic.woff2')
def text(font, s, x, y, size, track):
    g, cm, k, out = font.getGlyphSet(), font.getBestCmap(), size / font['head'].unitsPerEm, []
    for ch in s:
        name = cm[ord(ch)]; p = SVGPathPen(g, ntos=n); g[name].draw(TransformPen(p, (k, 0, 0, -k, x, y))); out.append(p.getCommands()); x += g[name].width * k + track * size
    return ''.join(out), x
a, x = text(sans, 'Colour contrast ', 80, 43.5, 32, -0.035)
b, x = text(serif, 'analyser', x + 1, 43.5, 34, -0.02)
W = math.ceil(x + 4)
def save(name, w, h, body): open(os.path.join(HERE, name), 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}"><title>Colour contrast analyser</title>{body}</svg>\n')
for tag, ink, mono in [('for-dark', '#FFFFFF', 0), ('for-light', '#121212', 0), ('mono-white', '#FFFFFF', 1), ('mono-black', '#121212', 1)]:
    save(f'mark-{tag}.svg', 64, 64, mark(ink, mono)); save(f'logo-{tag}.svg', W, 64, mark(ink, mono) + f'<path d="{a}{b}" fill="{ink}"/>')
save('app-icon.svg', 64, 64, f'<rect width="64" height="64" rx="15" fill="#121212"/><g transform="translate(7.7 7.7) scale(.76)">{mark("#FFFFFF")}</g>')
