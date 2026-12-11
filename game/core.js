/* Jester's Village - LIVE WAR (game.html). Independent of the OBS overlay (index.html).
   core.js: shared state, settings, saved viewers, sound, sprite loading. Art and sound are read-only
   from art_v2/. Everything hangs off one global, G. */
(function () {
  "use strict";
  const G = window.G = { VER: "live-war-1", t: 0, ents: [], proj: [], fx: [], floaters: [], shake: 0 };
  const Q = G.q = new URLSearchParams(location.search);

  G.rand = (a, b) => a + Math.random() * (b - a);
  G.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  G.lerp = (a, b, t) => a + (b - a) * t;
  G.pick = a => a[(Math.random() * a.length) | 0];
  G.hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  G.seeded = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* ---------- settings (own storage key, never touches the overlay's) ---------- */
  const SKEY = "jvgame.settings.v1", DKEY = "jvgame.save.v1";
  G.defaults = { aspect: "vertical", ws: "ws://localhost:21213/", vol: 0.7, sfx: true, amb: true,
                 bots: true, botsPerSide: 14, autoEvents: true, maxHeroes: 110, memberJoin: true, hud: true,
                 likeBatch: 15, nameMax: 30 };
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(SKEY) || "{}"); } catch (e) {}
  G.S = Object.assign({}, G.defaults, saved);
  { const a = Q.get("aspect"); if (a === "vertical" || a === "landscape") G.S.aspect = a;
    if (Q.get("ws")) G.S.ws = Q.get("ws");
    if (Q.get("bots") != null) G.S.bots = Q.get("bots") !== "0";
    if (Q.get("hud") != null) G.S.hud = Q.get("hud") !== "0";
    if (Q.get("auto") != null) G.S.autoEvents = Q.get("auto") !== "0"; }
  G.saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(G.S)); } catch (e) {} };

  /* ---------- saved viewers: level, kills, side and class survive between streams ---------- */
  G.DB = { v: {}, wins: [0, 0] };
  try { const d = JSON.parse(localStorage.getItem(DKEY) || "null"); if (d && d.v) G.DB = d; } catch (e) {}
  let dirty = false;
  G.rec = name => { const k = String(name).toLowerCase(); return G.DB.v[k] || (G.DB.v[k] = { n: name, lvl: 1, kills: 0, team: -1, cls: "", seen: 0 }); };
  G.dirty = () => { dirty = true; };
  setInterval(() => { if (!dirty || !G.liveSeen) return; dirty = false;     // only real (TikTok) viewers are remembered, never simulator names
    try { const keys = Object.keys(G.DB.v);
      if (keys.length > 3000) keys.sort((a, b) => (G.DB.v[a].seen || 0) - (G.DB.v[b].seen || 0)).slice(0, keys.length - 2500).forEach(k => delete G.DB.v[k]);
      localStorage.setItem(DKEY, JSON.stringify(G.DB)); } catch (e) {} }, 15000);

  /* ---------- sound: the same 47 files the overlay uses, decoded once, played with cooldowns ---------- */
  const CD = { hit_melee: .07, hit_heavy: .14, shoot: .09, hit_spell: .09, spell_cast: .15, ult_boss: .6, heal: .2,
               mob_die: .09, mob_spawn: .25, boss_down: .8, boss_spawn: .8, hero_down: .12, hero_join: .12,
               level_up: .2, streak_2: .5, streak_3: .5, streak_4: .5, loot: .15 };
  const GAIN = { hit_melee: .5, hit_heavy: .7, shoot: .45, hit_spell: .5, spell_cast: .6, ult_boss: .9, heal: .6, mob_die: .5,
                 mob_spawn: .5, boss_down: 1, boss_spawn: 1, hero_down: .5, hero_join: .55, level_up: .7, streak_2: .7, streak_3: .8, streak_4: .9, loot: .6 };
  const A = G.audio = { ctx: null, master: null, buf: {}, last: {}, lastPick: {}, voices: 0, manifest: null, amb: null };
  A.init = function () {
    if (A.ctx) { if (A.ctx.state === "suspended") A.ctx.resume(); return; }
    try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      A.ctx = new AC(); A.master = A.ctx.createGain(); A.master.gain.value = G.S.vol;
      const comp = A.ctx.createDynamicsCompressor(); A.master.connect(comp); comp.connect(A.ctx.destination);
    } catch (e) { A.ctx = null; return; }
    fetch("art_v2/audio/manifest.json").then(r => r.json()).then(m => {
      A.manifest = m;
      for (const ev in m) for (const f of m[ev]) {
        fetch("art_v2/audio/" + f).then(r => r.arrayBuffer()).then(b => A.ctx.decodeAudioData(b)).then(buf => {
          (A.buf[ev] = A.buf[ev] || []).push(buf); if (ev === "amb_forest") A.startAmb(); }).catch(() => {});
      }
    }).catch(() => {});
  };
  A.startAmb = function () {
    if (A.amb || !G.S.amb || !A.buf.amb_forest) return;
    const s = A.ctx.createBufferSource(); s.buffer = A.buf.amb_forest[0]; s.loop = true;
    const g = A.ctx.createGain(); g.gain.value = .22; s.connect(g); g.connect(A.master); s.start(); A.amb = { s, g };
  };
  A.setVol = v => { G.S.vol = v; if (A.master) A.master.gain.value = v; };
  A.play = function (ev, o) {
    if (!G.S.sfx || !A.ctx || A.ctx.state !== "running") return;
    const bank = A.buf[ev]; if (!bank || !bank.length) return;
    const now = A.ctx.currentTime; if (now - (A.last[ev] || -9) < (CD[ev] || .1)) return;
    if (A.voices >= 16) return;
    A.last[ev] = now;
    let i = (Math.random() * bank.length) | 0; if (bank.length > 1 && i === A.lastPick[ev]) i = (i + 1) % bank.length; A.lastPick[ev] = i;
    const s = A.ctx.createBufferSource(); s.buffer = bank[i];
    s.playbackRate.value = 1 + ((o && o.rate) || 0) + (Math.random() - .5) * .08;
    const g = A.ctx.createGain(); g.gain.value = (GAIN[ev] || .6) * ((o && o.gain) || 1);
    s.connect(g); g.connect(A.master); A.voices++; s.onended = () => { A.voices--; }; s.start();
  };
  A.sfx = (ev, o) => A.play(ev, o);
  /* the browser keeps audio locked until a gesture; OBS and TikTok Live Studio do not */
  ["pointerdown", "keydown"].forEach(e => addEventListener(e, () => A.init(), { once: false, passive: true }));
  setTimeout(() => A.init(), 300);

  /* ---------- units and sprites ---------- */
  const U = G.U = window.GAME_UNITS || {};
  /* a few units carry a heal/shield element that has no strip set: show them as holy (lightning) / frost */
  for (const k in U) { const e = U[k].e; if (e === "heal") U[k].e = "lightning"; else if (e === "shield") U[k].e = "ice"; else if (!["fire", "ice", "lightning", "poison", "dark"].includes(e)) U[k].e = "fire"; }
  G.keys = Object.keys(U);
  G.heroKeys = G.keys.filter(k => !k.startsWith("mob_") && !k.startsWith("boss_"));
  G.mobKeys = G.keys.filter(k => k.startsWith("mob_"));
  G.bossKeys = G.keys.filter(k => k.startsWith("boss_") && k !== "boss_demonking");
  const CLASSES = {
    warrior: ["barbarian", "paladin", "viking", "samurai", "templar", "gladiator", "berserker", "lancer", "spearman", "dwarf_warrior", "deathknight", "duelist", "pirate", "bandit", "assassin", "ninja", "rogue", "frost_assassin"],
    mage: ["pyromancer", "cryomancer", "stormcaller", "witch", "warlock", "elementalist", "necromancer", "summoner", "sage", "alchemist"],
    archer: ["archer", "ranger", "hunter", "crossbowman", "engineer", "bard"],
    druid: ["druid", "shaman", "cleric", "priest", "medic", "monk"] };
  G.CLASSES = {}; for (const c in CLASSES) G.CLASSES[c] = CLASSES[c].filter(k => U[k]);
  G.clsOf = key => { for (const c in G.CLASSES) if (G.CLASSES[c].includes(key)) return c; return "warrior"; };

  const PRE = .6;                      // sheets are shrunk once to this on load: the draw is then a near 1:1 blit
  const sheets = new Map();            // "key|anim" -> {img, cv, frames, last, state}
  const S = G.spr = { PRE, sheets };
  S.get = function (key, anim) {
    const u = U[key]; if (!u) return null;
    if (anim === "attack2" && !u.h.attack2) anim = "attack";
    const id = key + "|" + anim; let sh = sheets.get(id);
    if (!sh) {
      sh = { cv: null, frames: (u.h[anim] || [1]).length, last: G.t, loading: true };
      sheets.set(id, sh);
      const im = new Image();
      im.onload = () => { const w = Math.round(im.width * PRE), h = Math.round(im.height * PRE);
        const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
        const x = cv.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, w, h);
        sh.cv = cv; sh.loading = false; sh.cw = 220 * PRE; sh.ch = 180 * PRE; sh.frames = Math.max(1, Math.round(im.width / 220)); };
      im.onerror = () => { sh.failed = true; sh.loading = false; };
      im.src = "art_v2/units/" + u.d + "/" + anim + ".png";
    }
    sh.last = G.t; return sh.cv ? sh : null;
  };
  /* frame index for a clip at time t (seconds), honouring the per-frame hold times */
  S.frame = function (key, anim, t, loop) {
    const u = U[key]; if (anim === "attack2" && !u.h.attack2) anim = "attack";
    const h = u.h[anim]; if (!h) return 0;
    let tot = 0; for (let i = 0; i < h.length; i++) tot += h[i]; tot /= 1000;
    if (loop) t = t % tot; else if (t >= tot) return h.length - 1;
    let ms = t * 1000; for (let i = 0; i < h.length; i++) { if (ms < h[i]) return i; ms -= h[i]; }
    return h.length - 1;
  };
  S.dur = function (key, anim) { const u = U[key]; if (anim === "attack2" && !u.h.attack2) anim = "attack"; const h = u.h[anim] || [100]; return h.reduce((a, b) => a + b, 0) / 1000; };
  /* time (s) into an attack clip at which the blow lands: the frame with the biggest hold before the last two */
  S.contact = function (key, anim) { const u = U[key]; if (anim === "attack2" && !u.h.attack2) anim = "attack";
    const h = u.h[anim] || [100]; let n = Math.max(1, Math.round(h.length * .5)), t = 0; for (let i = 0; i < n; i++) t += h[i]; return t / 1000; };
  /* sheets nobody has drawn for a while are dropped (they reload on demand) - this is what keeps a long
     stream from creeping up to a gigabyte */
  S.gc = function () { for (const [id, sh] of sheets) if (!sh.loading && G.t - sh.last > 45) sheets.delete(id); };
  setInterval(() => { if (G.spr) S.gc(); }, 10000);

  /* ---------- effect strips (fire/ice/lightning/poison/dark impacts, heals, shields, sparks) ---------- */
  const fxImgs = {};
  G.fxImg = function (name) {
    let o = fxImgs[name]; if (o) return o;
    o = fxImgs[name] = { img: new Image(), ok: false, m: (window.GAME_FX || {})[name] };
    o.img.onload = () => { o.ok = true; }; o.img.src = "art_v2/vfx/" + name + ".png"; return o;
  };
  /* spawn an effect strip at a point; scale s, optional follow target */
  G.addFx = function (name, x, y, s, o) {
    const m = (window.GAME_FX || {})[name]; if (!m || G.fx.length > 160) return null;
    G.fxImg(name); const f = Object.assign({ name, x, y, s: s || 1, t: 0, tot: m[6].reduce((a, b) => a + b, 0) / 1000 }, o || {});
    G.fx.push(f); return f;
  };
  G.drawFx = function (c) {
    for (let i = G.fx.length - 1; i >= 0; i--) {
      const f = G.fx[i], im = fxImgs[f.name], m = im && im.m; if (!m) { G.fx.splice(i, 1); continue; }
      if (f.follow) { if (f.follow.dead) { G.fx.splice(i, 1); continue; } f.x = f.follow.x; f.y = f.follow.y + (f.dy || 0); }
      let t = f.t; if (m[3]) t = t % f.tot; else if (t > f.tot) { G.fx.splice(i, 1); continue; }
      if (f.life && f.t > f.life) { G.fx.splice(i, 1); continue; }
      if (!im.ok) continue;
      let ms = t * 1000, fr = m[2] - 1; for (let k = 0; k < m[2]; k++) { if (ms < m[6][k]) { fr = k; break; } ms -= m[6][k]; }
      const w = m[0], h = m[1], s = f.s;
      c.save(); c.translate(f.x, f.y); if (f.rot) c.rotate(f.rot); if (f.flip) c.scale(f.flip, 1);
      if (f.add) c.globalCompositeOperation = "lighter"; if (f.alpha != null) c.globalAlpha = f.alpha;
      c.drawImage(im.img, fr * w, 0, w, h, -m[4] * s, -m[5] * s, w * s, h * s); c.restore();
    }
  };
  G.stepFx = dt => { for (const f of G.fx) f.t += dt; };
})();
