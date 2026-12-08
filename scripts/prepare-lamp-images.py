"""Number originals and make web exports without rotating, cropping or changing proportions.
Requires Pillow. All photographic corrections are supplied by the photographer.
"""
from pathlib import Path
from PIL import Image, ImageOps
import argparse
import hashlib
import json
import re

root = Path(__file__).resolve().parents[1] / 'assets/lamps/lamp01'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--variant', help='Prepare only one colour folder, e.g. matcha-white')
args = parser.parse_args()
report = json.loads((root/'alignment.json').read_text()) if (root/'alignment.json').exists() else {}

def natural_key(path):
    return [int(part) if part.isdigit() else part.lower() for part in re.split(r'(\d+)', path.name)]

for folder in sorted(root.iterdir()):
    if args.variant and folder.name != args.variant:
        continue
    if not folder.is_dir() or not re.fullmatch(r'(matcha|olive|brown|white)-(beige|yellow|white)', folder.name):
        continue
    originals = sorted((p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in {'.jpg', '.jpeg'}), key=natural_key)
    if not originals:
        continue
    # Stage all names first so sequential renaming can never overwrite an original.
    staged = []
    for i, original in enumerate(originals, 1):
        target = folder/f'{i}.jpg'
        digest = hashlib.sha256(original.read_bytes()).digest()
        temporary = folder/f'renaming-original-{i}.tmp'
        if temporary.exists():
            raise RuntimeError(f'Unexpected staging file: {temporary}')
        original.rename(temporary)
        staged.append((temporary, target, digest))
    for temporary, target, digest in staged:
        if target.exists():
            raise RuntimeError(f'Refusing to overwrite: {target}')
        temporary.rename(target)
        assert hashlib.sha256(target.read_bytes()).digest() == digest
    out = folder/'web'
    out.mkdir(exist_ok=True)
    dimensions = {}
    report[folder.name] = {}
    for _, original, _ in staged:
        image = ImageOps.exif_transpose(Image.open(original)).convert('RGB')
        number = original.stem
        hero = folder.name == 'matcha-beige' and number == '4'
        widths = (800, 1440, 2200) if hero else (600, 1000, 1600)
        for width in widths:
            export = image.copy()
            export.thumbnail((width, 10000), Image.Resampling.LANCZOS)
            export.save(out/f'{number}-{width}.webp', quality=86)
        export = image.copy()
        export.thumbnail((max(widths), 10000), Image.Resampling.LANCZOS)
        export.save(out/f'{number}.jpg', quality=90)
        dimensions[f'{number}.jpg'] = {'width':export.width, 'height':export.height}
        report[folder.name][number] = {'source':original.name, 'method':'user-edited-original', 'width':image.width, 'height':image.height}
    (out/'images.json').write_text(json.dumps(dimensions, indent=2)+'\n')
    print(f'{folder.name}: {len(staged)} originals numbered; web exports preserve supplied framing.', flush=True)
(root/'alignment.json').write_text(json.dumps(report, indent=2)+'\n')
