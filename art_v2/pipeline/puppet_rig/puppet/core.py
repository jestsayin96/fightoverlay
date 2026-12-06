"""Generic 2D puppet rig: cut ONE painted source into pieces, pose them, render fixed-anchor cells.
Archetype modules (archetypes/*.py) only supply a config dict + animation tables."""
import os, math, numpy as np, cv2
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

def xf(rot=0.0, dx=0.0, dy=0.0, piv=(0, 0), sx=1.0, sy=1.0):
    th = math.radians(rot); c, s = math.cos(th), math.sin(th); px, py = piv
    M = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], float) @ np.diag([sx, sy, 1.0])
    M[0, 2] = px - (M[0, 0]*px + M[0, 1]*py) + dx; M[1, 2] = py - (M[1, 0]*px + M[1, 1]*py) + dy
    return M

class Rig:
    def __init__(self, cfg, img_rgb, mask01):
        self.cfg = cfg; self.img = img_rgb
        self.alpha = np.clip((mask01 - 0.15) / 0.7, 0, 1).astype(np.float32)
        self.H, self.W = self.alpha.shape
        self._segment(); self._caps(); self._behind_head(); self._fill()

    def _poly_mask(self, poly):
        im = Image.new('L', (self.W, self.H), 0); d = ImageDraw.Draw(im)
        for pl in (poly['multi'] if isinstance(poly, dict) else [poly]): d.polygon([tuple(p) for p in pl], fill=255)
        return np.array(im) > 0

    def _segment(self):
        c = self.cfg; fg = self.alpha > 0.05; taken = np.zeros_like(fg); self.masks = {}
        for k in c['assign_order']:
            m = self._poly_mask(c['poly'][k]) & fg & ~taken
            tb = c.get('thin_below', {}).get(k)
            if tb:   # keep only thin structures (shaft/blade) below ycut; thick robe/body areas fall to the remainder
                ycut, rad = tb; low = m.copy(); low[:ycut] = False
                op = cv2.morphologyEx(low.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (rad, rad)))
                op = cv2.dilate(op, np.ones((9, 9), np.uint8)) > 0
                m = m & ~(low & op)
            self.masks[k] = m; taken |= m
        self.masks[c['remainder']] = fg & ~taken
        for k, m in list(self.masks.items()):            # drop tiny islands into the remainder piece
            lab, n = ndi.label(m)
            if n > 1:
                sz = ndi.sum(m, lab, range(1, n+1)); big = np.argmax(sz) + 1
                for i in range(1, n+1):
                    if i != big and sz[i-1] < 400:
                        m[lab == i] = False; self.masks[c['remainder']][lab == i] = True
        self.a = {k: (self.alpha * self.masks[k]).astype(np.float32) for k in c['zorder']}
        self.rgb = {k: self.img.copy() for k in c['zorder']}

    def _behind_head(self):
        """Weapon/arm pixels that the painter drew across the face (an arrow over the mouth, a haft over the cheek): the head piece
        takes that area with the face inpainted back in, and the offending piece is drawn BEHIND the head (cfg['behind_head'])."""
        bh = self.cfg.get('behind_head')
        if not bh: return
        hp = self._poly_mask(self.cfg['poly']['head']); k5 = np.ones((5, 5), np.uint8)
        for k in bh:
            reg = self.masks[k] & hp & (self.alpha > 0.05)
            if not reg.any(): continue
            inp = cv2.inpaint(self.img, (cv2.dilate(reg.astype(np.uint8), k5, iterations=2) * 255).astype(np.uint8), 6, cv2.INPAINT_TELEA)
            self.rgb['head'] = np.where(reg[..., None], inp, self.rgb['head'])
            self.a['head'] = np.maximum(self.a['head'], (self.alpha * reg).astype(np.float32))
            self.masks['head'] = self.masks['head'] | reg

    def _caps(self):
        """Circular joint caps: copy a disc of source art at each joint into the child piece so rotated limbs overlap the parent (no gaps)."""
        yy, xx = np.mgrid[0:self.H, 0:self.W]
        for piece, (cx, cy), r in self.cfg.get('caps', []):
            disc = ((xx-cx)**2 + (yy-cy)**2 <= r*r) & (self.alpha > 0.05)
            self.a[piece] = np.maximum(self.a[piece], (self.alpha * disc).astype(np.float32))
            self.masks[piece] = self.masks[piece] | disc

    def _fill(self):
        """Extend each piece under the pieces drawn above it (hidden-area fill), softened so no streaks show."""
        z = self.cfg['zorder']; k8 = np.ones((3, 3), np.uint8); hull = None
        hx = self.cfg.get('hull_exclude')
        if hx:   # hidden-area fill only where the BODY (without the weapon) would be: no ghost trails where a weapon crossed empty background
            body = self.alpha > 0.05
            for p_ in hx: body = body & ~self.masks[p_]
            hull = cv2.morphologyEx(body.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (self.cfg.get('hull_k', 61),) * 2)) > 0
        for i, k in enumerate(z):
            above = np.zeros((self.H, self.W), bool)
            for y in z[i+1:]: above |= self.masks[y]
            own = (self.a[k] > 0.05)
            near = cv2.dilate(own.astype(np.uint8), k8, iterations=self.cfg['fill_px'].get(k, 14)) > 0
            hole = above & near & ~own
            if hull is not None: hole &= hull
            if not hole.any(): continue
            inp = cv2.inpaint(self.img, ((~own) * 255).astype(np.uint8), 7, cv2.INPAINT_TELEA)
            inp = cv2.GaussianBlur(inp, (0, 0), self.cfg.get('fill_blur', 5))
            self.rgb[k] = np.where(hole[..., None], (inp * self.cfg.get('fill_mul', 0.85)).astype(np.uint8), self.rgb[k])
            self.a[k] = np.where(hole, 1.0, self.a[k]).astype(np.float32)
            lab, n = ndi.label(self.a[k] > 0.05)
            if n > 1:
                sz = ndi.sum(np.ones_like(lab), lab, range(1, n+1)); keep = np.isin(lab, [i+1 for i, v in enumerate(sz) if v >= 0.2*sz.max()])
                self.a[k] = np.where(keep, self.a[k], 0).astype(np.float32)

    def exploded(self, path, tile=360):
        z = self.cfg['zorder']; cols = 4; rows = math.ceil(len(z)/cols)
        S = Image.new('RGB', (cols*tile, rows*tile), (60, 64, 76))
        for i, k in enumerate(z):
            im = Image.fromarray(np.dstack([self.rgb[k], (self.a[k]*255).astype(np.uint8)]), 'RGBA').resize((tile, tile), Image.LANCZOS)
            bg = Image.new('RGBA', (tile, tile), (60, 64, 76, 255)); bg.alpha_composite(im); ImageDraw.Draw(bg).text((6, 6), k, fill=(255, 255, 0, 255))
            S.paste(bg.convert('RGB'), ((i % cols)*tile, (i//cols)*tile))
        S.save(path)

    # ---------- posing ----------
    def pose(self, spec):
        """spec: {piece: (rot_deg, dx, dy)} in the piece's own pivot; children inherit parent's transform."""
        c = self.cfg; cache = {}
        rr, rdx, rdy = spec.get('_root', (0, 0, 0)); R0 = xf(rr, rdx, rdy, c.get('root_pivot', (0, 0)))
        def T(k):
            if k in cache: return cache[k]
            r, dx, dy, *sc = spec.get(k, (0, 0, 0)); m = xf(r, dx, dy, c['pivot'][k], *sc)
            p = c['parent'].get(k)
            cache[k] = (T(p) @ m) if p else ((np.eye(3) if k in c.get('root_exclude', ()) else R0) @ m); return cache[k]
        CW, CH, OX, OY = c['canvas']; acc = np.zeros((CH, CW, 4), np.float32)
        base = np.array([[1, 0, OX], [0, 1, OY], [0, 0, 1]], float)
        for k in c['zorder']:
            a = self.a[k]; pm = np.dstack([self.rgb[k].astype(np.float32)*a[..., None], a])
            w = cv2.warpAffine(pm, (base @ T(k))[:2], (CW, CH), flags=cv2.INTER_CUBIC, borderValue=0); al = w[..., 3:4]
            acc[..., :3] = w[..., :3] + acc[..., :3]*(1-al); acc[..., 3:4] = al + acc[..., 3:4]*(1-al)
        a = np.clip(acc[..., 3:4], 1e-6, 1)
        return Image.fromarray(np.dstack([np.clip(acc[..., :3]/a, 0, 255), acc[..., 3]*255]).astype(np.uint8), 'RGBA')

    def face_cover(self, spec, face_mask):
        """Fraction of the face (moved with the head) covered by pieces drawn above the head in this pose."""
        c = self.cfg; z = c['zorder']; cache = {}
        rr, rdx, rdy = spec.get('_root', (0, 0, 0)); R0 = xf(rr, rdx, rdy, c.get('root_pivot', (0, 0)))
        def T(k):
            if k in cache: return cache[k]
            r, dx, dy, *sc = spec.get(k, (0, 0, 0)); m = xf(r, dx, dy, c['pivot'][k], *sc)
            p = c['parent'].get(k)
            cache[k] = (T(p) @ m) if p else ((np.eye(3) if k in c.get('root_exclude', ()) else R0) @ m); return cache[k]
        CW, CH, OX, OY = c['canvas']; base = np.array([[1, 0, OX], [0, 1, OY], [0, 0, 1]], float)
        W_ = lambda a, k: cv2.warpAffine(a.astype(np.float32), (base @ T(k))[:2], (CW, CH), flags=cv2.INTER_LINEAR, borderValue=0)
        f = W_(face_mask, 'head') > .5
        tot = max(int(f.sum()), 1); cov = np.zeros_like(f)
        for k in z[z.index('head') + 1:]: cov |= (W_(self.a[k], k) > .5)
        return int((f & cov).sum()) / tot


    def seam_gap(self, spec):
        """How far the head's cut line slides off the body: for points on the head piece's edge that touch the body in the rest
        pose, the 90th-percentile distance (raw px) between where the head carries them and where the torso carries them."""
        c = self.cfg
        if not hasattr(self, '_joint'):
            Hm = (self.a['head'] > .5).astype(np.uint8); B = np.zeros_like(Hm)
            for k in self.a:
                if k in ('torso', 'cape', 'wing'): B |= (self.a[k] > .5).astype(np.uint8)
            edge = Hm & (1 - cv2.erode(Hm, np.ones((3, 3), np.uint8)))
            near = cv2.dilate(B, np.ones((13, 13), np.uint8))
            ys, xs = np.nonzero(edge & near)
            self._joint = np.stack([xs, ys, np.ones_like(xs)]).astype(float) if len(xs) else None
        if self._joint is None or 'torso' not in c['pivot']: return 0
        cache = {}
        rr, rdx, rdy = spec.get('_root', (0, 0, 0)); R0 = xf(rr, rdx, rdy, c.get('root_pivot', (0, 0)))
        def T(k):
            if k in cache: return cache[k]
            r, dx, dy, *sc = spec.get(k, (0, 0, 0)); m = xf(r, dx, dy, c['pivot'][k], *sc)
            p = c['parent'].get(k)
            cache[k] = (T(p) @ m) if p else ((np.eye(3) if k in c.get('root_exclude', ()) else R0) @ m); return cache[k]
        d = (T('head') @ self._joint)[:2] - (T('torso') @ self._joint)[:2]
        return int(round(float(np.percentile(np.hypot(d[0], d[1]), 90))))

    def world_point(self, spec, piece, pt):
        c = self.cfg; r = {}
        rr0, rdx0, rdy0 = spec.get('_root', (0, 0, 0)); R0 = xf(rr0, rdx0, rdy0, c.get('root_pivot', (0, 0)))
        def T(k):
            if k in r: return r[k]
            rr, dx, dy, *sc = spec.get(k, (0, 0, 0)); m = xf(rr, dx, dy, c['pivot'][k], *sc); p = c['parent'].get(k)
            r[k] = (T(p) @ m) if p else ((np.eye(3) if k in c.get('root_exclude', ()) else R0) @ m); return r[k]
        v = T(piece) @ np.array([pt[0], pt[1], 1.0]); return v[0], v[1]

    def to_cell(self, frame, blur=2.4):
        c = self.cfg; S = c['scale']; CWd, CHt = c['cell']; ax, ay = c['anchor']; CW, CH, OX, OY = c['canvas']
        sx, sy = c['ground_src']
        left = (sx+OX) - ax/S; top = (sy+OY) - ay/S
        arr = np.array(frame).astype(np.float32); pm = np.dstack([arr[..., :3]*arr[..., 3:4]/255, arr[..., 3:4]])
        pm = cv2.GaussianBlur(pm, (0, 0), blur)
        out = cv2.warpAffine(pm, np.array([[S, 0, -left*S], [0, S, -top*S]]), (CWd, CHt), flags=cv2.INTER_AREA, borderValue=0)
        a = np.clip(out[..., 3:4], 1e-6, 255)
        return Image.fromarray(np.dstack([np.clip(out[..., :3]/a*255, 0, 255), out[..., 3]]).astype(np.uint8), 'RGBA')
