"""Audit the actual PDF drawn by Chromium with Poppler at four pixels per mm."""
import os
from pathlib import Path
import re
from subprocess import check_output
import sys

pdf = Path(sys.argv[1]).resolve()
info = check_output(['pdfinfo', pdf], env=dict(os.environ, LC_ALL='C'))
if not re.search(rb'Pages:\s+9\s', info):
    raise ValueError('Expected 9 pages')
for page in range(1, 10):
    ppm = check_output(['pdftoppm', '-singlefile', '-f', str(page), '-r', '101.6', pdf])
    header, size, depth, pixels = ppm.split(b'\n', 3)
    w, h = map(int, size.split())
    if (header, depth) != (b'P6', b'255') or abs(w-1188)>2 or abs(h-840)>2:
        raise ValueError('Expected A4 landscape')
    border = bytes.fromhex('416769')
    xy = [divmod(m.start() // 3, w) for m in re.finditer(border, pixels) if m.start() % 3 == 0]
    if len(xy) < 2400 or pixels.count(bytes.fromhex('005b67')) < 400:
        raise ValueError(('Missing frame or river', page))
    height, width = [(max(axis)-min(axis))/4 for axis in zip(*xy)]
    if abs(width-240) > .5 or abs(height-150) > .5:
        raise ValueError((page, width, height))
    print(f'A4 {page}   {width:g} x {height:g} mm')
