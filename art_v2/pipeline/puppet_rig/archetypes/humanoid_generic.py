"""Generic humanoid cut for the shared hero-pose skeleton (wider weapon/head regions + a 'wing' back piece than the hand-tuned mage cut).
humanoid_caster / humanoid_melee only differ in the attack table. staff_caster/sword_knight are left untouched (approved baselines)."""
import copy
from . import staff_caster as B
CFG = copy.deepcopy(B.CFG)
CFG['zorder'] = ['wing', 'cape', 'armL', 'legB', 'legF', 'torso', 'head', 'weapon', 'armR']
CFG['assign_order'] = ['armR', 'head', 'weapon', 'armL', 'wing', 'legF', 'legB', 'torso']
CFG['parent']['wing'] = 'torso'
CFG['pivot']['wing'] = (700, 520)
CFG['poly']['weapon'] = [(0,0),(405,0),(405,600),(0,600)]   # melee: no shaft strip below the hand (it would grab body pixels)
CFG['poly']['head'] = [(405,0),(730,0),(708,520),(595,548),(450,525),(405,470)]
CFG['poly']['wing'] = [(715,0),(1100,0),(1100,1100),(745,1100),(745,500),(715,500)]
CFG['fill_px']['wing'] = 10
def P(tr=0, dx=0, dy=0, arm=0, wp=0, head=0, armL=0, cape=0, legF=0, legB=0, cdx=0, ldy=0, cdy=None):
    d = B.P(tr, dx, dy, arm, wp, head, armL, cape, legF, legB, cdx, ldy, cdy); d['wing'] = (0, 0, 0); return d
def idle():
    out = B.idle()
    for i, d in enumerate(out): d['wing'] = (-1.5 * (0, .5, 1, .5)[i], 0, 0)
    return out
def walk():
    import math
    out = B.walk()
    for i, d in enumerate(out): d['wing'] = (4 * math.sin(i / 6 * 6.283 + 1), 0, 0)
    return out
def death():
    out = B.death()
    for i, d in enumerate(out): d['wing'] = ((0, 6, 14, 20)[i], 0, 0)
    return out
DEATH_ALPHA = B.DEATH_ALPHA
CFG['thin_below'] = {'weapon': (545, 35)}
