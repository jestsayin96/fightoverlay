import sys, os, json, importlib, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw
from puppet.core import Rig
from puppet import fx
def render_cells(rig, A, cfg):
    cells = {}
    cells['idle'] = [rig.to_cell(rig.pose(s)) for s in A.idle()]
    cells['walk'] = [rig.to_cell(rig.pose(s)) for s in A.walk()]
    at = []
    for i, s in enumerate(A.attack()):
        f = rig.pose(s)
        if i in A.SMEAR and not os.environ.get('NOSMEAR'):   # melee smear is a separate VFX now (V2_FX); NOSMEAR=1 keeps the strip clean
            a, b, al, bu = A.SMEAR[i]; f.alpha_composite(fx.blade_fan(rig, s, 'armR', cfg['pivot']['armR'], cfg['tip'], a, b, al, bu))
        at.append(rig.to_cell(f))
    cells['attack'] = at
    dd = []
    for s, al in zip(A.death(), A.DEATH_ALPHA):
        c = rig.to_cell(rig.pose(s)); arr = np.array(c).astype(np.float32); arr[..., 3] *= al; dd.append(Image.fromarray(arr.astype(np.uint8), 'RGBA'))
    cells['death'] = dd
    return cells

def clip_report(cells):
    report = {}
    for n, cs in cells.items():
        for k, c in enumerate(cs):
            a = np.array(c.getchannel('A')); e = [int(a[:, 0].max()), int(a[:, -1].max()), int(a[0].max()), int(a[-1].max())]
            bb = c.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox(); report[f'{n}_{k}'] = {'edge_alpha': e, 'bbox': bb, 'clipped': any(v > 40 for v in e)}
    return report

def write_outputs(cells, report, A, cfg, out, extra=None):
    cw, ch = cfg['cell']; ax, ay = cfg['anchor']; os.makedirs(out, exist_ok=True)
    for n, cs in cells.items():
        strip = Image.new('RGBA', (cw*len(cs), ch), (0, 0, 0, 0)); [strip.paste(c, (k*cw, 0)) for k, c in enumerate(cs)]; strip.save(os.path.join(out, n+'.png'))
    holds = {'idle': [220]*4, 'walk': [110]*6, 'attack': A.ATTACK_HOLDS, 'death': [140, 160, 180, 600]}
    meta = {'cell': cfg['cell'], 'anchor': cfg['anchor'], 'holds': holds, 'clip_report': report}
    if extra: meta.update(extra)
    json.dump(meta, open(os.path.join(out, 'sprite_meta.json'), 'w'), indent=1, default=lambda o: bool(o) if hasattr(o,'item') else str(o))
    Z = 3; rows = list(cells.items()); Wd = max(len(c) for _, c in rows)*cw*Z+20; Ht = len(rows)*(ch*Z+30)+10
    sheet = Image.new('RGBA', (Wd, Ht), (50, 54, 64, 255)); d = ImageDraw.Draw(sheet)
    for r, (n, cs) in enumerate(rows):
        y = 10+r*(ch*Z+30); d.text((6, y), f'{n}.png ({len(cs)} frames, {cw}x{ch} cells, foot y={ay}, anchor x={ax})', fill=(255, 255, 255, 255)); y += 16
        for k, c in enumerate(cs):
            t = Image.new('RGBA', (cw*Z, ch*Z), (58, 62, 74, 255)); t.alpha_composite(c.resize((cw*Z, ch*Z), Image.LANCZOS)); q = ImageDraw.Draw(t)
            q.line([(0, ay*Z), (cw*Z, ay*Z)], fill=(90, 200, 90, 255)); q.line([(ax*Z, 0), (ax*Z, ch*Z)], fill=(90, 90, 200, 255)); q.rectangle([0, 0, cw*Z-1, ch*Z-1], outline=(120, 124, 140, 255)); q.text((4, 4), str(k), fill=(255, 255, 255, 255))
            sheet.paste(t, (10+k*cw*Z, y))
    sheet.convert('RGB').save(os.path.join(out, 'contact_sheet.png'))
    for n, cs in cells.items():
        fr = []
        for c in cs:
            t = Image.new('RGBA', (cw*2, ch*2), (40, 44, 56, 255)); t.alpha_composite(c.resize((cw*2, ch*2), Image.LANCZOS)); fr.append(t.convert('P', palette=Image.ADAPTIVE))
        fr[0].save(os.path.join(out, n+'.gif'), save_all=True, append_images=fr[1:], duration=holds[n], loop=0, disposal=2)

def main(arch, src, mask, out):
    A = importlib.import_module('archetypes.' + arch); cfg = A.CFG
    img = np.array(Image.open(src).convert('RGB')); m = np.array(Image.open(mask).convert('L')).astype(np.float32)/255
    rig = Rig(cfg, img, m); os.makedirs(out, exist_ok=True); rig.exploded(os.path.join(out, '_rig_pieces.png'))
    cells = render_cells(rig, A, cfg); report = clip_report(cells); write_outputs(cells, report, A, cfg, out)
    bad = [k for k, v in report.items() if v['clipped']]; print('clipped frames:', bad or 'none')
if __name__ == '__main__':
    # usage: python build.py <archetype> <source.png> <mask.png> <out_dir>
    main(*sys.argv[1:5])
