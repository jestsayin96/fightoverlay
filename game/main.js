/* main.js - the loop and the renderer. Draws back to front: painted field, castles, units sorted by depth,
   projectiles, effects, name plates, floating numbers. No canvas shadow-blur anywhere (it was the expensive part
   of the overlay); glow is a cached gradient. */
(function () {
  "use strict";
  const G = window.G, L = G.L, S = G.spr, cv = document.getElementById("cv"), c = cv.getContext("2d");
  const speed = +(G.q.get("speed") || 1);
  let low = false, ema = .016, lowT = 0, okT = 0;
  const auraCache = new Map();
  function aura(rgb, r) { const k = rgb + r; let g = auraCache.get(k); if (!g) { g = c.createRadialGradient(0, 0, 4, 0, 0, r); g.addColorStop(0, "rgba(" + rgb + ",.6)"); g.addColorStop(.6, "rgba(" + rgb + ",.25)"); g.addColorStop(1, "rgba(" + rgb + ",0)"); auraCache.set(k, g); } return g; }
  const TEAMRGB = ["255,90,77", "77,141,255", "255,210,58"];

  function drawEnt(e, now) {
    const u = e.u, ds = L.depth(e.y), sz = ds * e.size * L.unit, k = u.sc * sz / S.PRE;
    let anim = e.dead ? "death" : e.anim; const sh = S.get(e.key, anim);
    let alpha = 1; if (e.dead && e.dt > 1.2) alpha = Math.max(0, 1 - (e.dt - 1.2) / .8); if (e.protect > 0) alpha *= .6 + .4 * Math.sin(now * .02);
    if (alpha <= 0) return;
    const face = e.face || (e.team === 1 ? -1 : 1), flip = face * (u.fl ? -1 : 1);
    c.save(); c.translate(e.x, e.y); c.globalAlpha = alpha;
    const s = u.sc * 220 * L.unit * ds * e.size * .5;
    if (!e.dead) {
      c.fillStyle = "rgba(0,0,0,.3)"; c.beginPath(); c.ellipse(0, 2, s * .3, s * .08, 0, 0, 7); c.fill();
      if (e.kind === "titan") { c.save(); c.translate(0, -u.fh * sz * .5); c.scale(.8, 1); c.fillStyle = aura(TEAMRGB[2], Math.round(u.fh * sz * .95)); c.beginPath(); c.arc(0, 0, u.fh * sz * .95, 0, 7); c.fill(); c.restore(); }
      else if (e.buff > 0) { c.save(); c.translate(0, -u.fh * sz * .5); c.scale(.7, 1); c.fillStyle = aura("255,140,40", Math.round(u.fh * sz * .8)); c.beginPath(); c.arc(0, 0, u.fh * sz * .8, 0, 7); c.fill(); c.restore(); }
      if (!low || e.kind !== "hero") { c.strokeStyle = "rgba(" + TEAMRGB[e.team] + ",.85)"; c.lineWidth = e.kind === "hero" ? 2.5 : 3.5; c.beginPath(); c.ellipse(0, 2, s * .27, s * .075, 0, 0, 7); c.stroke(); }
    }
    if (sh) {
      const fr = S.frame(e.key, anim, e.at, anim === "idle" || anim === "walk"), cw = sh.cv.width / sh.frames, ch = sh.cv.height;
      c.scale(flip, 1);
      c.drawImage(sh.cv, Math.min(sh.frames - 1, fr) * cw, 0, cw, ch, -90 * S.PRE * k, -170 * S.PRE * k, cw * k, ch * k);
      if (e.flash > 0) { c.globalCompositeOperation = "lighter"; c.globalAlpha = alpha * .55; c.drawImage(sh.cv, Math.min(sh.frames - 1, fr) * cw, 0, cw, ch, -90 * S.PRE * k, -170 * S.PRE * k, cw * k, ch * k); }
    } else { c.fillStyle = G.COLORS[e.team]; c.beginPath(); c.arc(0, -u.fh * sz * .4, u.fh * sz * .25, 0, 7); c.fill(); }
    c.restore();
  }
  function plates(now) {
    const list = []; for (const e of G.ents) { if (e.dead) continue;
      const pr = e.kind === "titan" ? 1000 : e.kind === "champ" ? 500 : e.kind === "elite" ? 200 : (G.t - e.born < 6 ? 150 : 0) + (e.ult >= 100 ? 40 : 0) + e.level * 2 + (e.viewer ? 20 : 0) + (e.kills || 0);
      list.push([pr, e]); }
    list.sort((a, b) => b[0] - a[0]); const max = low ? 14 : G.S.nameMax, boxes = []; let n = 0;
    for (const [, e] of list) {
      if (n >= max && e.kind === "hero") continue; const ds = L.depth(e.y), sz = ds * e.size * L.unit, top = e.y - e.u.fh * sz - 8;
      const fs = Math.round((e.kind === "titan" ? 22 : 15) * Math.min(1.15, ds) * (L.aspect === "vertical" ? 1.08 : 1)); c.font = "bold " + fs + "px 'Arial Black',Arial,sans-serif";
      let label = (e.ult >= 100 && e.kind === "hero" ? "★ " : "") + e.name; const w = c.measureText(label).width + 6, bx = e.x - w / 2, by = top - fs - 4;
      let hit = false; for (const b of boxes) if (bx < b[0] + b[2] && bx + w > b[0] && by < b[1] + b[3] && by + fs + 4 > b[1]) { hit = true; break; } if (hit && e.kind === "hero") continue;
      boxes.push([bx, by, w, fs + 4]); n++;
      c.textAlign = "center"; c.textBaseline = "bottom"; c.lineJoin = "round"; c.lineWidth = 4; c.strokeStyle = "rgba(0,0,0,.9)"; c.strokeText(label, e.x, top - 4);
      c.fillStyle = e.kind === "titan" ? "#ffd23a" : G.COLORS[e.team]; c.fillText(label, e.x, top - 4);
      if (e.hp < e.maxHp || e.kind !== "hero") { const bw = Math.round((e.kind === "titan" ? 90 : 44) * ds), bh = e.kind === "titan" ? 8 : 5, x0 = e.x - bw / 2, y0 = top - 2;
        c.fillStyle = "rgba(0,0,0,.7)"; c.fillRect(x0 - 1, y0 - 1, bw + 2, bh + 2); c.fillStyle = e.team === 2 ? "#ffd23a" : G.COLORS[e.team]; c.fillRect(x0, y0, bw * Math.max(0, e.hp / e.maxHp), bh); }
      if (e.say && e.sayT > 0) { e.sayT -= .016; c.font = "bold " + Math.round(13 * Math.min(1.1, ds)) + "px Arial,sans-serif"; const tw = c.measureText(e.say).width + 12, yy = by - 6;
        c.fillStyle = "rgba(255,255,255,.92)"; c.beginPath(); c.roundRect ? c.roundRect(e.x - tw / 2, yy - 20, tw, 20, 8) : c.rect(e.x - tw / 2, yy - 20, tw, 20); c.fill(); c.fillStyle = "#111"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(e.say, e.x, yy - 10); }
    }
  }
  function projectiles() {
    for (const p of G.proj) { const k = Math.min(1, p.t / p.dur), x = G.lerp(p.x, p.tx, k), y = G.lerp(p.y, p.ty, k) - (p.kind === "arrow" && !p.aoe ? Math.sin(k * Math.PI) * 26 : 0), a = Math.atan2(p.ty - p.y, p.tx - p.x);
      if (p.kind === "arrow") { c.save(); c.translate(x, y); c.rotate(a); c.strokeStyle = "#e8d6a8"; c.lineWidth = 3; c.beginPath(); c.moveTo(-18, 0); c.lineTo(8, 0); c.stroke(); c.fillStyle = "#ddd"; c.beginPath(); c.moveTo(12, 0); c.lineTo(5, -4); c.lineTo(5, 4); c.fill(); c.restore(); }
      else { const el = p.el || "fire", o = G.fxImg(el + "_projectile"); if (o.ok && o.m) { const m = o.m, fr = ((p.t * 14) | 0) % m[2]; c.save(); c.translate(x, y); c.rotate(a); c.globalCompositeOperation = "lighter"; c.drawImage(o.img, fr * m[0], 0, m[0], m[1], -m[4] * .6, -m[5] * .6, m[0] * .6, m[1] * .6); c.restore(); } else { c.fillStyle = "#ffb04a"; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); } } }
  }
  function floaters() {
    c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
    for (const f of G.floaters) { const k = f.t, fs = f.big ? 30 : 20; c.font = "bold " + fs + "px 'Arial Black',Arial,sans-serif"; c.globalAlpha = Math.min(1, 1.6 - k * 1.2); c.lineWidth = 5; c.strokeStyle = "#000"; c.strokeText(f.txt, f.x, f.y - k * 46); c.fillStyle = f.col; c.fillText(f.txt, f.x, f.y - k * 46); c.globalAlpha = 1; }
  }
  function render(dt, now) {
    c.save(); if (G.shake > 0) c.translate((Math.random() - .5) * G.shake, (Math.random() - .5) * G.shake);
    G.drawWorld(c, dt); G.drawCastle(c, 0); G.drawCastle(c, 1);
    const l = G.ents.slice().sort((a, b) => a.y - b.y); for (const e of l) drawEnt(e, now);
    projectiles(); G.drawFx(c); plates(now); floaters();
    const R = G.round; if (R.over) { c.fillStyle = "rgba(0,0,10,.35)"; c.fillRect(0, 0, L.W, L.H); c.font = "900 " + Math.round(L.W * .075) + "px Impact,'Arial Black',sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 10; c.strokeStyle = "#000"; c.lineJoin = "round";
      const t = G.TEAMNAME[R.winner] + " WINS!"; c.strokeText(t, L.W / 2, L.laneTop - 40); c.fillStyle = G.COLORS[R.winner]; c.fillText(t, L.W / 2, L.laneTop - 40); }
    c.restore();
  }
  let last = performance.now();
  function frame(now) {
    const raw = Math.min(.05, (now - last) / 1000); last = now; const dt = raw * speed;
    try { G.stepSim(dt); G.stepBots(dt); render(dt, now); G.ui.update(now); G.ui.tick(dt); }
    catch (err) { if (!window.__gerr) { window.__gerr = String(err && (err.stack || err.message) || err); console.error(err); } }
    ema = ema * .95 + raw * .05;
    if (ema > .03) { lowT += raw; okT = 0; if (lowT > 2 && !low) { low = true; if (G.fx.length > 60) G.fx.length = 60; } } else { lowT = 0; if (ema < .021) { okT += raw; if (okT > 8 && low) low = false; } }
    requestAnimationFrame(frame);
  }
  window.__gs = () => ({ ents: G.ents.length, heroes: G.ents.filter(e => e.kind === "hero").length, fx: G.fx.length, proj: G.proj.length, sheets: S.sheets.size, fps: Math.round(1 / ema), low, round: G.round.n, castle: G.castle.map(x => Math.round(x.hp)), titan: !!G.titan, err: window.__gerr || null });
  requestAnimationFrame(frame);
})();
