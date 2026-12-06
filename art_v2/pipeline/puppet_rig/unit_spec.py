import os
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
    if spec.get('weapon_parent'): cfg['parent']['weapon'] = spec['weapon_parent']
    for k, key in (('neck', 'head'), ('hip', None), ('shoulder', 'armR'), ('fist', 'weapon')):
        if k in spec and key: cfg['pivot'][key] = _fx(spec[k], W, f)
    if 'shoulder' in spec and 'armL' in cfg['pivot'] and 'shoulderL' in spec: cfg['pivot']['armL'] = _fx(spec['shoulderL'], W, f)
    if 'hip' in spec:
        h = _fx(spec['hip'], W, f)
        for k in ('legB', 'legF', 'torso'): cfg['pivot'][k] = h
    if spec.get('behind_head'):
        cfg['behind_head'] = list(spec['behind_head']); z = [k for k in cfg['zorder'] if k not in cfg['behind_head']]; i = z.index('head')
        cfg['zorder'] = z[:i] + list(cfg['behind_head']) + z[i:]
    cfg['hull_exclude'] = spec.get('hull_exclude', ['weapon'])
    if 'hull_k' in spec: cfg['hull_k'] = spec['hull_k']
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
    z = rig.cfg['zorder']; above = set(z[z.index('head') + 1:]) if 'head' in z else set(rig.masks)
    for k, m in rig.masks.items():
        if k == 'head' or k not in above: continue
        share = int((e & m).sum()) / tot
        if share > .015: out.append(f'piece {k} cuts the face ({share:.0%})')
    return out

SEAM_LIMIT = 12   # px (raw 1024 space): how far the head's cut line may slide off the torso in any pose
def qa_frames(rig, spec, A, W, H, limit=.04):
    """Per-frame: no piece drawn above the head may cover more than `limit` of the face in any idle/walk/attack/death pose."""
    fe = face_ellipse(spec, W); out = []
    if not fe: return out
    yy, xx = np.mgrid[0:H, 0:W]; cx, cy, rx, ry = fe; e = (((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 <= 1) & (rig.alpha > 0.3)
    SEAM = os.environ.get('SEAM_REPORT')
    base_gap = {}
    for name in ('idle', 'walk', 'attack', 'death'):
        for i, s in enumerate(getattr(A, name)()):
            if SEAM: print('seam', name, i, rig.seam_gap(s))
            v = rig.face_cover(s, e)
            if v > limit: out.append(f'{name}_{i} covers the face ({v:.0%})')
            g = rig.seam_gap(s) if name != 'death' else 0   # a collapse is meant to throw the head
            if g > SEAM_LIMIT: out.append(f'{name}_{i} head seam gap ({g}px)')
    return out

# attack-kind frame tables: (tr,dx,arm,wp,head,cape,cdx,armL,hold_ms). Frame 4 is the release/impact frame the engine times shots and hits to.
PRESETS = {
 'bow':    [(-1,-3,-2,-1,0,0,0,1,110),(-3,-6,-5,-2,-1,0,0,2,170),(-5,-10,-8,-3,-2,0,0,3,160),(-6,-12,-9,-4,-2,0,0,3,120),(5,10,4,9,2,0,0,-3,60),(3,6,3,6,1,0,0,-2,130),(1,2,1,2,0,0,0,0,150)],
 'gun':    [(-1,-2,-2,-1,0,0,0,1,110),(-2,-4,-4,-2,-1,0,0,2,150),(-3,-6,-6,-3,-1,0,0,2,170),(-3,-6,-6,-3,-1,0,0,2,110),(6,12,6,14,3,0,0,-4,50),(3,7,3,7,1,0,0,-2,120),(1,2,1,2,0,0,0,0,150)],
 'thrust': [(-2,-6,-4,-2,-1,0,0,2,110),(-5,-12,-10,-4,-2,0,0,3,200),(-7,-16,-14,-6,-2,0,0,4,150),(4,10,10,2,1,0,0,-2,40),(10,34,28,8,4,0,0,-8,110),(6,20,16,4,2,0,0,-4,140),(2,6,4,0,0,0,0,-1,150)],
 'chop':   [(-2,-6,0,-6,-1,0,0,3,110),(-6,-10,0,-50,-3,0,0,4,260),(-8,-14,0,-62,-4,0,0,5,70),(4,14,0,6,3,0,0,-6,45),(9,28,0,40,5,0,0,-10,120),(8,26,0,56,3,0,0,-8,150),(3,8,0,12,0,0,0,-3,150)],
}
def patch(A, spec):
    """Archetype copy for a spec'd unit: its own attack rows (optional) and a remainder piece that rides the body in death frames."""
    rows = spec.get('attack') or PRESETS.get(spec.get('preset'))
    B = patch_attack(A, [tuple(r) for r in rows]) if rows else A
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
