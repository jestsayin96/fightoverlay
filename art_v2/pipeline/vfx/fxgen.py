"""Procedural VFX overlay generator (100% local: numpy + OpenCV + PIL, no third-party art).

Each effect = horizontal strip of straight-alpha RGBA frames + metadata (cell, anchor, holds, loop, follow, layer).
Effects are drawn on a premultiplied float canvas supersampled SS x, then area-downscaled.
Loops are seamless: particle phase = (offset + t) mod 1.
"""
import numpy as np, cv2, json, os, math, sys
from PIL import Image

SS = 3
RAMPS = {  # heat 1 -> 0
    'fire': [(1.0, (255, 246, 214)), (0.75, (255, 205, 80)), (0.5, (255, 140, 30)),
             (0.25, (222, 60, 18)), (0.0, (90, 18, 14))],
}


def ramp(name, h):
    h = float(np.clip(h, 0, 1)); pts = RAMPS[name]
    for (h1, c1), (h0, c0) in zip(pts[:-1], pts[1:]):
        if h >= h0:
            f = (h - h0) / (h1 - h0 + 1e-9)
            return tuple(c0[i] + (c1[i] - c0[i]) * f for i in range(3))
    return pts[-1][1]


class Canvas:
    def __init__(s, w, h):
        s.W, s.H = w, h; s.w, s.h = w * SS, h * SS
        s.buf = np.zeros((s.h, s.w, 4), np.float32)  # premultiplied

    def _put(s, x0, y0, wgt, col, a, add):
        h, w = wgt.shape
        x1, y1 = x0 + w, y0 + h
        cx0, cy0, cx1, cy1 = max(x0, 0), max(y0, 0), min(x1, s.w), min(y1, s.h)
        if cx0 >= cx1 or cy0 >= cy1: return
        wg = wgt[cy0 - y0:cy1 - y0, cx0 - x0:cx1 - x0]
        reg = s.buf[cy0:cy1, cx0:cx1]
        c = np.array(col, np.float32) / 255.0
        if a > 0:
            ca = (wg * a)[..., None]
            reg[..., :3] = c * ca + reg[..., :3] * (1 - ca)
            reg[..., 3:] = ca + reg[..., 3:] * (1 - ca)
        if add > 0:
            reg[..., :3] += c * (wg * add)[..., None]
            reg[..., 3] += wg * add * 0.55

    def stamp(s, x, y, r, col, a=1.0, add=0.0, p=1.4):
        X, Y, R = x * SS, y * SS, max(r * SS, 1.0)
        e = int(R) + 2
        x0, y0 = int(X) - e, int(Y) - e
        yy, xx = np.mgrid[y0:y0 + 2 * e + 1, x0:x0 + 2 * e + 1].astype(np.float32)
        d = np.sqrt((xx - X) ** 2 + (yy - Y) ** 2) / R
        wg = np.clip(1 - d, 0, 1) ** p
        s._put(x0, y0, wg, col, a, add)

    def field(s, fn, col, a=1.0, add=0.0):
        """fn(X,Y) in cell px -> weight array (full canvas)."""
        yy, xx = np.mgrid[0:s.h, 0:s.w].astype(np.float32)
        wg = np.clip(fn(xx / SS, yy / SS), 0, 1).astype(np.float32)
        s._put(0, 0, wg, col, a, add)

    def poly(s, pts, col, a=1.0, add=0.0):
        m = np.zeros((s.h, s.w), np.float32)
        cv2.fillConvexPoly(m, (np.array(pts) * SS).astype(np.int32), 1.0, cv2.LINE_AA)
        s._put(0, 0, m, col, a, add)

    def line(s, p0, p1, wpx, col, a=1.0, add=0.0):
        m = np.zeros((s.h, s.w), np.float32)
        cv2.line(m, (int(p0[0] * SS), int(p0[1] * SS)), (int(p1[0] * SS), int(p1[1] * SS)),
                 1.0, max(int(wpx * SS), 1), cv2.LINE_AA)
        s._put(0, 0, m, col, a, add)

    def out(s):
        b = cv2.resize(s.buf, (s.W, s.H), interpolation=cv2.INTER_AREA)
        a = np.clip(b[..., 3], 0, 1)
        rgb = np.where(a[..., None] > 1e-4, b[..., :3] / np.maximum(a[..., None], 1e-4), 0)
        # additive light can exceed alpha: keep colour, push alpha up toward brightness
        mx = np.clip(b[..., :3].max(-1), 0, 1)
        a2 = np.maximum(a, mx)
        rgb = np.where(a2[..., None] > 1e-4, b[..., :3] / np.maximum(a2[..., None], 1e-4), 0)
        return (np.dstack([np.clip(rgb, 0, 1), a2]) * 255 + .5).astype(np.uint8)


def rng(seed): return np.random.RandomState(seed)


# ---------------------------------------------------------------- FIRE
def fire_projectile(i, n, theme='fire'):
    W, H, ax, ay = 128, 96, 84, 48
    t = i / n; c = Canvas(W, H); R = rng(3)
    N = 70; ph = R.rand(N); lat = R.randn(N); sz = 0.7 + 0.6 * R.rand(N)
    parts = []
    for k in range(N):
        age = (ph[k] + t) % 1.0
        parts.append((age, k))
    for age, k in sorted(parts, reverse=True):
        x = ax - 6 - age * 62
        y = ay + lat[k] * 7 * (0.25 + age) - age * 7
        r = (15 * (1 - age) ** 0.8 + 2.5) * sz[k]
        c.stamp(x, y, r, ramp(theme, 1 - age * 0.95), a=(1 - age) ** 0.6 * .95, p=0.9)
    fl = 1 + 0.05 * math.sin(2 * math.pi * t * 2)
    c.stamp(ax, ay, 27 * fl, (255, 120, 20), a=0, add=0.28)
    c.stamp(ax, ay, 19 * fl, ramp(theme, .5), a=1.0, p=0.8)
    c.stamp(ax, ay, 14 * fl, ramp(theme, .78), a=1.0, p=0.8)
    c.stamp(ax, ay, 8 * fl, ramp(theme, 1.0), a=1.0, p=0.7)
    return c.out()


def fire_charge(i, n, theme='fire'):
    W = H = 128; t = i / (n - 1); c = Canvas(W, H); R = rng(5)
    N = 34; a0 = R.rand(N) * 6.283; st = R.rand(N) * 0.55; sp = 0.8 + R.rand(N) * 0.9
    for k in range(N):
        u = (t - st[k]) / 0.45
        if u <= 0 or u >= 1: continue
        rad = 52 * (1 - u) ** 1.3
        ang = a0[k] + u * 3.2 * sp[k]
        x, y = 64 + math.cos(ang) * rad, 64 + math.sin(ang) * rad * 0.9
        c.stamp(x, y, 2.4 + 2 * u, ramp(theme, .55 + .45 * u), a=min(1, u * 3) * .95, add=.2)
    orb = 4 + 15 * t ** 0.8
    c.stamp(64, 64, orb * 1.9, (255, 110, 20), a=0, add=.22 + .12 * t)
    c.stamp(64, 64, orb * 1.15, ramp(theme, .5), a=min(1, t * 3))
    c.stamp(64, 64, orb * .8, ramp(theme, .78), a=min(1, t * 3))
    c.stamp(64, 64, orb * .45, ramp(theme, 1), a=min(1, t * 3))
    return c.out()


def fire_impact(i, n, theme='fire'):
    W = H = 192; cx = cy = 96; t = i / (n - 1); c = Canvas(W, H); R = rng(11)
    # smoke (last)
    for k in range(14):
        a = R.rand() * 6.283; d = R.rand() * 28
        x, y = cx + math.cos(a) * d, cy + math.sin(a) * d * .8 - 18 * t
        r = 14 + 14 * t
        c.stamp(x, y, r, (62, 46, 42), a=0.38 * math.sin(math.pi * min(1, t * 1.15)) * (1 - t) ** .5 * 1.4)
    # fire burst
    N = 80
    for k in range(N):
        a = R.rand() * 6.283; sp = 22 + R.rand() * 44; sz = .6 + R.rand() * .8
        life = .55 + R.rand() * .45
        u = t / life
        if u >= 1: continue
        d = sp * (1 - (1 - min(u, 1)) ** 2.2) * 1.15
        x, y = cx + math.cos(a) * d, cy + math.sin(a) * d * .85 - 10 * u
        r = (15 * (1 - u * .8)) * sz
        c.stamp(x, y, r, ramp(theme, 1 - u * .95), a=(1 - u) ** .5, p=.9)
    # embers
    for k in range(26):
        a = R.rand() * 6.283; sp = 38 + R.rand() * 32
        d = sp * t ** .7; x = cx + math.cos(a) * d; y = cy + math.sin(a) * d * .85 + 24 * t * t
        if t < .85:
            c.stamp(x, y, 2.2, (255, 214, 120), a=.95 * (1 - t), add=.25)
    # flash + ring
    fl = max(0, 1 - t * 3.2)
    if fl > 0:
        c.stamp(cx, cy, 30 + 30 * t, (255, 244, 210), a=fl * .9, add=fl * .6)
    rr = 8 + 64 * (t ** .55)
    th = 5 * (1 - t) + 1
    c.field(lambda X, Y: np.exp(-(((np.hypot(X - cx, (Y - cy) / .85)) - rr) / th) ** 2) * (1 - t) ** 1.2,
            (255, 190, 90), a=0, add=.9)
    return c.out()


# ---------------------------------------------------------------- HEAL
def heal(i, n, theme=None):
    W, H, fx, fy = 220, 180, 90, 170
    t = i / (n - 1); c = Canvas(W, H); R = rng(7)
    col = (120, 255, 175); wcol = (230, 255, 240)
    env = math.sin(math.pi * min(1, t * 1.05)) ** .8
    # light pillar
    def pillar(X, Y):
        w = 34 + 18 * t
        x = np.exp(-((X - fx) / w) ** 2 * 2.2)
        v = np.clip((fy - Y) / 135, 0, 1)
        vert = (1 - v) ** .6 * np.clip(v * 14, 0, 1) * (1 - v ** 3)
        streak = .75 + .25 * np.sin((X - fx) * .5 + Y * .08 - t * 12)
        return x * vert * streak
    c.field(pillar, col, a=0, add=.40 * env)
    # ground rings
    for d, k in ((0, 1.0), (.18, .7)):
        u = np.clip((t - d) / .6, 0, 1)
        if 0 < u < 1:
            rx = 12 + 56 * u ** .7; ry = rx * .11
            c.field(lambda X, Y, rx=rx, ry=ry: np.exp(-((np.hypot((X - fx) / rx, (Y - (fy - 3)) / ry) - 1) / .12) ** 2),
                    col, a=0, add=(1 - u) * k)
    c.field(lambda X, Y: np.exp(-(np.hypot((X - fx) / 54, (Y - (fy - 3)) / 6.5)) ** 2 * 1.6), col, a=0, add=.35 * env)
    # sparkle motes + plus signs
    for k in range(26):
        o = R.rand() * .55; x0 = fx + (R.rand() - .5) * 78
        sp = 70 + R.rand() * 55; u = (t - o) / .42
        if u <= 0 or u >= 1: continue
        x = x0 + math.sin(u * 5 + k) * 4; y = fy - 6 - u * sp
        a = math.sin(math.pi * u); r = 1.8 + 1.6 * R.rand()
        c.stamp(x, y, r * 2.6, col, a=0, add=.5 * a)
        c.stamp(x, y, r, wcol, a=a)
        c.line((x - r * 2.4, y), (x + r * 2.4, y), .9, wcol, a=a * .85)
        c.line((x, y - r * 2.4), (x, y + r * 2.4), .9, wcol, a=a * .85)
    for k in range(5):
        o = .08 + R.rand() * .4; x0 = fx + (R.rand() - .5) * 64
        u = (t - o) / .5
        if u <= 0 or u >= 1: continue
        x = x0; y = fy - 30 - u * 85; a = math.sin(math.pi * u); s = 5.5
        c.stamp(x, y, 11, col, a=0, add=.3 * a)
        c.poly([(x - s, y - 1.7), (x + s, y - 1.7), (x + s, y + 1.7), (x - s, y + 1.7)], wcol, a=a)
        c.poly([(x - 1.7, y - s), (x + 1.7, y - s), (x + 1.7, y + s), (x - 1.7, y + s)], wcol, a=a)
    return c.out()


# ---------------------------------------------------------------- SHIELD
SCX, SCY, SRX, SRY = 90, 98, 70, 70
SH_COL = (90, 200, 255); SH_WHT = (225, 245, 255)


def _dome(c, s=1.0, bright=1.0, sweep=0.0, cracks=0.0):
    rx, ry = SRX * s, SRY * s

    def rr(X, Y): return np.hypot((X - SCX) / rx, (Y - SCY) / ry)

    # fresnel fill
    c.field(lambda X, Y: np.where(rr(X, Y) < 1, .07 + .30 * rr(X, Y) ** 4, 0) * bright, SH_COL, a=1.0)
    # rim glow + crisp rim
    c.field(lambda X, Y: np.exp(-((rr(X, Y) - 1) / .09) ** 2) * bright, SH_COL, a=0, add=.9)
    c.field(lambda X, Y: np.exp(-((rr(X, Y) - 1) / .028) ** 2) * bright, SH_WHT, a=.95)

    # energy mesh (triangle lattice) with sweep highlight
    def mesh(X, Y):
        u, v = (X - SCX) / rx, (Y - SCY) / ry; r = np.hypot(u, v)
        z = np.sqrt(np.clip(1 - r * r, 0, 1))
        px, py = u / (.55 + .45 * z) * 5.2, v / (.55 + .45 * z) * 5.2
        d = 1e9
        e = 1e9
        for ang in (0, 1.0472, 2.0944):
            q = px * math.cos(ang) + py * math.sin(ang)
            e = np.minimum(e, np.abs(q - np.round(q)))
        line = np.exp(-(e / .06) ** 2)
        sw = np.exp(-(((u * .7 + v * .7) - sweep) / .28) ** 2)
        return np.where(r < .985, line * (.16 + .9 * sw), 0) * bright

    c.field(mesh, SH_WHT, a=0, add=.75)
    # soft specular blob upper-left
    c.stamp(SCX - rx * .38, SCY - ry * .5, 17 * s, SH_WHT, a=0, add=.34 * bright)
    # ground contact ring
    c.field(lambda X, Y: np.exp(-((np.hypot((X - 90) / (rx * .96), (Y - 160) / 5) - 1) / .12) ** 2) * bright,
            SH_COL, a=0, add=.6 * min(1, s))


def shield_start(i, n, theme=None):
    t = i / (n - 1); c = Canvas(220, 180)
    e = 1 - (1 - t) ** 3
    s = .45 + .58 * e if t < .75 else 1.03 - .03 * (t - .75) / .25
    _dome(c, s=s, bright=.35 + .65 * e, sweep=-1 + 2 * t)
    fl = max(0, 1 - t * 2.4)
    if fl > 0: c.stamp(SCX, SCY, 70 * (.5 + t), SH_WHT, a=0, add=.45 * fl)
    return c.out()


def shield_loop(i, n, theme=None):
    t = i / n; c = Canvas(220, 180)
    pulse = .88 + .12 * math.sin(2 * math.pi * t)
    _dome(c, s=1.0, bright=pulse, sweep=-1.2 + 2.4 * t)
    return c.out()


def shield_break(i, n, theme=None):
    t = i / (n - 1); c = Canvas(220, 180); R = rng(19)
    fade = max(0, 1 - t * 1.8)
    if fade > 0:
        _dome(c, s=1 + .06 * t, bright=fade * .9, sweep=0.0)
        # crack lines
        for k in range(7):
            a = R.rand() * 6.283; ln = 28 + R.rand() * 36
            x0, y0 = SCX + math.cos(a) * 10, SCY + math.sin(a) * 10
            pts = [(x0, y0)]
            for j in range(4):
                a += (R.rand() - .5) * 1.1
                pts.append((pts[-1][0] + math.cos(a) * ln / 4, pts[-1][1] + math.sin(a) * ln / 4))
            ext = min(1, t * 5)
            for q in range(len(pts) - 1):
                if q / 4 < ext: c.line(pts[q], pts[q + 1], 1.2, SH_WHT, a=fade)
    # shards from rim
    for k in range(18):
        a = k / 18 * 6.283 + R.rand() * .3
        p0 = (SCX + math.cos(a) * SRX * .97, SCY + math.sin(a) * SRY * .97)
        sp = 8 + R.rand() * 12
        u = max(0, t - .12 * R.rand())
        x = p0[0] + math.cos(a) * sp * u * 1.6; y = p0[1] + math.sin(a) * sp * u * 1.4 + 34 * u * u
        y = min(y, 160); x = min(max(x, 16), 190)
        al = (1 - u) ** .8
        s = 5 + 4 * R.rand(); rot = R.rand() * 6.283 + u * 5 * (R.rand() - .5) * 2
        pts = [(x + math.cos(rot + j * 2.1) * s * (1 if j else 1.5), y + math.sin(rot + j * 2.1) * s * (1 if j else 1.5)) for j in range(3)]
        c.poly(pts, SH_COL, a=al * .85)
        c.poly(pts, SH_WHT, a=0, add=al * .25)
    fl = max(0, 1 - t * 4)
    if fl > 0: c.stamp(SCX, SCY, 60, SH_WHT, a=0, add=.4 * fl)
    return c.out()


# name: (fn, frames, holds_ms, loop, cell, anchor, anchor_kind, follow, layer, notes)
EFFECTS = {
    'fire_charge': (fire_charge, 8, [70] * 7 + [140], False, (128, 128), (64, 64), 'center',
                    'caster_hand (staff tip / weapon hand)', 'front', 'Ember spiral gathers into an orb; hold last frame until launch.'),
    'fire_projectile': (fire_projectile, 6, [60] * 6, True, (128, 96), (84, 48), 'center',
                        'projectile (translate in code; faces right, mirror for left)', 'front', 'Anchor = fireball core; trail extends left.'),
    'fire_impact': (fire_impact, 10, [45, 45, 50, 55, 60, 65, 70, 80, 90, 100], False, (192, 192), (96, 96), 'center',
                    'target_center', 'front', 'One-shot explosion at target chest height.'),
    'heal': (heal, 14, [70] * 14, False, (220, 180), (90, 170), 'foot',
             'target_foot (same cell/anchor as unit strips: overlay 1:1)', 'front', 'Ground rings + light pillar + rising motes/plus signs.'),
    'shield_start': (shield_start, 6, [60] * 6, False, (220, 180), (90, 170), 'foot',
                     'target_foot (1:1 with unit cells)', 'front', 'Dome pops in; follow with shield_loop.'),
    'shield_loop': (shield_loop, 8, [90] * 8, True, (220, 180), (90, 170), 'foot',
                    'target_foot (1:1 with unit cells)', 'front', 'Looping bubble with energy mesh sweep. Interior alpha <=0.37 so unit stays readable.'),
    'shield_break': (shield_break, 7, [55, 55, 60, 65, 70, 80, 90], False, (220, 180), (90, 170), 'foot',
                     'target_foot (1:1 with unit cells)', 'front', 'Cracks + shards, dome fades.'),
}


def build(out):
    os.makedirs(out, exist_ok=True)
    meta = {'schema': 1, 'format': 'horizontal strip, straight-alpha RGBA PNG, facing right', 'effects': {}}
    sheets = {}
    for name, (fn, n, holds, loop, cell, anc, kind, follow, layer, notes) in EFFECTS.items():
        frames = [fn(i, n) for i in range(n)]
        strip = np.concatenate(frames, 1)
        Image.fromarray(strip, 'RGBA').save(f'{out}/{name}.png')
        rep = {}; clipped = []
        for i, f in enumerate(frames):
            a = f[..., 3]
            ea = [int(a[0].max()), int(a[-1].max()), int(a[:, 0].max()), int(a[:, -1].max())]
            ys, xs = np.where(a > 12)
            bb = [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())] if len(xs) else None
            cl = max(ea) > 40
            rep[f'{name}_{i}'] = {'edge_alpha': ea, 'bbox': bb, 'clipped': cl}
            if cl: clipped.append(i)
        meta['effects'][name] = {
            'file': f'{name}.png', 'frame_w': cell[0], 'frame_h': cell[1], 'frames': n, 'holds_ms': holds,
            'loop': loop, 'anchor': {'x': anc[0], 'y': anc[1], 'kind': kind}, 'follow': follow, 'layer': layer,
            'blend': 'normal (straight alpha; glow baked into alpha/colour)', 'notes': notes,
            'clip_report': rep}
        sheets[name] = frames
        print(name, n, 'frames', cell, 'clipped:', clipped or 'none')
        # gif preview on dark bg
        gf = []
        for f in frames:
            bg = np.zeros((f.shape[0], f.shape[1], 3), np.float32) + np.array((34, 36, 46))
            al = f[..., 3:4] / 255.0
            gf.append(Image.fromarray((f[..., :3] * al + bg * (1 - al)).astype(np.uint8)))
        gf[0].save(f'{out}/{name}.gif', save_all=True, append_images=gf[1:], duration=holds, loop=0)
    json.dump(meta, open(f'{out}/fx_meta.json', 'w'), indent=1)
    return meta, sheets


if __name__ == '__main__':
    build(sys.argv[1] if len(sys.argv) > 1 else '/tmp/kn/staging/fx')
