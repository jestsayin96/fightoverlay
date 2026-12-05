"""Archetype: humanoid with a raised one-handed/greatsword on the right arm (viewer-left), facing right.
Source = single painted 1024x1024 illustration. To add a new unit of this archetype: new source image + mask, same config
(tweak poly/pivots only if proportions differ). Magic/status VFX never go in here."""
import math
HIP, NECK, SHR, FIST, SHL, CAPE = (535, 735), (565, 470), (490, 540), (340, 527), (650, 575), (500, 500)
CFG = {
 'zorder': ['cape', 'armL', 'legB', 'legF', 'torso', 'head', 'sword', 'armR'],
 'assign_order': ['armR', 'sword', 'armL', 'head', 'legF', 'legB', 'torso'], 'remainder': 'cape',
 'parent': {'head': 'torso', 'armR': 'torso', 'armL': 'torso', 'sword': 'armR'},
 'pivot': {'cape': CAPE, 'armL': SHL, 'legB': HIP, 'legF': HIP, 'torso': HIP, 'head': NECK, 'sword': FIST, 'armR': SHR},
 'poly': {
  'sword': [(115,0),(200,0),(300,320),(402,375),(405,450),(345,490),(392,640),(325,645),(312,500),(240,480),(190,450),(195,420),(240,360),(115,10)],
  'armR': [(288,488),(392,488),(432,505),(452,520),(455,585),(425,610),(380,595),(340,590),(292,565)],
  'armL': [(648,568),(710,565),(745,610),(765,700),(745,750),(690,752),(685,690),(670,640),(648,615)],
  'head': [(498,135),(645,135),(648,300),(650,445),(615,468),(570,475),(528,468),(500,440)],
  'legF': [(515,735),(660,735),(662,840),(625,870),(605,1023),(535,1023),(540,885),(500,790)],
  'legB': [(430,735),(545,735),(565,845),(525,895),(480,945),(425,935),(435,860),(430,800)],
  'torso': [(430,462),(725,462),(735,745),(430,745)]},
 # circular joint caps: (child piece, joint centre, radius) -> overlap with parent so rotation leaves no gap
 'caps': [('armR', SHR, 46), ('armL', SHL, 40), ('legF', HIP, 50), ('legB', HIP, 50), ('head', NECK, 42)],
 'fill_px': {'cape': 30, 'torso': 8, 'head': 6, 'armL': 8, 'sword': 60},
 'canvas': (1800, 1250, 330, 120), 'cell': (220, 180), 'anchor': (90, 170), 'ground_src': (521, 1013), 'scale': 0.137,
 'tip': (135, 8), 'root_pivot': (521, 1013),
}
def P(tr=0, dx=0, dy=0, arm=0, sw=0, head=0, armL=0, cape=0, legF=0, legB=0, cdx=0, ldy=0, cdy=None):
    return {'torso': (tr, dx, dy), 'armR': (arm, 0, 0), 'sword': (sw, 0, 0), 'head': (head, 0, 0), 'armL': (armL, 0, 0),
            'cape': (cape, dx+cdx, dy if cdy is None else cdy), 'legF': (legF, 0, ldy), 'legB': (legB, 0, ldy)}
def idle():
    return [P(0,0,0,0,0,0,0,0), P(.6,0,-5,1,.8,-1,1,-1.5), P(1,0,-9,1.5,1.2,-1.5,2,-3), P(.5,0,-4,.7,.5,-.5,1,-1.5)]
def walk():
    out = []
    for i in range(6):
        p = i/6*2*math.pi
        out.append(P(2*math.sin(p), 0, -8*abs(math.sin(p)), 3*math.sin(p+math.pi), 2*math.sin(p), 1.5*math.sin(p), -16*math.sin(p), -4+5*math.sin(p+1), 22*math.sin(p), -22*math.sin(p)))
    return out
# attack: (tr,dx,arm,sw,head,cape,cdx,armL, hold_ms) -- long wind-up hold, 1-frame snap strike, follow-through
ATK = [(-3,-8,-8,-4,-1,-3,-6,4,110),(-5,-8,-6,-6,-2,4,-8,5,260),(0,0,38,4,0,3,0,-2,60),
       (6,22,78,10,3,-3,-8,-8,45),(9,45,104,16,5,-8,-18,-12,120),(8,42,120,12,3,-6,-14,-10,150),(3,15,40,4,0,-2,-5,-3,150)]
def attack():
    return [P(tr,dx,0,arm,sw,hd,al,cape,0,0,cdx) for (tr,dx,arm,sw,hd,cape,cdx,al,_) in ATK]
ATTACK_HOLDS = [a[-1] for a in ATK]
# melee smear per attack frame: (rot_from, rot_to, alpha, burst)  (angles relative to the idle blade direction)
SMEAR = {3: (30, 88, .8, False), 4: (46, 120, 1.0, True), 5: (70, 134, .55, False)}
def death():
    # global fall about the feet (one rigid root rotation => no piece pile-ups), plus local slump: head drop, sword arm drop, legs buckle
    def D(root, **k):
        d = P(**k); d['_root'] = root; return d
    return [D((0,-6,0), tr=-5, head=-12, arm=8, armL=10, cape=4),
            D((16,-8,6), tr=6, head=18, arm=30, sw=8, armL=18, legF=10, legB=-8, cape=8),
            D((52,-34,-10), tr=4, head=22, arm=52, sw=14, armL=26, legF=14, legB=-10, cape=14),
            D((84,-62,-108), tr=0, head=10, arm=-30, sw=10, armL=20, legF=6, legB=-4, cape=10)]
DEATH_ALPHA = [1, 1, 1, .8]
