/* Jester's Village - Copyright (c) 2026 Jose Luis Estrada (JestSayin96). All rights reserved. Proprietary; see LICENSE. */
/* Battle Game - HUD, event banners, TikTok bridge client, simulator, setup.
   Loaded after game.js. All viewer-facing text is drawn on the canvas so what you see
   in the browser is exactly what TikTok LIVE Studio / OBS captures. */
(function () {
  "use strict";
  const JV = window.JV, CFG = JV.CFG, S = JV.S;
  const FONT = "'Segoe UI', system-ui, -apple-system, Roboto, sans-serif";

  /* ---------------------------------------------------------------- canvas text helpers */
  function T(g, s, x, y, size, col, align, weight, stroke) {
    g.font = (weight || 700) + " " + size + "px " + FONT; g.textAlign = align || "left"; g.textBaseline = "alphabetic";
    if (stroke !== 0) { g.lineWidth = Math.max(3, size / 6); g.strokeStyle = "rgba(0,0,0,.8)"; g.lineJoin = "round"; g.strokeText(s, x, y); }
    g.fillStyle = col || "#fff"; g.fillText(s, x, y);
  }
  function panel(g, x, y, w, h, r, a) {
    g.fillStyle = "rgba(10,12,28," + (a || 0.66) + ")"; JV.roundRect(x, y, w, h, r || 14); g.fill();
    g.strokeStyle = "rgba(255,255,255,.14)"; g.lineWidth = 2; g.stroke();
  }
  function fit(g, s, maxW) { while (s.length > 3 && g.measureText(s).width > maxW) s = s.slice(0, -2); return s; }
  const fmt = (n) => Math.round(n).toLocaleString("en-US");

  /* ---------------------------------------------------------------- banner queues */
  const Bq = [], U = { cur: null, q: [] };
  let B = null, boss = { intro: 0, b: null };
  JV.banner = function (title, sub, col, prio, teamCol) {
    const it = { title: String(title).slice(0, 44), sub: String(sub || "").slice(0, 70), col: col || "#fff", team: teamCol || col || "#fff", prio: prio || 1, t: 0 };
    // merge identical consecutive banners (a 10x rose combo should not spam)
    const last = Bq[Bq.length - 1];
    if (last && last.title === it.title && last.sub === it.sub) return;
    Bq.push(it); Bq.sort((a, b) => b.prio - a.prio);
    while (Bq.length > 8) Bq.pop();
  };
  JV.ultBanner = function (name, skill, team, key) {
    U.q.push({ name: String(name).slice(0, 18), skill, team, key, t: 0 });
    if (U.q.length > 3) U.q.shift();
  };
  JV.bossIntro = function (b) { boss.intro = 2.6; boss.b = b; };

  function stepBanners(dt) {
    if (!B && Bq.length) { B = Bq.shift(); B.t = 0; B.hold = Math.max(1.3, 2.5 - 0.22 * Bq.length); }
    if (B) { B.t += dt; if (B.t > B.hold + 0.5) B = null; }
    if (!U.cur && U.q.length) { U.cur = U.q.shift(); U.cur.t = 0; }
    if (U.cur) { U.cur.t += dt; if (U.cur.t > 2.1) U.cur = null; }
    if (boss.intro > 0) boss.intro -= dt;
  }

  /* ---------------------------------------------------------------- HUD drawing */
  JV.drawHud = function (g, L, S) {
    const nowMs = performance.now(); stepBanners(Math.min(0.1, (nowMs - (JV._hudT || nowMs)) / 1000) * S.speed); JV._hudT = nowMs;
    const W = L.W, v = L.v, M = v ? 24 : 40;
    const bo = S.boss && S.boss.alive ? S.boss : null;
    /* --- row A: round + wins, or the raid-boss bar when a Titan is up --- */
    if (bo) {
      const x = M, y = 10, w = W - M * 2, h = v ? 42 : 36, r = Math.max(0, bo.hp / bo.max);
      panel(g, x - 6, y - 6, w + 12, h + 12, 16, 0.78);
      const gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, "#ff5a2a"); gr.addColorStop(0.5, "#ffb22e"); gr.addColorStop(1, "#ffe27a");
      g.fillStyle = "rgba(255,255,255,.1)"; JV.roundRect(x, y, w, h, 10); g.fill();
      if (r > 0) { g.fillStyle = gr; JV.roundRect(x, y, Math.max(14, w * r), h, 10); g.fill(); }
      const left = Math.max(0, Math.ceil(95 - (S.t - bo.born)));
      T(g, "TITAN  " + bo.title + "  -  " + bo.name, x + 16, y + h * 0.7, v ? 24 : 22, "#fff", "left", 800);
      T(g, fmt(bo.hp) + " / " + fmt(bo.max) + "   " + left + "s", x + w - 16, y + h * 0.7, v ? 21 : 20, "#fff", "right", 700);
    } else {
      T(g, "BLUE  " + S.wins[0], M, 40, v ? 30 : 30, JV.TEAM[0].col, "left", 800);
      T(g, "ROUND " + S.round + "   " + clock(S.roundT), W / 2, 40, v ? 30 : 30, "#ffffff", "center", 800);
      T(g, S.wins[1] + "  RED", W - M, 40, v ? 30 : 30, JV.TEAM[1].col, "right", 800);
    }
    /* --- row B: castle HP bars --- */
    const by = v ? 70 : 62, bh = v ? 44 : 40, bw = W / 2 - M - 14;
    for (let i = 0; i < 2; i++) {
      const k = S.keep[i], r = k.hp / k.max, x = i === 0 ? M : W - M - bw, col = JV.TEAM[i].col;
      panel(g, x - 4, by - 4, bw + 8, bh + 8, 14, 0.7);
      g.fillStyle = "rgba(255,255,255,.1)"; JV.roundRect(x, by, bw, bh, 9); g.fill();
      g.save(); JV.roundRect(x, by, bw, bh, 9); g.clip();
      const fw = bw * r, gr = g.createLinearGradient(0, by, 0, by + bh); gr.addColorStop(0, col); gr.addColorStop(1, shade(col));
      g.fillStyle = k.flash > 0 ? "#fff" : gr; g.fillRect(i === 0 ? x : x + bw - fw, by, fw, bh);
      g.fillStyle = "rgba(255,255,255,.16)"; g.fillRect(x, by, bw, bh * 0.4); g.restore();
      T(g, JV.TEAM[i].name + " KEEP", i === 0 ? x + 12 : x + bw - 12, by + bh * 0.67, v ? 22 : 21, "#fff", i === 0 ? "left" : "right", 800);
      T(g, fmt(k.hp), i === 0 ? x + bw - 12 : x + 12, by + bh * 0.67, v ? 20 : 19, "rgba(255,255,255,.92)", i === 0 ? "right" : "left", 700);
      let n = 0; for (const u of S.units) if (u.alive && u.team === i && u.kind !== "boss") n++;
      T(g, n + " units", i === 0 ? x + 4 : x + bw - 4, by + bh + 24, 17, "rgba(255,255,255,.75)", i === 0 ? "left" : "right", 600);
    }
    /* --- compact event banner anchored right under the top HUD --- */
    const ey = v ? 140 : 124;
    if (B) {
      const t = B.t, hold = B.hold, a = t < 0.25 ? t / 0.25 : t > hold ? Math.max(0, 1 - (t - hold) / 0.5) : 1, k = easeOut(Math.min(1, t / 0.3));
      const w = Math.min(W - M * 2, v ? 700 : 820), h = 66, x = (W - w) / 2, y = ey + (1 - k) * -14;
      g.globalAlpha = a;
      panel(g, x, y, w, h, 16, 0.82);
      g.fillStyle = B.team; JV.roundRect(x + 4, y + 4, 9, h - 8, 4); g.fill();
      g.font = "800 25px " + FONT; const title = fit(g, B.title, w - 40);
      T(g, title, x + 28, y + 29, 25, "#fff", "left", 800);
      g.font = "600 19px " + FONT; T(g, fit(g, B.sub, w - 40), x + 28, y + 54, 19, B.col, "left", 600);
      g.globalAlpha = 1;
    }
    /* --- on-screen action legend + MVP board --- */
    const py = v ? 226 : 204, ph = 188;
    const lw = v ? 636 : 620, lx = M - 4;
    panel(g, lx, py, lw, ph, 16, 0.64);
    T(g, "HOW TO PLAY", lx + 16, py + 26, 18, "#ffd23f", "left", 800);
    const rows = [
      ["CHAT", "!join  !red  !blue  !ult  !heal", "#ffffff"],
      ["CLASS", "!warrior  !mage  !archer  !druid", "#b9d7ff"],
      ["LIKES", "every 15 = heal rain / arrows / berserk", "#ff9ec2"],
      ["FOLLOW · SHARE", "elite reinforcements join", "#ffd23f"],
      ["ROSE · GG", "full heal + level up + burst", "#ff7fb0"],
      ["5-99 COINS", "champion ally + ULTIMATE skill", "#9fe8ff"],
      ["100+ COINS", "YOU become the raid TITAN", "#ffb22e"],
    ];
    rows.forEach((r, i) => {
      const y = py + 52 + i * 21.2;
      T(g, r[0], lx + 16, y, 15.5, r[2], "left", 800, 0);
      T(g, r[1], lx + 176, y, 16.5, "rgba(255,255,255,.93)", "left", 600, 0);
    });
    const mx = v ? lx + lw + 12 : W - M + 4 - 440, mw = W - M + 4 - mx;
    panel(g, mx, py, mw, ph, 16, 0.64);
    T(g, "TOP MVP", mx + 16, py + 26, 18, "#ffd23f", "left", 800);
    const top = JV.mvp(), medal = ["#ffd23f", "#d6dde8", "#e39a5b"];
    for (let i = 0; i < 3; i++) {
      const y = py + 62 + i * 41, u = top[i];
      g.fillStyle = medal[i]; g.beginPath(); g.arc(mx + 30, y - 7, 14, 0, 7); g.fill(); T(g, String(i + 1), mx + 30, y - 1, 17, "#1a1a2a", "center", 800, 0);
      if (u) {
        g.font = "800 20px " + FONT; T(g, fit(g, u.name, mw - 160), mx + 54, y - 6, 20, "#fff", "left", 800, 0);
        T(g, "K " + u.kills + "   S " + Math.round(u.support), mx + 54, y + 14, 15, "rgba(255,255,255,.78)", "left", 600, 0);
        T(g, fmt(JV.score(u)), mx + mw - 14, y - 4, 19, medal[i], "right", 800, 0);
      } else T(g, "—", mx + 54, y - 2, 18, "rgba(255,255,255,.35)", "left", 600, 0);
    }
    T(g, "K = kills   S = support", mx + 16, py + ph - 10, 13, "rgba(255,255,255,.5)", "left", 600, 0);

    /* --- ultimate ribbon --- */
    const u = U.cur;
    if (u) {
      const t = u.t, a = t < 0.2 ? t / 0.2 : t > 1.7 ? Math.max(0, 1 - (t - 1.7) / 0.4) : 1, k = easeOut(Math.min(1, t / 0.28));
      const h = v ? 120 : 104, y = v ? 430 : 384, dir = u.team === 1 ? -1 : 1, col = JV.TEAM[u.team] ? JV.TEAM[u.team].col : "#fff";
      const x = (u.team === 1 ? W * (1 - k) : -W * (1 - k)) ;
      g.save(); g.globalAlpha = a; g.translate(x, 0);
      const gr = g.createLinearGradient(0, 0, W, 0);
      gr.addColorStop(0, "rgba(8,10,26,0)"); gr.addColorStop(0.12, "rgba(8,10,26,.9)"); gr.addColorStop(0.88, "rgba(8,10,26,.9)"); gr.addColorStop(1, "rgba(8,10,26,0)");
      g.fillStyle = gr; g.fillRect(0, y, W, h);
      g.fillStyle = col; g.fillRect(0, y, W, 4); g.fillRect(0, y + h - 4, W, 4);
      // portrait
      const o = JV.stripImg && u.key && JV.UNIT[u.key] ? JV.stripImg(u.key, "idle") : null;
      const px = dir === 1 ? W * 0.12 : W * 0.88;
      if (o && o.ok) { g.save(); g.beginPath(); g.arc(px, y + h / 2, h * 0.46, 0, 7); g.clip(); g.fillStyle = "rgba(255,255,255,.1)"; g.fillRect(px - h, y, h * 2, h); const s = (h * 1.55) / 180 * 1.0; g.translate(px, y + h * 0.98); g.scale((u.team === 1 ? -1 : 1) * s * (JV.UNIT[u.key][6] ? -1 : 1), s); g.drawImage(o.im, 0, 0, 220, 180, -90, -170, 220, 180); g.restore(); }
      g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.arc(px, y + h / 2, h * 0.46, 0, 7); g.stroke();
      const tx = W / 2 + (dir === 1 ? 40 : -40);
      T(g, "ULTIMATE  ·  " + u.name, tx, y + 34, v ? 24 : 22, col, "center", 800);
      T(g, u.skill, tx, y + h - 24, v ? 52 : 50, "#fff", "center", 900);
      g.restore();
    }
    /* --- titan intro + round result --- */
    if (boss.intro > 0 && boss.b) {
      const p = boss.intro / 2.6, a = Math.min(1, p * 3, (1 - p) * 6 + 0.2);
      g.globalAlpha = Math.min(1, a);
      T(g, "RAID BOSS", W / 2, L.laneTop - (v ? 170 : 120), v ? 74 : 70, "#ffd23f", "center", 900);
      T(g, boss.b.title + "  -  " + boss.b.name, W / 2, L.laneTop - (v ? 110 : 62), v ? 32 : 30, "#fff", "center", 800);
      g.globalAlpha = 1;
    }
    if (S.roundOver > 0) {
      const w = S.wins; const winner = S.keep[0].hp <= 0 ? 1 : 0;
      g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(0, L.H * 0.4, W, 200);
      T(g, JV.TEAM[winner].name + " WINS", W / 2, L.H * 0.4 + 100, 84, JV.TEAM[winner].col, "center", 900);
      T(g, "next round in " + Math.ceil(S.roundOver) + "s", W / 2, L.H * 0.4 + 160, 30, "#fff", "center", 700);
    }
    /* --- tiny status line (hidden with ?ui=0) --- */
    if (CFG.ui) {
      const st = S.conn === "live" ? "bridge: connected" : S.conn === "retry" ? "bridge: waiting for " + CFG.ws : S.conn === "connecting" ? "bridge: connecting..." : "bridge: offline (simulator / bots only)";
      T(g, st + "   ·   " + JV.BUILD + "   ·   events " + S.evCount, W / 2, L.H - 14, 15, "rgba(255,255,255,.45)", "center", 600, 0);
    }
  };
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const clock = (t) => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
  function shade(c) { const n = parseInt(c.slice(1), 16); const r = (n >> 16) * 0.55 | 0, g = (n >> 8 & 255) * 0.55 | 0, b = (n & 255) * 0.55 | 0; return "rgb(" + r + "," + g + "," + b + ")"; }

  /* ---------------------------------------------------------------- TikTok event bridge (WebSocket client) */
  const ALIAS = { chat: "chat", comment: "chat", message: "chat", gift: "gift", like: "like", follow: "follow", share: "share", member: "member", join: "member", roomuser: "member" };
  function normalize(m) {
    if (m == null) return [];
    if (typeof m === "string") { try { m = JSON.parse(m); } catch (_) { return []; } }
    if (Array.isArray(m)) return m.flatMap(normalize);
    if (typeof m !== "object") return [];
    let t = m.type || m.event || m.eventType || (m.event && m.event.type);
    if (t && typeof t === "object") t = t.type;
    t = ALIAS[String(t || "").toLowerCase().replace(/[^a-z]/g, "")];
    if (!t) return [];
    const d = m.data && typeof m.data === "object" ? m.data : m, usr = d.user || m.user || {};
    // a gift streak still in progress is reported once, when it ends
    if (t === "gift" && ((d.giftType ?? gd0(d)) === 1 || d.streakable) && d.repeatEnd === false) return [];
    const su = typeof usr === "string" ? { id: usr, name: usr } : usr, gd = d.giftDetails || d.gift || {};
    const id = d.uniqueId || su.uniqueId || su.id || d.userId || su.userId || d.username || d.user_id || d.nickname;
    const name = d.nickname || su.nickname || su.name || d.displayName || d.uniqueId || su.uniqueId || d.username || (typeof m.user === "string" ? m.user : "viewer");
    const diamonds = d.diamondCount ?? d.diamonds ?? d.coins ?? gd.diamondCount ?? gd.diamond_count ?? m.diamondCount ?? 0;
    return [{
      type: t, user: { id: id || name, name }, text: d.comment ?? d.message ?? d.text ?? m.comment ?? "",
      giftName: d.giftName ?? gd.giftName ?? gd.name ?? m.giftName ?? "Gift", diamonds: +diamonds || 0,
      repeat: +(d.repeatCount ?? d.repeat ?? m.repeatCount ?? 1) || 1, likeCount: +(d.likeCount ?? d.count ?? m.likeCount ?? 1) || 1,
    }];
  }
  const gd0 = (d) => (d.giftDetails || d.gift || {}).giftType;
  JV.normalize = normalize;
  let ws = null, retry = 1500, timer = null;
  function connect() {
    if (!CFG.connect || !CFG.ws) { S.conn = "off"; return; }
    clearTimeout(timer);
    try { S.conn = "connecting"; ws = new WebSocket(CFG.ws); } catch (_) { S.conn = "retry"; timer = setTimeout(connect, retry); return; }
    ws.onopen = () => { S.conn = "live"; retry = 1500; };
    ws.onmessage = (ev) => { for (const e of normalize(ev.data)) JV.event(e); };
    ws.onerror = () => {};
    ws.onclose = () => { if (!CFG.connect) { S.conn = "off"; return; } S.conn = "retry"; timer = setTimeout(connect, retry); retry = Math.min(15000, retry * 1.6); };
  }
  JV.reconnect = function () { try { ws && ws.close(); } catch (_) {} ws = null; clearTimeout(timer); retry = 1500; connect(); };

  /* ---------------------------------------------------------------- simulator + setup UI */
  let simN = 0;
  const $ = (id) => document.getElementById(id);
  function simUser() { const n = ($("sim-name").value || "SimViewer").trim(); return { id: "sim:" + n.toLowerCase(), name: n }; }
  const ev = (o) => JV.event(Object.assign({ user: simUser() }, o));
  const SIM = {
    join: () => { const n = "Viewer" + (++simN) + ((Math.random() * 90 + 10) | 0); JV.event({ type: "member", user: { id: "sim:" + n, name: n } }); JV.event({ type: "chat", user: { id: "sim:" + n, name: n }, text: "!join" }); },
    chat: () => ev({ type: "chat", text: $("sim-cmd").value }),
    likes: () => ev({ type: "like", likeCount: 20 }),
    follow: () => ev({ type: "follow" }),
    share: () => ev({ type: "share" }),
    rose: () => ev({ type: "gift", giftName: "Rose", diamonds: 1, repeat: 1 }),
    rose10: () => ev({ type: "gift", giftName: "Rose", diamonds: 1, repeat: 10 }),
    champ: () => ev({ type: "gift", giftName: ["Doughnut", "Finger Heart", "Hat and Mustache"][(Math.random() * 3) | 0], diamonds: [30, 5, 99][(Math.random() * 3) | 0], repeat: 1 }),
    galaxy: () => ev({ type: "gift", giftName: "Galaxy", diamonds: 1000, repeat: 1 }),
  };
  JV.sim = SIM;
  function buildUI() {
    $("sim-btns").innerHTML = [["join", "Viewer Join"], ["chat", "Send Chat"], ["likes", "20x Likes"], ["follow", "Follow"], ["share", "Share"], ["rose", "Rose 1x"], ["rose10", "Rose 10x Combo"], ["champ", "Champion Gift"], ["galaxy", "Galaxy Boss Transform"]]
      .map((b) => '<button data-sim="' + b[0] + '"' + (b[0] === "galaxy" ? ' class="hot"' : "") + ">" + b[1] + "</button>").join("");
    $("sim-btns").onclick = (e) => { const k = e.target.dataset && e.target.dataset.sim; if (k && SIM[k]) SIM[k](); };
    $("sim-bots").checked = CFG.bots; $("sim-demo").checked = CFG.demo;
    $("sim-bots").onchange = (e) => { CFG.bots = e.target.checked; JV.saveCfg(); };
    $("sim-demo").onchange = (e) => { CFG.demo = e.target.checked; };
    $("sim-speed").onchange = (e) => { S.speed = +e.target.value; };
    $("sim-speed").value = String(S.speed in { 1: 1, 2: 1, 4: 1 } ? S.speed : 1);
    $("sim-aspect").onclick = () => { JV.setAspect(CFG.aspect === "vertical" ? "landscape" : "vertical"); JV.saveCfg(); syncSetup(); };
    $("sim-hide").onclick = () => ($("sim").style.display = "none");
    $("sim").style.display = CFG.sim && CFG.ui ? "" : "none";
    // setup card
    $("st-ws").value = CFG.ws; $("st-botn").value = CFG.botCount; $("st-bots").checked = CFG.bots; $("st-conn").checked = CFG.connect;
    syncSetup();
    $("st-aspect-v").onclick = () => { JV.setAspect("vertical"); syncSetup(); };
    $("st-aspect-l").onclick = () => { JV.setAspect("landscape"); syncSetup(); };
    $("st-mode-obs").onclick = () => (location.href = "index.html");
    $("st-go").onclick = () => {
      CFG.ws = $("st-ws").value.trim() || "ws://localhost:21213"; CFG.botCount = Math.max(0, Math.min(40, +$("st-botn").value || 0)); CFG.bots = $("st-bots").checked; CFG.connect = $("st-conn").checked;
      $("sim-bots").checked = CFG.bots; JV.saveCfg(); JV.reconnect(); $("setup").style.display = "none";
    };
    $("st-url").onclick = () => {
      const u = new URL(location.href); u.search = ""; u.searchParams.set("aspect", CFG.aspect); u.searchParams.set("ws", $("st-ws").value.trim()); u.searchParams.set("start", "1"); u.searchParams.set("sim", "0"); u.searchParams.set("ui", "0");
      const s = u.toString(); try { navigator.clipboard.writeText(s); $("st-url").textContent = "COPIED"; setTimeout(() => ($("st-url").textContent = "COPY CAPTURE URL"), 1500); } catch (_) { prompt("Capture URL", s); }
    };
    $("gear").onclick = () => ($("setup").style.display = $("setup").style.display === "none" ? "" : "none");
    $("gear").style.display = CFG.ui ? "" : "none";
    $("setup").style.display = CFG.start || !CFG.ui ? "none" : "";
    $("build").textContent = JV.BUILD;
    addEventListener("keydown", (e) => {
      if (/INPUT|SELECT|TEXTAREA/.test((e.target.tagName || ""))) return;
      const k = e.key.toLowerCase();
      if (k === "s") $("sim").style.display = $("sim").style.display === "none" ? "" : "none";
      else if (k === "g") $("gear").click();
      else if (k === "a") $("sim-aspect").click();
      else if (k === "p") S.paused = !S.paused;
      else if (k === "h") { for (const id of ["sim", "setup", "gear"]) $(id).style.display = "none"; CFG.ui = false; }
    });
  }
  function syncSetup() { $("st-aspect-v").classList.toggle("on", CFG.aspect === "vertical"); $("st-aspect-l").classList.toggle("on", CFG.aspect === "landscape"); $("sim-aspect").textContent = "Aspect: " + (CFG.aspect === "vertical" ? "9:16 vertical" : "16:9 landscape"); }

  /* ---------------------------------------------------------------- go */
  function boot() {
    buildUI(); JV.start(); connect();
    if (CFG.demo) { /* demo crowd is driven by game.js */ }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
