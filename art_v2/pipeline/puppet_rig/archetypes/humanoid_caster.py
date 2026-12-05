from .humanoid_generic import *
from . import staff_caster as _C
import copy
CFG = copy.deepcopy(CFG)
CFG['poly']['weapon'] = [(0,0),(405,0),(405,600),(405,600),(405,995),(330,995),(330,600),(0,600)]   # staff shaft strip (narrow)
ATK = _C.ATK
def attack():
    out = []
    for (tr, dx, arm, wp, hd, cape, cdx, al, _) in ATK: d = P(tr, dx, 0, arm, wp, hd, al, cape, 0, 0, cdx); d['wing'] = (-tr * .5, 0, 0); out.append(d)
    return out
ATTACK_HOLDS = [a[-1] for a in ATK]
SMEAR = {}
CFG['thin_below'] = {'weapon': (545, 35)}
