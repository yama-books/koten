"""Repair card 70 with the same glyph from card 92; never modify originals."""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw

SIZE = (195, 265)
CELL = (120, 109, 180, 156)  # right column, third glyph; provisional until source images are inspected

def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()

def load(path: Path) -> Image.Image:
    with Image.open(path) as im:
        if im.size != SIZE or im.format != 'JPEG':
            raise ValueError(f'{path.name}: expected original JPEG {SIZE}, got {im.format} {im.size}')
        return im.convert('RGB')

def ink_mask(cell: Image.Image) -> Image.Image:
    mask = Image.new('L', cell.size)
    values = []
    for r, g, b in cell.getdata():
        if g > r + 25 and g > b + 20:
            raise ValueError('Green frame inside the glyph crop; check source geometry.')
        values.append(255 if max(r, g, b) < 145 else 0)
    mask.putdata(values)
    return mask

def patch(target: Image.Image, donor: Image.Image) -> Image.Image:
    if target.size != SIZE or donor.size != SIZE:
        raise ValueError('Unexpected original dimensions.')
    cells = [im.crop(CELL) for im in (target, donor)]
    for label, cell in zip(('70 く', '92 こ'), cells):
        bounds = ink_mask(cell).getbbox()
        if not bounds or min(bounds[0], bounds[1], cell.width-bounds[2], cell.height-bounds[3]) < 1:
            raise ValueError(f'{label}: ink touches crop boundary or is absent: {bounds}; inspect originals.')
        if not (8 <= bounds[2]-bounds[0] <= 58 and 5 <= bounds[3]-bounds[1] <= 45):
            raise ValueError(f'{label}: unexpected glyph bounds {bounds}; inspect originals.')
    if ImageChops.difference(*cells).getbbox() is None:
        raise ValueError('Donor and target cells are identical; refusing patch.')
    result = target.copy()
    result.paste(cells[1], CELL[:2])
    diff = ImageChops.difference(target, result).getbbox()
    if not diff or not (CELL[0] <= diff[0] and CELL[1] <= diff[1] and diff[2] <= CELL[2] and diff[3] <= CELL[3]):
        raise AssertionError(f'Unexpected changed pixels: {diff}')
    return result

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='directory containing original f1s1_070.jpg and f1s1_092.jpg')
    parser.add_argument('output', type=Path, help='new, separate directory for candidates')
    args = parser.parse_args()
    source, output = args.source.resolve(), args.output.resolve()
    if source == output or output.exists():
        parser.error('Use a new output directory different from the source directory.')
    p70, p92 = [source / f'f1s1_{n:03d}.jpg' for n in (70,92)]
    target, donor = load(p70), load(p92)
    fixed = patch(target, donor)
    output.mkdir(parents=True, exist_ok=False)
    png = output/'f1s1_070-corrected.png'
    jpg = output/'f1s1_070.jpg'
    fixed.save(png)
    fixed.save(jpg, quality=100, subsampling=0)
    proof = Image.new('RGB', (3*SIZE[0]+40, SIZE[1]+40), 'white')
    draw = ImageDraw.Draw(proof)
    for i,(label,im) in enumerate((('70 BEFORE',target),('92 DONOR',donor),('70 AFTER',fixed))):
        x=10+i*(SIZE[0]+10); y=28
        proof.paste(im,(x,y)); draw.text((x,8),label,fill='black')
        draw.rectangle((x+CELL[0],y+CELL[1],x+CELL[2]-1,y+CELL[3]-1),outline='red',width=1)
    proof.save(output/'proof.png')
    manifest = {'source_70_sha256':sha(p70),'source_92_sha256':sha(p92),'candidate_png_sha256':sha(png),'candidate_jpg_sha256':sha(jpg), 'crop':CELL,'dimensions':SIZE,'status':'candidate_pending_visual_review'}
    (output/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
    print('Candidate created. Inspect proof.png: 70 BEFORE いつく / 92 DONOR ひとこ / 70 AFTER いつこ. Original files untouched.')

if __name__ == '__main__':
    main()
