import sys, os, json, copy, importlib, traceback, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from PIL import Image
from puppet.core import Rig
import build as B
from archetypes import auto_families, humanoid_caster, humanoid_melee
from roster import R
import json
import unit_spec as US
RAW = os.environ.get('RAW', '/mnt/user-data/uploads/stream village/_staging/batch/raw'); OUT = os.environ.get('OUT', '/tmp/kn/units'); SH = int(os.environ.get('SHARD', '0')); NSH = int(os.environ.get('NSHARD', '1')); MAN = f'{OUT}/manifest_{SH}.json'
FH = {'S': 100, 'M': 124, 'L': 142, 'XL': 158}
CASTER = set('streamer_jester skeleton_blue_mage mage cleric priest medic druid shaman necromancer warlock witch pyromancer cryomancer stormcaller alchemist sage summoner elementalist bard goblin_shaman skeleton_mage lich mummy vampire ranger crossbowman archer hunter engineer'.split())
TALL_HAT = {'streamer_jester'}
ROSTER = {r['name']: r for r in R}

def mask_qa(m, img):
    h, w = m.shape; fg = m > 0.3; ys, xs = np.where(fg)
    if len(xs) == 0: return ['empty mask'], None
    bb = (xs.min(), ys.min(), xs.max(), ys.max()); area = fg.mean(); warn = []
    if area < 0.03: warn.append(f'tiny mask area {area:.3f}')
    if area > 0.5: warn.append(f'huge mask area {area:.2f}')
    mg = 6
    if bb[0] < mg or bb[1] < mg or bb[2] > w - mg or bb[3] > h - mg: warn.append('subject touches image edge (cropped art)')
    from scipy import ndimage as ndi
    lab, n = ndi.label(fg)
    if n > 1:
        sz = ndi.sum(fg, lab, range(1, n + 1)); big = sz.max()
        if big / sz.sum() < .8: warn.append(f'fragmented mask ({n} parts, main {big/sz.sum():.0%})')
    return warn, bb

def settle(cells):
    """Death frames: rest the fallen body on the ground line (bottom opaque row -> y=170) and keep it inside the cell horizontally."""
    out = []
    for k, c in enumerate(cells['death']):
        a = np.array(c.getchannel('A')); ys = np.where((a > 40).any(1))[0]; xs = np.where((a > 40).any(0))[0]
        if len(ys) == 0: out.append(c); continue
        dy = 0
        if k >= 2: dy = 170 - int(ys.max())
        elif ys.max() > 172: dy = 170 - int(ys.max())
        dx = 0
        if xs.min() + 0 < 3: dx = 3 - int(xs.min())
        if xs.max() > 216: dx = 216 - int(xs.max())
        if dx or dy:
            n = Image.new('RGBA', c.size, (0, 0, 0, 0)); n.paste(c, (dx, dy)); c = n
        out.append(c)
    cells['death'] = out; return cells

def ground_row(c, lo=50, hi=135):
    a = np.array(c.getchannel('A')); band = (a[:, lo:hi] > 40).any(1); ys = np.where(band)[0]
    if len(ys) == 0: ys = np.where((a > 40).any(1))[0]
    return int(ys.max()) if len(ys) else 170

def shift_all(cells, dy):
    if not dy: return cells
    out = {}
    for n, cs in cells.items():
        o = []
        for c in cs:
            z = Image.new('RGBA', c.size, (0, 0, 0, 0)); z.paste(c, (0, dy)); o.append(z)
        out[n] = o
    return out

def build_one(name):
    r = ROSTER[name]; fam = r['fam']
    img = np.array(Image.open(f'{RAW}/{name}.png').convert('RGB')); m = np.array(Image.open(f'{RAW}/{name}_mask.png').convert('L')).astype(np.float32) / 255
    if m.shape != img.shape[:2]: m = np.array(Image.fromarray((m * 255).astype(np.uint8)).resize(img.shape[1::-1])).astype(np.float32) / 255
    spec = US.load(name)
    if spec and os.environ.get('SPEC_ATTACK'): spec['attack'] = json.load(open(os.environ['SPEC_ATTACK']))   # build an alternate attack strip (attack2) from the same cut
    if spec and spec.get('flip'): img = np.ascontiguousarray(img[:, ::-1]); m = np.ascontiguousarray(m[:, ::-1])   # rig always sees a right-facing figure
    warn, bb = mask_qa(m, img); H, W = m.shape
    if fam == 'hum':
        arch = 'humanoid_caster' if name in CASTER else 'humanoid_melee'; A = importlib.import_module('archetypes.' + arch); cfg = copy.deepcopy(A.CFG)
        if spec: A = US.patch(A, spec)
        if os.environ.get('ATK_ALT') and not spec:   # spec-less humanoid monster: secondary motion = bigger wind-up, heavier strike
            def _row(i, r):
                r = list(r); h = r[-1]
                if i in (1, 2): r = [v * 1.5 for v in r[:-1]] + [h]
                elif i in (3, 4, 5): r = [v * .8 for v in r[:-1]] + [h]
                return tuple(r)
            _D = float(os.environ.get('ALT_DAMP', '1')); _o = [tuple(r) for r in A.ATK]
            A.ATK = [_row(i, r) for i, r in enumerate(A.ATK)]; A.ATK[1] = A.ATK[1][:-1] + (240,); A.ATK[2] = A.ATK[2][:-1] + (200,); A.ATK[3] = A.ATK[3][:-1] + (40,)
            if _D != 1: A.ATK = [tuple([o_ + (v - o_) * _D for o_, v in zip(o[:-1], r[:-1])] + [r[-1]]) for o, r in zip(_o, A.ATK)]
            A.ATTACK_HOLDS = [a[-1] for a in A.ATK]
        fg = m > 0.3; ys, xs = np.where(fg); lg = fg[:, 430:700]; lys = np.where(lg.any(1))[0]; gy = int(np.percentile(lys, 99.5)) if len(lys) else int(np.percentile(ys, 99.7)); body = fg.copy(); body[:, :420] = False
        by, bx = np.where(body); top = int(by.min()) if len(by) else int(ys.min())
        foot = fg[gy - 45:gy + 1, 400:700]; fx_ = np.where(foot.any(0))[0]; gx = int(400 + fx_.mean()) if len(fx_) else 535
        wy, wx = np.where(fg[:, 250:450]); tip = (int(250 + wx[np.argmin(wy)]), int(wy.min())) if len(wy) else (355, 40)
        if name in TALL_HAT: cfg['poly']['head'] = [(300, 0), (730, 0), (708, 520), (595, 548), (450, 525), (405, 470), (405, 330), (300, 330)]
        if spec and 'ground' in spec: gx, gy = US._fx(spec['ground'], W, bool(spec.get('flip'))); gx, gy = int(gx), int(gy)
        cfg.update(ground_src=(gx, gy), root_pivot=(gx, gy), tip=tip, scale=FH[r['size']] / max(gy - top, 100))
        if spec: cfg = US.apply(spec, cfg, W)
    else:
        arch = 'auto_' + fam; A = auto_families.MAKERS[fam](m); cfg = A.CFG; x0, y0, x1, y1 = cfg['bbox']
        cfg['scale'] = min(FH[r['size']] / max(y1 - y0, 100), 150 / max(x1 - x0, 100))
    pin = None
    if os.environ.get('SCALE_PIN'):   # secondary strips: hold the unit's existing fit scale so attack2 never pops in size vs attack; damp the motion instead of shrinking if it clips
        try: pin = json.load(open(f'{os.path.dirname(os.path.abspath(__file__))}/../../units/{name}/sprite_meta.json'))['final_scale']; cfg['scale'] = pin
        except Exception: pin = None
    rig = Rig(cfg, img, m); s0 = cfg['scale']; clipped = []; damp = 1.0
    if spec: warn += ['QA ' + w for w in US.qa(rig, spec, W, H)] + ['QA ' + w for w in US.qa_frames(rig, spec, A, W, H)]
    for it in range(10):
        cells = B.render_cells(rig, A, cfg)
        if fam != 'flyer': cells = shift_all(cells, 170 - ground_row(cells['idle'][0]))
        cells = settle(cells); rep = B.clip_report(cells); clipped = [k for k, v in rep.items() if v['clipped']]
        if not clipped: break
        if pin: break            # pinned: never shrink; the driver retries with a smaller ALT_DAMP
        cfg['scale'] *= .92
    out = f'{OUT}/{name}'; os.makedirs(out, exist_ok=True)
    # foot / anchor QC: lowest opaque row of idle+walk should sit on y=170 (+-4)
    foots = []
    if fam != 'flyer':
        foots += [ground_row(c) for c in cells['idle']]
    fbad = [f for f in foots if abs(f - 170) > 4]
    if fam != 'flyer':
        wmax = max(ground_row(c) for c in cells['walk'])
        if abs(wmax - 170) > 9: fbad.append(wmax)
    ih = max(np.ptp((np.array(c.getchannel("A")) > 40).any(1).nonzero()[0]) for c in cells['idle'])
    status = 'pass'
    if clipped: status = 'fail'; warn.append(f'still clipped after rescale: {clipped[:4]}')
    if fbad: warn.append(f'foot rows off anchor: {sorted(set(fbad))}')
    if ih < 70: warn.append(f'figure small ({ih}px tall)')
    if any(('edge' in w or 'fragmented' in w or 'tiny' in w or 'empty' in w) for w in warn) and status == 'pass': status = 'warn'
    if fbad and status == 'pass': status = 'warn'
    rig.exploded(f'{out}/_rig_pieces.png')
    B.write_outputs(cells, rep, A, cfg, out, extra={'facing': 'right' if (spec and spec.get('flip')) else 'as_drawn', 'unit': name, 'role': r['role'], 'family': fam, 'archetype': arch, 'size_class': r['size'], 'final_scale': round(cfg['scale'], 4), 'rescaled': cfg['scale'] != s0, 'status': status, 'warnings': warn, 'frames': {k: len(v) for k, v in cells.items()}})
    Image.open(f'{RAW}/{name}.png').resize((256, 256)).save(f'{out}/_source_thumb.png')
    return dict(name=name, role=r['role'], family=fam, archetype=arch, status=status, warnings=warn, scale=round(cfg['scale'], 4), idle_h=int(ih))

def main(names=None):
    os.makedirs(OUT, exist_ok=True); man = json.load(open(MAN)) if os.path.exists(MAN) else {}
    done = set()
    import glob
    for f in glob.glob(f'{OUT}/manifest_*.json'): done |= set(json.load(open(f)))
    todo = names or [n for i, n in enumerate(ROSTER) if i % NSH == SH and os.path.exists(f'{RAW}/{n}_mask.png') and n not in done]
    if os.path.exists('/tmp/kn/HOLD'):
        hold = set(json.load(open('/tmp/kn/reroll2.json'))); todo = [n for n in todo if n not in hold]
    for n in todo:
        try: man[n] = build_one(n); print(n, man[n]['status'], man[n]['warnings'], flush=True)
        except Exception as e: man[n] = dict(name=n, status='error', warnings=[repr(e)[:200]]); print(n, 'ERROR', traceback.format_exc()[-400:], flush=True)
        json.dump(man, open(MAN, "w"), indent=1, default=lambda o: bool(o) if hasattr(o,"item") or isinstance(o,bool) else str(o))
if __name__ == '__main__': main(sys.argv[1:] or None)
