/* Jester's Village - Copyright (c) 2026 Jose Luis Estrada (JestSayin96). All rights reserved. Proprietary; see LICENSE. */
/* Battle Game - simulation, combat, viewer mechanics.
   Standalone: nothing in here touches (or is loaded by) the OBS overlay in index.html.
   Units reuse the overlay's own art_v2 sprite strips (220x180 cells, foot anchor 90,170). */
(function () {
  "use strict";
  const JV = (window.JV = window.JV || {});
  const Q = new URLSearchParams(location.search);
  JV.BUILD = "batch12-game-v33";

  /* ---------------------------------------------------------------- config */
  const CFGK = "jv-game-cfg-v1";
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(CFGK) || "{}") || {}; } catch (_) {}
  const qb = (k, d) => (Q.has(k) ? !/^(0|false|off|no)$/i.test(Q.get(k)) : d);
  const CFG = (JV.CFG = {
    aspect: /^land/i.test(Q.get("aspect") || saved.aspect || "") ? "landscape" : "vertical",
    ws: Q.get("ws") || saved.ws || "ws://localhost:21213",
    connect: qb("connect", saved.connect !== false),
    bots: qb("bots", saved.bots !== false),
    botCount: Math.max(0, Math.min(40, +(Q.get("botcount") || saved.botCount || 14))),
    sim: qb("sim", saved.sim !== false),
    demo: qb("demo", false),
    ui: qb("ui", true),
    start: qb("start", !!saved.started),
    speed: Math.max(0.25, Math.min(8, +(Q.get("speed") || 1))),
  });
  JV.saveCfg = function () {
    try { localStorage.setItem(CFGK, JSON.stringify({ aspect: CFG.aspect, ws: CFG.ws, connect: CFG.connect, bots: CFG.bots, botCount: CFG.botCount, sim: CFG.sim, started: true })); } catch (_) {}
  };

  /* ---------------------------------------------------------------- canvas */
  const cv = document.getElementById("game");
  const g = cv.getContext("2d");
  let L = null, BG = null, KEEPS = null;
  const S = (JV.S = {
    units: [], proj: [], fx: [], falls: [], viewers: new Map(), queue: [],
    t: 0, roundT: 0, round: 1, wins: [0, 0], keep: [{ hp: 20000, max: 20000 }, { hp: 20000, max: 20000 }],
    boss: null, bossQueue: [], shake: 0, flash: 0, flashCol: "#fff", uid: 0, speed: CFG.speed,
    paused: false, deaths: 0, roundOver: 0, buff: [0, 0], shield: [0, 0], conn: "off", evCount: 0, fps: 60,
  });
  JV.relayout = function () {
    L = JV.L = JV.layout(CFG.aspect);
    cv.width = L.W; cv.height = L.H;
    BG = JV.buildBackground(L);
    const cols = ["#3d8bff", "#ff4d4d"];
    KEEPS = [JV.buildKeep(L, cols[0], 5), JV.buildKeep(L, cols[1], 6)];
    fit();
    // keep units on the same relative lane after a switch
    for (const u of S.units) { u.x = Math.max(L.frontX[0] - 40, Math.min(L.frontX[1] + 40, u.x)); u.y = Math.max(L.laneTop, Math.min(L.laneBot, u.y)); }
  };
  function fit() {
    const vw = innerWidth, vh = innerHeight, s = Math.min(vw / L.W, vh / L.H);
    cv.style.width = Math.floor(L.W * s) + "px"; cv.style.height = Math.floor(L.H * s) + "px";
  }
  addEventListener("resize", () => L && fit());

  /* ---------------------------------------------------------------- sprites */
  const IMG = {};
  function img(src) {
    let o = IMG[src];
    if (!o) { o = IMG[src] = { im: new Image(), ok: false }; o.im.onload = () => (o.ok = true); o.im.onerror = () => (o.bad = true); o.im.src = src; }
    return o;
  }
  const UNIT = window.JV_UNITS, FXM = window.JV_FX;
  JV.UNIT = UNIT;
  const stripImg = (key, name) => img("art_v2/units/" + UNIT[key][0] + "/" + name + ".png");
  JV.stripImg = stripImg;
  function frameAt(holds, t, loop) {
    let tot = 0; for (let i = 0; i < holds.length; i++) tot += holds[i];
    let ms = t * 1000;
    if (loop) ms %= tot; else if (ms >= tot) return holds.length - 1;
    for (let i = 0; i < holds.length; i++) { if (ms < holds[i]) return i; ms -= holds[i]; }
    return holds.length - 1;
  }
  function releaseFrac(holds, rel) { let a = 0, tot = 0; for (let i = 0; i < holds.length; i++) { if (i < rel) a += holds[i]; tot += holds[i]; } return a / tot; }

  /* ---------------------------------------------------------------- roster */
  const CLS = {
    warrior: { hp: 150, atk: 13, spd: 66, range: 58, rate: 0.95, melee: true, pool: ["barbarian", "paladin", "viking", "gladiator", "berserker", "dwarf_warrior", "samurai", "templar"], col: "#ffb347" },
    mage:    { hp: 85,  atk: 18, spd: 54, range: 310, rate: 1.4, melee: false, pool: ["pyromancer", "stormcaller", "cryomancer", "warlock", "witch", "elementalist", "sage"], col: "#b57bff" },
    archer:  { hp: 95,  atk: 11, spd: 58, range: 390, rate: 0.85, melee: false, pool: ["archer", "ranger", "hunter", "crossbowman"], col: "#7be07b" },
    druid:   { hp: 110, atk: 8,  spd: 56, range: 270, rate: 1.25, melee: false, pool: ["druid", "shaman", "priest", "cleric", "medic"], col: "#5fe0c0", healer: true },
  };
  const ELEM = { pyromancer: "fire", elementalist: "fire", cryomancer: "ice", stormcaller: "lightning", sage: "lightning", warlock: "dark", witch: "dark", druid: "poison", shaman: "poison", priest: "heal", cleric: "heal", medic: "heal",
                 mob_fire_golem: "fire", mob_ice_golem: "ice", mob_wyvern: "lightning", deathknight: "dark", mob_vampire: "dark", boss_dragon: "fire", boss_hydra: "poison", boss_demon: "fire", boss_demonking: "dark", boss_lich: "dark" };
  const CH_NAME = { mob_orc_warrior: "Orc Warlord", mob_werewolf: "Werewolf", mob_vampire: "Vampire Lord", mob_troll: "Troll", mob_fire_golem: "Magma Golem", mob_ice_golem: "Frost Golem", mob_cyclops: "Cyclops", mob_iron_golem: "Iron Golem", mob_wyvern: "Wyvern", deathknight: "Death Knight", mob_rock_elemental: "Rock Titan", mob_treant: "Ancient Treant", mob_gargoyle: "Gargoyle", mob_dire_wolf: "Dire Wolf",
                    boss_ogre: "Ogre King", boss_minotaur: "Minotaur", boss_bigzombie: "Rot Giant", boss_hydra: "Hydra", boss_lich: "Lich Lord", boss_demon: "Arch Demon", boss_deathknight: "Doom Knight", boss_dragon: "Dragon", boss_demonking: "Demon King" };
  const CHAMPS = ["mob_orc_warrior", "mob_werewolf", "mob_vampire", "mob_troll", "mob_fire_golem", "mob_ice_golem", "mob_cyclops", "mob_iron_golem", "deathknight", "mob_wyvern", "mob_rock_elemental", "mob_treant"];
  const RANGED_CH = new Set(["mob_wyvern", "mob_vampire", "mob_fire_golem"]);
  const TITANS = [["boss_ogre", "boss_minotaur", "boss_bigzombie"], ["boss_hydra", "boss_lich", "boss_demon", "boss_deathknight"], ["boss_dragon", "boss_demonking"]];
  const TEAM = [{ name: "BLUE", col: "#4aa8ff" }, { name: "RED", col: "#ff5a5a" }, { name: "TITAN", col: "#ffd23f" }];
  JV.TEAM = TEAM; JV.CLS = CLS;
  const BOT_NAMES = ["Aria", "Bram", "Cael", "Dova", "Eryn", "Fenn", "Garo", "Hale", "Iris", "Joss", "Kira", "Lorn", "Mira", "Nox", "Orin", "Pike", "Quill", "Rhea", "Sable", "Tarn", "Ulan", "Vex", "Wren", "Xan", "Yara", "Zeph", "Brik", "Dusk", "Ember", "Flint"];
  const SKILLS = [
    { id: "meteor", name: "METEOR STORM", col: "#ff8a3d" }, { id: "lightning", name: "CHAIN LIGHTNING", col: "#9fd4ff" }, { id: "frost", name: "FROST NOVA", col: "#7fe3ff" },
    { id: "holy", name: "HOLY WAVE", col: "#8affc8" }, { id: "arrow", name: "ARROW CYCLONE", col: "#c8ff7a" }, { id: "soul", name: "SOUL STORM", col: "#c07bff" },
  ];
  const SK = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
  const now = () => S.t;

  /* ---------------------------------------------------------------- viewers */
  function viewerFor(u) {
    const name = String((u && (u.name || u.nickname || u.uniqueId)) || "viewer").slice(0, 18);
    const id = String((u && (u.id || u.uniqueId)) || name).toLowerCase();
    let v = S.viewers.get(id);
    if (!v) {
      v = { id, name, team: -1, cls: null, lvl: 1, kills: 0, support: 0, dmgBoss: 0, hero: null, respawnAt: 0, seen: S.t, ultAt: -99, healAt: -99, likeAcc: 0, likeN: 0, bot: false, gifts: 0 };
      S.viewers.set(id, v);
    }
    if (name && name !== v.name && !v.bot) v.name = name;
    v.seen = S.t;
    return v;
  }
  JV.viewerFor = viewerFor;
  JV.mvp = function () {
    const a = [];
    for (const v of S.viewers.values()) if (!v.bot && (v.kills || v.support)) a.push(v);
    a.sort((x, y) => score(y) - score(x));
    return a.slice(0, 3);
  };
  const score = (v) => v.kills * 10 + v.support + v.dmgBoss / 150;
  JV.score = score;
  function liveCount(team) { let n = 0; for (const u of S.units) if (u.alive && u.team === team && u.kind !== "boss") n++; return n; }
  function pickTeam() { const a = liveCount(0), b = liveCount(1); return a === b ? (Math.random() < 0.5 ? 0 : 1) : a < b ? 0 : 1; }

  /* ---------------------------------------------------------------- units */
  function stats(e) {
    const c = CLS[e.cls];
    const lv = e.lvl - 1;
    if (e.kind === "boss") { e.max = e.maxBase; e.atk = e.atkBase; e.spd = 46; e.range = 520; e.rate = 1.25; e.reach = 170; e.melee = true; return; }
    if (e.kind === "champ") { e.max = e.maxBase; e.atk = e.atkBase; e.spd = 60; e.range = RANGED_CH.has(e.key) ? 330 : 78; e.rate = 1.0; e.reach = 78; e.melee = !RANGED_CH.has(e.key); return; }
    const m = e.elite ? 3.2 : 1;
    e.max = c.hp * (1 + 0.2 * lv) * m; e.atk = c.atk * (1 + 0.14 * lv) * (e.elite ? 2.2 : 1);
    e.spd = c.spd; e.range = c.range; e.rate = c.rate; e.reach = c.range; e.melee = c.melee;
  }
  function spawn(o) {
    const team = o.team;
    const e = {
      id: ++S.uid, name: o.name, team, cls: o.cls || "warrior", key: o.key, kind: o.kind || "hero", viewer: o.viewer || null, bot: !!o.bot,
      lvl: o.lvl || 1, elite: !!o.elite, big: o.big || 1, maxBase: o.maxBase || 0, atkBase: o.atkBase || 0,
      x: o.x != null ? o.x : (team === 0 ? L.frontX[0] - 45 : L.frontX[1] + 45) + rnd(-18, 18), y: o.y != null ? o.y : L.laneY((Math.random() * L.lanes) | 0) + rnd(-10, 10),
      face: team === 1 ? -1 : 1, alive: true, hp: 1, max: 1, atk: 1, spd: 50, range: 50, rate: 1, reach: 50, melee: true, cd: rnd(0, 0.6), healcd: rnd(0, 2),
      anim: "idle", at: rnd(0, 1), atk_: null, tgt: null, rt: 0, deathT: 0, flash: 0, born: S.t, bubble: null, bubT: 0, slow: 0, haste: 0, berserk: 0, shield: 0, life: o.life || 0,
      dmgBy: null, last: null, sx: 0, sy: 0, ult: 0, hidden: false, ring: 0,
    };
    stats(e); e.hp = e.max;
    if (e.kind === "boss") e.dmgBy = new Map();
    S.units.push(e);
    return e;
  }
  JV.spawn = spawn;
  function heroKey(cls, prefer) { const p = CLS[cls].pool; return prefer && p.includes(prefer) ? prefer : pick(p); }
  function ensureHero(v, force) {
    if (v.hero && v.hero.alive) return v.hero;
    if (v.hero && !v.hero.alive && !force && S.t < v.respawnAt) return null;
    if (v.team < 0) v.team = pickTeam();
    if (!v.cls) v.cls = pick(Object.keys(CLS));
    capacity();
    const e = spawn({ name: v.name, team: v.team, cls: v.cls, key: heroKey(v.cls, v.pref), kind: "hero", viewer: v, lvl: v.lvl, bot: v.bot });
    v.hero = e; v.pref = e.key;
    entryFx(e);
    return e;
  }
  function entryFx(e) {
    ring(e.x, e.y - 4, 4, 54, TEAM[e.team] ? TEAM[e.team].col : "#fff", 0.45, 5);
    for (let i = 0; i < 6; i++) mote(e.x + rnd(-20, 20), e.y - rnd(0, 30), rnd(-20, 20), -rnd(30, 80), TEAM[e.team].col, 0.7, 3);
  }
  const MAXU = 190;
  function capacity() {
    let n = 0; for (const u of S.units) if (u.alive) n++;
    if (n < MAXU) return;
    let victim = null;
    for (const u of S.units) if (u.alive && u.bot && (!victim || u.born < victim.born)) victim = u;
    if (!victim) for (const u of S.units) if (u.alive && u.kind === "hero" && !u.elite && (!victim || (u.viewer ? u.viewer.seen : 0) < (victim.viewer ? victim.viewer.seen : 0))) victim = u;
    if (victim) { victim.alive = false; victim.deathT = 9; if (victim.viewer && victim.viewer.hero === victim) victim.viewer.respawnAt = S.t + 3; }
  }

  /* ---------------------------------------------------------------- fx */
  function addFx(o) { if (S.fx.length < 650) { if (o.t == null) o.t = 0; S.fx.push(o); } return o; }
  function ring(x, y, r0, r1, col, life, w) { addFx({ k: "ring", x, y, r0, r1, col, life, w: w || 4 }); }
  function mote(x, y, vx, vy, col, life, r) { addFx({ k: "mote", x, y, vx, vy, col, life, r: r || 3 }); }
  function text(x, y, s, col, size, life) { addFx({ k: "txt", x, y, s, col: col || "#fff", size: size || 22, life: life || 1.1, vy: -42 }); }
  function spr(name, x, y, o) {
    const m = FXM[name]; if (!m) return null;
    o = o || {};
    const tot = m[6].reduce((a, b) => a + b, 0) / 1000;
    return addFx({ k: "spr", name, x, y, sc: o.sc || 1, flip: o.flip || 1, life: o.life || tot, loop: !!o.loop, back: !!o.back, ang: o.ang || 0 });
  }
  JV.fx = { ring, mote, text, spr };
  function bolt(x1, y1, x2, y2, col) { addFx({ k: "bolt", x1, y1, x2, y2, col: col || "#cfe8ff", life: 0.28, seed: Math.random() * 99 }); }
  function impactFx(elem, x, y, sc) { const n = { fire: "fire_impact", ice: "ice_impact", lightning: "lightning_impact", poison: "poison_impact", dark: "dark_impact", heal: "heal" }[elem]; if (n) spr(n, x, y, { sc: sc || 0.8 }); else spr("hit_spark", x, y, { sc: sc || 0.7 }); }
  const elemCol = { fire: "#ff9a4a", ice: "#8fe6ff", lightning: "#cfe8ff", poison: "#9cff6a", dark: "#c27bff", heal: "#7dffb5", arrow: "#e8d9a8" };

  /* ---------------------------------------------------------------- scale helpers */
  const FH = (e) => (e.key.startsWith("boss_") ? 118 : 98);
  function unitScale(e) { return L.scaleAt(e.y) * Math.min(1.45, 1 + 0.035 * (e.lvl - 1)) * e.big * (e.elite ? 1.1 : 1); }
  function S_(e) { return unitScale(e); }
  const headY = (e) => e.y - FH(e) * S_(e) * 0.95;
  const chestY = (e) => e.y - FH(e) * S_(e) * 0.55;

  /* ---------------------------------------------------------------- combat */
  function hostile(a, b) { return a.team !== b.team; }
  function floatDmg(t, amt, col) { if (t.kind === "boss" || t.kind === "champ" || amt > 40 || Math.random() < 0.18) text(t.x + rnd(-10, 10), headY(t) - 8, Math.round(amt), col || "#ffdede", t.kind === "boss" ? 28 : 18, 0.8); }
  function damage(t, amt, src, col) {
    if (!t.alive || amt <= 0) return;
    if (t.shield > 0 || S.shield[t.team] > S.t) amt *= 0.5;
    if (src && src.kind === "hero" && src.berserk > 0) amt *= 1.25;
    if (src && S.buff[src.team] > S.t) amt *= 1.15;
    t.hp -= amt; t.flash = 0.1; t.last = src || null;
    if (t.dmgBy && src && src.viewer) { t.dmgBy.set(src.viewer, (t.dmgBy.get(src.viewer) || 0) + amt); src.viewer.dmgBoss += amt; }
    floatDmg(t, amt, col);
    if (t.hp <= 0) kill(t, src);
  }
  function heal(t, amt, src) {
    if (!t.alive) return;
    const a = Math.min(amt, t.max - t.hp); if (a <= 0) return;
    t.hp += a;
    if (src && src.viewer && src !== t) src.viewer.support += a / 12;
    if (Math.random() < 0.35) text(t.x, headY(t) - 4, "+" + Math.round(a), "#8dffb8", 17, 0.8);
  }
  function kill(t, src) {
    t.alive = false; t.hp = 0; t.anim = "death"; t.at = 0; t.deathT = 0; t.atk_ = null;
    S.deaths++;
    if (src && src.viewer) { src.viewer.kills += t.kind === "boss" ? 15 : t.kind === "champ" ? 3 : 1; }
    if (t.viewer && t.viewer.hero === t) t.viewer.respawnAt = S.t + 6;
    if (t.kind === "boss") bossDown(t);
  }
  function damageKeep(i, amt, src) {
    const k = S.keep[i]; if (S.roundOver || k.hp <= 0) return;
    k.hp = Math.max(0, k.hp - amt); k.flash = 0.12;
    if (src && src.viewer) src.viewer.support += amt / 400;
    if (Math.random() < 0.25) text((i === 0 ? L.frontX[0] - 80 : L.frontX[1] + 80) + rnd(-20, 20), L.keepBaseY - rnd(60, 260), Math.round(amt), "#ffc77a", 20, 0.8);
    if (k.hp <= 0) endRound(1 - i);
  }
  function endRound(winner) {
    S.roundOver = 7; S.wins[winner]++;
    JV.banner && JV.banner(TEAM[1 - winner].name + " KEEP HAS FALLEN", TEAM[winner].name + " WINS ROUND " + S.round, TEAM[winner].col, 9);
    for (let i = 0; i < 14; i++) addFx({ k: "txt", x: L.frontX[1 - winner] + rnd(-60, 60), y: L.keepBaseY - rnd(0, 400), s: "BOOM", col: "#ffb060", size: 30, life: 1.2, vy: -60, t: -i * 0.07 });
    S.shake = 24; S.flash = 0.8; S.flashCol = "#ffd9a0";
    for (let i = 0; i < 14; i++) spr("fire_impact", L.frontX[1 - winner] + rnd(-100, 100), L.keepBaseY - rnd(0, 480), { sc: rnd(1.2, 2.2) });
  }
  function resetRound() {
    S.units.length = 0; S.proj.length = 0; S.falls.length = 0; S.boss = null; S.bossQueue.length = 0;
    S.keep[0].hp = S.keep[0].max; S.keep[1].hp = S.keep[1].max; S.round++; S.roundOver = 0; S.roundT = 0; S.buff = [0, 0]; S.shield = [0, 0];
    let i = 0;
    for (const v of S.viewers.values()) {
      v.hero = null;
      if (v.bot) continue;
      if (S.t - v.seen < 900) { const vv = v; later(0.1 * i++, () => ensureHero(vv, true)); }
    }
    JV.banner && JV.banner("ROUND " + S.round, "Both armies re-form at their keeps", "#ffffff", 6);
  }
  const timers = [];
  function later(d, f) { timers.push({ t: S.t + d, f }); }
  JV.later = later;

  /* projectiles */
  function shoot(e, tg, kind, dmg, splash) {
    const dir = e.face, k = S_(e);
    const x = e.x + dir * 42 * k, y = e.y - FH(e) * k * 0.6;
    const ty = tg.isKeep ? tg.y : chestY(tg);
    S.proj.push({ x, y, tx: tg.x, ty, tgt: tg.isKeep ? null : tg, team: e.team, src: e, dmg, splash: splash || 0, kind, sp: kind === "arrow" ? 620 : 400, t: 0, keep: tg.isKeep ? tg.i : -1 });
  }
  function projHit(p) {
    const col = elemCol[p.kind] || "#fff";
    if (p.keep >= 0) { damageKeep(p.keep, p.dmg, p.src); impactFx(p.kind === "arrow" ? "x" : p.kind, p.x, p.y, 0.6); return; }
    if (p.splash) {
      for (const u of S.units) if (u.alive && u.team !== p.team && Math.abs(u.x - p.x) < p.splash && Math.abs(u.y - (p.y + 40)) < p.splash * 0.9) damage(u, p.dmg * (u === p.tgt ? 1 : 0.6), p.src, col);
      impactFx(p.kind, p.x, p.y, 0.85);
    } else { if (p.tgt && p.tgt.alive) damage(p.tgt, p.dmg, p.src, col); impactFx(p.kind === "arrow" ? "x" : p.kind, p.x, p.y, 0.55); }
  }

  /* ---------------------------------------------------------------- targeting grid */
  let grid = new Map();
  const CELL = 100;
  function buildGrid() {
    grid.clear();
    for (const u of S.units) {
      if (!u.alive || u.hidden) continue;
      const k = ((u.x / CELL) | 0) * 1000 + ((u.y / CELL) | 0);
      const c = grid.get(k); if (c) c.push(u); else grid.set(k, [u]);
    }
  }
  function nearestFoe(e, R) {
    const cx = (e.x / CELL) | 0, cy = (e.y / CELL) | 0, n = Math.ceil(R / CELL);
    let best = null, bd = R * R;
    for (let ix = cx - n; ix <= cx + n; ix++) for (let iy = cy - n; iy <= cy + n; iy++) {
      const c = grid.get(ix * 1000 + iy); if (!c) continue;
      for (const u of c) {
        if (u.team === e.team) continue;
        const dx = u.x - e.x, dy = (u.y - e.y) * 2.4, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = u; }
      }
    }
    return best;
  }
  function woundedAlly(e, R) {
    let best = null, bv = 0.72;
    const cx = (e.x / CELL) | 0, cy = (e.y / CELL) | 0, n = Math.ceil(R / CELL);
    for (let ix = cx - n; ix <= cx + n; ix++) for (let iy = cy - n; iy <= cy + n; iy++) {
      const c = grid.get(ix * 1000 + iy); if (!c) continue;
      for (const u of c) {
        if (u.team !== e.team || u === e || u.kind === "boss") continue;
        const r = u.hp / u.max; if (r < bv && dist2(u.x, u.y * 2.4, e.x, e.y * 2.4) < R * R) { bv = r; best = u; }
      }
    }
    return best;
  }

  /* ---------------------------------------------------------------- unit AI */
  function startAttack(e, tg, o) {
    o = o || {};
    const two = o.two || (UNIT[e.key][7] && Math.random() < (e.kind === "hero" ? 0.22 : 0.3));
    const strip = two && UNIT[e.key][7] ? "attack2" : "attack";
    const holds = strip === "attack2" ? UNIT[e.key][7] : UNIT[e.key][4];
    const speedUp = (e.berserk > 0 ? 1.35 : 1) * (S.buff[e.team] > S.t ? 1.15 : 1) * (e.slow > 0 ? 0.6 : 1);
    const dur = clamp(e.rate * 0.85, 0.5, 1.0) / speedUp;
    const ranged = o.ranged != null ? o.ranged : !e.melee;
    e.atk_ = { t: 0, dur, strip, holds, rel: releaseFrac(holds, ranged ? 4 : 3), tgt: tg, did: false, two: !!two, heal: !!o.heal, burst: o.burst || 0, ranged };
    e.anim = strip; e.at = 0;
    e.face = tg.x >= e.x ? 1 : -1;
  }
  function release(e) {
    const a = e.atk_, tg = a.tgt, k = S_(e);
    const mult = a.two ? 1.45 : 1;
    if (a.heal) { if (tg && tg.alive) { heal(tg, e.atk * 1.8 * mult, e); spr("heal", tg.x, tg.y - 20 * S_(tg), { sc: 0.55 * S_(tg), life: 0.7 }); } return; }
    if (tg.isKeep) {
      if (a.ranged) shoot(e, tg, e.cls === "archer" ? "arrow" : (ELEM[e.key] || "fire"), e.atk * mult * 1.0, 0);
      else { damageKeep(tg.i, e.atk * mult * 1.1, e); spr("hit_spark", tg.x, e.y - 40 * k, { sc: 0.7 }); }
      return;
    }
    if (!tg.alive) return;
    if (!a.ranged) {
      if (Math.abs(tg.x - e.x) < e.reach * 1.9 + 30) {
        damage(tg, e.atk * mult, e);
        spr("hit_spark", tg.x - e.face * 8, chestY(tg), { sc: 0.55 + (e.kind === "boss" ? 0.5 : 0), flip: e.face });
        if (e.kind === "boss") bossSlam(e);
      }
    } else {
      const el = ELEM[e.key];
      if (e.cls === "archer" || (!el && e.kind !== "boss")) shoot(e, tg, "arrow", e.atk * mult, 0);
      else shoot(e, tg, el || "fire", e.atk * mult, e.kind === "boss" ? 120 : e.cls === "mage" ? 50 : 0);
      if (el && e.kind !== "boss") impactFx(el === "heal" ? "x" : el, e.x + e.face * 38 * k, e.y - FH(e) * k * 0.6, 0.25);
    }
  }
  function bossSlam(e) {
    const r = 200 * S_(e) / 1.6;
    ring(e.x + e.face * 90, e.y - 4, 20, r, "#ffd89a", 0.4, 7);
    let hit = 0;
    for (const u of S.units) if (u.alive && u.team !== e.team && Math.abs(u.x - (e.x + e.face * 90)) < r && Math.abs(u.y - e.y) < r * 0.55 && hit < 14) { damage(u, e.atk * 0.55, e); hit++; }
    S.shake = Math.max(S.shake, 7);
  }
  function stepUnit(e, dt) {
    e.at += dt;
    if (e.flash > 0) e.flash -= dt;
    if (e.bubT > 0) e.bubT -= dt;
    if (!e.alive) { e.deathT += dt; return; }
    if (e.slow > 0) e.slow -= dt; if (e.berserk > 0) e.berserk -= dt; if (e.shield > 0) e.shield -= dt;
    if (e.life && S.t - e.born > e.life && e.kind === "boss") { bossLeaves(e); return; }
    e.cd -= dt;
    // attack in progress
    if (e.atk_) {
      const a = e.atk_; a.t += dt;
      if (!a.did && a.t / a.dur >= a.rel) { a.did = true; release(e); if (a.burst) burstNova(e, a.burst); }
      if (a.t >= a.dur) { e.atk_ = null; e.cd = Math.max(0.05, e.rate * (e.berserk > 0 ? 0.6 : 1) * (e.slow > 0 ? 1.5 : 1) * (S.buff[e.team] > S.t ? 0.85 : 1) - a.dur * 0.5); e.anim = "idle"; e.at = 0; }
      return;
    }
    // choose target
    e.rt -= dt;
    if (e.rt <= 0 || (e.tgt && !e.tgt.alive)) {
      e.rt = 0.25 + Math.random() * 0.2;
      let tg = null;
      const aggro = e.kind === "boss" ? 900 : e.melee ? 520 : e.range + 120;
      tg = nearestFoe(e, aggro);
      const boss = S.boss;
      if (boss && boss.alive && e.team !== boss.team && e.kind !== "boss") {
        if (!tg || (tg !== boss && dist2(tg.x, tg.y * 2.4, e.x, e.y * 2.4) > 150 * 150)) tg = boss;
      }
      e.tgt = tg;
    }
    let tg = e.tgt, vx = 0, vy = 0, mode = "idle";
    const k = S_(e), spd = e.spd * (e.berserk > 0 ? 1.35 : 1) * (S.buff[e.team] > S.t ? 1.1 : 1) * (e.slow > 0 ? 0.5 : 1) * clamp(k, 0.8, 1.3);
    const R = e.melee ? e.reach * 1 : e.range;
    // healers tend the wounded first
    if (CLS[e.cls] && CLS[e.cls].healer && e.kind === "hero" && e.healcd <= 0) {
      const ally = woundedAlly(e, e.range);
      if (ally) { e.healcd = 2.4; if (e.cd <= 0) { startAttack(e, ally, { heal: true, ranged: true }); return; } }
    }
    e.healcd -= dt;
    if (tg && tg.alive) {
      const dx = tg.x - e.x, dy = tg.y - e.y, adx = Math.abs(dx);
      const reach = e.melee ? R + (tg.kind === "boss" ? 70 * S_(tg) : 0) : R;
      if (adx <= reach && Math.abs(dy) < (e.melee ? 46 * k : 150)) {
        e.face = dx >= 0 ? 1 : -1;
        if (!e.melee && adx < R * 0.38 && e.kind === "hero") { vx = -Math.sign(dx) * spd * 0.7; mode = "walk"; if (e.cd <= 0) { startAttack(e, tg); return; } }
        else if (e.cd <= 0) { startAttack(e, tg); return; }
      } else {
        if (e.kind === "boss" && adx < 560 && adx > reach * 1.4 && e.cd <= 0 && Math.random() < dt * 0.7) { startAttack(e, tg, { ranged: true, two: true }); return; }
        vx = Math.sign(dx) * spd; mode = "walk"; e.face = dx >= 0 ? 1 : -1;
      }
      vy = clamp(dy * 1.4, -60, 60) * (e.melee ? 1 : 0.35);
    } else {
      // march on the enemy keep
      const ei = 1 - e.team, fx = L.frontX[ei];
      if (e.team === 2) { vx = Math.sign(L.W / 2 - e.x) * spd * (Math.abs(L.W / 2 - e.x) > 60 ? 1 : 0); mode = vx ? "walk" : "idle"; }
      else {
        const stand = e.melee ? 52 : Math.min(e.range * 0.8, 300);
        const goal = fx + (ei === 1 ? -stand : stand), dx = goal - e.x;
        if (Math.abs(dx) > 14) { vx = Math.sign(dx) * spd; mode = "walk"; e.face = dx >= 0 ? 1 : -1; }
        else {
          e.face = ei === 1 ? 1 : -1;
          if (e.cd <= 0 && S.keep[ei].hp > 0) { startAttack(e, { isKeep: true, i: ei, x: fx, y: L.keepBaseY - 50 }, { ranged: !e.melee }); return; }
        }
      }
    }
    // separation so armies fan out across the lanes instead of stacking
    const cx = (e.x / CELL) | 0, cy = (e.y / CELL) | 0;
    let px = 0, py = 0; const rad = 40 * k;
    for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iy = cy - 1; iy <= cy + 1; iy++) {
      const c = grid.get(ix * 1000 + iy); if (!c) continue;
      for (const u of c) {
        if (u === e) continue;
        const ddx = e.x - u.x, ddy = (e.y - u.y) * 1.9, d = Math.sqrt(ddx * ddx + ddy * ddy);
        if (d < rad && d > 0.01) { const f = (1 - d / rad); px += (ddx / d) * f; py += (ddy / d) * f; }
        else if (d <= 0.01) { px += rnd(-1, 1); py += rnd(-1, 1); }
      }
    }
    vx += px * 28; vy += py * 38;
    e.x = clamp(e.x + vx * dt, L.frontX[0] - 42, L.frontX[1] + 42);
    e.y = clamp(e.y + vy * dt, L.laneTop - 6, L.laneBot + 6);
    if (e.anim !== mode && !e.atk_) { e.anim = mode; e.at = 0; }
  }

  /* ---------------------------------------------------------------- skills */
  function foes(team) { return S.units.filter((u) => u.alive && u.team !== team && u.hidden !== true); }
  function allies(team) { return S.units.filter((u) => u.alive && u.team === team && u.kind !== "boss"); }
  function enemyCenter(team) {
    const f = foes(team).filter((u) => u.kind !== "boss");
    if (!f.length) return { x: L.W / 2, y: (L.laneTop + L.laneBot) / 2 };
    let x = 0, y = 0; for (const u of f) { x += u.x; y += u.y; } return { x: x / f.length, y: y / f.length };
  }
  function fall(o) { S.falls.push(Object.assign({ t: 0, life: 0.7 }, o)); }
  function areaDmg(team, x, y, rx, ry, dmg, src, col, slow) {
    let n = 0;
    for (const u of S.units) if (u.alive && u.team !== team && Math.abs(u.x - x) < rx && Math.abs(u.y - y) < ry) { damage(u, dmg * (u.kind === "boss" ? 0.5 : 1), src, col); if (slow) u.slow = slow; n++; }
    return n;
  }
  function creditAs(v, team) { return { viewer: v, team, kind: "skill", berserk: 0 }; }
  function doSkill(id, team, v, power) {
    power = power || 1;
    const src = creditAs(v, team), col = SK[id].col, ec = enemyCenter(team);
    S.flash = Math.max(S.flash, 0.22); S.flashCol = col;
    switch (id) {
      case "meteor": {
        const tgts = foes(team); const n = Math.round(6 + 4 * power);
        for (let i = 0; i < n; i++) later(i * 0.12, () => {
          const t = tgts.length ? pick(tgts) : null; const x = t && t.alive ? t.x + rnd(-40, 40) : ec.x + rnd(-250, 250), y = t && t.alive ? t.y : rnd(L.laneTop, L.laneBot);
          fall({ x: x - 160, y: -80, tx: x, ty: y, type: "meteor", dmg: 85 * power, team, src, r: 120 });
        });
        break;
      }
      case "lightning": {
        const t = foes(team).sort(() => Math.random() - 0.5).slice(0, Math.round(7 + 4 * power));
        t.forEach((u, i) => later(i * 0.09, () => { if (!u.alive) return; bolt(u.x + rnd(-40, 40), -40, u.x, u.y - 40, col); damage(u, 110 * power, src, col); impactFx("lightning", u.x, u.y - 30, 0.9); areaDmg(team, u.x, u.y, 70, 50, 40 * power, src, col); }));
        S.shake = Math.max(S.shake, 8);
        break;
      }
      case "frost": {
        ring(ec.x, ec.y, 20, 420, col, 0.8, 10);
        later(0.12, () => { areaDmg(team, ec.x, ec.y, 420, 330, 70 * power, src, col, 4.5); for (let i = 0; i < 9; i++) impactFx("ice", ec.x + rnd(-380, 380), ec.y + rnd(-220, 220), 1.0); });
        break;
      }
      case "holy": {
        const A = allies(team);
        S.shield[team] = S.t + 5;
        ring(L.W * (team ? 0.7 : 0.3), L.keepBaseY - 80, 30, 520, col, 0.8, 10);
        A.slice(0, 40).forEach((u, i) => { later(i * 0.015, () => { if (!u.alive) return; heal(u, u.max * 0.45 * Math.min(1.6, power), src); spr("heal", u.x, u.y - 25 * S_(u), { sc: 0.55 * S_(u), life: 0.8 }); }); });
        break;
      }
      case "arrow": arrowRain(team, src, Math.round(34 * power), 44, 0.9 * power, ec); break;
      case "soul": {
        const f = foes(team).slice(0, 30);
        f.forEach((u, i) => later(i * 0.05, () => { if (!u.alive) return; impactFx("dark", u.x, u.y - 30, 0.85); damage(u, 75 * power, src, col); const a = allies(team); if (a.length) heal(pick(a), 55 * power, src); }));
        ring(ec.x, ec.y, 20, 360, col, 0.8, 9);
        break;
      }
    }
  }
  function arrowRain(team, src, n, r, power, ec) {
    ec = ec || enemyCenter(team);
    for (let i = 0; i < n; i++) later(i * 0.035, () => {
      const x = clamp(ec.x + rnd(-320, 320), L.frontX[0], L.frontX[1]), y = rnd(L.laneTop, L.laneBot);
      fall({ x: x - 70, y: y - 520, tx: x, ty: y, type: "arrow", dmg: 26 * power, team, src, r, life: 0.5 });
    });
  }
  function berserkTeam(team, dur) { for (const u of S.units) if (u.alive && u.team === team) u.berserk = Math.max(u.berserk, dur); S.buff[team] = S.t + dur; }
  function burstNova(e, power) {
    const k = S_(e), r = 150 + power * 10;
    ring(e.x, e.y - 20, 12, r, "#fff2b0", 0.5, 9);
    ring(e.x, e.y - 20, 6, r * 0.7, TEAM[e.team].col, 0.45, 6);
    spr(ELEM[e.key] ? { fire: "fire_impact", ice: "ice_impact", lightning: "lightning_impact", poison: "poison_impact", dark: "dark_impact", heal: "heal" }[ELEM[e.key]] : "hit_spark", e.x, e.y - 30 * k, { sc: 1.2 * k });
    areaDmg(e.team, e.x, e.y, r, r * 0.7, (45 + 16 * e.lvl) * (1 + 0.1 * power), e.viewer ? creditAs(e.viewer, e.team) : e, "#fff2b0");
    S.shake = Math.max(S.shake, 5);
  }
  /* class ultimate via !ult */
  function classUlt(v, e) {
    const id = { warrior: "war", mage: "meteor", archer: "arrow", druid: "holy" }[e.cls];
    const sk = id === "war" ? { name: "WAR CRY", col: "#ffb347" } : SK[id];
    JV.ultBanner && JV.ultBanner(v.name, sk.name, e.team, e.key);
    v.support += 6;
    if (id === "war") {
      berserkTeam(e.team, 7); ring(e.x, e.y - 10, 20, 520, sk.col, 0.7, 12); S.shake = 10; S.flash = 0.25; S.flashCol = sk.col;
      areaDmg(e.team, e.x, e.y, 360, 260, 80 + 15 * e.lvl, creditAs(v, e.team), sk.col);
      for (const u of allies(e.team)) if (Math.abs(u.x - e.x) < 520) heal(u, u.max * 0.2, e);
    } else doSkill(id, e.team, v, 1 + Math.min(1.2, e.lvl * 0.08));
  }

  /* likes: every batch of 15 = a support drop credited to the viewer */
  const LIKE_BATCH = 15;
  function likeDrop(v, team, n) {
    const type = v.likeN++ % 3;
    const src = creditAs(v, team);
    v.support += 5;
    const col = type === 0 ? "#7dffb5" : type === 1 ? "#e8d9a8" : "#ff6a4a";
    const name = type === 0 ? "HEALING RAIN" : type === 1 ? "ARROW VOLLEY" : "BERSERK AURA";
    JV.banner && JV.banner(v.name, name + "  (" + n * LIKE_BATCH + " likes)", col, 3, TEAM[team].col);
    if (type === 0) {
      const A = allies(team), cx = L.W * (team ? 0.68 : 0.32);
      for (let i = 0; i < 26; i++) mote(cx + rnd(-300, 300), rnd(L.laneTop - 200, L.laneTop), rnd(-8, 8), rnd(220, 380), "#8dffb8", 1.6, rnd(2, 4));
      for (const u of A) { heal(u, u.max * 0.16 * n, src); if (Math.random() < 0.3) spr("heal", u.x, u.y - 20 * S_(u), { sc: 0.4 * S_(u), life: 0.6 }); }
    } else if (type === 1) arrowRain(team, src, 16 * n, 36, 0.8);
    else { berserkTeam(team, 8); ring(L.frontX[team] + (team ? 80 : -80), L.keepBaseY, 20, 420, col, 0.7, 9); }
  }

  /* ---------------------------------------------------------------- bosses / champions */
  function summonChampion(v, team, coins, repeat) {
    const idx = clamp(Math.floor(Math.log(coins / 5 + 1) * 3.2), 0, CHAMPS.length - 1);
    const key = CHAMPS[clamp(idx + ((Math.random() * 2) | 0), 0, CHAMPS.length - 1)];
    const p = 1 + 0.35 * (repeat - 1);
    const e = spawn({ name: v.name + "'s " + CH_NAME[key], team, cls: "warrior", key, kind: "champ", viewer: v, big: 1.35 + Math.min(0.5, coins / 400), maxBase: (650 + coins * 22) * p, atkBase: (34 + coins * 0.55) * Math.sqrt(p), lvl: 1 });
    entryFx(e); ring(e.x, e.y, 10, 140, "#ffd23f", 0.6, 9); e.ring = 1;
    S.shake = Math.max(S.shake, 6);
    return { e, key };
  }
  function summonTitan(v, team, coins, repeat, giftName) {
    if (S.boss && S.boss.alive) { S.bossQueue.push({ v, team, coins, repeat, giftName }); JV.banner && JV.banner(v.name, "TITAN QUEUED  (" + coins + " coins)", "#ffd23f", 7); return; }
    const tier = coins >= 5000 ? 2 : coins >= 500 ? 1 : 0;
    const key = pick(TITANS[tier]);
    const hero = ensureHero(v, true); if (hero) { hero.hidden = true; hero.alive = false; hero.deathT = 9; v.respawnAt = 1e9; }
    const mult = 1 + 0.25 * (repeat - 1);
    const hp = clamp(5200 + coins * 20, 5200, 85000) * mult * (1 + 0.012 * S.units.filter((u) => u.alive).length);
    const b = spawn({ name: v.name, team: 2, cls: "warrior", key, kind: "boss", viewer: v, big: 2.15 + tier * 0.25, maxBase: hp, atkBase: 55 + Math.min(140, coins * 0.12) * mult, x: L.W / 2 + (team ? 200 : -200), y: (L.laneTop + L.laneBot) / 2, life: 95 });
    b.title = CH_NAME[key].toUpperCase(); b.origTeam = team; b.coins = coins;
    S.boss = b; v.support += coins / 4;
    ring(b.x, b.y, 20, 600, "#ffd23f", 0.9, 14); ring(b.x, b.y, 10, 380, "#fff", 0.7, 8);
    S.shake = 26; S.flash = 0.7; S.flashCol = "#ffe9a0";
    JV.banner && JV.banner(v.name + " BECAME A TITAN", giftName + " x" + repeat + " -> " + CH_NAME[key] + "  (" + Math.round(hp) + " HP)", "#ffd23f", 10);
    JV.bossIntro && JV.bossIntro(b);
    areaDmg(2, b.x, b.y, 460, 420, 60, b, "#ffd9a0");
  }
  function releaseHero(v, team, bonus) {
    v.hero = null; v.respawnAt = 0; v.team = v.team >= 0 ? v.team : team; v.lvl = (v.lvl || 1) + bonus;
    ensureHero(v, true);
  }
  function bossDown(b) {
    const v = b.viewer, top = [...b.dmgBy.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3);
    JV.banner && JV.banner("TITAN DEFEATED", top.length ? "Top damage: " + top.map((t) => t[0].name).join(", ") : "The raid boss falls", "#ffd23f", 10);
    for (const [vw, d] of top) vw.support += d / 100;
    S.shake = 20; S.flash = 0.6; S.flashCol = "#fff";
    for (let i = 0; i < 8; i++) spr("fire_impact", b.x + rnd(-120, 120), b.y - rnd(0, 180), { sc: rnd(1.2, 2) });
    if (v) later(1.3, () => { releaseHero(v, b.origTeam, 2); text(v.hero ? v.hero.x : b.x, b.y - 100, "TITAN FORM ENDED +2 LV", "#ffd23f", 26, 1.6); });
    later(1.4, () => { S.boss = null; nextTitan(); });
  }
  function bossLeaves(b) {
    b.alive = false; b.deathT = 9; S.boss = null;
    JV.banner && JV.banner("TITAN RETREATS", b.name + " returns to the fight", "#ffd23f", 8);
    if (b.viewer) releaseHero(b.viewer, b.origTeam, 1);
    nextTitan();
  }
  function nextTitan() { const q = S.bossQueue.shift(); if (q) later(0.6, () => summonTitan(q.v, q.team, q.coins, q.repeat, q.giftName)); }

  /* ---------------------------------------------------------------- events */
  const FALLBACK_COINS = { rose: 1, gg: 1, tiktok: 1, "heart me": 1, "finger heart": 5, doughnut: 30, "hand hearts": 100, galaxy: 1000, lion: 29999, universe: 34999, "tiktok universe": 34999 };
  JV.coinsOf = function (ev) {
    let d = +ev.diamonds || 0;
    if (!d) d = FALLBACK_COINS[String(ev.giftName || "").toLowerCase()] || 1;
    return d;
  };
  function say(e, s) { if (!e) return; e.bubble = String(s).slice(0, 34); e.bubT = 3.2; }
  function handleChat(v, ev) {
    const raw = String(ev.text || "").trim(), low = raw.toLowerCase();
    const first = low.split(/\s+/)[0];
    let e = v.hero && v.hero.alive ? v.hero : null;
    if (first[0] === "!") {
      const c = first.slice(1);
      if (c === "join") { if (e) text(e.x, headY(e) - 20, "already in!", "#fff", 18); else { e = ensureHero(v, true); if (e) text(e.x, headY(e) - 20, "JOINED " + TEAM[e.team].name, TEAM[e.team].col, 22); } return; }
      if (c === "red" || c === "blue") {
        const nt = c === "red" ? 1 : 0;
        if (v.team === nt && e) { text(e.x, headY(e) - 20, "already " + c, "#fff", 18); return; }
        v.team = nt; if (e) { e.alive = false; e.deathT = 9; } v.hero = null; e = ensureHero(v, true); if (e) text(e.x, headY(e) - 20, "-> " + TEAM[nt].name, TEAM[nt].col, 22); return;
      }
      if (CLS[c]) {
        v.cls = c; v.pref = null;
        if (e) {
          const ratio = e.hp / e.max; e.cls = c; e.key = heroKey(c); v.pref = e.key; stats(e); e.hp = e.max * ratio; e.atk_ = null; e.anim = "idle";
          ring(e.x, e.y - 20, 8, 70, CLS[c].col, 0.5, 6); text(e.x, headY(e) - 20, c.toUpperCase(), CLS[c].col, 22);
        } else { e = ensureHero(v, true); if (e) text(e.x, headY(e) - 20, c.toUpperCase(), CLS[c].col, 22); }
        return;
      }
      if (c === "ult") {
        e = e || ensureHero(v, true); if (!e) return;
        const cd = 40 - (S.t - v.ultAt);
        if (cd > 0) { text(e.x, headY(e) - 20, "ULT " + Math.ceil(cd) + "s", "#aaa", 18); return; }
        v.ultAt = S.t; classUlt(v, e); return;
      }
      if (c === "heal") {
        e = e || ensureHero(v, true); if (!e) return;
        const cd = 18 - (S.t - v.healAt);
        if (cd > 0) { text(e.x, headY(e) - 20, "HEAL " + Math.ceil(cd) + "s", "#aaa", 18); return; }
        v.healAt = S.t; ring(e.x, e.y - 20, 10, 280, "#8dffb8", 0.6, 8);
        for (const u of allies(e.team)) if (dist2(u.x, u.y * 2, e.x, e.y * 2) < 280 * 280) { heal(u, u.max * 0.28, e); spr("heal", u.x, u.y - 25 * S_(u), { sc: 0.45 * S_(u), life: 0.6 }); }
        heal(e, e.max * 0.15, e); v.support += 3; return;
      }
    }
    if (!e) { e = ensureHero(v, true); }
    if (e) say(e, raw);
  }
  function handle(ev) {
    S.evCount++;
    const v = viewerFor(ev.user);
    switch (ev.type) {
      case "member": { const e = ensureHero(v, true); if (e) text(e.x, headY(e) - 16, "welcome " + v.name, "#fff", 17, 1.2); break; }
      case "chat": handleChat(v, ev); break;
      case "like": {
        const e = ensureHero(v, true); const n = Math.max(1, +ev.likeCount || 1);
        v.likeAcc += n; let b = 0;
        while (v.likeAcc >= LIKE_BATCH && b < 3) { v.likeAcc -= LIKE_BATCH; b++; }
        if (e && n >= 3) text(e.x, headY(e) - 14, "+" + n + " likes", "#ff7fb0", 17, 0.9);
        for (let i = 0; i < b; i++) later(i * 0.35, () => likeDrop(v, e ? e.team : v.team, 1));
        break;
      }
      case "follow": case "share": {
        const e = ensureHero(v, true), team = e ? e.team : v.team, share = ev.type === "share";
        const n = share ? 2 : 1;
        for (let i = 0; i < n; i++) {
          capacity();
          const cls = share ? pick(["archer", "mage"]) : pick(["warrior", "warrior", "druid"]);
          const u = spawn({ name: v.name + (share ? " (SHARE)" : " (FOLLOW)"), team, cls, key: heroKey(cls), kind: "hero", viewer: v, elite: true, lvl: 4 + (v.lvl || 1), big: 1.12 });
          u.bot = false; u.ring = 1; entryFx(u); ring(u.x, u.y, 8, 120, "#ffd23f", 0.6, 8);
        }
        v.support += 6 * n;
        JV.banner && JV.banner(v.name + (share ? " SHARED" : " FOLLOWED"), share ? "2 elite reinforcements join the " + TEAM[team].name + " army" : "An elite guard joins the " + TEAM[team].name + " army", "#ffd23f", 5, TEAM[team].col);
        break;
      }
      case "gift": {
        const coins = JV.coinsOf(ev), rep = Math.max(1, Math.min(99, +ev.repeat || 1)), gname = ev.giftName || "Gift";
        const e = ensureHero(v, true), team = e ? e.team : (v.team >= 0 ? v.team : 0);
        v.gifts += coins * rep; v.support += coins * rep * 0.25;
        if (coins >= 100) { summonTitan(v, team, coins, rep, gname); break; }
        if (coins >= 5) {
          const n = Math.min(3, Math.ceil(rep / 3));
          let ck = null; for (let i = 0; i < n; i++) ck = summonChampion(v, team, coins, rep);
          const skill = SKILLS[(hashStr(gname) + Math.floor(coins / 10)) % SKILLS.length];
          JV.banner && JV.banner(v.name + " sent " + gname + (rep > 1 ? " x" + rep : ""), "CHAMPION: " + CH_NAME[ck.key] + (n > 1 ? " x" + n : ""), "#ffd23f", 7, TEAM[team].col);
          JV.ultBanner && JV.ultBanner(v.name, skill.name, team, e ? e.key : ck.key);
          later(0.5, () => doSkill(skill.id, team, v, 1 + Math.min(1.5, coins / 60) + 0.15 * (rep - 1)));
          break;
        }
        // 1-coin tier: full heal + levels + secondary burst, scaled by the combo
        if (e) {
          e.hp = e.max; e.lvl = Math.min(40, e.lvl + rep); v.lvl = e.lvl; const r = e.hp / e.max; stats(e); e.hp = e.max * r; e.hp = e.max;
          const col = /rose/i.test(gname) ? "#ff7fb0" : "#ffe08a";
          for (let i = 0; i < 12 + rep; i++) mote(e.x + rnd(-30, 30), e.y - rnd(0, 80), rnd(-60, 60), -rnd(60, 160), col, 1.0, rnd(3, 5));
          spr("heal", e.x, e.y - 30 * S_(e), { sc: 0.8 * S_(e), life: 0.9 });
          e.cd = 0; startAttack(e, nearestFoe(e, 900) || { isKeep: true, i: 1 - e.team, x: L.frontX[1 - e.team], y: L.keepBaseY - 50 }, { two: true, burst: 2 + rep, ranged: !e.melee });
          text(e.x, headY(e) - 22, "LV " + e.lvl, col, 26, 1.4);
        }
        JV.banner && JV.banner(v.name + " sent " + gname + (rep > 1 ? " x" + rep : ""), "FULL HEAL  +" + rep + " LEVEL  BURST" + (rep >= 5 ? "  COMBO!" : ""), /rose/i.test(gname) ? "#ff7fb0" : "#ffe08a", rep >= 5 ? 6 : 4, TEAM[team].col);
        break;
      }
    }
  }
  function hashStr(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  /* public: queue-based so a flood of chat never stalls a frame */
  JV.event = function (ev) { if (S.queue.length < 4000) S.queue.push(ev); };

  /* ---------------------------------------------------------------- bots */
  let botT = 0, botSeq = 0;
  function stepBots(dt) {
    if (!CFG.bots) { return; }
    botT -= dt; if (botT > 0) return; botT = 0.9;
    const humans = [0, 0];
    for (const u of S.units) if (u.alive && u.kind !== "boss" && !u.bot) humans[u.team] = (humans[u.team] || 0) + 1;
    let bots = [0, 0], total = 0;
    for (const u of S.units) { if (u.alive && u.bot) bots[u.team]++; if (u.alive) total++; }
    for (let t = 0; t < 2; t++) {
      const want = Math.max(2, CFG.botCount - Math.floor(humans[t] * 0.7));
      if (bots[t] < want && total < MAXU - 10) {
        const name = "AI " + BOT_NAMES[(botSeq++) % BOT_NAMES.length];
        const v = { id: "bot:" + name + botSeq, name, team: t, cls: pick(Object.keys(CLS)), lvl: 1 + ((Math.random() * 3) | 0), kills: 0, support: 0, dmgBoss: 0, hero: null, respawnAt: 0, seen: S.t, ultAt: -99, healAt: -99, likeAcc: 0, likeN: 0, bot: true, gifts: 0 };
        S.viewers.set(v.id, v);
        ensureHero(v, true);
      }
    }
    for (const [id, v] of S.viewers) if (v.bot && (!v.hero || !v.hero.alive) && S.t - v.seen > 5) S.viewers.delete(id); // forget fallen bots
    // bots occasionally use class ultimates so the field stays lively
    if (Math.random() < 0.08) { const b = pick(S.units.filter((u) => u.alive && u.bot && u.kind === "hero")); if (b && b.viewer) { b.viewer.ultAt = S.t; classUlt(b.viewer, b); } }
  }
  /* demo crowd for offline testing: fake viewers chat, like, follow, gift */
  let demoT = 0, demoSeq = 0;
  function stepDemo(dt) {
    if (!CFG.demo) return;
    demoT -= dt; if (demoT > 0) return; demoT = rnd(0.25, 0.9);
    const names = ["maya", "jin", "kai_x", "bluefox", "Lumi", "neo99", "tess", "orbit", "quartz", "pip", "rowan", "sky"];
    const u = { id: "demo:" + pick(names) + ((Math.random() * 14) | 0), name: pick(names) + ((Math.random() * 14) | 0) };
    const r = Math.random();
    if (r < 0.5) JV.event({ type: "chat", user: u, text: pick(["gg", "go blue!", "!join", "!red", "!blue", "!mage", "!archer", "!warrior", "!druid", "!ult", "!heal", "lets go", "nice"]) });
    else if (r < 0.75) JV.event({ type: "like", user: u, likeCount: (5 + Math.random() * 25) | 0 });
    else if (r < 0.82) JV.event({ type: "follow", user: u });
    else if (r < 0.86) JV.event({ type: "share", user: u });
    else if (r < 0.95) JV.event({ type: "gift", user: u, giftName: pick(["Rose", "GG", "Rose"]), diamonds: 1, repeat: pick([1, 1, 3, 10]) });
    else if (r < 0.985) JV.event({ type: "gift", user: u, giftName: pick(["Doughnut", "Finger Heart", "Hat and Mustache"]), diamonds: pick([5, 30, 99]), repeat: 1 });
    else JV.event({ type: "gift", user: u, giftName: "Galaxy", diamonds: 1000, repeat: 1 });
  }

  /* ---------------------------------------------------------------- update */
  function step(dt) {
    if (S.paused) return;
    dt *= S.speed;
    S.t += dt; S.roundT += dt;
    // timers
    for (let i = timers.length - 1; i >= 0; i--) if (timers[i].t <= S.t) { const f = timers[i].f; timers.splice(i, 1); try { f(); } catch (e) { console.error(e); } }
    // events (bounded per frame)
    for (let n = 0; n < 60 && S.queue.length; n++) { try { handle(S.queue.shift()); } catch (e) { console.error(e); window.__jvErr = window.__jvErr || String(e && e.stack || e); } }
    if (S.roundOver) { S.roundOver -= dt; if (S.roundOver <= 0) resetRound(); }
    stepBots(dt); stepDemo(dt);
    // viewer respawns
    for (const v of S.viewers.values()) if (v.hero && !v.hero.alive && !v.hero.hidden && S.t >= v.respawnAt && v.respawnAt > 0 && S.t - v.seen < 1500 && !S.roundOver) { v.hero = null; ensureHero(v, true); }
    buildGrid();
    for (const u of S.units) stepUnit(u, dt);
    for (let i = S.units.length - 1; i >= 0; i--) { const u = S.units[i]; if (!u.alive && u.deathT > 1.9) S.units.splice(i, 1); }
    // projectiles
    for (let i = S.proj.length - 1; i >= 0; i--) {
      const p = S.proj[i]; p.t += dt;
      if (p.tgt && p.tgt.alive) { p.tx = p.tgt.x; p.ty = chestY(p.tgt); }
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), st = p.sp * dt;
      if (d <= st + 10 || p.t > 3) { p.x = p.tx; p.y = p.ty; projHit(p); S.proj.splice(i, 1); }
      else { p.x += (dx / d) * st; p.y += (dy / d) * st; p.ang = Math.atan2(dy, dx); }
    }
    // falling skill objects (meteors, arrow rain)
    for (let i = S.falls.length - 1; i >= 0; i--) {
      const f = S.falls[i]; f.t += dt;
      if (f.t >= f.life) {
        S.falls.splice(i, 1);
        if (f.type === "meteor") { spr("fire_impact", f.tx, f.ty - 30, { sc: 1.5 }); ring(f.tx, f.ty, 10, f.r, "#ffb060", 0.4, 7); S.shake = Math.max(S.shake, 5); }
        else spr("hit_spark", f.tx, f.ty - 10, { sc: 0.45 });
        const n = areaDmg(f.team, f.tx, f.ty, f.r, f.r * 0.75, f.dmg, f.src, f.type === "meteor" ? "#ffb060" : "#e8d9a8");
      }
    }
    // fx
    for (let i = S.fx.length - 1; i >= 0; i--) {
      const f = S.fx[i]; f.t += dt;
      if (f.k === "mote" || f.k === "txt") { if (f.t > 0) { f.x += (f.vx || 0) * dt; f.y += (f.vy || 0) * dt; } }
      if (f.t >= f.life) S.fx.splice(i, 1);
    }
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 30);
    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 1.6);
    for (const k of S.keep) if (k.flash > 0) k.flash -= dt;
    S.fps = S.fps * 0.95 + (1 / Math.max(0.001, dt / S.speed)) * 0.05;
  }
  JV.step = step;
  JV.units = () => S.units;
  JV.helpers = { ensureHero, handle, classUlt, doSkill, summonTitan, spawn, damage, endRound, S_, SKILLS };

  /* ---------------------------------------------------------------- render */
  function drawUnit(e) {
    const u = UNIT[e.key], k = u[1] * S_(e);
    let name = e.anim, holds, loop = true;
    if (!e.alive) { name = "death"; holds = u[5]; loop = false; }
    else if (name === "walk") holds = u[3];
    else if (name === "attack") holds = u[4];
    else if (name === "attack2") holds = u[7] || u[4];
    else { name = "idle"; holds = u[2]; }
    if (name === "attack" || name === "attack2") { loop = false; }
    const o = stripImg(e.key, name === "attack2" && !u[7] ? "attack" : name);
    const t = (e.atk_ ? e.atk_.t / e.atk_.dur * holds.reduce((a, b) => a + b, 0) / 1000 : e.at) * (name === "walk" ? (e.slow > 0 ? 0.6 : 1) : 1);
    const f = frameAt(holds, t, loop);
    const s = S_(e);
    // ground shadow + team ring
    g.save();
    g.globalAlpha = e.alive ? 1 : Math.max(0, 1 - (e.deathT - 1.1) / 0.7);
    g.fillStyle = "rgba(0,0,0,.33)"; g.beginPath(); g.ellipse(e.x, e.y + 2, 34 * s, 10 * s, 0, 0, 7); g.fill();
    if (e.alive && !e.hidden) {
      const tc = TEAM[e.team] ? TEAM[e.team].col : "#fff";
      g.strokeStyle = tc; g.globalAlpha *= e.elite || e.kind === "champ" || e.ring ? 0.95 : 0.6; g.lineWidth = (e.elite || e.kind === "champ" ? 4 : 2.5) * Math.max(0.8, s);
      g.beginPath(); g.ellipse(e.x, e.y + 2, 31 * s, 9 * s, 0, 0, 7); g.stroke(); g.globalAlpha = 1;
      if (e.berserk > 0) { const gr = g.createRadialGradient(e.x, e.y - 40 * s, 4, e.x, e.y - 40 * s, 64 * s); gr.addColorStop(0, "rgba(255,70,40,.0)"); gr.addColorStop(0.7, "rgba(255,70,40,.28)"); gr.addColorStop(1, "rgba(255,70,40,0)"); g.fillStyle = gr; g.beginPath(); g.arc(e.x, e.y - 40 * s, 64 * s, 0, 7); g.fill(); }
      if (e.shield > 0 || S.shield[e.team] > S.t) { g.strokeStyle = "rgba(150,230,255,.55)"; g.lineWidth = 3; g.beginPath(); g.ellipse(e.x, e.y - 42 * s, 38 * s, 52 * s, 0, 0, 7); g.stroke(); }
    }
    if (o.ok) {
      g.translate(e.x, e.y);
      const fl = e.face * (u[6] ? -1 : 1);
      g.scale(fl * k, k);
      g.drawImage(o.im, f * 220, 0, 220, 180, -90, -170, 220, 180);
      if (e.flash > 0) { g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.55; g.drawImage(o.im, f * 220, 0, 220, 180, -90, -170, 220, 180); }
    } else { g.fillStyle = TEAM[e.team].col; g.fillRect(e.x - 12 * s, e.y - 70 * s, 24 * s, 70 * s); }
    g.restore();
  }
  function drawPlate(e) {
    if (!e.alive || e.hidden) return;
    const s = S_(e), y = headY(e) - 4, tc = TEAM[e.team] ? TEAM[e.team].col : "#fff";
    const w = (e.kind === "boss" ? 120 : 46) * Math.max(0.8, s), hh = e.kind === "boss" ? 7 : 4.5;
    g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(e.x - w / 2 - 1, y - 1, w + 2, hh + 2);
    const r = clamp(e.hp / e.max, 0, 1); g.fillStyle = r > 0.5 ? "#59e07a" : r > 0.25 ? "#f2c94c" : "#ff5a5a"; g.fillRect(e.x - w / 2, y, w * r, hh);
    const fs = Math.round(clamp(15 * Math.sqrt(s) + (e.kind === "boss" ? 6 : 0), 12, 26));
    g.font = "700 " + fs + "px 'Segoe UI', system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "alphabetic";
    const label = (e.kind === "hero" && !e.bot && !e.elite ? "" : "") + e.name + (e.lvl > 1 && e.kind === "hero" ? "  Lv" + e.lvl : "");
    g.lineWidth = 4; g.strokeStyle = "rgba(0,0,0,.85)"; g.strokeText(label, e.x, y - 5);
    g.fillStyle = e.bot ? "rgba(225,230,240,.8)" : (e.elite || e.kind !== "hero") ? "#ffd23f" : tc; g.fillText(label, e.x, y - 5);
    if (e.bubT > 0 && e.bubble) {
      const bt = e.bubble; g.font = "600 " + Math.round(clamp(16 * Math.sqrt(s), 14, 22)) + "px 'Segoe UI', system-ui, sans-serif";
      const tw = g.measureText(bt).width + 16, by = y - 20 - fs;
      g.globalAlpha = Math.min(1, e.bubT * 2); g.fillStyle = "rgba(255,255,255,.93)"; roundRect(e.x - tw / 2, by - 22, tw, 26, 9); g.fill();
      g.fillStyle = "#1a1a2a"; g.fillText(bt, e.x, by - 3); g.globalAlpha = 1;
    }
    if (e.viewer && e.viewer.ultAt + 40 <= S.t && e.kind === "hero" && !e.bot && !e.elite) { g.fillStyle = "rgba(255,214,90," + (0.5 + 0.4 * Math.sin(S.t * 6)) + ")"; g.beginPath(); g.arc(e.x + w / 2 + 6, y + 2, 4, 0, 7); g.fill(); }
  }
  function roundRect(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  JV.roundRect = (...a) => roundRect(...a);
  function drawFx(f, back) {
    if (f.t < 0) return;
    const p = f.t / f.life;
    switch (f.k) {
      case "spr": {
        if ((!!f.back) !== back) return;
        const m = FXM[f.name], o = img("art_v2/vfx/" + f.name + ".png"); if (!o.ok) return;
        const fr = frameAt(m[6], f.t, f.loop), fw = m[0], fh = m[1];
        g.save(); g.translate(f.x, f.y); if (f.ang) g.rotate(f.ang); g.scale(f.sc * f.flip, f.sc);
        g.drawImage(o.im, fr * fw, 0, fw, fh, -m[4], -m[5], fw, fh); g.restore(); break;
      }
      case "ring": if (back) return; g.strokeStyle = f.col; g.globalAlpha = 1 - p; g.lineWidth = f.w * (1 - p * 0.5); g.beginPath(); g.ellipse(f.x, f.y, f.r0 + (f.r1 - f.r0) * Math.sqrt(p), (f.r0 + (f.r1 - f.r0) * Math.sqrt(p)) * 0.5, 0, 0, 7); g.stroke(); g.globalAlpha = 1; break;
      case "mote": if (back) return; g.globalAlpha = 1 - p; g.fillStyle = f.col; g.beginPath(); g.arc(f.x, f.y, f.r, 0, 7); g.fill(); g.globalAlpha = 1; break;
      case "bolt": {
        if (back) return; g.strokeStyle = f.col; g.lineWidth = 5 * (1 - p) + 1.5; g.globalAlpha = 1 - p * 0.6; g.shadowColor = f.col; g.shadowBlur = 16;
        g.beginPath(); g.moveTo(f.x1, f.y1); const n = 9; for (let i = 1; i < n; i++) { const t = i / n; g.lineTo(f.x1 + (f.x2 - f.x1) * t + Math.sin(f.seed + i * 3.1) * 26, f.y1 + (f.y2 - f.y1) * t); } g.lineTo(f.x2, f.y2); g.stroke(); g.shadowBlur = 0; g.globalAlpha = 1; break;
      }
    }
  }
  function drawText(f) {
    if (f.k !== "txt" || f.t < 0) return;
    const p = f.t / f.life; g.globalAlpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
    g.font = "800 " + f.size + "px 'Segoe UI', system-ui, sans-serif"; g.textAlign = "center"; g.lineWidth = 5; g.strokeStyle = "rgba(0,0,0,.85)"; g.strokeText(f.s, f.x, f.y); g.fillStyle = f.col; g.fillText(f.s, f.x, f.y); g.globalAlpha = 1;
  }
  function drawKeeps() {
    for (let i = 0; i < 2; i++) {
      const K = KEEPS[i], m = K.meta, c = K.canvas;
      const hpr = S.keep[i].hp / S.keep[i].max;
      g.save();
      // left keep faces right (enemy is to its right); right keep is mirrored
      const bx = i === 0 ? -10 : L.W + 10, by = L.keepBaseY - m.base + 6;
      g.translate(bx, by); if (i === 1) g.scale(-1, 1);
      if (S.keep[i].flash > 0) g.filter = "brightness(1.5)";
      g.drawImage(c, 0, 0);
      g.filter = "none";
      JV.drawFlag(g, m.flag.x, m.flag.y, TEAM[i].col, 1, S.t);
      for (const tq of m.torches) JV.drawTorch(g, tq.x, tq.y, S.t, tq.x);
      if (hpr < 0.66) { // damage: smoke, then fire
        for (let j = 0; j < m.towers.length; j++) {
          const tw = m.towers[j];
          for (let n = 0; n < 4; n++) { const ph = (S.t * 0.5 + n * 0.25 + j * 0.13) % 1; g.fillStyle = "rgba(40,36,44," + (0.35 * (1 - ph)) + ")"; g.beginPath(); g.arc(tw.x + Math.sin(ph * 6 + j) * 14, tw.y - ph * 120, 12 + ph * 30, 0, 7); g.fill(); }
          if (hpr < 0.33) JV.drawTorch(g, tw.x + Math.sin(j * 5) * 10, tw.y + 10, S.t + j, j + 1);
        }
      }
      g.restore();
    }
  }
  function render() {
    g.save();
    if (S.shake > 0) g.translate(rnd(-S.shake, S.shake) * 0.5, rnd(-S.shake, S.shake) * 0.5);
    g.drawImage(BG, 0, 0);
    JV.drawClouds(g, L, S.t);
    drawKeeps();
    // back fx (sigils) then units y-sorted
    for (const f of S.fx) if (f.k === "spr" && f.back) drawFx(f, true);
    const arr = S.units.slice().sort((a, b) => a.y - b.y);
    for (const u of arr) if (!u.hidden) drawUnit(u);
    for (const u of arr) drawPlate(u);
    for (const f of S.fx) drawFx(f, false);
    // projectiles
    for (const p of S.proj) {
      if (p.kind === "arrow") { g.save(); g.translate(p.x, p.y); g.rotate(p.ang || 0); g.strokeStyle = "#e8d9a8"; g.lineWidth = 3; g.beginPath(); g.moveTo(-22, 0); g.lineTo(10, 0); g.stroke(); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(14, 0); g.lineTo(6, -4); g.lineTo(6, 4); g.fill(); g.restore(); }
      else {
        const nm = p.kind + "_projectile", m = FXM[nm], o = m && img("art_v2/vfx/" + nm + ".png");
        if (o && o.ok) { const fr = frameAt(m[6], p.t, true); g.save(); g.translate(p.x, p.y); g.rotate(p.ang || 0); g.scale(0.6, 0.6); g.drawImage(o.im, fr * m[0], 0, m[0], m[1], -m[4], -m[5], m[0], m[1]); g.restore(); }
        else { g.fillStyle = elemCol[p.kind] || "#fff"; g.beginPath(); g.arc(p.x, p.y, 7, 0, 7); g.fill(); }
      }
    }
    for (const f of S.falls) {
      const p = f.t / f.life, x = f.x + (f.tx - f.x) * p, y = f.y + (f.ty - f.y) * p;
      if (f.type === "meteor") { g.strokeStyle = "rgba(255,150,60,.7)"; g.lineWidth = 12; g.beginPath(); g.moveTo(x - (f.tx - f.x) * 0.2, y - (f.ty - f.y) * 0.2); g.lineTo(x, y); g.stroke(); g.fillStyle = "#ffd28a"; g.beginPath(); g.arc(x, y, 16, 0, 7); g.fill(); g.fillStyle = "#ff7a2a"; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); }
      else { g.save(); g.translate(x, y); g.rotate(Math.atan2(f.ty - f.y, f.tx - f.x)); g.strokeStyle = "#e8d9a8"; g.lineWidth = 3; g.beginPath(); g.moveTo(-24, 0); g.lineTo(10, 0); g.stroke(); g.restore(); }
    }
    for (const f of S.fx) drawText(f);
    // ground target markers for incoming skills
    g.restore();
    if (S.flash > 0) { g.globalAlpha = Math.min(0.5, S.flash * 0.6); g.fillStyle = S.flashCol; g.fillRect(0, 0, L.W, L.H); g.globalAlpha = 1; }
    JV.drawHud && JV.drawHud(g, L, S);
  }
  JV.render = render;

  /* ---------------------------------------------------------------- main loop */
  let last = performance.now(), acc = 0;
  function frame(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000); last = ts;
    try { step(dt); render(); } catch (err) { if (!window.__jvErr) { window.__jvErr = String((err && (err.stack || err.message)) || err); console.error(err); } }
    requestAnimationFrame(frame);
  }
  JV.start = function () { JV.relayout(); last = performance.now(); requestAnimationFrame(frame); };
  JV.setAspect = function (a) { CFG.aspect = a === "landscape" ? "landscape" : "vertical"; JV.relayout(); };
})();
