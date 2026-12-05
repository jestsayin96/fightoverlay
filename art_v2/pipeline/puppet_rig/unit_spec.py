"""Anchor-driven per-unit cut ("rig v3").
A spec (specs/<unit>.json) describes ONE painted raw image in raw-pixel coordinates:
  flip      : true if the raw faces left (the rig mirrors it so the cut always faces right)
  head      : [poly,...]   hair + face + beard, never cut (QA fails if any other piece touches `face`)
  face      : [cx, cy, rx, ry] ellipse over the eyes/nose/mouth (QA only)
  weapon    : {"polys":[...], "caps":[[x1,y1,x2,y2,halfwidth],...]}  weapon + the hands that grip it (one rigid piece)
  armR/armL : {"polys":[...]}  optional arm pieces (default: generic skeleton cut)
  neck, shoulder, fist, hip, ground, tip : [x,y] joint anchors (raw coords)
  attack    : optional dict of ATK-table overrides (see archetypes/humanoid_melee)
Everything is mirrored automatically when flip is true. Polys may be lists of [x,y]."""
import json, math, os, copy
import numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))
def load(name):
    p = os.path.join(HERE, 'specs', name + '.json')
    return json.load(open(p)) if os.path.exists(p) else None
def _fx(pt, W, flip): return (W - 1 - pt[0], pt[1]) if flip else (pt[0], pt[1])
def _poly(poly, W, flip): return [_fx(p, W, flip) for p in poly]
def _caps(c, W, flip):
    x1, y1, x2, y2, hw = c; (x1, y1), (x2, y2) = _fx((x1, y1), W, flip), _fx((x2, y2), W, flip)
    dx, dy = x2 - x1, y2 - y1; L = math.hypot(dx, dy) or 1; nx, ny = -dy / L * hw, dx / L * hw
    return [(x1 + nx, y1 + ny), (x2 + nx, y2 + ny), (x2 - nx, y2 - ny), (x1 - nx, y1 - ny)]
def _piece(spec, W, flip):
    polys = [_poly(p, W, flip) for p in spec.get('polys', [])] + [_caps(c, W, flip) for c in spec.get('caps', [])]
    return {'multi': polys}
def apply(spec, cfg, W):
    """Return cfg updated with the spec's polygons / anchors. cfg is mutated."""
    f = bool(spec.get('flip'))
    if 'head' in spec: cfg['poly']['head'] = {'multi': [_poly(p, W, f) for p in spec['head']]}
    for k in ('weapon', 'armR', 'armL'):
        if k in spec: cfg['poly'][k] = _piece(spec[k], W, f)
    for k, key in (('neck', 'head'), ('hip', None), ('shoulder', 'armR'), ('fist', 'weapon')):
        if k in spec and key: cfg['pivot'][key] = _fx(spec[k], W, f)
    if 'shoulder' in spec and 'armL' in cfg['pivot'] and 'shoulderL' in spec: cfg['pivot']['armL'] = _fx(spec['shoulderL'], W, f)
    if 'hip' in spec:
        h = _fx(spec['hip'], W, f)
        for k in ('legB', 'legF', 'torso'): cfg['pivot'][k] = h
    for k in ('fill_blur', 'fill_mul'):
        if k in spec: cfg[k] = spec[k]
    if 'wing' not in spec: cfg['poly']['wing'] = {'multi': []}   # the generic 'wing' back piece only catches stray axe/hand pixels on spec'd units
    cfg['root_exclude'] = []   # the remainder piece rides the root in death frames (no displaced inpaint junk)
    cfg['thin_below'] = {k: tuple(v) for k, v in spec.get('thin_below', {}).items()}   # spec'd weapons keep their thick parts (heads, shields, fists)
    if 'tip' in spec: cfg['tip'] = tuple(int(v) for v in _fx(spec['tip'], W, f))
    cfg['caps'] = [(p, ( _fx(spec['shoulder'], W, f) if p == 'armR' and 'shoulder' in spec else (_fx(spec['neck'], W, f) if p == 'head' and 'neck' in spec else c)), r) for p, c, r in cfg['caps']]
    return cfg
def face_ellipse(spec, W):
    if 'face' not in spec: return None
    cx, cy, rx, ry = spec['face']; cx = W - 1 - cx if spec.get('flip') else cx; return (cx, cy, rx, ry)
def qa(rig, spec, W, H):
    """Fail if the face ellipse is not >=97% inside the head piece, or any non-head piece owns >1.5% of it."""
    fe = face_ellipse(spec, W); out = []
    if not fe: return out
    yy, xx = np.mgrid[0:H, 0:W]; cx, cy, rx, ry = fe; e = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 <= 1; e &= rig.alpha > 0.3
    tot = max(int(e.sum()), 1)
    inhead = int((e & rig.masks['head']).sum()) / tot
    if inhead < .97: out.append(f'face only {inhead:.0%} inside head piece')
    for k, m in rig.masks.items():
        if k == 'head': continue
        share = int((e & m).sum()) / tot
        if share > .015: out.append(f'piece {k} cuts the face ({share:.0%})')
    return out

def patch(A, spec):
    """Archetype copy for a spec'd unit: its own attack rows (optional) and a remainder piece that rides the body in death frames."""
    B = patch_attack(A, [tuple(r) for r in spec['attack']]) if spec.get('attack') else A
    import types
    C = types.SimpleNamespace(**{k: getattr(B, k) for k in dir(B) if not k.startswith('__')})
    def death():
        out = B.death()
        for d in out: d['cape'] = (0, 0, 0)
        return out
    C.death = death
    return C

def patch_attack(A, rows, holds=None):
    """A copy of archetype A whose attack() uses spec rows: (tr,dx,arm,wp,head,cape,cdx,armL,hold_ms)."""
    import types
    B = types.SimpleNamespace(**{k: getattr(A, k) for k in dir(A) if not k.startswith('__')})
    def attack():
        out = []
        for (tr, dx, arm, wp, hd, cape, cdx, al, _) in rows:
            d = A.P(tr, dx, 0, arm, wp, hd, al, cape, 0, 0, cdx); d['wing'] = (-tr * .5, 0, 0); out.append(d)
        return out
    B.attack = attack; B.ATTACK_HOLDS = [r[-1] for r in rows]; B.ATK = rows
    return B
