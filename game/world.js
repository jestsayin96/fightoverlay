/* world.js - layout for vertical (1080x1920) and landscape (1920x1080), the painted battlefield and the castles.
   The backdrop is painted once into an offscreen canvas; only clouds, banners, fires and the castles are live. */
(function () {
  "use strict";
  const G = window.G;
  const LAYOUTS = {
    vertical:  { W: 1080, H: 1920, horizon: 650, laneTop: 900, laneBot: 1590, lanes: 11, castleW: 200, unit: .92, legendY: 1700 },
    landscape: { W: 1920, H: 1080, horizon: 430, laneTop: 640, laneBot: 950,  lanes: 9, castleW: 250, unit: .85, legendY: 1010 },
  };
  const L = G.L = Object.assign({}, LAYOUTS[G.S.aspect] || LAYOUTS.vertical);
  L.aspect = LAYOUTS[G.S.aspect] ? G.S.aspect : "vertical";
  L.laneY = i => L.laneTop + (L.laneBot - L.laneTop) * (i / (L.lanes - 1));
  L.depth = y => G.lerp(.74, 1.14, G.clamp((y - L.laneTop) / (L.laneBot - L.laneTop), 0, 1));
  L.edge = [L.castleW - 14, L.W - L.castleW + 14];          // where each army starts / where the walls are
  L.mid = L.W / 2;
  L.battleW = L.edge[1] - L.edge[0];
  L.speedK = L.battleW / 1460;                               // keeps crossing time similar in both shapes
  G.castle = [{ hp: 6000, max: 6000, x: L.edge[0] }, { hp: 6000, max: 6000, x: L.edge[1] }];

  /* ---------- painted backdrop ---------- */
  let bg = null, clouds = [];
  function paintBackdrop() {
    const W = L.W, H = L.H, hz = L.horizon, rnd = G.seeded(7);
    bg = document.createElement("canvas"); bg.width = W; bg.height = H; const c = bg.getContext("2d");
    /* sky: deep dusk blue to a warm band at the horizon */
    let g = c.createLinearGradient(0, 0, 0, hz + 40);
    g.addColorStop(0, "#14204f"); g.addColorStop(.38, "#3a3f8f"); g.addColorStop(.7, "#b4558f"); g.addColorStop(.9, "#f39a6a"); g.addColorStop(1, "#ffd08a");
    c.fillStyle = g; c.fillRect(0, 0, W, hz + 40);
    for (let i = 0; i < 90; i++) { c.globalAlpha = rnd() * .7 + .15; c.fillStyle = "#fff"; const s = rnd() < .1 ? 2.4 : 1.3; c.fillRect(rnd() * W, rnd() * hz * .55, s, s); }
    c.globalAlpha = 1;
    /* low sun with a glow */
    const sx = W * .5, sy = hz - 26; g = c.createRadialGradient(sx, sy, 10, sx, sy, W * .5);
    g.addColorStop(0, "rgba(255,236,170,.95)"); g.addColorStop(.12, "rgba(255,190,110,.55)"); g.addColorStop(1, "rgba(255,150,90,0)");
    c.fillStyle = g; c.fillRect(0, 0, W, hz + 40);
    c.fillStyle = "#fff3c4"; c.beginPath(); c.arc(sx, sy, Math.min(W, H) * .028, 0, 7); c.fill();
    /* three mountain ridges, far to near, each a touch darker and more saturated */
    const ridge = (base, amp, col1, col2, rough, snow) => {
      const pts = []; let y = 0; for (let x = -40; x <= W + 40; x += W / 30) { y += (rnd() - .5) * rough; y = G.clamp(y, -amp, amp); pts.push([x, base - amp * .6 - y - Math.sin(x / W * 5 + base) * amp * .25]); }
      const gr = c.createLinearGradient(0, base - amp * 1.6, 0, base + 30); gr.addColorStop(0, col1); gr.addColorStop(1, col2);
      c.fillStyle = gr; c.beginPath(); c.moveTo(-40, base + 40); for (const p of pts) c.lineTo(p[0], p[1]); c.lineTo(W + 40, base + 40); c.closePath(); c.fill();
      if (snow) { c.fillStyle = "rgba(255,240,230,.55)"; for (const p of pts) if (p[1] < base - amp * 1.05) { c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[0] - 26, p[1] + 34); c.lineTo(p[0] + 26, p[1] + 34); c.closePath(); c.fill(); } }
    };
    const k = H / 1080;
    ridge(hz - 12, 150 * k, "#5a5aa8", "#a2679a", 70 * k, true);
    ridge(hz + 6, 110 * k, "#3d3f84", "#7c4e86", 55 * k, false);
    ridge(hz + 22, 70 * k, "#2a2c62", "#4a3b6e", 36 * k, false);
    /* ground: grass fading from sunlit to deep green, banded so the lanes read as depth */
    g = c.createLinearGradient(0, hz, 0, H); g.addColorStop(0, "#6e9b4a"); g.addColorStop(.35, "#4d8038"); g.addColorStop(1, "#244b24");
    c.fillStyle = g; c.fillRect(0, hz + 14, W, H - hz);
    /* far treeline sits on the horizon edge of the grass */
    for (let x = -10; x < W + 10; x += 12 + rnd() * 14) { const h = (22 + rnd() * 40) * k, y = hz + 18 + rnd() * 8 * k;
      c.fillStyle = rnd() < .5 ? "#1f4a2d" : "#2a5a30"; c.beginPath(); c.moveTo(x, y - h); c.lineTo(x - h * .34, y); c.lineTo(x + h * .34, y); c.closePath(); c.fill(); }
    /* lane bands: alternating light/dark strips with a worn road through the middle of the field */
    const lt = L.laneTop - 34 * k, lb = L.laneBot + 40 * k, n = L.lanes;
    for (let i = 0; i < n; i++) { const y0 = L.laneY(i) - (L.laneBot - L.laneTop) / (n - 1) / 2, y1 = y0 + (L.laneBot - L.laneTop) / (n - 1);
      c.fillStyle = i % 2 ? "rgba(0,0,0,.07)" : "rgba(255,255,255,.04)"; c.fillRect(0, y0, W, y1 - y0); }
    g = c.createLinearGradient(0, lt, 0, lb); g.addColorStop(0, "rgba(148,112,64,0)"); g.addColorStop(.5, "rgba(148,112,64,.42)"); g.addColorStop(1, "rgba(148,112,64,0)");
    c.fillStyle = g; c.fillRect(L.edge[0] - 40, lt, L.battleW + 80, lb - lt);
    /* grass tufts, flowers, stones: cheap texture */
    for (let i = 0; i < 420 * (W * H) / 2073600; i++) { const x = rnd() * W, y = hz + 30 + rnd() * (H - hz - 30), s = (2 + rnd() * 5) * (.5 + (y - hz) / (H - hz));
      const r = rnd(); c.fillStyle = r < .55 ? "rgba(20,60,20,.5)" : r < .8 ? "rgba(255,230,120,.7)" : r < .92 ? "rgba(255,255,255,.65)" : "rgba(80,80,90,.55)";
      if (r < .55) { c.fillRect(x, y - s * 2, 1.4, s * 2); c.fillRect(x + 3, y - s * 1.6, 1.4, s * 1.6); } else { c.beginPath(); c.arc(x, y, s * .45, 0, 7); c.fill(); } }
    /* a few big foreground trees and bushes frame the bottom edge */
    const tree = (x, y, s) => { c.fillStyle = "rgba(0,0,0,.28)"; c.beginPath(); c.ellipse(x, y, 46 * s, 12 * s, 0, 0, 7); c.fill();
      c.fillStyle = "#4a2f1d"; c.fillRect(x - 8 * s, y - 64 * s, 16 * s, 66 * s);
      for (let j = 0; j < 3; j++) { c.fillStyle = ["#1d5230", "#26683a", "#2f7a42"][j]; c.beginPath(); c.moveTo(x, y - (170 - j * 36) * s); c.lineTo(x - (66 - j * 8) * s, y - (50 + j * 10) * s); c.lineTo(x + (66 - j * 8) * s, y - (50 + j * 10) * s); c.closePath(); c.fill(); } };
    for (const [fx, fy, s] of [[.31, 1, 1.1], [.69, 1, 1.15], [.5, 1, .9]]) tree(W * fx, H * (L.aspect === "vertical" ? .965 : .965) + (fy - 1) * 0, s * (L.aspect === "vertical" ? 1.1 : 1));
    /* vignette */
    g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .72); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(5,6,20,.55)");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const rc = G.seeded(11); clouds = []; for (let i = 0; i < 6; i++) clouds.push({ x: rc() * W, y: 60 + rc() * hz * .5, s: .7 + rc() * 1.1, v: 6 + rc() * 10 });
  }
  paintBackdrop();

  G.drawWorld = function (c, dt) {
    c.drawImage(bg, 0, 0);
    c.save(); c.fillStyle = "rgba(255,226,214,.22)";
    for (const cl of clouds) { cl.x += cl.v * dt; if (cl.x > L.W + 200) cl.x = -200;
      for (let j = 0; j < 5; j++) { c.beginPath(); c.ellipse(cl.x + j * 38 * cl.s, cl.y + (j % 2) * 8, (62 - Math.abs(j - 2) * 10) * cl.s, 22 * cl.s, 0, 0, 7); c.fill(); } }
    c.restore();
  };

  /* ---------- castles: drawn live so damage shows (cracks, fire, rubble) ---------- */
  G.drawCastle = function (c, team) {
    const cs = G.castle[team], f = G.clamp(cs.hp / cs.max, 0, 1), left = team === 0;
    const w = L.castleW, gy = L.laneBot + 44, top = L.laneTop - (L.aspect === "vertical" ? 250 : 230), base = left ? 0 : L.W;
    const col = left ? ["#c23b3b", "#8e2424", "#e86a5a"] : ["#3b6ad0", "#274a96", "#6a9af0"];
    c.save(); c.translate(base, 0); if (!left) c.scale(-1, 1);
    c.fillStyle = "rgba(0,0,0,.3)"; c.beginPath(); c.ellipse(w * .5, gy + 6, w * .75, 18, 0, 0, 7); c.fill();
    if (f <= 0) {                                  // rubble
      c.fillStyle = "#5b5560"; for (let i = 0; i < 14; i++) { const r = G.seeded(i + team * 20); c.fillRect(8 + r() * (w - 30), gy - 16 - r() * 40, 18 + r() * 30, 16 + r() * 26); }
      c.restore(); return; }
    const ht = gy - top;
    /* curtain wall */
    let g = c.createLinearGradient(0, top, w, top); g.addColorStop(0, "#8d8794"); g.addColorStop(1, "#6b6672");
    c.fillStyle = g; c.fillRect(0, top + ht * .38, w - 24, ht * .62);
    c.strokeStyle = "rgba(0,0,0,.18)"; c.lineWidth = 1.2; c.beginPath();
    for (let y = top + ht * .38; y < gy; y += 22) { c.moveTo(0, y); c.lineTo(w - 24, y); for (let x = (((y - top) / 22) | 0) % 2 ? 0 : 20; x < w - 24; x += 40) { c.moveTo(x, y); c.lineTo(x, y + 22); } } c.stroke();
    /* crenellations */
    c.fillStyle = "#9b95a2"; for (let x = 0; x < w - 24; x += 26) c.fillRect(x, top + ht * .38 - 16, 16, 16);
    /* the keep: tall tower with a team-coloured roof */
    const tx = w - 92, tw = 92, tt = top - 22; g = c.createLinearGradient(tx, 0, tx + tw, 0); g.addColorStop(0, "#a29cab"); g.addColorStop(1, "#6e6978");
    c.fillStyle = g; c.fillRect(tx, tt + 70, tw, gy - tt - 70);
    c.fillStyle = "#b0aab8"; for (let x = tx - 4; x < tx + tw; x += 22) c.fillRect(x, tt + 54, 14, 18);
    c.fillStyle = col[0]; c.beginPath(); c.moveTo(tx - 10, tt + 56); c.lineTo(tx + tw / 2, tt - 70); c.lineTo(tx + tw + 10, tt + 56); c.closePath(); c.fill();
    c.fillStyle = col[1]; c.beginPath(); c.moveTo(tx + tw / 2, tt - 70); c.lineTo(tx + tw + 10, tt + 56); c.lineTo(tx + tw / 2 + 6, tt + 56); c.closePath(); c.fill();
    /* windows and gate */
    c.fillStyle = "#1a1830"; c.fillRect(tx + 30, tt + 110, 26, 44); c.fillRect(tx + 30, tt + 200, 26, 44);
    c.fillStyle = "rgba(255,190,90,.8)"; c.fillRect(tx + 34, tt + 118, 18, 32);
    c.fillStyle = "#2b1d14"; c.beginPath(); c.moveTo(w - 150, gy); c.lineTo(w - 150, gy - 70); c.arc(w - 118, gy - 70, 32, Math.PI, 0); c.lineTo(w - 86, gy); c.closePath(); c.fill();
    /* flag, waving */
    const wv = Math.sin(G.t * 4 + team) * 6; c.strokeStyle = "#5b4630"; c.lineWidth = 3; c.beginPath(); c.moveTo(tx + tw / 2, tt - 70); c.lineTo(tx + tw / 2, tt - 150); c.stroke();
    c.fillStyle = col[2]; c.beginPath(); c.moveTo(tx + tw / 2, tt - 148); c.quadraticCurveTo(tx + tw / 2 + 36, tt - 140 + wv, tx + tw / 2 + 62, tt - 128 + wv * 1.3); c.quadraticCurveTo(tx + tw / 2 + 34, tt - 120 + wv, tx + tw / 2, tt - 112); c.closePath(); c.fill();
    /* damage */
    if (f < .66) { c.strokeStyle = "rgba(20,16,26,.75)"; c.lineWidth = 3; c.beginPath(); c.moveTo(20, top + ht * .5); c.lineTo(50, top + ht * .62); c.lineTo(38, top + ht * .78); c.moveTo(tx + 14, tt + 150); c.lineTo(tx + 46, tt + 210); c.lineTo(tx + 30, tt + 270); c.stroke(); }
    if (f < .33) for (let i = 0; i < 5; i++) { const fl = (G.t * 7 + i * 2.3) % 6.28, fx = 20 + i * 36 + Math.sin(fl) * 4, fy = top + ht * .36 - Math.abs(Math.sin(fl * 1.3)) * 26;
      c.fillStyle = i % 2 ? "rgba(255,150,40,.9)" : "rgba(255,90,30,.85)"; c.beginPath(); c.ellipse(fx, fy, 9, 15 + Math.sin(fl) * 4, 0, 0, 7); c.fill();
      c.fillStyle = "rgba(40,34,50,.35)"; c.beginPath(); c.arc(fx + Math.sin(fl) * 10, fy - 30 - (G.t * 30 + i * 17) % 50, 14, 0, 7); c.fill(); }
    c.restore();
  };
})();
