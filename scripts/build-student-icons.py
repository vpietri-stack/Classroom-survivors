"""Rebuild the student control font from the installed full face with fontTools + Brotli."""
from pathlib import Path
import re
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
assets = root / 'lib/fontawesome'
page = (root / 'index.html').read_text('utf8')
files = set(re.findall(r'<script[^>]+src="([a-z0-9_]+\.js)\?', page))
sources = [page] + [(root / file).read_text('utf8') for file in sorted(files)]
icons = set(re.findall(r'\bfa-[\w-]+', '\n'.join(sources))) - {'fa-spin'}
css = (assets / 'css/all.min.css').read_text('utf8')
points = []
for icon in sorted(icons):
    match = re.search(r'\.' + icon + r':before[^{]*\{content:"\\([0-9a-f]+)"\}', css)
    if not match:
        raise ValueError(icon)
    points.append(int(match.group(1), 16))

font = TTFont(assets / 'webfonts/fa-solid-900.woff2', recalcTimestamp=False)
original = font.getBestCmap()
if not points or not set(points).issubset(original):
    raise ValueError('Unexpected icon mapping')
options = subset.Options()
options.name_IDs = ['*']
worker = subset.Subsetter(options=options)
worker.populate(unicodes=points)
worker.subset(font)
for item in font['name'].names:
    name = {1:'BanBan Controls', 3:'BanBan Controls 1', 4:'BanBan Controls',
            6:'BanBanControls', 16:'BanBan Controls'}.get(item.nameID)
    if name:
        item.string = name.encode(item.getEncoding())
output = assets / 'webfonts/student-controls.woff2'
# Preserve the supplied bearings, including the redo arrow's left edge.
font.recalcBBoxes = False
font.save(output)
if set(TTFont(output).getBestCmap()) != set(points):
    raise ValueError('Incomplete control font')
print(output.name, output.stat().st_size, sorted(icons))
