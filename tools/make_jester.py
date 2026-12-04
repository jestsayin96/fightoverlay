#!/usr/bin/env python3
"""Builds the streamer's own character sheet (sprites/jester/*.png) from his
hand-supplied artwork, tools/source/mage_jester.jpg.

The picture is a front-facing portrait; the village needs idle / walk /
attack / death strips. Each frame is the same artwork, warped (hover bob, robe
sway, raised orb arm, collapse) and lit (orb pulse, eye glow, cast flare) at 4x
and then reduced to the cell size, so the pixels stay crisp and the colours stay
on one small palette.

    python3 tools/make_jester.py [preview.png]
"""
import sys, math
import numpy as np, cv2
from scipy import ndimage as ndi

SRC   = "tools/source/mage_jester.jpg"
OUT   = "sprites/jester/"
CW = CH = 120            # final cell
AX, AY = 60, 112         # foot anchor the game uses
FIG_H  = 104             # drawn height of the figure, in cells px
SS     = 4               # supersample
K_PAL  = 44

# ---------------------------------------------------------------- source
img = cv2.imread(SRC)[:, :, ::-1].astype(np.float32) / 255.0
m8 = (img.max(2) * 255)
dark = m8 < 9
lab, _ = ndi.label(dark)
edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
bg = np.isin(lab, list(edge))
fg = ~bg
fg = ndi.binary_closing(fg, structure=np.ones((3, 3)), iterations=6)
fg = ndi.binary_fill_holes(fg)
# the dark smoke round the orb is background, not robe
ys, xs = np.mgrid[0:img.shape[0], 0:img.shape[1]]
orbbox = (xs > 540) & (ys > 230) & (ys < 540)
fg &= ~(orbbox & (m8 < 26))
fg = ndi.binary_opening(fg, iterations=1)

SX0, SX1, SY0, SY1 = 44, 756, 82, 1115       # figure bbox in the source
KS = FIG_H * SS / (SY1 - SY0)                 # source px -> work px
W = CW * SS
H = CH * SS
CX_SRC = 390                                  # torso centre in the source
BOT_Y = (AY - 2) * SS                         # hem tips sit just above the anchor

def P(x, y):
    """source point -> work point (rest pose)"""
    return (AX * SS + (x - CX_SRC) * KS, BOT_Y - (SY1 - y) * KS)

# build the base layers on the work canvas
M = np.float32([[KS, 0, AX * SS - CX_SRC * KS], [0, KS, BOT_Y - SY1 * KS]])
rgb = cv2.warpAffine(img * fg[:, :, None], M, (W, H), flags=cv2.INTER_AREA)
alp = cv2.warpAffine(fg.astype(np.float32), M, (W, H), flags=cv2.INTER_AREA)
base = np.dstack([rgb, alp]).astype(np.float32)      # premultiplied

YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)
HEAD_Y = P(0, 120)[1]
HEM_Y = P(0, 1114)[1]
T = np.clip((YY - HEAD_Y) / (HEM_Y - HEAD_Y), 0, 1)

def blob(cx, cy, sig):
    return np.exp(-(((XX - cx) ** 2 + (YY - cy) ** 2) / (2 * sig * sig)))

ORB_SRC, HAND_SRC, SKULL_SRC, EYE_SRC = (648, 425), (630, 500), (130, 440), (350, 292)
RIGHT_SIDE = 1 / (1 + np.exp(-(XX - P(470, 0)[0]) / 6))
LEFT_SIDE = 1 / (1 + np.exp((XX - P(250, 0)[0]) / 6))

def warp(par):
    bob = par.get("bob", 0) * SS
    lean = par.get("lean", 0) * SS
    sw = par.get("sway", 0) * SS
    ph = par.get("phase", 0)
    ox, oy = par.get("orb", (0, 0))
    sx, sy = par.get("skull", (0, 0))
    dx = lean * (1 - T) + sw * (T ** 1.6) * np.sin(ph + T * 3.2)
    dy = np.full_like(dx, bob)
    hx, hy = P(*HAND_SRC)
    wo = blob(hx, hy, 95 * KS) * RIGHT_SIDE
    dx += wo * ox * SS
    dy += wo * oy * SS
    kx, ky = P(*SKULL_SRC)
    wk = blob(kx, ky, 90 * KS) * LEFT_SIDE
    dx += wk * sx * SS
    dy += wk * sy * SS
    out = cv2.remap(base, XX - dx, YY - dy, cv2.INTER_LINEAR,
                    borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    # where the orb / skull / eyes ended up
    def at(pt, wmask_blob):
        x, y = P(*pt)
        j = int(np.clip(y, 0, H - 1))
        i = int(np.clip(x, 0, W - 1))
        return x + dx[j, i], y + dy[j, i]
    return out, {"orb": at(ORB_SRC, None), "skull": at(SKULL_SRC, None), "eye": at(EYE_SRC, None)}

def glow_layer(pos, par):
    g = np.zeros((H, W, 3), np.float32)
    cyan = np.array([0.35, 1.0, 1.0], np.float32)
    white = np.array([0.9, 1.0, 1.0], np.float32)
    def add(cx, cy, r, a, col=cyan):
        if a <= 0: return
        g[:] += (blob(cx, cy, r * SS)[:, :, None] * a) * col
    ox, oy = pos["orb"]
    add(ox, oy, par.get("orb_r", 9), par.get("orb_a", .4))
    add(ox, oy, par.get("orb_r", 9) * .45, par.get("orb_a", .4) * .9, white)
    ex, ey = pos["eye"]
    add(ex, ey + 4 * SS, 6, par.get("eye_a", .25))
    sx, sy = pos["skull"]
    add(sx + 6 * SS, sy, 3.2, par.get("skull_a", .2))
    add(sx + 22 * SS, sy, 3.2, par.get("skull_a", .2))
    fl = par.get("flare", 0)
    if fl > 0:
        lay = np.zeros((H, W), np.float32)
        n = 14
        for i in range(n):
            a = 2 * math.pi * i / n + par.get("flare_rot", 0)
            ln = (10 + (i % 3) * 6) * SS * fl
            cv2.line(lay, (int(ox), int(oy)),
                     (int(ox + math.cos(a) * ln), int(oy + math.sin(a) * ln)), 1.0, SS)
        lay = cv2.GaussianBlur(lay, (0, 0), 1.4 * SS)
        g += lay[:, :, None] * 1.1 * cyan
        ring = np.zeros((H, W), np.float32)
        cv2.circle(ring, (int(ox), int(oy)), int(11 * SS * fl), 1.0, int(1.4 * SS))
        ring = cv2.GaussianBlur(ring, (0, 0), 1.0 * SS)
        g += ring[:, :, None] * 1.1 * white
        add(ox, oy, 8 * fl, .55 * fl, white)
    return g

# ---------------------------------------------------------------- palette
fin0 = cv2.resize(base[:, :, :3], (CW, CH), interpolation=cv2.INTER_AREA)
a0 = cv2.resize(base[:, :, 3], (CW, CH), interpolation=cv2.INTER_AREA)
px = (fin0 / np.maximum(a0[:, :, None], 1e-3))[a0 > .5].reshape(-1, 3).astype(np.float32)
_, _, centers = cv2.kmeans(px, K_PAL, None,
                           (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, .2),
                           4, cv2.KMEANS_PP_CENTERS)
extra = np.array([[.04, .20, .22], [.10, .45, .50], [.16, .70, .74], [.35, .95, .95],
                  [.70, 1., 1.], [.95, 1., 1.], [.02, .08, .10],
                  [.45, .62, .64], [.62, .80, .82], [.30, .42, .44], [.18, .26, .28]], np.float32)
PAL = np.vstack([centers, extra]).astype(np.float32)

def snap(c):
    d = ((c[:, :, None, :] - PAL[None, None, :, :]) ** 2).sum(3)
    return PAL[d.argmin(2)]

def finish(layer, glow, par, seed):
    """work layers -> a final CWxCH RGBA frame"""
    body = layer
    tint = par.get("tint", 0)
    a = cv2.resize(body[:, :, 3], (CW, CH), interpolation=cv2.INTER_AREA)
    c = cv2.resize(body[:, :, :3], (CW, CH), interpolation=cv2.INTER_AREA)
    c = c / np.maximum(a[:, :, None], 1e-3)
    solid = a > .5
    g = cv2.resize(glow, (CW, CH), interpolation=cv2.INTER_AREA)
    gi = np.clip(g.max(2), 0, 1)
    if tint:
        c = c * (1 - tint) + np.array([.85, 1., 1.], np.float32) * tint
    c = np.clip(c + g * 0.9, 0, 1)
    glowpx = gi > .22
    out = np.zeros((CH, CW, 4), np.float32)
    colr = np.where(solid[:, :, None], c, np.clip(g, 0, 1))
    colr = snap(np.clip(colr, 0, 1))
    alpha = np.where(solid, 1.0, np.where(glowpx, np.clip(gi * 1.15, .35, .85), 0))
    alpha *= par.get("alpha", 1.0)
    out[:, :, :3] = colr
    out[:, :, 3] = alpha
    # twinkles
    rng = np.random.RandomState(seed)
    for _ in range(par.get("sparks", 4)):
        x = rng.randint(14, CW - 14); y = rng.randint(8, CH - 22)
        if out[y, x, 3] > .5: continue
        for (dx, dy, aa) in ((0, 0, 1), (1, 0, .6), (-1, 0, .6), (0, 1, .6), (0, -1, .6)):
            out[y + dy, x + dx] = (.35, .95, .95, aa * par.get("alpha", 1.0))
    return out

def frame(par, seed=0):
    layer, pos = warp(par)
    ang = par.get("rot", 0)
    if ang or par.get("scale", 1) != 1 or par.get("shift"):
        pv = (par.get("pivot", (AX, AY - 2))[0] * SS, par.get("pivot", (AX, AY - 2))[1] * SS)
        R = cv2.getRotationMatrix2D(pv, ang, par.get("scale", 1))
        sh = par.get("shift", (0, 0))
        R[0, 2] += sh[0] * SS; R[1, 2] += sh[1] * SS
        layer = cv2.warpAffine(layer, R, (W, H), flags=cv2.INTER_LINEAR)
        for k in pos:
            x, y = pos[k]
            pos[k] = (R[0, 0] * x + R[0, 1] * y + R[0, 2], R[1, 0] * x + R[1, 1] * y + R[1, 2])
    glow = glow_layer(pos, par)
    return finish(layer, glow, par, seed)

# ---------------------------------------------------------------- clips
def idle():
    out = []
    for i in range(4):
        t = i / 4
        out.append(dict(bob=-2.2 * math.sin(2 * math.pi * t) - 1, sway=1.4, phase=2 * math.pi * t,
                        orb=(0, -1.2 * math.sin(2 * math.pi * t + 1)),
                        orb_r=9 + 1.5 * math.sin(2 * math.pi * t), orb_a=.38 + .22 * (i % 2 == 0),
                        eye_a=.18 + .22 * math.sin(math.pi * t) ** 2, skull_a=.2 + .12 * (i % 2),
                        sparks=5))
    return out

def walk():
    out = []
    for i in range(6):
        t = i / 6
        s = math.sin(2 * math.pi * t)
        out.append(dict(bob=-2.8 * abs(s) - 1, lean=2.6, sway=2.8, phase=-2 * math.pi * t,
                        orb=(0.8, 1.5 * s), skull=(-0.6, -1.5 * s),
                        orb_r=9, orb_a=.4 + .15 * (i % 2), eye_a=.2, skull_a=.2, sparks=4))
    return out

def attack():
    P7 = [
        dict(bob=-1, lean=-1.5, orb=(-3, 3), orb_r=8, orb_a=.4, eye_a=.3),
        dict(bob=-2, lean=-2.5, sway=2, phase=1, orb=(-1, -7), orb_r=11, orb_a=.55, eye_a=.5, sparks=7),
        dict(bob=-3, lean=-1.5, sway=2, phase=2, orb=(2, -11), orb_r=14, orb_a=.7, eye_a=.7,
             skull_a=.5, flare=.4, sparks=8),
        dict(bob=-2, lean=3.5, sway=3, phase=3, orb=(7, -6), orb_r=17, orb_a=.85, eye_a=.9,
             skull_a=.6, flare=1.0, flare_rot=.2, sparks=9),
        dict(bob=-1, lean=5, sway=3, phase=4, orb=(9, -3), orb_r=18, orb_a=.9, eye_a=.8,
             flare=1.15, flare_rot=.5, sparks=9),
        dict(bob=-1, lean=2.5, sway=2, phase=5, orb=(5, 0), orb_r=12, orb_a=.6, eye_a=.5,
             flare=.4, flare_rot=.9, sparks=6),
        dict(bob=-1.5, lean=0.5, sway=1.4, phase=6, orb=(1, -1), orb_r=10, orb_a=.45, eye_a=.3,
             sparks=5),
    ]
    return P7

def death():
    return [
        dict(bob=-2, lean=-4, orb=(-4, 4), skull=(0, -6), orb_a=.8, orb_r=12, eye_a=.9, skull_a=.8,
             tint=.3, rot=8, sparks=8),
        dict(bob=0, lean=-3, orb=(-4, 6), skull=(-2, -3), orb_a=.45, orb_r=9, eye_a=.5, skull_a=.5,
             tint=.14, rot=30, scale=.95, shift=(8, -2), sparks=6),
        dict(bob=0, orb=(-2, 8), orb_a=.25, orb_r=8, eye_a=.25, skull_a=.3, tint=.12,
             rot=70, scale=.8, pivot=(82, AY - 2), shift=(10, 2), sparks=4),
        dict(bob=0, orb=(0, 8), orb_a=.1, orb_r=7, eye_a=.1, skull_a=.15, tint=0, alpha=.7,
             rot=88, scale=.72, pivot=(82, AY - 2), shift=(12, 2), sparks=7),
    ]

def strip(pars, name):
    fr = [frame(p, seed=i * 7 + len(name)) for i, p in enumerate(pars)]
    sheet = np.concatenate(fr, axis=1)
    im = (np.clip(sheet, 0, 1) * 255 + .5).astype(np.uint8)
    cv2.imwrite(OUT + name + ".png", cv2.cvtColor(im, cv2.COLOR_RGBA2BGRA))
    return im

if __name__ == "__main__":
    rows = [strip(idle(), "idle"), strip(walk(), "walk"), strip(attack(), "attack"),
            strip(death(), "death")]
    if len(sys.argv) > 1:
        Wd = max(r.shape[1] for r in rows)
        sheet = np.full((sum(r.shape[0] for r in rows), Wd, 4), (70, 70, 74, 255), np.uint8)
        y = 0
        for r in rows:
            a = r[:, :, 3:4] / 255.0
            sheet[y:y + CH, :r.shape[1], :3] = (r[:, :, :3] * a + sheet[y:y + CH, :r.shape[1], :3] * (1 - a)).astype(np.uint8)
            y += CH
        sheet = cv2.resize(sheet, None, fx=2, fy=2, interpolation=cv2.INTER_NEAREST)
        cv2.imwrite(sys.argv[1], cv2.cvtColor(sheet, cv2.COLOR_RGBA2BGRA))
    print("wrote sprites/jester/{idle,walk,attack,death}.png")
