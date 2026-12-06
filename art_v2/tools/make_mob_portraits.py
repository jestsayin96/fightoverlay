#!/usr/bin/env python3
"""Ultimate cut-in portraits (monsters AND heroes; streamer_jester excluded), rebuilt from each unit's own idle frame (2026-12-06).
Old portraits were tight, flat-bottomed crops of raw art (some with a backdrop) that read as an
over-zoomed slice once drawn 300px tall. These show the whole figure, trimmed to its alpha box,
always facing RIGHT (the cut-in mirrors it for the monster side)."""
import re, json, os
from PIL import Image, ImageFilter
root = os.path.join(os.path.dirname(__file__), '..')
gen = open(os.path.join(root, 'tools', 'gen_v2_table.py')).read()
FL = set(re.findall(r"'(\w+)'", re.search(r"FACES_LEFT = \{(.*?)\}", gen, re.S).group(1)))
src = open(os.path.join(root, '..', 'index.html')).read()
mobs = re.findall(r'"(\w+)"', re.search(r'monsters: \[(.*?)\]\n', src, re.S).group(1))
heroes = re.findall(r'"(\w+)"', re.search(r'heroes: \[(.*?)\]', src, re.S).group(1))
mobs += [h for h in heroes if h not in ('streamer_jester','jester')]   # streamer_jester stays untouched
done = []
for n in mobs:
    d = os.path.join(root, 'units', n)
    if not os.path.exists(os.path.join(d, 'idle.png')): continue
    m = json.load(open(os.path.join(d, 'sprite_meta.json')))
    im = Image.open(os.path.join(d, 'idle.png')).convert('RGBA')
    nf = len(m['holds']['idle']) if m.get('holds', {}).get('idle') else im.width // im.height
    f = im.crop((0, 0, im.width // nf, im.height))
    bb = f.getchannel('A').point(lambda a: 255 if a > 24 else 0).getbbox()
    if not bb: continue
    f = f.crop(bb)
    if n in FL: f = f.transpose(Image.FLIP_LEFT_RIGHT)   # native-left sheets: portrait always faces right
    s = 440 / f.height
    f = f.resize((max(1, round(f.width * s)), 440), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 60, 2))
    out = Image.new('RGBA', (f.width + 24, 452), (0, 0, 0, 0)); out.paste(f, (12, 6), f)
    out.save(os.path.join(root, 'ultimate', 'portraits', n + '.png'), optimize=True); done.append(n)
print(len(done), 'portraits')
