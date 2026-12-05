"""Automated QA: python3 test_all.py <staging_dir>. Exit 1 on any failure. Checks JSON validity, frame counts, non-empty frames, foot anchor, border clipping, configs."""
import json, glob, os, sys, numpy as np
from PIL import Image
ST = sys.argv[1]; UD = ST + '/units' if os.path.isdir(ST + '/units') else ST; fails = []; warns = []; n_ok = 0
def js(p):
    try: return json.load(open(p))
    except Exception as e: fails.append(f'{p}: invalid JSON {e}'); return None
for d in sorted(glob.glob(f'{UD}/*/sprite_meta.json')):
    u = os.path.basename(os.path.dirname(d)); m = js(d)
    if not m: continue
    cw, ch = m['cell']; ok = True
    for anim in ('idle', 'walk', 'attack', 'death'):
        p = f'{UD}/{u}/{anim}.png'
        if not os.path.exists(p): fails.append(f'{u}: missing {anim}.png'); ok = False; continue
        im = Image.open(p).convert('RGBA'); nf = im.width // cw
        if im.height != ch or im.width % cw: fails.append(f'{u}/{anim}: bad strip size {im.size}'); ok = False; continue
        if len(m['holds'][anim]) != nf: fails.append(f'{u}/{anim}: holds {len(m["holds"][anim])} != frames {nf}'); ok = False
        a = np.array(im)[..., 3]
        for i in range(nf):
            c = a[:, i*cw:(i+1)*cw]
            if (c > 40).sum() < 200: fails.append(f'{u}/{anim}[{i}]: empty/near-empty frame'); ok = False; continue
            if (c[0] > 40).any() or (c[-1] > 40).any() or (c[:, 0] > 40).any() or (c[:, -1] > 40).any(): fails.append(f'{u}/{anim}[{i}]: border clipping'); ok = False
        if anim == 'idle' and m.get('family', m.get('unit_family')) != 'flyer':
            rows = [np.where((a[:, i*cw+50:i*cw+135] > 40).any(1))[0] for i in range(nf)]
            for i, r in enumerate(rows):
                if len(r) and abs(int(r.max()) - 170) > 4: warns.append(f'{u}/idle[{i}]: foot row {int(r.max())} (anchor 170)')
    n_ok += ok
for f in ('overlay_scale.json', 'vfx/fx_meta.json', 'ultimate/ultimate_config.json'):
    if os.path.exists(f'{ST}/{f}'): js(f'{ST}/{f}')
    else: fails.append(f'missing {f}')
fx = (js(f'{ST}/vfx/fx_meta.json') or {}).get('effects', {})
for k, v in fx.items():
    if not os.path.exists(f'{ST}/vfx/{v["file"]}'): fails.append(f'fx {k}: missing file')
    if any(c['clipped'] for c in v['clip_report'].values()): fails.append(f'fx {k}: clipped frames')
uc = js(f'{ST}/ultimate/ultimate_config.json') or {}
for el, e in uc.get('elements', {}).items():
    for key in ('sigil', 'charge', 'burst'):
        if e.get(key) and e[key] not in fx: fails.append(f'ultimate element {el}: {key} "{e[key]}" not in fx_meta')
sc = (js(f'{ST}/overlay_scale.json') or {}).get('units', {})
for u in sc:
    if not os.path.exists(f'{UD}/{u}/sprite_meta.json'): fails.append(f'scale entry without unit: {u}')
print(f'units clean: {n_ok}; fx effects: {len(fx)}; failures: {len(fails)}; foot warnings: {len(warns)}')
for x in fails[:40]: print('FAIL', x)
for x in warns[:20]: print('WARN', x)
sys.exit(1 if fails else 0)
