"""Archetype: robed caster, staff held upright in the raised right arm (viewer-left), facing right.
Same piece names/parenting as sword_knight (weapon=staff). Attack = cast pose (NO baked magic): spell VFX are separate overlay strips."""
import math
HIP, NECK, SHR, FIST, SHL, CAPE = (540, 790), (590, 520), (480, 570), (350, 528), (665, 570), (520, 560)
CFG = {
 'zorder': ['cape', 'armL', 'legB', 'legF', 'torso', 'head', 'weapon', 'armR'],
 'assign_order': ['armR', 'weapon', 'armL', 'head', 'legF', 'legB', 'torso'], 'remainder': 'cape',
 'parent': {'head': 'torso', 'armR': 'torso', 'armL': 'torso', 'weapon': 'armR'},
 'pivot': {'cape': CAPE, 'armL': SHL, 'legB': HIP, 'legF': HIP, 'torso': HIP, 'head': NECK, 'weapon': FIST, 'armR': SHR},
 'poly': {
  'weapon': [(280,25),(440,25),(440,300),(375,330),(372,995),(335,995),(335,330),(280,240)],
  'armR': [(328,492),(394,492),(432,520),(470,540),(490,600),(445,645),(400,615),(362,585),(332,560)],
  'armL': [(650,545),(722,560),(772,650),(772,742),(720,732),(690,682),(655,622)],
  'head': [(478,282),(705,282),(708,520),(595,548),(470,525)],
  'legF': [(540,775),(662,775),(684,900),(642,1000),(540,1000),(520,880)],
  'legB': [(428,785),(542,785),(548,885),(522,1000),(428,1000),(438,885)],
  'torso': [(398,500),(745,500),(748,782),(398,782)]},
 'caps': [('armR', SHR, 46), ('armL', SHL, 40), ('legF', HIP, 50), ('legB', HIP, 50), ('head', NECK, 42)],
 'fill_px': {'cape': 30, 'torso': 8, 'head': 6, 'armL': 8, 'weapon': 60},
 'canvas': (1800, 1250, 330, 120), 'cell': (220, 180), 'anchor': (90, 170), 'ground_src': (535, 990), 'scale': 0.137,
 'tip': (355, 40), 'root_pivot': (535, 990), 'root_exclude': ['cape'],
}
def P(tr=0, dx=0, dy=0, arm=0, wp=0, head=0, armL=0, cape=0, legF=0, legB=0, cdx=0, ldy=0, cdy=None):
    return {'torso': (tr, dx, dy), 'armR': (arm, 0, 0), 'weapon': (wp, 0, 0), 'head': (head, 0, 0), 'armL': (armL, 0, 0),
            'cape': (cape, dx+cdx, dy if cdy is None else cdy), 'legF': (legF, 0, ldy), 'legB': (legB, 0, ldy)}
def idle():
    return [P(0), P(.5,0,-4,.8,.5,-1.5,1.5,-2.5), P(.9,0,-8,1.2,.8,-2.5,2.5,-5), P(.5,0,-4,.6,.4,-1,1.2,-2.5)]
def walk():
    out = []
    for i in range(6):
        p = i/6*2*math.pi
        out.append(P(1.5*math.sin(p), 0, -7*abs(math.sin(p)), 2*math.sin(p+math.pi), 1.5*math.sin(p), 1.5*math.sin(p), -12*math.sin(p), -5+7*math.sin(p+1), 14*math.sin(p), -14*math.sin(p)))
    return out
# cast: (tr,dx,arm,wp,head,cape,cdx,armL, hold_ms) -- pull back, raise, thrust forward (staff points at target), hold the cast, recover
ATK = [(-2,-6,-6,-2,-1,-3,-5,3,110),(-6,-12,-14,-4,-3,5,-10,6,240),(-2,-4,30,3,0,3,-3,-4,80),
       (5,14,52,6,2,-2,-8,-9,60),(8,26,72,8,4,-6,-14,-12,200),(7,24,74,8,3,-5,-12,-10,170),(3,8,40,3,0,-2,-4,-3,150)]
def attack():
    return [P(tr,dx,0,arm,wp,hd,al,cape,0,0,cdx) for (tr,dx,arm,wp,hd,cape,cdx,al,_) in ATK]
ATTACK_HOLDS = [a[-1] for a in ATK]
SMEAR = {}   # casters: no melee smear; magic is a separate VFX overlay
def death():
    def D(root, **k):
        d = P(**k); d['_root'] = root; return d
    return [D((0,-6,0), tr=-5, head=-12, arm=8, armL=10, cape=4),
            D((16,-8,-20), tr=6, head=18, arm=8, armL=18, legF=10, legB=-8, cape=8, cdx=-8, cdy=0),
            D((52,-40,-45), tr=4, head=22, armL=26, legF=14, legB=-10, cape=10, cdx=-30, cdy=14),
            D((84,-70,-115), tr=0, head=10, armL=20, legF=6, legB=-4, cape=14, cdx=-50, cdy=10)]
DEATH_ALPHA = [1, 1, 1, .8]
