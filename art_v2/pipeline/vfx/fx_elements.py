"""Element VFX set: ice, lightning, poison, dark (charge / projectile / impact) + per-element ground sigils + generic hit spark.
Same format as fxgen (straight-alpha RGBA strips, same metadata schema). 100% procedural, no third-party art."""
import numpy as np, math, os, json, sys
from PIL import Image
import fxgen
from fxgen import Canvas, rng, ramp, RAMPS

RAMPS.update({
    'ice': [(1.0, (244, 253, 255)), (0.75, (178, 232, 255)), (0.5, (96, 178, 246)), (0.25, (52, 112, 214)), (0.0, (22, 42, 112))],
    'lightning': [(1.0, (255, 255, 238)), (0.75, (255, 246, 150)), (0.5, (196, 160, 255)), (0.25, (128, 90, 236)), (0.0, (52, 32, 130))],
    'poison': [(1.0, (238, 255, 196)), (0.75, (176, 242, 96)), (0.5, (96, 192, 52)), (0.25, (64, 122, 44)), (0.0, (32, 52, 32))],
    'dark': [(1.0, (234, 196, 255)), (0.75, (174, 96, 232)), (0.5, (112, 44, 172)), (0.25, (62, 18, 104)), (0.0, (22, 6, 42))],
})
# per element: glow colour, bright/white colour, ring colour, smoke colour
EL = {
    'ice': dict(glow=(110, 190, 255), white=(236, 250, 255), ring=(170, 225, 255), smoke=(70, 100, 140)),
    'lightning': dict(glow=(190, 150, 255), white=(255, 255, 230), ring=(255, 240, 140), smoke=(60, 50, 90)),
    'poison': dict(glow=(130, 220, 60), white=(236, 255, 190), ring=(160, 235, 90), smoke=(60, 90, 40)),
    'dark': dict(glow=(150, 70, 220), white=(236, 200, 255), ring=(190, 120, 250), smoke=(30, 12, 52)),
}


def zig(c, p0, p1, R, wpx, col, a, jag=7, seg=7, add=0.0):
    pts = [p0]
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]; L = math.hypot(dx, dy) + 1e-6; nx, ny = -dy / L, dx / L
    for k in range(1, seg):
        f = k / seg; o = (R.rand() - .5) * 2 * jag * (1 - abs(f - .5) * .6)
        pts.append((p0[0] + dx * f + nx * o, p0[1] + dy * f + ny * o))
    pts.append(p1)
    for q in range(len(pts) - 1): c.line(pts[q], pts[q + 1], wpx, col, a=a, add=add)


# ------------------------------------------------------------- generic charge / projectile / impact
def charge(i, n, el):
    E = EL[el]; W = H = 128; t = i / (n - 1); c = Canvas(W, H); R = rng(5)
    N = 34; a0 = R.rand(N) * 6.283; st = R.rand(N) * 0.55; sp = 0.8 + R.rand(N) * 0.9
    for k in range(N):
        u = (t - st[k]) / 0.45
        if u <= 0 or u >= 1: continue
        rad = 52 * (1 - u) ** 1.3; ang = a0[k] + u * 3.2 * sp[k]
        x, y = 64 + math.cos(ang) * rad, 64 + math.sin(ang) * rad * 0.9
        if el == 'ice':   # crystal flecks
            s = 2.4 + 2.2 * u; c.poly([(x, y - s * 1.6), (x + s, y), (x, y + s * 1.6), (x - s, y)], ramp(el, .6 + .4 * u), a=min(1, u * 3))
        elif el == 'poison':  # bubbles
            c.stamp(x, y, 3 + 2.6 * u, ramp(el, .55 + .35 * u), a=min(1, u * 3) * .9, p=.5)
            c.stamp(x - 1, y - 1, 1.2, E['white'], a=min(1, u * 3) * .9)
        else:
            c.stamp(x, y, 2.4 + 2 * u, ramp(el, .55 + .45 * u), a=min(1, u * 3) * .95, add=.2)
    if el == 'lightning':
        R2 = rng(40 + i)
        for k in range(int(3 + 5 * t)):
            a = R2.rand() * 6.283; rr = 14 + 36 * R2.rand() * t + 6
            zig(c, (64, 64), (64 + math.cos(a) * rr, 64 + math.sin(a) * rr * .9), R2, 1.4, E['white'], .9, jag=4, seg=5, add=.3)
    if el == 'dark':
        for k in range(3):   # swirl rings
            rr = 30 * (1 - .5 * t) + k * 7; ph = t * 6 + k * 2.1
            for j in range(10):
                a = ph + j * .55; x, y = 64 + math.cos(a) * rr, 64 + math.sin(a) * rr * .8
                c.stamp(x, y, 2.2, ramp(el, .5 + .1 * k), a=.7 * t, add=.2)
    orb = 4 + 15 * t ** 0.8
    c.stamp(64, 64, orb * 1.9, E['glow'], a=0, add=.22 + .12 * t)
    if el == 'dark':
        c.stamp(64, 64, orb * 1.2, ramp(el, .35), a=min(1, t * 3)); c.stamp(64, 64, orb * .85, ramp(el, .1), a=min(1, t * 3))
        c.field(lambda X, Y: np.exp(-((np.hypot(X - 64, Y - 64) - orb * 1.15) / 1.8) ** 2), ramp(el, .85), a=0, add=.8 * min(1, t * 3))
    else:
        c.stamp(64, 64, orb * 1.15, ramp(el, .5), a=min(1, t * 3)); c.stamp(64, 64, orb * .8, ramp(el, .78), a=min(1, t * 3))
        c.stamp(64, 64, orb * .45, ramp(el, 1), a=min(1, t * 3))
    return c.out()


def projectile(i, n, el):
    E = EL[el]; W, H, ax, ay = 128, 96, 84, 48
    t = i / n; c = Canvas(W, H); R = rng(3)
    Np = 60; ph = R.rand(Np); lat = R.randn(Np); sz = .7 + .6 * R.rand(Np)
    parts = sorted([((ph[k] + t) % 1.0, k) for k in range(Np)], reverse=True)
    for age, k in parts:
        x = ax - 6 - age * 62; y = ay + lat[k] * 6 * (.25 + age) - age * 5; r = (13 * (1 - age) ** .8 + 2.2) * sz[k]
        if el == 'poison' and k % 3 == 0:
            c.stamp(x, y + age * 8, r * .55, ramp(el, 1 - age * .8), a=(1 - age) ** .5, p=.5)  # drips
        elif el == 'ice' and k % 2 == 0:
            s = r * .5; c.poly([(x, y - s * 1.5), (x + s, y), (x, y + s * 1.5), (x - s, y)], ramp(el, 1 - age * .8), a=(1 - age) ** .6)
        else:
            c.stamp(x, y, r, ramp(el, 1 - age * .95), a=(1 - age) ** .6 * .95, p=.9)
    fl = 1 + .05 * math.sin(2 * math.pi * t * 2)
    c.stamp(ax, ay, 26 * fl, E['glow'], a=0, add=.28)
    if el == 'ice':
        c.poly([(ax + 22, ay), (ax, ay - 11), (ax - 20, ay), (ax, ay + 11)], ramp(el, .55)); c.poly([(ax + 18, ay), (ax, ay - 7), (ax - 14, ay), (ax, ay + 7)], ramp(el, .85))
        c.line((ax - 12, ay), (ax + 19, ay), 1.5, E['white'], a=.95)
    elif el == 'lightning':
        R2 = rng(70 + i)
        for k in range(3): zig(c, (ax - 38, ay + (R2.rand() - .5) * 8), (ax + 4, ay), R2, 1.8 - .3 * k, ramp(el, .5 + .2 * k), .95, jag=8, seg=6, add=.35)
        c.stamp(ax, ay, 13 * fl, ramp(el, .85)); c.stamp(ax, ay, 7 * fl, E['white'])
    elif el == 'poison':
        c.stamp(ax, ay, 17 * fl, ramp(el, .35), a=1, p=.6); c.stamp(ax, ay, 13 * fl, ramp(el, .6), a=1, p=.6)
        c.stamp(ax - 4, ay - 5, 4.5, E['white'], a=.95)
        for k in range(4): c.stamp(ax - 16 - 10 * k + 3 * math.sin(t * 6 + k), ay - 14 + 6 * math.sin(t * 6.283 + k * 1.6), 2.6, ramp(el, .65), a=.85, p=.5)
    else:  # dark
        c.stamp(ax, ay, 17 * fl, ramp(el, .3), a=1, p=.5); c.stamp(ax, ay, 12 * fl, ramp(el, .08), a=1, p=.5)
        c.field(lambda X, Y: np.exp(-((np.hypot(X - ax, Y - ay) - 14 * fl) / 1.6) ** 2), ramp(el, .9), a=0, add=.9)
        for k in range(3):
            a = t * 6.283 + k * 2.09; c.stamp(ax + math.cos(a) * 20, ay + math.sin(a) * 16, 3, ramp(el, .7), a=.8, add=.3)
    return c.out()


def impact(i, n, el):
    E = EL[el]; W = H = 192; cx = cy = 96; t = i / (n - 1); c = Canvas(W, H); R = rng(11)
    for k in range(14):
        a = R.rand() * 6.283; d = R.rand() * 28; x, y = cx + math.cos(a) * d, cy + math.sin(a) * d * .8 - 18 * t; r = 14 + 14 * t
        base = .38 if el != 'poison' else .5
        c.stamp(x, y, r, E['smoke'], a=base * math.sin(math.pi * min(1, t * 1.15)) * (1 - t) ** .5 * 1.4)
    if el == 'dark' and t < .35:   # implosion first
        u = t / .35
        for k in range(26):
            a = R.rand() * 6.283; d0 = 50 + R.rand() * 30; d = d0 * (1 - u) ** 1.4 + 4
            c.stamp(cx + math.cos(a) * d, cy + math.sin(a) * d * .85, 3, ramp(el, .5 + .4 * R.rand()), a=.9, add=.3)
    N = 80
    for k in range(N):
        a = R.rand() * 6.283; sp = 22 + R.rand() * 44; sz = .6 + R.rand() * .8; life = .55 + R.rand() * .45
        tt = t - (.2 if el == 'dark' else 0)
        u = tt / life
        if u <= 0 or u >= 1: continue
        d = sp * (1 - (1 - min(u, 1)) ** 2.2) * 1.15; x, y = cx + math.cos(a) * d, cy + math.sin(a) * d * .85 - 10 * u; r = (15 * (1 - u * .8)) * sz
        if el == 'ice' and k % 2:
            s = r * .45; rot = a; c.poly([(x + math.cos(rot) * s * 2.4, y + math.sin(rot) * s * 2.4), (x + math.cos(rot + 2.2) * s, y + math.sin(rot + 2.2) * s), (x + math.cos(rot - 2.2) * s, y + math.sin(rot - 2.2) * s)], ramp(el, 1 - u * .8), a=(1 - u) ** .5)
        elif el == 'poison' and k % 2:
            c.stamp(x, y + 14 * u * u, r * .8, ramp(el, 1 - u * .8), a=(1 - u) ** .5, p=.5)
        else:
            c.stamp(x, y, r, ramp(el, 1 - u * .95), a=(1 - u) ** .5, p=.9)
    if el == 'lightning' and t < .7:
        R2 = rng(90 + i); fa = (1 - t / .7)
        for k in range(9):
            a = k / 9 * 6.283 + R2.rand() * .5; rr = 40 + 40 * R2.rand()
            zig(c, (cx, cy), (cx + math.cos(a) * rr * min(1, t * 4 + .3), cy + math.sin(a) * rr * .85 * min(1, t * 4 + .3)), R2, 2.0, E['white'], fa, jag=9, seg=7, add=.5)
    if el == 'dark' and t > .3:
        for k in range(7):  # tendrils
            a = k / 7 * 6.283 + .4; u = (t - .3) / .7; ln = 56 * u ** .6
            pts = [(cx + math.cos(a + .35 * math.sin(j + u * 4)) * ln * j / 6, cy + math.sin(a + .35 * math.sin(j + u * 4)) * ln * .85 * j / 6) for j in range(7)]
            for q in range(6): c.line(pts[q], pts[q + 1], 3.2 * (1 - q / 7), ramp(el, .45), a=(1 - u) ** .8)
    for k in range(26):
        a = R.rand() * 6.283; sp = 38 + R.rand() * 32; d = sp * t ** .7; x = cx + math.cos(a) * d; y = cy + math.sin(a) * d * .85 + 24 * t * t
        if t < .85: c.stamp(x, y, 2.2, E['white'], a=.95 * (1 - t), add=.25)
    fl = max(0, 1 - t * 3.2)
    if fl > 0: c.stamp(cx, cy, 30 + 30 * t, E['white'], a=fl * .9, add=fl * .6)
    rr = 8 + 64 * (t ** .55); th = 5 * (1 - t) + 1
    c.field(lambda X, Y: np.exp(-(((np.hypot(X - cx, (Y - cy) / .85)) - rr) / th) ** 2) * (1 - t) ** 1.2, E['ring'], a=0, add=.9)
    return c.out()


# ------------------------------------------------------------- ground sigils (unit-cell, foot anchored, loop)
SGX, SGY = 90, 163


def sigil(i, n, el):
    E = EL[el]; t = i / n; c = Canvas(220, 180); R = rng(23)
    rx, ry = 66, 13; pulse = .85 + .15 * math.sin(2 * math.pi * t)
    def er(X, Y, k=1.0): return np.hypot((X - SGX) / (rx * k), (Y - SGY) / (ry * k))
    c.field(lambda X, Y: np.where(er(X, Y) < 1, .10 + .10 * er(X, Y) ** 3, 0) * pulse, E['glow'], a=1.0)
    c.field(lambda X, Y: np.exp(-((er(X, Y) - 1) / .07) ** 2) * pulse, E['glow'], a=0, add=.8)
    c.field(lambda X, Y: np.exp(-((er(X, Y) - 1) / .022) ** 2), E['white'], a=.95)
    c.field(lambda X, Y: np.exp(-((er(X, Y, .72) - 1) / .03) ** 2), E['ring'], a=.85)
    # rotating star / rune polygon inside the ring
    pts_n = {'ice': 6, 'lightning': 5, 'poison': 7, 'dark': 5, 'fire': 8, 'heal': 6, 'shield': 4}[el]; rot = t * 2 * math.pi / pts_n
    P = [(SGX + math.cos(rot + k * 2 * math.pi / pts_n) * rx * .72, SGY + math.sin(rot + k * 2 * math.pi / pts_n) * ry * .72) for k in range(pts_n)]
    step = 2 if pts_n % 2 else 1
    for k in range(pts_n): c.line(P[k], P[(k + step) % pts_n], 1.1, E['ring'], a=.9, add=.15)
    for k in range(8):  # tick marks on outer ring rotate opposite
        a = -rot * 1.5 + k * math.pi / 4; c.line((SGX + math.cos(a) * rx * .92, SGY + math.sin(a) * ry * .92), (SGX + math.cos(a) * rx * 1.1, SGY + math.sin(a) * ry * 1.1), 1.0, E['white'], a=.8)
    # rising motes
    for k in range(10):
        o = R.rand(); x0 = SGX + (R.rand() - .5) * rx * 1.5; u = (o + t) % 1.0; y = SGY - u * 52; a = math.sin(math.pi * u)
        if el == 'ice': s = 2.2; c.poly([(x0, y - s * 1.6), (x0 + s, y), (x0, y + s * 1.6), (x0 - s, y)], E['white'], a=a * .9)
        elif el == 'poison': c.stamp(x0, y, 2.8, ramp(el, .6), a=a * .8, p=.5)
        elif el == 'lightning': c.line((x0, y - 3), (x0 + 2, y + 3), 1.1, E['white'], a=a, add=.3)
        else: c.stamp(x0, y, 2.6, ramp(el if el in RAMPS else 'fire', .75), a=a * .8, add=.2)
    return c.out()


def hit_spark(i, n, el=None):
    t = i / (n - 1); c = Canvas(96, 96); R = rng(31); cx = cy = 48
    core = max(0, 1 - t * 2.2)
    for k in range(10):
        a = k / 10 * 6.283 + R.rand() * .3; ln = (14 + 26 * R.rand()) * (t ** .5); st = 6 * t
        if t < .85:
            c.line((cx + math.cos(a) * st, cy + math.sin(a) * st), (cx + math.cos(a) * (st + ln), cy + math.sin(a) * (st + ln)), 2.2 * (1 - t) + .8, (255, 236, 150), a=(1 - t) ** .7, add=.3)
    if core > 0:
        c.stamp(cx, cy, 22 + 8 * t, (255, 250, 220), a=core, add=core * .7)
        for ang in (0, math.pi / 2):  # cross flare
            c.line((cx - 30 * core, cy), (cx + 30 * core, cy), 2.2, (255, 255, 240), a=core, add=.4) if ang == 0 else c.line((cx, cy - 30 * core), (cx, cy + 30 * core), 2.2, (255, 255, 240), a=core, add=.4)
    c.field(lambda X, Y: np.exp(-(((np.hypot(X - cx, Y - cy)) - (6 + 28 * t ** .6)) / (3 * (1 - t) + 1)) ** 2) * (1 - t), (255, 224, 140), a=0, add=.8)
    return c.out()


def _reg():
    FX = fxgen.EFFECTS
    for el in EL:
        FX[f'{el}_charge'] = ((lambda i, n, e=el: charge(i, n, e)), 8, [70] * 7 + [140], False, (128, 128), (64, 64), 'center', 'caster_hand (staff tip / weapon hand)', 'front', f'{el} energy gathers into an orb; hold last frame until launch.')
        FX[f'{el}_projectile'] = ((lambda i, n, e=el: projectile(i, n, e)), 6, [60] * 6, True, (128, 96), (84, 48), 'center', 'projectile (translate in code; faces right, mirror for left)', 'front', 'Anchor = projectile core; trail extends left.')
        FX[f'{el}_impact'] = ((lambda i, n, e=el: impact(i, n, e)), 10, [45, 45, 50, 55, 60, 65, 70, 80, 90, 100], False, (192, 192), (96, 96), 'center', 'target_center', 'front', f'One-shot {el} burst at target chest height; scale up 1.5-2x in code for ultimates.')
        FX[f'{el}_sigil'] = ((lambda i, n, e=el: sigil(i, n, e)), 8, [90] * 8, True, (220, 180), (90, 170), 'foot', 'caster_foot or target_foot (1:1 with unit cells)', 'back', f'Looping {el} ground sigil; draw BEHIND the unit.')
    EL.update({'fire': dict(glow=(255, 130, 40), white=(255, 244, 200), ring=(255, 190, 70), smoke=(90, 50, 30)),
               'heal': dict(glow=(110, 255, 160), white=(236, 255, 240), ring=(170, 255, 200), smoke=(50, 100, 70)),
               'shield': dict(glow=(110, 170, 255), white=(236, 246, 255), ring=(170, 205, 255), smoke=(50, 70, 120))})
    for el in ('fire', 'heal', 'shield'):
        FX[f'{el}_sigil'] = ((lambda i, n, e=el: sigil(i, n, e)), 8, [90] * 8, True, (220, 180), (90, 170), 'foot', 'caster_foot or target_foot (1:1 with unit cells)', 'back', f'Looping {el} ground sigil; draw BEHIND the unit.')
    FX['hit_spark'] = (hit_spark, 6, [40, 40, 45, 50, 55, 60], False, (96, 96), (48, 48), 'center', 'target_center (chain several with small random offsets for multi-hit)', 'front', 'Generic white-gold hit flash; tint via blend in code if desired.')


if __name__ == '__main__':
    _reg(); out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/kn/staging/fx'
    fxgen.build(out)
