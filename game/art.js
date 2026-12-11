/* Jester's Village - Copyright (c) 2026 Jose Luis Estrada (JestSayin96). All rights reserved. Proprietary; see LICENSE. */
/* Battle Game - painted environment (all procedural, no external art).
   Everything here is drawn once into offscreen canvases (sky, mountains, terrain,
   keeps) and blitted each frame; only clouds, flags, torches and damage smoke are
   animated live. Seeded RNG so the picture is identical on every load. */
(function () {
  "use strict";
  const JV = (window.JV = window.JV || {});

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  JV.rng = rng;

  /* ---------- layout (logical pixels; canvas is always W x H) ---------- */
  JV.layout = function (aspect) {
    const v = aspect !== "landscape";
    const L = v
      ? { v, W: 1080, H: 1920, horizon: 500, laneTop: 650, laneBot: 1560, lanes: 11,
          keepW: 230, keepH: 640, front: 255, scaleMin: 0.72, scaleMax: 1.12, base: 0.86 }
      : { v, W: 1920, H: 1080, horizon: 330, laneTop: 470, laneBot: 990, lanes: 8,
          keepW: 330, keepH: 560, front: 365, scaleMin: 0.78, scaleMax: 1.12, base: 0.95 };
    L.keepBaseY = Math.round((L.laneTop + L.laneBot) / 2 + (v ? 150 : 110));
    L.laneY = (i) => L.laneTop + (L.lanes <= 1 ? 0 : (i / (L.lanes - 1)) * (L.laneBot - L.laneTop));
    L.scaleAt = (y) => {
      const t = Math.max(0, Math.min(1, (y - L.laneTop) / (L.laneBot - L.laneTop)));
      return (L.scaleMin + (L.scaleMax - L.scaleMin) * t) * L.base;
    };
    L.frontX = [L.front, L.W - L.front];
    return L;
  };

  /* ---------- helpers ---------- */
  function mk(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function ridge(g, W, baseY, amp, col1, col2, seed, freq, bottom) {
    const R = rng(seed), ph = [R() * 9, R() * 9, R() * 9];
    g.beginPath(); g.moveTo(0, bottom);
    for (let x = 0; x <= W; x += 6) {
      const y = baseY - amp * (0.55 * Math.sin(x * freq + ph[0]) + 0.3 * Math.sin(x * freq * 2.3 + ph[1]) + 0.15 * Math.sin(x * freq * 5.1 + ph[2]) + 0.5);
      g.lineTo(x, y);
    }
    g.lineTo(W, bottom); g.closePath();
    const gr = g.createLinearGradient(0, baseY - amp, 0, bottom);
    gr.addColorStop(0, col1); gr.addColorStop(1, col2);
    g.fillStyle = gr; g.fill();
  }
  function cloudSprite(seed, w, h) {
    const c = mk(w, h), g = c.getContext("2d"), R = rng(seed);
    for (let i = 0; i < 26; i++) {
      const x = w * (0.12 + R() * 0.76), y = h * (0.45 + R() * 0.3), r = h * (0.18 + R() * 0.3);
      const gr = g.createRadialGradient(x, y - r * 0.25, r * 0.1, x, y, r);
      gr.addColorStop(0, "rgba(255,226,200,.55)"); gr.addColorStop(0.6, "rgba(230,150,170,.28)"); gr.addColorStop(1, "rgba(120,70,130,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    return c;
  }

  /* ---------- background: sky, mountains, forests, battlefield ---------- */
  JV.buildBackground = function (L) {
    const { W, H, horizon: hz } = L, c = mk(W, H), g = c.getContext("2d"), R = rng(11);
    // sky: dusk over a burning front
    let gr = g.createLinearGradient(0, 0, 0, hz);
    gr.addColorStop(0, "#0d1237"); gr.addColorStop(0.35, "#322a6b"); gr.addColorStop(0.65, "#a34a7c"); gr.addColorStop(0.88, "#f08a6a"); gr.addColorStop(1, "#ffc983");
    g.fillStyle = gr; g.fillRect(0, 0, W, hz + 6);
    for (let i = 0; i < 170; i++) { // stars
      const y = R() * hz * 0.6; g.globalAlpha = (0.15 + R() * 0.6) * (1 - y / (hz * 0.65));
      g.fillStyle = "#fff"; g.fillRect(R() * W, y, 1 + R() * 1.6, 1 + R() * 1.6);
    }
    g.globalAlpha = 1;
    // low sun with halo
    const sx = W * 0.5, sy = hz - (L.v ? 40 : 30), sr = L.v ? 120 : 110;
    gr = g.createRadialGradient(sx, sy, 0, sx, sy, sr * 4.2);
    gr.addColorStop(0, "rgba(255,240,190,.95)"); gr.addColorStop(0.18, "rgba(255,190,110,.55)"); gr.addColorStop(0.5, "rgba(255,120,100,.18)"); gr.addColorStop(1, "rgba(255,120,100,0)");
    g.fillStyle = gr; g.fillRect(0, 0, W, hz + 10);
    g.fillStyle = "#fff4cf"; g.beginPath(); g.arc(sx, sy, sr * 0.62, 0, 7); g.fill();
    // layered mountains (atmospheric perspective: far = pale, near = dark)
    ridge(g, W, hz - 6, L.v ? 150 : 120, "#8a5a8e", "#b9667f", 21, 0.0045, hz + 20);
    ridge(g, W, hz + 4, L.v ? 120 : 90, "#5b3f78", "#7a4a78", 22, 0.0075, hz + 40);
    ridge(g, W, hz + 20, L.v ? 80 : 60, "#33315e", "#4a3a60", 23, 0.0115, hz + 70);
    // distant burning fires + smoke columns
    for (let i = 0; i < 6; i++) {
      const x = W * (0.12 + R() * 0.76), y = hz + 12 + R() * 14;
      gr = g.createRadialGradient(x, y, 0, x, y, 34); gr.addColorStop(0, "rgba(255,170,70,.8)"); gr.addColorStop(1, "rgba(255,90,40,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill();
      g.strokeStyle = "rgba(40,28,48,.35)"; g.lineWidth = 7;
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 24, y - 60, x + 30, y - 110, x + 6, y - 190); g.stroke();
    }
    // forest line
    g.fillStyle = "#1e2a3c";
    for (let x = -10; x < W + 10; x += 9 + R() * 8) {
      const h = 26 + R() * 40, y = hz + 52 + R() * 8; g.beginPath(); g.moveTo(x - 9, y); g.lineTo(x, y - h); g.lineTo(x + 9, y); g.closePath(); g.fill();
    }
    // hills behind the battlefield
    ridge(g, W, hz + 60, L.v ? 55 : 40, "#34502d", "#26391f", 31, 0.006, H);
    // ground: grass shoulders -> trampled dirt road through the lanes
    const gTop = hz + 70;
    gr = g.createLinearGradient(0, gTop, 0, H);
    gr.addColorStop(0, "#456a35"); gr.addColorStop(0.35, "#3b5a2c"); gr.addColorStop(1, "#1d2c18");
    g.fillStyle = gr; g.fillRect(0, gTop, W, H - gTop);
    const roadT = L.laneTop - 70, roadB = L.laneBot + 70;
    gr = g.createLinearGradient(0, roadT, 0, roadB);
    gr.addColorStop(0, "rgba(120,92,58,0)"); gr.addColorStop(0.12, "rgba(132,100,62,.92)"); gr.addColorStop(0.55, "rgba(112,84,52,.95)"); gr.addColorStop(0.9, "rgba(86,62,40,.9)"); gr.addColorStop(1, "rgba(70,52,34,0)");
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, roadT);
    for (let x = 0; x <= W; x += 24) g.lineTo(x, roadT + Math.sin(x * 0.011) * 12);
    for (let x = W; x >= 0; x -= 24) g.lineTo(x, roadB + Math.sin(x * 0.009 + 2) * 14);
    g.closePath(); g.fill();
    // painterly texture: grass strokes, dirt flecks, stones
    for (let i = 0; i < (L.v ? 9000 : 7000); i++) {
      const x = R() * W, y = gTop + Math.pow(R(), 0.8) * (H - gTop), t = (y - gTop) / (H - gTop);
      const inRoad = y > roadT + 30 && y < roadB - 30;
      const len = 3 + t * 10;
      g.strokeStyle = inRoad ? `rgba(${70 + R() * 70 | 0},${50 + R() * 40 | 0},${28 + R() * 20 | 0},${0.12 + R() * 0.18})`
                             : `rgba(${40 + R() * 40 | 0},${80 + R() * 70 | 0},${30 + R() * 30 | 0},${0.14 + R() * 0.22})`;
      g.lineWidth = 1 + t * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 6, y - len); g.stroke();
    }
    for (let i = 0; i < 160; i++) { // stones + battle debris
      const x = R() * W, y = roadT + 40 + R() * (roadB - roadT - 80), s = 3 + R() * 7 * (0.6 + (y - roadT) / (roadB - roadT));
      g.fillStyle = `rgba(${90 + R() * 40 | 0},${84 + R() * 30 | 0},${78 + R() * 30 | 0},.8)`;
      g.beginPath(); g.ellipse(x, y, s, s * 0.6, 0, 0, 7); g.fill();
    }
    for (let i = 0; i < 26; i++) { // broken spears stuck in the ground
      const x = 330 + R() * (W - 660), y = roadT + 60 + R() * (roadB - roadT - 120), a = -1.2 + R() * 0.6 + (R() < 0.5 ? Math.PI : 0), l = 40 + R() * 40;
      g.strokeStyle = "rgba(60,40,24,.85)"; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    // lane guides (very faint) so depth reads
    g.strokeStyle = "rgba(255,230,180,.045)"; g.lineWidth = 2; g.setLineDash([14, 22]);
    for (let i = 0; i < L.lanes; i++) { const y = L.laneY(i) + 6; g.beginPath(); g.moveTo(L.front - 20, y); g.lineTo(W - L.front + 20, y); g.stroke(); }
    g.setLineDash([]);
    // foreground: tall grass tufts, boulders and a few abandoned banners frame the bottom edge
    const fgT = Math.min(H - 190, L.laneBot + 60);
    for (let i = 0; i < 70; i++) {
      const x = R() * W, y = fgT + R() * (H - fgT), s = 0.6 + (y - fgT) / (H - fgT) * 1.4;
      g.fillStyle = `rgba(${34 + R() * 20 | 0},${60 + R() * 40 | 0},${28 + R() * 14 | 0},.95)`;
      g.beginPath(); g.ellipse(x, y + 14 * s, 36 * s, 11 * s, 0, 0, 7); g.fill();
      for (let b = 0; b < 8; b++) { const bx = x + (b - 4) * 6 * s, h = (28 + R() * 34) * s; g.beginPath(); g.moveTo(bx - 3 * s, y + 12 * s); g.quadraticCurveTo(bx + (R() - 0.5) * 16, y - h * 0.5, bx + (R() - 0.5) * 22, y - h); g.quadraticCurveTo(bx + 3 * s, y - h * 0.4, bx + 4 * s, y + 12 * s); g.fill(); }
    }
    for (let i = 0; i < 9; i++) {
      const x = R() * W, y = fgT + 30 + R() * (H - fgT - 50), r = 20 + R() * 34, gr2 = g.createLinearGradient(x - r, y - r, x + r, y + r);
      gr2.addColorStop(0, "#7d776f"); gr2.addColorStop(1, "#3b3733");
      g.fillStyle = gr2; g.beginPath(); g.ellipse(x, y, r * 1.3, r * 0.8, 0, 0, 7); g.fill();
      g.fillStyle = "rgba(255,240,210,.12)"; g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.3, r * 0.6, r * 0.25, -0.3, 0, 7); g.fill();
    }
    // foreground vignette
    gr = g.createLinearGradient(0, H * 0.82, 0, H); gr.addColorStop(0, "rgba(8,10,20,0)"); gr.addColorStop(1, "rgba(8,10,20,.62)");
    g.fillStyle = gr; g.fillRect(0, H * 0.82, W, H * 0.18);
    gr = g.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.45, W / 2, H * 0.55, Math.max(W, H) * 0.8);
    gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(5,6,16,.45)"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    return c;
  };

  /* ---------- keeps ---------- */
  const STONE = ["#9b948e", "#8a8480", "#7a746f", "#6a6561"];
  function bricks(g, x, y, w, h, R, tone) {
    const gr = g.createLinearGradient(x, y, x + w, y);
    gr.addColorStop(0, STONE[0]); gr.addColorStop(0.55, STONE[1]); gr.addColorStop(1, STONE[3]);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.strokeStyle = "rgba(40,34,34,.28)"; g.lineWidth = 1.4;
    const bh = 15;
    for (let r = 0, yy = y; yy < y + h; r++, yy += bh) {
      g.beginPath(); g.moveTo(x, yy); g.lineTo(x + w, yy); g.stroke();
      for (let xx = x + (r % 2 ? 11 : 0); xx < x + w; xx += 24) { g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx, Math.min(yy + bh, y + h)); g.stroke(); }
    }
    for (let i = 0; i < w * h / 260; i++) { // moss / weathering patches
      g.fillStyle = R() < 0.5 ? "rgba(30,28,30,.10)" : "rgba(255,240,220,.06)";
      g.fillRect(x + R() * w, y + R() * h, 3 + R() * 9, 2 + R() * 5);
    }
    g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(x + w - 6, y, 6, h);       // shaded edge
    g.fillStyle = "rgba(255,226,190,.12)"; g.fillRect(x, y, 5, h);          // lit edge
  }
  function crenel(g, x, y, w, col) {
    const n = Math.max(3, Math.round(w / 26)), cw = w / (n * 2 - 1);
    g.fillStyle = col;
    for (let i = 0; i < n; i++) g.fillRect(x + i * cw * 2, y - 18, cw, 20);
  }
  function tower(g, x, base, w, h, R, team, roof) {
    bricks(g, x, base - h, w, h, R);
    crenel(g, x - 4, base - h, w + 8, "#8a8480");
    g.fillStyle = "#6c6662"; g.fillRect(x - 6, base - h, w + 12, 8);          // parapet lip
    for (let i = 0; i < 3; i++) {                                              // lit slits
      const sy = base - h + 40 + i * (h - 90) / 2.4;
      g.fillStyle = "#17121a"; g.fillRect(x + w / 2 - 4, sy, 8, 26);
      g.fillStyle = "rgba(255,190,90,.8)"; g.fillRect(x + w / 2 - 2, sy + 4, 4, 18);
    }
    if (roof) { // team-coloured cone
      g.fillStyle = team; g.beginPath(); g.moveTo(x - 10, base - h); g.lineTo(x + w / 2, base - h - w * 0.95); g.lineTo(x + w + 10, base - h); g.closePath(); g.fill();
      g.fillStyle = "rgba(0,0,0,.22)"; g.beginPath(); g.moveTo(x + w / 2, base - h - w * 0.95); g.lineTo(x + w + 10, base - h); g.lineTo(x + w / 2, base - h); g.closePath(); g.fill();
    }
  }
  /* draws a keep facing RIGHT into a fresh canvas; the right-hand keep is the mirror image */
  JV.buildKeep = function (L, teamCol, seed) {
    const w = L.keepW, h = L.keepH, pad = 70, c = mk(w + pad, h + 110), g = c.getContext("2d"), R = rng(seed);
    const base = h + 60;
    const meta = { flag: null, towers: [], gate: null, torches: [] };
    g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(w * 0.55, base + 4, w * 0.7, 20, 0, 0, 7); g.fill(); // ground shadow
    // curtain wall + rear tower + front tower + central keep
    tower(g, 6, base, w * 0.26, h * 0.62, R, teamCol, true);
    bricks(g, 0, base - h * 0.42, w * 0.78, h * 0.42, R);
    crenel(g, -2, base - h * 0.42, w * 0.78, "#8a8480");
    g.fillStyle = "#6c6662"; g.fillRect(-4, base - h * 0.42, w * 0.78 + 4, 7);
    const kx = w * 0.3, kw = w * 0.34, kh = h * 0.86;
    tower(g, kx, base, kw, kh, R, teamCol, false);
    // team banner band on the keep
    g.fillStyle = teamCol; g.fillRect(kx + kw * 0.22, base - kh + 70, kw * 0.56, 110);
    g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(kx + kw * 0.22 + kw * 0.56 - 8, base - kh + 70, 8, 110);
    g.fillStyle = "rgba(255,255,255,.88)"; g.beginPath(); g.arc(kx + kw * 0.5, base - kh + 125, 22, 0, 7); g.fill();
    g.fillStyle = teamCol; g.beginPath(); g.arc(kx + kw * 0.5, base - kh + 125, 14, 0, 7); g.fill();
    const fx = w * 0.7, fw = w * 0.3, fh = h; // front tower, closest to the enemy
    tower(g, fx, base, fw, fh * 0.74, R, teamCol, true);
    // gate
    const gx = w * 0.52, gw = w * 0.2, gh = h * 0.27;
    g.fillStyle = "#14101a"; g.beginPath(); g.moveTo(gx, base); g.lineTo(gx, base - gh + gw / 2); g.arc(gx + gw / 2, base - gh + gw / 2, gw / 2, Math.PI, 0); g.lineTo(gx + gw, base); g.closePath(); g.fill();
    g.strokeStyle = "#5a4630"; g.lineWidth = 3;
    for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(gx + (gw * i) / 5, base - gh * 0.92); g.lineTo(gx + (gw * i) / 5, base); g.stroke(); }
    for (let j = 1; j < 4; j++) { g.beginPath(); g.moveTo(gx + 3, base - (gh * j) / 4.2); g.lineTo(gx + gw - 3, base - (gh * j) / 4.2); g.stroke(); }
    g.strokeStyle = "#6a5a4a"; g.lineWidth = 6; g.beginPath(); g.moveTo(gx, base - gh + gw / 2); g.arc(gx + gw / 2, base - gh + gw / 2, gw / 2, Math.PI, 0); g.stroke();
    // rubble + sandbags at the foot
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${100 + R() * 40 | 0},${92 + R() * 30 | 0},${84 + R() * 30 | 0},.9)`; g.beginPath(); g.ellipse(R() * (w + 40), base + 2 + R() * 10, 4 + R() * 9, 3 + R() * 5, 0, 0, 7); g.fill(); }
    meta.flag = { x: fx + fw * 0.5, y: base - fh * 0.74 - fw * 0.95 };
    meta.towers = [{ x: fx + fw * 0.5, y: base - fh * 0.74 }, { x: kx + kw * 0.5, y: base - kh }, { x: 6 + w * 0.13, y: base - h * 0.62 }];
    meta.gate = { x: gx + gw / 2, y: base - gh * 0.5 };
    meta.torches = [{ x: gx - 12, y: base - gh * 0.8 }, { x: gx + gw + 12, y: base - gh * 0.8 }];
    meta.base = base; meta.w = w; meta.h = h; meta.pad = pad;
    return { canvas: c, meta };
  };

  /* ---------- live bits ---------- */
  let clouds = null;
  JV.drawClouds = function (g, L, t) {
    if (!clouds || clouds.key !== L.W) {
      clouds = { key: L.W, spr: [cloudSprite(5, 520, 170), cloudSprite(8, 640, 190), cloudSprite(13, 430, 140)], items: [] };
      const R = rng(99);
      for (let i = 0; i < 7; i++) clouds.items.push({ s: i % 3, x: R() * (L.W + 500) - 250, y: 40 + R() * (L.horizon - 160), sp: 5 + R() * 9, k: 0.6 + R() * 0.8 });
    }
    for (const q of clouds.items) {
      const spr = clouds.spr[q.s], x = ((q.x + t * q.sp) % (L.W + 600)) - 300;
      g.globalAlpha = 0.9; g.drawImage(spr, x, q.y, spr.width * q.k, spr.height * q.k);
    }
    g.globalAlpha = 1;
  };
  JV.drawFlag = function (g, x, y, col, dir, t) {
    // dir +1 flies toward +x
    g.save(); g.translate(x, y); g.scale(dir, 1);
    g.strokeStyle = "#3a2f28"; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -92); g.stroke();
    g.fillStyle = col; g.beginPath(); g.moveTo(0, -90);
    for (let i = 0; i <= 10; i++) g.lineTo(6 + i * 7, -90 + Math.sin(t * 5 + i * 0.7) * (2 + i * 0.55));
    for (let i = 10; i >= 0; i--) g.lineTo(6 + i * 7, -58 + Math.sin(t * 5 + i * 0.7) * (2 + i * 0.55));
    g.closePath(); g.fill();
    g.fillStyle = "rgba(255,255,255,.85)"; g.beginPath(); g.arc(30, -74, 6, 0, 7); g.fill();
    g.restore();
  };
  JV.drawTorch = function (g, x, y, t, seed) {
    const f = 0.75 + 0.25 * Math.sin(t * 13 + seed * 5) + 0.12 * Math.sin(t * 29 + seed);
    const gr = g.createRadialGradient(x, y, 0, x, y, 46 * f);
    gr.addColorStop(0, "rgba(255,210,120,.85)"); gr.addColorStop(0.4, "rgba(255,140,50,.35)"); gr.addColorStop(1, "rgba(255,90,20,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, 46 * f, 0, 7); g.fill();
    g.fillStyle = "#ffe29a"; g.beginPath(); g.ellipse(x, y - 2, 4 * f, 8 * f, 0, 0, 7); g.fill();
  };
})();
