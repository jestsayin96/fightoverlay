"""Melee slash smear (body-attached). Magic/elemental VFX are NOT here: they live in separate overlay strips."""
import math, numpy as np
from PIL import Image, ImageDraw, ImageFilter

def blade_fan(rig, spec, piece, hand_pt, tip_pt, rot_from, rot_to, alpha=1.0, burst=False, theme=((255,40,20),(255,120,50),(255,220,150),(255,252,230))):
    """A fan that hugs the blade: outer edge at blade-tip radius, inner edge sweeping toward the hilt; head of the fan sits on the blade."""
    c = rig.cfg; CW, CH, OX, OY = c['canvas']
    cx, cy = rig.world_point(spec, piece, hand_pt)               # pivot = shoulder (arm origin) in world
    tx0, ty0 = tip_pt; R = math.hypot(tx0-hand_pt[0], ty0-hand_pt[1]); phi0 = math.degrees(math.atan2(ty0-hand_pt[1], tx0-hand_pt[0]))
    n = 44; glow = Image.new('RGBA', (CW, CH), (0, 0, 0, 0)); core = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    def poly(img, ro_f, ri_f, col):
        po, pi_ = [], []
        for j in range(n+1):
            t = j/n; ang = math.radians(phi0 + rot_from + (rot_to-rot_from)*t); wd = 0.05 + 0.95*t**0.9
            ro = R*(1.0 + 0.03*ro_f); ri = R*(1.0 - 0.40*wd*ri_f)
            po.append((cx+OX+ro*math.cos(ang), cy+OY+ro*math.sin(ang))); pi_.append((cx+OX+ri*math.cos(ang), cy+OY+ri*math.sin(ang)))
        ImageDraw.Draw(img).polygon(po+pi_[::-1], fill=col)
    poly(glow, 1.6, 1.15, theme[0]+(190,)); glow = glow.filter(ImageFilter.GaussianBlur(20))
    poly(core, 1.0, 1.0, theme[1]+(235,)); poly(core, 0.95, 0.55, theme[2]+(235,)); poly(core, 0.98, 0.18, theme[3]+(255,))
    out = Image.new('RGBA', (CW, CH), (0, 0, 0, 0)); out.alpha_composite(glow); out.alpha_composite(core)
    if burst:
        ang = math.radians(phi0 + rot_to); tx, ty = cx+OX+R*math.cos(ang), cy+OY+R*math.sin(ang)
        b = Image.new('RGBA', (CW, CH), (0, 0, 0, 0)); d = ImageDraw.Draw(b)
        for k in range(14):
            a = k/14*2*math.pi+0.2; L1 = 45+(k % 3)*26; L2 = 115+(k % 4)*38
            d.polygon([(tx+L1*math.cos(a-.09), ty+L1*math.sin(a-.09)), (tx+L2*math.cos(a), ty+L2*math.sin(a)), (tx+L1*math.cos(a+.09), ty+L1*math.sin(a+.09))], fill=theme[2]+(255,))
        d.ellipse([tx-50, ty-50, tx+50, ty+50], fill=theme[3]+(255,))
        out.alpha_composite(b.filter(ImageFilter.GaussianBlur(12))); out.alpha_composite(b)
    arr = np.array(out).astype(np.float32); arr[..., 3] *= alpha
    return Image.fromarray(arr.astype(np.uint8), 'RGBA')
