"""Make the small offline edition of the DigitalKhatt Madina font.
Usage: python tools/nour-madinah.py madina.woff2 src/nour-madinah.woff2
Source https://github.com/DigitalKhatt/madinafont/releases/download/v1.0.0/madina.woff2
Built with fonttools 4.61.1, uharfbuzz 0.57.0 and Brotli 1.2.1.
See src/nour-madinah-OFL.txt for copyright and license.
"""
import sys
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.t2CharStringPen import T2CharStringPen
src, output = map(Path, sys.argv[1:])
if sha256(src.read_bytes()).hexdigest() != "8b162f68e7e000e333fb235a37a5954bdc09dac018ae7aaf7b8b5b30a5fad67a":
    raise RuntimeError("Unexpected font input")
upstream = TTFont(src, recalcTimestamp=False)
upstream.flavor = None
sfnt = BytesIO()
upstream.save(sfnt)
face = hb.Face(sfnt.getvalue())
options = hb.SubsetInput()
options.unicode_set.update(upstream.getBestCmap().keys())
options.name_id_set.update(range(26))
options.layout_feature_tag_set.discard(int.from_bytes(b"jalt", "big"))
if not options.pin_all_axes_to_default(face):
    raise RuntimeError("Can't pin default axes")
options.flags = hb.SubsetFlags.DOWNGRADE_CFF2 | hb.SubsetFlags.DESUBROUTINIZE
f = TTFont(BytesIO(hb.subset(face, options).blob.data), recalcTimestamp=False)
# Use a static CFF font on the standard 1000-unit grid.
cff = f["CFF "].cff
top = cff.topDictIndex[0]
glyphs = f.getGlyphSet()
for name in f.getGlyphOrder():
    private = top.CharStrings[name].private
    width = f["hmtx"][name][0]
    pen = T2CharStringPen(None if width == private.defaultWidthX else width - private.nominalWidthX, glyphs)
    glyphs[name].draw(pen)
    top.CharStrings[name] = pen.getCharString(private, cff.GlobalSubrs)
# The derivative has its own name and retains author and copyright metadata.
cff.fontNames = ["NourMadinah-Regular"]
top.FDArray[0].FontName = cff.fontNames[0]
names = {1:"Nour Madinah", 3:"Nour Madinah Regular 1.0", 4:"Nour Madinah Regular", 5:"Version 1.0",
         6:cff.fontNames[0], 13:"SIL Open Font License 1.1", 16:"Nour Madinah", 21:"Nour Madinah"}
for record in f["name"].names:
    if record.nameID in names:
        record.string = names[record.nameID].encode(record.getEncoding())
del f["STAT"]
assert f.getBestCmap().keys() == upstream.getBestCmap().keys()
f.flavor = "woff2"
f.save(output)
print(output.stat().st_size, sha256(output.read_bytes()).hexdigest())

