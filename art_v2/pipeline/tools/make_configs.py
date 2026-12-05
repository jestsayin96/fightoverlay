"""Build overlay_scale.json + portrait crops from unit manifests. usage: make_configs.py <units_dir> <raw_dir> <staging_dir>"""
import json, glob, os, sys, numpy as np
from PIL import Image
U, RAW, ST = sys.argv[1:4]; TARGET = 98
man = {}
for f in glob.glob(f'{U}/manifest_*.json'): man.update(json.load(open(f)))
units = {}
for n, m in sorted(man.items()):
    if m.get('status') == 'error' or not m.get('idle_h'): continue
    units[n] = dict(idle_h_px=m['idle_h'], scale=round(TARGET / m['idle_h'], 4), role=m.get('role'), family=m.get('family'))
json.dump(dict(version=1, target_height_px=TARGET, render_scale=1.0, note='on-screen px = cell px * units[n].scale * render_scale. Change render_scale (e.g. 1.2) to enlarge everything, or edit one unit scale.', units=units), open(f'{ST}/overlay_scale.json', 'w'), indent=1)
os.makedirs(f'{ST}/ultimate/portraits', exist_ok=True)
for n in units:
    p, mp = f'{RAW}/{n}.png', f'{RAW}/{n}_mask.png'
    if not os.path.exists(p) or not os.path.exists(mp): continue
    im = Image.open(p).convert('RGB'); m = np.array(Image.open(mp).convert('L').resize(im.size)) > 77
    ys, xs = np.where(m)
    if not len(xs): continue
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max(); h = y1 - y0
    crop = im.crop((max(0, x0 - 20), max(0, y0 - 10), min(im.width, x1 + 20), int(y0 + h * .55)))
    a = Image.fromarray((m * 255).astype(np.uint8)).crop(crop.getbbox() and (max(0, x0 - 20), max(0, y0 - 10), min(im.width, x1 + 20), int(y0 + h * .55)))
    out = crop.convert('RGBA'); out.putalpha(a.filter(__import__('PIL.ImageFilter', fromlist=['x']).GaussianBlur(1.5)))
    out.thumbnail((512, 512)); out.save(f'{ST}/ultimate/portraits/{n}.png')
print(len(units), 'units')
