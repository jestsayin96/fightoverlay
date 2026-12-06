"""Mask-driven archetypes for non-humanoid families (blob, flyer, beast): the cut polygons and pivots are derived from the unit's own mask bbox.
make(fam, mask01) -> namespace with CFG + idle/walk/attack/death tables (same interface as the hand archetypes)."""
import math, numpy as np
from types import SimpleNamespace as NS
ATK_HOLDS = [110, 260, 60, 45, 120, 150, 150]
import os
ALT = bool(os.environ.get('ATK_ALT'))          # ATK_ALT=1 builds the secondary (attack2) motion: a bigger wind-up, a jump/rear-up/dive, a heavier follow-through
ALT_HOLDS = [100, 240, 200, 40, 90, 160, 150]
ALT_DAMP = float(os.environ.get('ALT_DAMP', '1'))   # <1 pulls the alternate motion back toward the primary (used with SCALE_PIN when the full motion would clip)
def _alt(atk, fam):
    if not ALT: return atk
    o = []
    for i, r in enumerate(atk):
        r = list(r); r0 = list(r)
        if i in (1, 2): r = [v * 1.5 for v in r]
        elif i in (3, 4, 5): r = [v * .8 for v in r]
        if fam == 'blob':    # (rot,dx,dy,sx,sy): squash then leap
            if i == 2: r[2] -= .14; r[4] = 1.25; r[3] = .85
            if i == 4: r[2] += .02
        elif fam == 'beast': # (dy,dx,ln,lf,lb,hd,tl): rear up, then slam down
            if i == 2: r[0] -= .12; r[2] += 14
            if i == 4: r[0] += .03; r[2] -= 4
        elif fam == 'flyer': # (f,dx,dy,ln): climb, then dive
            if i == 2: r[2] -= .12
            if i == 4: r[2] += .12; r[3] += 8
        if ALT_DAMP != 1: r = [b + (v - b) * ALT_DAMP for b, v in zip(r0, r)]
        o.append(tuple(r))
    return o
if ALT: ATK_HOLDS = ALT_HOLDS
def _bbox(m):
    ys, xs = np.where(m > 0.3); return xs.min(), ys.min(), xs.max(), ys.max()
def _base(m, canvas=(1800, 1250, 330, 120)):
    x0, y0, x1, y1 = _bbox(m); gx = int((x0 + x1) / 2); gy = int(y1)
    return dict(canvas=canvas, cell=(220, 180), anchor=(90, 170), ground_src=(gx, gy), scale=0.13, root_pivot=(gx, gy),
                tip=(gx, y0), bbox=(x0, y0, x1, y1)), x0, y0, x1, y1, gx, gy

def S(rot=0, dx=0, dy=0, sx=1, sy=1): return (rot, dx, dy, sx, sy)

def blob(m):
    c, x0, y0, x1, y1, gx, gy = _base(m); w = x1 - x0; h = y1 - y0
    c.update(zorder=['body'], assign_order=[], remainder='body', parent={}, pivot={'body': (gx, gy)}, poly={}, caps=[], fill_px={})
    B = lambda *a, **k: {'body': S(*a, **k)}
    idle = lambda: [B(0, 0, 0, 1, 1), B(0, 0, 0, .985, 1.04), B(0, 0, 0, .97, 1.08), B(0, 0, 0, .985, 1.04)]
    def walk():
        o = []
        for i in range(6):
            p = i / 6 * 2 * math.pi; hop = abs(math.sin(p)); o.append(B(4 * math.sin(p), 0, -0.10 * h * hop, 1 + .06 * (1 - hop) - .02, .94 + .10 * hop))
        return o
    atk = [(0, -.04, 0, 1.08, .92), (-4, -.08, 0, 1.12, .86), (0, -.02, -.05, .95, 1.08), (6, .18, -.03, .9, 1.12), (8, .30, 0, 1.12, .88), (5, .25, 0, 1.05, .95), (0, .08, 0, 1, 1)]
    atk = _alt(atk, 'blob')
    attack = lambda: [B(r, dx * w, dy * h, sx, sy) for r, dx, dy, sx, sy in atk]
    death = lambda: [B(0, -.02 * w, 0, 1.1, .86), B(3, -.05 * w, 0, 1.28, .58), B(0, -.08 * w, 0, 1.55, .32), B(0, -.1 * w, 0, 1.85, .16)]
    return NS(CFG=c, idle=idle, walk=walk, attack=attack, death=death, ATTACK_HOLDS=ATK_HOLDS, SMEAR={}, DEATH_ALPHA=[1, .88, .6, .32])

def flyer(m):
    c, x0, y0, x1, y1, gx, gy = _base(m); w = x1 - x0; h = y1 - y0
    bw = .2 * w; yc = y0 + .38 * h; cap = max(50, int(.11 * w))
    L = [(x0 - 20, y0 - 20), (gx - bw, y0 - 20), (gx - bw, y1 + 20), (x0 - 20, y1 + 20)]
    Rr = [(gx + bw, y0 - 20), (x1 + 20, y0 - 20), (x1 + 20, y1 + 20), (gx + bw, y1 + 20)]
    pl, pr = (gx - bw, yc), (gx + bw, yc)
    c.update(zorder=['wingL', 'wingR', 'body'], assign_order=['wingL', 'wingR'], remainder='body',
             parent={'wingL': 'body', 'wingR': 'body'}, pivot={'body': (gx, gy), 'wingL': pl, 'wingR': pr}, poly={'wingL': L, 'wingR': Rr},
             caps=[('wingL', pl, cap), ('wingR', pr, cap)], fill_px={'body': 70, 'wingL': 24, 'wingR': 24}, root_exclude=[])
    def P(fl=0, dy=0, dx=0, rot=0, lean=0): return {'body': (lean, dx, dy), 'wingL': (-fl + rot * 0, 0, 0), 'wingR': (fl, 0, 0), '_root': (rot, 0, 0)} if False else {'body': (lean, dx, dy), 'wingL': (fl, 0, 0), 'wingR': (-fl, 0, 0)}
    idle = lambda: [P(0, 0), P(10, -.02 * h), P(16, -.035 * h), P(8, -.02 * h)]
    walk = lambda: [P(20 * math.sin(i / 6 * 6.283), -.05 * h * (1 + math.sin(i / 6 * 6.283)) / 2) for i in range(6)]
    atk = [(-12, 0, -.03, -4), (-18, -.02 * w, -.05, -6), (6, 0, -.03, 0), (24, .12 * w, .02, 9), (30, .24 * w, .04, 13), (14, .2 * w, .02, 9), (4, .06 * w, 0, 2)]
    atk = _alt(atk, 'flyer')
    attack = lambda: [P(f, dy * h, dx, lean=ln) for f, dx, dy, ln in atk]
    def death():
        d = []
        for f, dy, dx, rr in ((6, 0, 0, 0), (-30, .02, -.05, 10), (-55, .08, -.1, 40), (-70, .16, -.14, 85)):
            s = P(f, dy * h, dx * w, lean=0); s['_root'] = (rr, dx * w, dy * h); d.append(s)
        return d
    return NS(CFG=c, idle=idle, walk=walk, attack=attack, death=death, ATTACK_HOLDS=ATK_HOLDS, SMEAR={}, DEATH_ALPHA=[1, 1, 1, .8])

def beast(m):
    c, x0, y0, x1, y1, gx, gy = _base(m); w = x1 - x0; h = y1 - y0
    X = lambda f: x0 + f * w; Y = lambda f: y0 + f * h
    box = lambda a, b, cc, d: [(X(a), Y(cc)), (X(b), Y(cc)), (X(b), Y(d)), (X(a), Y(d))]
    big = 40
    polys = {'head': box(.68, 1.05, -.05, .55), 'legF': box(.5, 1.05, .6, 1.05), 'legB': box(-.05, .42, .6, 1.05), 'tail': box(-.05, .2, -.05, .6)}
    piv = {'body': (gx, gy), 'head': (X(.66), Y(.45)), 'legF': (X(.62), Y(.6)), 'legB': (X(.3), Y(.6)), 'tail': (X(.2), Y(.4))}
    c.update(zorder=['tail', 'legB', 'body', 'legF', 'head'], assign_order=['head', 'tail', 'legF', 'legB'], remainder='body',
             parent={k: 'body' for k in ('head', 'legF', 'legB', 'tail')}, pivot=piv, poly=polys,
             caps=[('legF', piv['legF'], int(.14 * w)), ('legB', piv['legB'], int(.14 * w)), ('head', piv['head'], int(.12 * w)), ('tail', piv['tail'], int(.08 * w))],
             fill_px={'body': 150, 'legF': 40, 'legB': 40, 'head': 50, 'tail': 30}, root_exclude=[])
    def P(dy=0, dx=0, lean=0, lf=0, lb=0, hd=0, tl=0):
        return {'body': (lean, dx, dy), 'legF': (lf, 0, 0), 'legB': (lb, 0, 0), 'head': (hd, 0, 0), 'tail': (tl, 0, 0)}
    idle = lambda: [P(0), P(-.012 * h, hd=-1.5, tl=2), P(-.022 * h, hd=-2.5, tl=4), P(-.012 * h, hd=-1.5, tl=2)]
    walk = lambda: [P(-.04 * h * abs(math.sin(i / 6 * 6.283)), 0, 1.5 * math.sin(i / 6 * 6.283), 10 * math.sin(i / 6 * 6.283), -10 * math.sin(i / 6 * 6.283), -2 * math.sin(i / 6 * 6.283), 5 * math.sin(i / 6 * 6.283 + 1)) for i in range(6)]
    atk = [(0, -.04, -3, 0, 0, -4, 0), (.01, -.08, -6, 5, -4, -9, 4), (-.03, 0, 3, -4, 4, 5, -4), (-.02, .16, 10, -9, 8, 14, -8), (0, .30, 13, -11, 10, 16, -10), (0, .26, 8, -7, 7, 8, -6), (0, .08, 3, -2, 2, 2, 0)]
    atk = _alt(atk, 'beast')
    attack = lambda: [P(dy * h, dx * w, ln, lf, lb, hd, tl) for dy, dx, ln, lf, lb, hd, tl in atk]
    def death():
        d = []
        for rr, dx, dy, lf, lb in ((0, -.02, 0, 0, 0), (14, -.05, -.02, 9, -7), (50, -.12, -.06, 16, -12), (90, -.2, -.12, 6, -5)):
            s = P(0, 0, 0, lf, lb, 10 if rr else 0, 0); s['_root'] = (rr, dx * w, dy * h); d.append(s)
        return d
    return NS(CFG=c, idle=idle, walk=walk, attack=attack, death=death, ATTACK_HOLDS=ATK_HOLDS, SMEAR={}, DEATH_ALPHA=[1, 1, 1, .8])
MAKERS = {'blob': blob, 'flyer': flyer, 'beast': beast}
