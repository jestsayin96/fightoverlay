import json, numpy as np, sys
from PIL import Image, ImageDraw
D = '/tmp/kn/staging/fx'; M = json.load(open(D + '/fx_meta.json'))['effects']; Z = 2
rows = []; 
for n, e in M.items():
    s = Image.open(f'{D}/{n}.png'); fw, fh = e['frame_w'], e['frame_h']; rows.append((n, e, [s.crop((i*fw, 0, (i+1)*fw, fh)) for i in range(e['frames'])]))
W = max(len(f) * f[0].width * Z for _, _, f in rows) + 20
# composite test on mage frames (220x180 cells share anchor (90,170))
mg = Image.open('/tmp/kn/staging/battle_mage/idle.png').crop((0, 0, 220, 180)); at = Image.open('/tmp/kn/staging/battle_mage/attack.png')
H = sum(r[2][0].height * Z + 26 for r in rows) + 260
sh = Image.new('RGBA', (W, H), (34, 36, 46, 255)); d = ImageDraw.Draw(sh); y = 8
def tile(im, ax, ay, bg=(52, 56, 68, 255)):
    t = Image.new('RGBA', (im.width * Z, im.height * Z), bg); t.alpha_composite(im.resize((im.width * Z, im.height * Z), Image.LANCZOS)); q = ImageDraw.Draw(t)
    q.line([(0, ay * Z), (t.width, ay * Z)], fill=(90, 200, 90, 255)); q.line([(ax * Z, 0), (ax * Z, t.height)], fill=(90, 90, 220, 255)); q.rectangle([0, 0, t.width - 1, t.height - 1], outline=(110, 114, 130, 255)); return t
for n, e, fr in rows:
    d.text((6, y), f"{n}  {e['frames']}f  cell {e['frame_w']}x{e['frame_h']}  anchor ({e['anchor']['x']},{e['anchor']['y']}) [{e['anchor']['kind']}]  loop={e['loop']}  follow: {e['follow']}", fill=(255, 255, 255, 255)); y += 16
    for i, f in enumerate(fr): sh.paste(tile(f, e['anchor']['x'], e['anchor']['y']), (i * f.width * Z, y))
    y += fr[0].height * Z + 10
d.text((6, y), 'LAYERING TEST on battle_mage (effects share the unit cell + foot anchor, composited 1:1; fire placed at staff tip)', fill=(255, 255, 160, 255)); y += 16
def comp(base, fxim, e, at_xy, w=300):
    c = Image.new('RGBA', (w, 180), (0, 0, 0, 0)); c.alpha_composite(base, (0, 0)); c.alpha_composite(fxim, (at_xy[0] - e['anchor']['x'], at_xy[1] - e['anchor']['y'])); return c
def load(n, i): e = M[n]; s = Image.open(f'{D}/{n}.png'); fw = e['frame_w']; return s.crop((i*fw, 0, (i+1)*fw, e['frame_h'])), e
x = 0
for n, i in (('shield_loop', 2), ('heal', 4), ('heal', 8)):
    f, e = load(n, i); sh.paste(tile(comp(mg, f, e, (90, 170), 220), 90, 170), (x, y)); x += 220 * Z
f, e = load('fire_charge', 7); a4 = at.crop((3 * 220, 0, 4 * 220, 180)); f2, e2 = load('fire_projectile', 2)
sh.paste(tile(comp(a4, f, e, (150, 88)), 90, 170), (x, y)); x += 300 * Z
c = comp(a4, f2, e2, (230, 88), 300); sh.paste(tile(c, 90, 170), (x, y))
sh.convert('RGB').save(D + '/fx_contact_sheet.png'); print(sh.size)
