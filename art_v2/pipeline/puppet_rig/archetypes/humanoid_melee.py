from .humanoid_generic import *
# (tr,dx,arm,wp,head,cape,cdx,armL, hold_ms): long wind-up hold, 1-frame snap strike, follow-through (same timing law as sword_knight)
ATK = [(-3,-8,-8,-4,-1,-3,-6,4,110),(-5,-8,-6,-6,-2,4,-8,5,260),(0,0,38,4,0,3,0,-2,60),
       (6,16,78,10,3,-3,-8,-8,45),(9,30,104,16,5,-8,-18,-12,120),(8,28,120,12,3,-6,-14,-10,150),(3,10,40,4,0,-2,-5,-3,150)]
def attack():
    out = []
    for (tr, dx, arm, wp, hd, cape, cdx, al, _) in ATK: d = P(tr, dx, 0, arm, wp, hd, al, cape, 0, 0, cdx); d['wing'] = (-tr * .5, 0, 0); out.append(d)
    return out
ATTACK_HOLDS = [a[-1] for a in ATK]
SMEAR = {3: (30, 88, .8, False), 4: (46, 120, 1.0, True), 5: (70, 134, .55, False)}
CFG['thin_below'] = {'weapon': (545, 35)}
