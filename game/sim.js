/* sim.js - the war: viewers' heroes in two armies (red left, blue right), spread over lanes, with ranged
   units, healers, ultimates, champions, elite squads, support drops and the Titan raid boss.
   Team 0 = red (left castle), 1 = blue (right castle), 2 = Titan (hostile to everyone). */
(function () {
  "use strict";
  const G = window.G, L = G.L, U = G.U;
  const RK = L.unit / .85;                                   // range scale: shorter fields shorten the ranges a little
  const ROLE = {
    warrior: { hp: 1.25, atk: 1.0, rng: 66, spd: 1.0, ranged: 0 },
    mage:    { hp: .8,   atk: 1.3, rng: 270, spd: .85, ranged: 1, proj: "magic" },
    archer:  { hp: .85,  atk: 1.08, rng: 330, spd: .95, ranged: 1, proj: "arrow" },
    druid:   { hp: 1.05, atk: .7,  rng: 240, spd: .9,  ranged: 1, proj: "magic", heal: 1 },
  };
  const COLORS = ["#ff5a4d", "#4d8dff", "#ffd23a"], TEAMNAME = ["RED", "BLUE", "TITAN"];
  G.COLORS = COLORS; G.TEAMNAME = TEAMNAME;
  const ELS = ["fire", "ice", "lightning", "poison", "dark"];
  const BOTNAMES = "Aldric Brynn Corvin Dessa Eldon Fenra Gorak Halvar Isolde Jarek Kestrel Lyra Marrow Nyx Orin Pell Quill Rurik Sable Tamsin Ulric Vesper Wren Xander Yara Zephyr Ashka Bram Cinder Dorn Embris Flint Grim Hollis Ivar Juno Kael Lorn Mira Nok Ozzy Pike Rook Sorrel Thane Una Vex Wick Yorick Zola Bandit_Bob NoobSlayer ChillGuy SirLagsALot PixelWitch DoomFridge Benny_Bits theGoose lilcactus VoidRunner QueenBaklava".split(" ");
  G.botName = () => G.pick(BOTNAMES) + (Math.random() < .5 ? "" : (Math.random() * 99 | 0));

  const R = G.round = { n: 1, over: false, winner: -1, t: 0, kills: new Map(), startedAt: 0 };
  G.titan = null; G.titanQueue = []; G.stats = { kills: 0, spawned: 0 };
  let ID = 1;

  const say = (t, c, ms) => G.ui && G.ui.banner(t, c, ms);
  G.say = say;
  const snd = (ev, o) => G.audio.sfx(ev, o);
  const laneRand = () => L.laneY((Math.random() * L.lanes) | 0) + (Math.random() - .5) * 26;

  /* ---------- stats ---------- */
  function restat(e, keepFrac) {
    const lv = e.level, r = e.role, f = keepFrac ? e.hp / e.maxHp : 1;
    e.size = e.fixedSize || Math.min(1.7, 1 + .05 * (lv - 1));
    e.maxHp = Math.round((100 + 22 * lv) * r.hp * (e.hpMul || 1));
    e.atk = (22 + 5 * lv) * r.atk * (e.atkMul || 1);
    e.hp = Math.max(1, Math.round(e.maxHp * f));
  }
  G.levelUp = function (e, n) {
    n = n || 1; e.level = Math.min(60, e.level + n); restat(e, true);
    e.hp = Math.min(e.maxHp, e.hp + e.maxHp * .3);
    if (e.viewer) { const rec = G.rec(e.name); rec.lvl = Math.max(rec.lvl, e.level); G.dirty(); }
    G.addFx("heal_sigil", e.x, e.y + 6, .7 * e.size * L.unit / .66, { life: 1.1, add: 1 }); snd("level_up");
  };

  function make(o) {
    const u = U[o.key]; if (!u) return null;
    const role = o.role || ROLE[o.cls || G.clsOf(o.key)] || ROLE.warrior;
    const ranged = o.ranged != null ? o.ranged : role.ranged;
    const e = Object.assign({ id: ID++, name: "?", team: 0, kind: "hero", key: o.key, cls: o.cls || G.clsOf(o.key), role, ranged,
      level: 1, kills: 0, streak: 0, lastKill: -99, ult: 0, dmgDealt: 0,
      x: 0, y: 0, vx: 0, anim: "idle", at: Math.random() * 3, state: "idle", cd: Math.random() * .8, tcd: 0, target: null,
      range: (role.rng || 66) * RK, spdMul: 1, buff: 0, flash: 0, dead: false, dt: 0, protect: 0, born: G.t, active: G.t, vy: 0, el: u.e || "fire" }, o);
    e.role = role; restat(e, false); e.u = u; G.ents.push(e); return e;
  }
  G.makeEnt = make;
  const alive = e => !e.dead && e.protect <= 0;
  const foeOf = (a, b) => a.team !== b.team;

  /* ---------- viewers ---------- */
  G.viewers = new Map();                 // lower-case name -> entity (heroes only)
  const sideCount = () => { const c = [0, 0]; for (const e of G.ents) if (!e.dead && (e.team === 0 || e.team === 1) && e.kind === "hero") c[e.team]++; return c; };
  G.weakSide = () => { const c = sideCount(); return c[0] === c[1] ? (Math.random() < .5 ? 0 : 1) : c[0] < c[1] ? 0 : 1; };
  function pickKey(name, cls) { const l = G.CLASSES[cls] || G.CLASSES.warrior; return l[G.hash(name + cls) % l.length]; }
  G.joinViewer = function (name, o) {
    o = o || {}; const k = String(name).toLowerCase();
    let e = G.viewers.get(k);
    if (e && !e.dead) { e.active = G.t; return e; }
    if (e && e.dead) { return e; }                            // respawn handled by the sim
    const rec = G.rec(name); rec.seen = Date.now();
    if (o.team != null) rec.team = o.team; if (rec.team < 0) rec.team = G.weakSide();
    if (o.cls) rec.cls = o.cls; if (!rec.cls) rec.cls = ["warrior", "warrior", "mage", "archer", "druid"][G.hash(name) % 5];
    let heroes = 0; for (const x of G.ents) if (x.kind === "hero" && x.viewer) heroes++;
    if (heroes >= G.S.maxHeroes) {
      let old = null; for (const x of G.ents) if (x.viewer && !x.dead && G.t - x.active > 90 && (!old || x.active < old.active)) old = x;
      if (!old) for (const x of G.ents) if (x.bot && !x.dead && (!old || x.level < old.level)) old = x;
      if (!old) { (G.waiting = G.waiting || []).push([name, o]); return null; }
      old.gone = true; old.dead = true; old.dt = 9;
    }
    e = make({ name, key: pickKey(name, rec.cls), cls: rec.cls, team: rec.team, kind: "hero", viewer: true, bot: !!o.bot, level: rec.lvl || 1,
               x: L.edge[rec.team] + (rec.team ? 30 : -30), y: laneRand(), protect: 1.2 });
    e.kills = 0; e.state = "march"; G.viewers.set(k, e); G.stats.spawned++;
    if (!o.quiet) { snd("hero_join"); G.addFx("heal_sigil", e.x, e.y, .6, { life: 1, add: 1 }); }
    if (!o.quiet && !o.bot && G.ui) G.ui.joined(name, rec.team);
    return e;
  };
  G.spawnBot = function (team) {
    const name = G.botName(); if (G.viewers.has(name.toLowerCase())) return null;
    const rec = G.rec(name); rec.lvl = 1 + ((Math.random() * 3) | 0); rec.team = team; rec.cls = ["warrior", "warrior", "mage", "archer", "druid"][(Math.random() * 5) | 0];
    const e = G.joinViewer(name, { team, quiet: true, bot: true }); if (e) { e.bot = true; e.viewer = false; delete G.DB.v[name.toLowerCase()]; } return e;
  };
  G.setClass = (name, cls) => { const e = G.joinViewer(name, { cls }); if (!e) return; const rec = G.rec(name); rec.cls = cls; rec.key = null;
    e.cls = cls; e.role = ROLE[cls]; e.ranged = e.role.ranged; e.range = e.role.rng * RK; e.key = pickKey(name, cls); e.u = U[e.key]; e.el = e.u.e; restat(e, true); G.addFx("heal_sigil", e.x, e.y, .6, { life: .9, add: 1 }); G.dirty(); };
  G.setTeam = (name, team) => { const e = G.joinViewer(name, { team }); if (!e) return; const rec = G.rec(name);
    if (e.team !== team) { e.team = team; rec.team = team; e.x = L.edge[team] + (team ? 30 : -30); e.protect = 1; e.target = null; say(name + " joined the " + TEAMNAME[team] + " army", COLORS[team]); G.dirty(); } };

  /* ---------- combat ---------- */
  function hitPos(e) { return { x: e.x, y: e.y - (e.u.fh * L.unit * L.depth(e.y) * e.size) * .5 }; }
  G.floater = (txt, x, y, col, big) => { if (G.floaters.length > 40) return; G.floaters.push({ txt, x, y, col, t: 0, big }); };
  function addUlt(e, v) { if (e.ult < 100) { e.ult = Math.min(100, e.ult + v); } }
  G.damage = function (src, t, amt, o) {
    if (t.dead || t.protect > 0 || (t.team === src.team && t.team !== 2)) return;
    o = o || {}; if (src.buff > 0) amt *= 1.35;
    amt *= .85 + Math.random() * .3; if (Math.random() < .08) { amt *= 1.8; o.crit = true; }
    t.hp -= amt; t.flash = .12; if (src.dmgDealt != null) src.dmgDealt += amt;
    addUlt(src, 7); addUlt(t, 5);
    if (G.titan && t === G.titan) { G.titan.dmgBy = G.titan.dmgBy || new Map(); G.titan.dmgBy.set(src.name, (G.titan.dmgBy.get(src.name) || 0) + amt); }
    if (o.crit || amt > 90 || o.big) G.floater(String(Math.round(amt)), t.x, t.y - 70 * L.unit * t.size, o.crit ? "#ffd23a" : "#fff", o.crit || o.big);
    if (t.hp <= 0) die(t, src);
  };
  function die(t, killer) {
    t.dead = true; t.dt = 0; t.anim = "death"; t.at = 0; t.target = null;
    snd(t.kind === "titan" ? "boss_down" : t.team === 2 ? "boss_down" : t.kind === "hero" ? "hero_down" : "mob_die");
    if (killer && killer !== t) {
      killer.kills++; G.stats.kills++; killer.streak = (G.t - killer.lastKill < 9 ? killer.streak : 0) + 1; killer.lastKill = G.t;
      addUlt(killer, 20);
      const nm = killer.name; let rk = R.kills.get(nm) || { n: nm, team: killer.team, kills: 0, lvl: killer.level }; rk.kills++; rk.team = killer.team; rk.lvl = killer.level; R.kills.set(nm, rk);
      if (killer.viewer) { const rec = G.rec(killer.name); rec.kills++; G.dirty(); }
      if (killer.kind === "hero" && killer.kills % 4 === 0 && killer.level < 60) G.levelUp(killer, 1);
      if (killer.streak >= 2 && killer.streak <= 4) { snd("streak_" + killer.streak); if (killer.streak >= 3 && killer.viewer) say(killer.name + " is on a " + killer.streak + "-kill streak!", COLORS[killer.team], 1600); }
    }
    if (t === G.titan) titanDown(killer);
    G.addFx("hit_spark", t.x, t.y - 30, 1.2);
  }
  G.castleHit = function (team, amt, src) {
    const c = G.castle[team]; if (R.over) return; c.hp = Math.max(0, c.hp - amt); G.shake = Math.min(14, G.shake + 1.2);
    if (src && src.viewer) { const rk = R.kills.get(src.name); if (rk) rk.dmg = (rk.dmg || 0) + amt; }
    if (c.hp <= 0) endRound(1 - team);
  };
  function endRound(winner) {
    R.over = true; R.winner = winner; R.t = 0; G.DB.wins[winner]++; G.dirty();
    snd("boss_down"); G.shake = 20; say(TEAMNAME[winner] + " ARMY WINS THE WAR!", COLORS[winner], 6000);
    const top = [...R.kills.values()].sort((a, b) => b.kills - a.kills)[0]; if (top) setTimeout(() => say("MVP: " + top.n + " with " + top.kills + " kills", "#ffd23a", 4500), 1800);
  }
  function newRound() {
    R.n++; R.over = false; R.winner = -1; R.kills = new Map(); G.castle[0].hp = G.castle[0].max; G.castle[1].hp = G.castle[1].max;
    for (const e of G.ents) { if (e.viewer && !e.bot) { e.dead = false; e.hp = e.maxHp; e.protect = 1.2; e.x = L.edge[e.team] + (e.team ? 30 : -30); e.y = laneRand(); e.anim = "idle"; e.target = null; e.state = "march"; } else { e.gone = true; e.dead = true; e.dt = 9; } }
    G.titan = null; G.titanQueue.length = 0; G.proj.length = 0; say("ROUND " + R.n + " - the armies march!", "#fff", 2600);
  }

  /* ---------- skills ---------- */
  function foesNear(e, r, max, cross) { const out = []; for (const f of G.ents) { if (f.dead || f.protect > 0 || !foeOf(e, f)) continue; if (Math.abs(f.x - e.x) < r && Math.abs(f.y - e.y) < (cross || r * .6)) { out.push(f); if (out.length >= (max || 99)) break; } } return out; }
  G.ult = function (e, quiet) {
    if (e.dead || e.ult < 100 && !quiet) return false; e.ult = 0; const sz = e.size * L.unit / .66;
    const rad = 300 * RK * (e.kind === "titan" ? 1.6 : 1), vics = foesNear(e, rad, 14, rad);
    const el = e.u.e || "fire"; snd(e.kind === "titan" ? "ult_boss" : "spell_cast"); G.addFx(el + "_charge", e.x, e.y - 50 * sz, 1.3 * sz, { follow: e, dy: -50 * sz, life: .6, add: 1 });
    G.addFx(el + "_sigil", e.x, e.y + 4, 1.5 * sz, { life: 1.2, add: 1 });
    e.state = "ult"; e.anim = e.u.h.attack2 ? "attack2" : "attack"; e.at = 0; e.hitDone = true; e.atkT = 0; e.cd = 1.2;
    setTimeout(() => { for (const v of vics) { if (v.dead) continue; G.addFx(el + "_impact", v.x, v.y - 30, 1.1); G.damage(e, v, e.atk * (3.2 + e.level * .08) * (e.kind === "titan" ? 1.3 : 1), { big: 1 }); } snd("hit_spell"); G.shake = Math.min(14, G.shake + 4); }, 420);
    if (e.viewer || e.kind === "champ" || e.kind === "titan") G.ui && G.ui.ult(e);
    return true;
  };
  G.heal = function (e, amt) { if (e.dead) return; e.hp = Math.min(e.maxHp, e.hp + amt); G.addFx("heal", e.x, e.y + 4, .55 * e.size * L.unit / .66, { life: .9 }); };
  G.healSelf = function (name) {
    const e = G.viewers.get(String(name).toLowerCase()); if (!e || e.dead) return false;
    if (G.t - (e.healAt || -99) < 22) return false; e.healAt = G.t; snd("heal");
    let n = 0; const mates = G.ents.filter(a => !a.dead && a.team === e.team && a.hp < a.maxHp && Math.abs(a.x - e.x) < 260 * RK && Math.abs(a.y - e.y) < 180).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    G.heal(e, e.maxHp * .4); for (const a of mates) { if (a === e) continue; G.heal(a, a.maxHp * .35); if (++n >= 5) break; }
    return true;
  };
  /* a tap (likes) drop: healing rain, arrow barrage or berserk aura, credited to the viewer on their side */
  let dropN = 0;
  G.drop = function (name, team, kind) {
    kind = kind || ["heal", "arrows", "berserk"][dropN++ % 3]; const c = COLORS[team];
    if (kind === "heal") {
      snd("heal"); for (const a of G.ents) if (!a.dead && a.team === team) { G.heal(a, a.maxHp * .28); }
      for (let i = 0; i < 9; i++) G.addFx("heal", G.lerp(L.edge[0], L.edge[1], team ? .55 + Math.random() * .4 : .05 + Math.random() * .4), laneRand(), .8 + Math.random() * .4, { life: 1.1 });
      say(name + " sent a Healing Rain", c);
    } else if (kind === "arrows") {
      snd("shoot"); snd("spell_cast"); const foes = G.ents.filter(a => !a.dead && foeOf({ team }, a));
      const cx = team ? L.mid + L.battleW * .12 : L.mid - L.battleW * .12;
      for (let i = 0; i < 16; i++) setTimeout(() => { const tx = cx + (Math.random() - .5) * L.battleW * .6, ty = laneRand(); G.proj.push({ x: tx + 60, y: -40, tx, ty, t: 0, dur: .45, kind: "arrow", dmg: 38 + R.n * 2, team, src: { name, team, kills: 0, level: 5, atk: 30, viewer: false, drop: true }, aoe: 70 }); }, i * 60);
      say(name + " called an Arrow Barrage", c);
    } else {
      snd("spell_cast"); for (const a of G.ents) if (!a.dead && a.team === team) { a.buff = 9; G.addFx("fire_charge", a.x, a.y - 30, .6, { follow: a, dy: -30, life: 1.2, add: 1 }); }
      say(name + " ignited a Berserk Aura", c);
    }
  };
  G.reinforce = function (name, team, n, why) {
    const keys = G.mobKeys.filter(k => !/bat|rat|wasp|slime|ooze|jelly|worm|wisp/.test(k));
    for (let i = 0; i < n; i++) setTimeout(() => {
      const useHero = Math.random() < .5, key = useHero ? G.pick(G.heroKeys) : G.pick(keys);
      const e = make({ name: "★ " + name.slice(0, 10) + " " + (i + 1), key, kind: "elite", team, level: 4 + R.n, hpMul: 2.2, atkMul: 1.5, fixedSize: 1.2,
        x: L.edge[team] + (team ? 40 : -40), y: L.laneY((i * 3 + 1) % L.lanes) + (Math.random() - .5) * 20, protect: .8, cls: useHero ? G.clsOf(key) : "warrior", ranged: /cast|spit|breath/.test((U[key].a || [])[0]) ? 1 : 0, state: "march" });
      if (e) { e.range = e.ranged ? 250 * RK : 70 * RK; e.proj = e.ranged ? "magic" : null; snd("mob_spawn"); G.addFx("fire_charge", e.x, e.y - 30, 1, { life: .8, add: 1 }); }
    }, i * 220);
    say(name + " " + (why || "followed") + "! Elite squad inbound", COLORS[team], 2200);
  };
  G.champion = function (name, team, coins) {
    const tier = coins >= 50 ? G.bossKeys : coins >= 20 ? G.mobKeys.filter(k => /ogre|troll|golem|cyclops|minotaur|werewolf|bear|drake|wyvern|crocodile|gargoyle|vampire|treant/.test(k)) : G.mobKeys.filter(k => /goblin|orc|skelet|gnoll|kobold|lizard|wolf|boar|harpy|imp|zombie|mummy|bandit/.test(k));
    const key = G.pick(tier.length ? tier : G.mobKeys), u = U[key], kind = key.replace(/^(mob_|boss_)/, "").replace(/_/g, " ");
    const e = make({ name: name.slice(0, 12) + "'s " + kind.replace(/\b\w/g, c => c.toUpperCase()), key, kind: "champ", team, level: 6 + Math.min(20, coins / 4 | 0), hpMul: 3 + coins / 25, atkMul: 1.8 + coins / 80,
      fixedSize: key.startsWith("boss_") ? 1.5 : 1.35, x: L.edge[team] + (team ? 40 : -40), y: L.laneY((L.lanes / 2) | 0), protect: .8, cls: "warrior", ranged: /cast|spit|breath/.test((u.a || [])[0]) ? 1 : 0, state: "march", ult: 100 });
    if (!e) return null; e.range = e.ranged ? 280 * RK : 78 * RK; e.proj = e.ranged ? "magic" : null; e.owner = name;
    snd("mob_spawn"); snd("spell_cast"); G.addFx(e.u.e + "_sigil", e.x, e.y, 1.6, { life: 1.4, add: 1 });
    setTimeout(() => G.ult(e, true), 600); say(name + " summoned a Champion!", COLORS[team], 2200); return e;
  };
  /* ---------- Titan raid boss ---------- */
  G.titanBoss = function (name, team, coins) {
    if (G.titan && !G.titan.dead) { G.titanQueue.push([name, team, coins]); say(name + " is next in line to become the Titan!", "#ffd23a", 2400); return; }
    const v = G.viewers.get(String(name).toLowerCase()), rec = G.rec(name);
    let key = v && !v.bot ? v.key : pickKey(name, rec.cls || "warrior"); const cls = G.clsOf(key);
    if (v) { v.gone = true; v.dead = true; v.dt = 9; G.viewers.delete(String(name).toLowerCase()); }
    let alive = 0; for (const e of G.ents) if (!e.dead && e.team < 2) alive++;
    const e = make({ name: name.toUpperCase(), key, kind: "titan", team: 2, level: 18 + Math.min(30, coins / 40 | 0), fixedSize: 3, cls, role: { hp: 1, atk: 1, rng: 110, spd: .55, ranged: 0 },
      hpMul: 1, atkMul: 1.1, x: L.mid, y: L.laneY((L.lanes / 2) | 0), protect: 1.6, state: "march", ranged: 0, owner: name, home: team });
    e.maxHp = Math.round(2600 + coins * 11 + alive * 70); e.hp = e.maxHp; e.range = 120 * RK; e.until = G.t + 95; e.ultCd = 6; e.sweepCd = 2;
    G.titan = e; snd("boss_spawn"); snd("ult_boss"); G.shake = 16; G.addFx("dark_sigil", e.x, e.y, 3, { life: 1.8, add: 1 }); G.addFx("lightning_impact", e.x, e.y - 40, 2.4);
    say(name + " BECAME THE TITAN!", "#ffd23a", 3600); G.ui && G.ui.ult(e);
  };
  function titanDown(killer) {
    const t = G.titan; G.titan = null; const owner = t.owner;
    const by = t.dmgBy ? [...t.dmgBy.entries()].sort((a, b) => b[1] - a[1]) : []; if (by[0]) say("Titan down! " + by[0][0] + " dealt the most damage", "#ffd23a", 3600);
    for (const [n] of by.slice(0, 5)) { const e = G.viewers.get(String(n).toLowerCase()); if (e && !e.dead) G.levelUp(e, 1); }
    for (const a of G.ents) if (!a.dead && a.team < 2) G.heal(a, a.maxHp * .25);
    setTimeout(() => { if (owner) G.joinViewer(owner, { quiet: true }); const nx = G.titanQueue.shift(); if (nx) G.titanBoss(nx[0], nx[1], nx[2]); }, 2400);
  }
  /* gifts (coins per single gift, count of that gift, total coins of the combo) */
  G.gift = function (name, team, perCoin, count, total) {
    const v = G.joinViewer(name, { team }); team = v ? v.team : team;
    if (total >= 100 || perCoin >= 100) { G.titanBoss(name, team, Math.max(total, perCoin)); return; }
    if (perCoin >= 5) { G.champion(name, team, perCoin * Math.max(1, Math.min(count, 5))); return; }
    /* roses and the small stuff: full heal, level up(s), secondary attack burst */
    if (!v) return; snd("loot"); v.hp = v.maxHp; G.levelUp(v, Math.min(10, count)); v.ult = 100;
    const rad = (120 + Math.min(count, 10) * 14) * RK, vics = foesNear(v, rad, 12, rad); v.state = "burst"; v.anim = v.u.h.attack2 ? "attack2" : "attack"; v.at = 0; v.hitDone = true; v.cd = 1;
    G.addFx(v.u.e + "_impact", v.x, v.y - 20, 1.2 + count * .05); snd("hit_spell");
    for (const f of vics) { G.addFx("hit_spark", f.x, f.y - 30, 1.1); G.damage(v, f, v.atk * (1.6 + count * .15), { big: 1 }); }
    say(name + (count > 1 ? " x" + count : "") + " sent a Rose - LEVEL UP!", COLORS[team], 1800);
  };

  /* ---------- the loop ---------- */
  function acquire(e) {
    const aggro = Math.max(e.range + 80, 400 * RK), reach = 120 * L.depth(e.y) * RK + 30;
    let best = null, bd = 1e9; const ti = G.titan;
    if (ti && !ti.dead && ti !== e && ti.protect <= 0 && Math.abs(ti.x - e.x) < 760 * RK) return ti;
    for (const f of G.ents) {
      if (f.dead || f.protect > 0 || f === e || !foeOf(e, f)) continue;
      const dx = Math.abs(f.x - e.x), dy = Math.abs(f.y - e.y); if (dx > aggro || dy > reach) continue;
      const d = dx + dy * 1.7; if (d < bd) { bd = d; best = f; }
    }
    return best;
  }
  function startAttack(e, anim) { e.state = "attack"; e.anim = anim; e.at = 0; e.hitDone = false; e.cdLeft = 0; }
  function perform(e, t, castle) {
    if (e.role.heal && t && !castle && t.team === e.team) { G.heal(t, t.maxHp * (.26 + e.level * .004)); snd("heal"); return; }
    const dmg = e.atk * (e.state === "burst" ? 2 : 1);
    if (e.ranged && t) {
      const sp = hitPos(e), tp = castle ? { x: castle.x, y: L.laneY((L.lanes / 2) | 0) - 70 } : hitPos(t), arrow = (e.proj || e.role.proj) === "arrow";
      G.proj.push({ x: e.x + (e.team === 1 ? -24 : 24), y: sp.y, tx: tp.x, ty: tp.y, tgt: castle ? null : t, castle: castle ? castle.team : -1, t: 0, dur: Math.max(.2, Math.hypot(tp.x - e.x, tp.y - sp.y) / (arrow ? 760 : 560)), kind: arrow ? "arrow" : "magic", el: e.u.e, dmg, src: e, team: e.team });
      snd(arrow ? "shoot" : "spell_cast"); return;
    }
    if (castle) { G.castleHit(castle.team, dmg * .45, e); G.addFx("hit_spark", castle.x, e.y - 30, 1.2); snd("hit_heavy"); return; }
    if (t) { G.damage(e, t, dmg); G.addFx("hit_spark", t.x, t.y - 36 * e.size, 1.1 * e.size); snd(e.size > 1.3 || e.kind === "titan" ? "hit_heavy" : "hit_melee"); }
  }
  function stepEnt(e, dt) {
    e.at += dt; if (e.flash > 0) e.flash -= dt; if (e.protect > 0) e.protect -= dt; if (e.buff > 0) e.buff -= dt;
    if (e.dead) { e.dt += dt; return; }
    const ds = L.depth(e.y), spd = 44 * L.speedK * e.role.spd * (e.kind === "titan" ? .8 : 1) * (e.buff > 0 ? 1.45 : 1) * (G.titan && e.team < 2 ? 1.15 : 1);
    if (e.kind === "titan") {
      if (G.t > e.until) { say("The Titan " + e.name + " departs...", "#ffd23a", 2400); G.titan = null; e.dead = true; e.gone = true; e.dt = 9; const o = e.owner; setTimeout(() => { if (o) G.joinViewer(o, { quiet: true }); const nx = G.titanQueue.shift(); if (nx) G.titanBoss(nx[0], nx[1], nx[2]); }, 2000); return; }
      e.ultCd -= dt; if (e.ultCd <= 0 && e.state !== "attack") { e.ult = 100; G.ult(e, true); e.ultCd = 13; }
      e.sweepCd -= dt;
    }
    /* bots fire their ultimate when charged; viewers use !ult */
    if (e.bot && e.ult >= 100 && Math.random() < dt * .4) G.ult(e);
    if (e.state === "attack" || e.state === "ult" || e.state === "burst") {
      const dur = S.dur(e.key, e.anim);
      if (e.state === "attack" && !e.hitDone && e.at >= S.contact(e.key, e.anim)) {
        e.hitDone = true; const t = e.target && !e.target.dead ? e.target : null;
        if (e.target === "castle" || (!t && e.atCastle)) perform(e, null, { team: 1 - e.team, x: G.castle[1 - e.team].x });
        else if (t) {
          if (e.kind === "titan") { for (const f of foesNear(e, 170 * RK, 12, 120)) { G.damage(e, f, e.atk * .9, { big: 1 }); } G.addFx("fire_impact", e.x + (e.team === 2 && e.target ? Math.sign(e.target.x - e.x) * 70 : 0), e.y - 20, 1.6); snd("hit_heavy"); G.shake = Math.min(14, G.shake + 2); }
          else perform(e, t);
        }
      }
      if (e.at >= dur) { e.state = "idle"; e.anim = "idle"; e.at = 0; e.cd = (e.kind === "titan" ? .5 : .35) + Math.random() * .3; }
      return;
    }
    if (e.cd > 0) { e.cd -= dt; }
    e.tcd -= dt;
    if (e.tcd <= 0) {
      e.tcd = .2 + Math.random() * .15;
      let t = null;
      if (e.role.heal) { let w = null, wr = .72; for (const a of G.ents) { if (a.dead || a.team !== e.team || a === e) continue; const r = a.hp / a.maxHp; if (r < wr && Math.abs(a.x - e.x) < e.range && Math.abs(a.y - e.y) < 150) { w = a; wr = r; } } if (w) t = w; }
      if (!t) t = acquire(e); e.target = t; e.atCastle = false;
      if (!t && e.kind !== "titan") { const cs = G.castle[1 - e.team]; if (Math.abs(cs.x - e.x) < e.range + 30) { e.atCastle = true; e.target = "castle"; } }
    }
    const t = e.target && e.target !== "castle" && !e.target.dead ? e.target : null;
    if (e.target && e.target !== "castle" && e.target.dead) e.target = null;
    let mx = 0, my = 0, want = null;
    if (e.target === "castle") { if (e.cd <= 0) startAttack(e, "attack"); }
    else if (t) {
      const dx = t.x - e.x, adx = Math.abs(dx), reachX = e.range * (e.ranged ? .9 : 1);
      e.face = Math.sign(dx) || e.face;
      if (adx > reachX - 6) { mx = Math.sign(dx); } else if (e.cd <= 0) {
        const second = e.kind === "titan" && e.sweepCd <= 0; if (second) e.sweepCd = 1.8;
        startAttack(e, (second || (e.u.h.attack2 && Math.random() < .3)) ? "attack2" : "attack"); e.cd = .55 + Math.random() * .35;
      }
      const dy = t.y - e.y; if (Math.abs(dy) > 8) my = Math.sign(dy) * .5;
    } else {
      if (e.team === 2) mx = Math.abs(L.mid - e.x) > 40 ? Math.sign(L.mid - e.x) : 0;
      else { const cs = G.castle[1 - e.team]; mx = cs.x > e.x ? 1 : -1; if (Math.abs(cs.x - e.x) < e.range * .8) mx = 0; }
    }
    if (mx || my) { e.anim = "walk"; if (mx) e.face = mx; e.x += mx * spd * dt; e.y += my * spd * .55 * dt; e.state = "march"; }
    else if (e.state !== "attack") { e.anim = "idle"; }
    e.y = G.clamp(e.y, L.laneTop - 24, L.laneBot + 24); e.x = G.clamp(e.x, 10, L.W - 10);
  }
  /* push allies apart a little so an army reads as a crowd, not a stack */
  function separate(dt) {
    const g = new Map();
    for (const e of G.ents) { if (e.dead) continue; const k = ((e.x / 46) | 0) * 1000 + ((e.y / 30) | 0); (g.get(k) || g.set(k, []).get(k)).push(e); }
    for (const e of G.ents) {
      if (e.dead || e.kind === "titan") continue; const cx = (e.x / 46) | 0, cy = (e.y / 30) | 0; let px = 0, py = 0;
      for (let ix = -1; ix <= 1; ix++) for (let iy = -1; iy <= 1; iy++) { const a = g.get((cx + ix) * 1000 + cy + iy); if (!a) continue;
        for (const o of a) { if (o === e) continue; const dx = e.x - o.x, dy = e.y - o.y; if (Math.abs(dx) < 34 && Math.abs(dy) < 18) { px += dx >= 0 ? 1 : -1; py += dy >= 0 ? 1 : -1; } } }
      if (px || py) { e.x += px * 14 * dt; e.y += py * 22 * dt; }
    }
  }
  function stepProj(dt) {
    for (let i = G.proj.length - 1; i >= 0; i--) {
      const p = G.proj[i]; p.t += dt;
      if (p.tgt && !p.tgt.dead) { const hp = hitPos(p.tgt); p.tx = hp.x; p.ty = hp.y; }
      if (p.t >= p.dur) {
        G.proj.splice(i, 1);
        if (p.castle >= 0) { G.castleHit(p.castle, p.dmg * .45, p.src); G.addFx("hit_spark", p.tx, p.ty, 1.2); snd("hit_heavy"); continue; }
        if (p.aoe) { G.addFx("hit_spark", p.tx, p.ty, 1); for (const f of G.ents) if (!f.dead && f.protect <= 0 && f.team !== p.team && Math.abs(f.x - p.tx) < p.aoe && Math.abs(f.y - p.ty) < p.aoe * .7) G.damage(p.src, f, p.dmg); continue; }
        if (p.tgt && !p.tgt.dead) { G.damage(p.src, p.tgt, p.dmg); if (p.kind === "magic") { G.addFx((p.el || "fire") + "_impact", p.tx, p.ty, .7); snd("hit_spell"); } else { G.addFx("hit_spark", p.tx, p.ty, .9); snd("hit_melee"); } }
      }
    }
  }
  G.stepSim = function (dt) {
    G.t += dt; G.stepFx(dt); if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 22);
    if (R.over) { R.t += dt; if (R.t > 8) newRound(); }
    for (const e of G.ents) stepEnt(e, dt);
    separate(dt); stepProj(dt);
    for (let i = G.ents.length - 1; i >= 0; i--) { const e = G.ents[i];
      if (e.dead && e.dt > (e.gone ? 0 : 1.6) + (e.kind === "hero" && e.viewer && !e.gone ? 6 : 0)) {
        if (e.viewer && !e.gone && !R.over) { e.dead = false; e.hp = e.maxHp; e.protect = 1.4; e.x = L.edge[e.team] + (e.team ? 30 : -30); e.y = laneRand(); e.anim = "idle"; e.state = "march"; e.target = null; e.streak = 0; continue; }
        if (e.viewer && e.gone) { const k = e.name.toLowerCase(); if (G.viewers.get(k) === e) G.viewers.delete(k); }
        if (e.bot) { const k = e.name.toLowerCase(); if (G.viewers.get(k) === e) G.viewers.delete(k); delete G.DB.v[k]; }
        G.ents.splice(i, 1); } }
    for (let i = G.floaters.length - 1; i >= 0; i--) { const f = G.floaters[i]; f.t += dt; if (f.t > 1) G.floaters.splice(i, 1); }
    /* reserve queue: viewers who joined while the field was full */
    if (G.waiting && G.waiting.length && G.t % 3 < dt) { const w = G.waiting.shift(); G.joinViewer(w[0], w[1]); }
  };
  const S = G.spr;
})();
