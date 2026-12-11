/* net.js - viewer events (chat commands, likes, follows, shares, gifts), the TikFinity local WebSocket client,
   the in-game event simulator and the autonomous AI bot war. Everything funnels into G.ev so a real TikTok
   event and a simulator button take exactly the same path. */
(function () {
  "use strict";
  const G = window.G, L = G.L, $ = id => document.getElementById(id);
  const EV = G.ev = {};
  const CLS = ["warrior", "mage", "archer", "druid"];
  const sideOf = name => { const k = String(name).toLowerCase(), e = G.viewers.get(k); if (e) return e.team; const r = G.DB.v[k]; return r && r.team >= 0 ? r.team : G.weakSide(); };
  const cool = {}; const gate = (k, s) => { if (G.t - (cool[k] || -999) < s) return false; cool[k] = G.t; return true; };

  EV.join = (name) => { if (!name) return; G.joinViewer(name); };
  EV.chat = function (name, text) {
    if (!name) return; text = String(text || "").trim(); const low = text.toLowerCase(), m = /^!(\w+)\s*(\w*)/.exec(low);
    const e = G.joinViewer(name); if (e) { e.active = G.t; G.rec(name).seen = Date.now(); }
    if (m) {
      let c = m[1], a = m[2];
      if (c === "team" && (a === "red" || a === "blue")) c = a;
      if (c === "join") return;
      else if (c === "red" || c === "blue") G.setTeam(name, c === "red" ? 0 : 1);
      else if (CLS.includes(c)) G.setClass(name, c);
      else if (c === "ult" || c === "ultimate") { const v = G.viewers.get(String(name).toLowerCase()); if (!v || v.dead) return;
        if (!G.ult(v)) G.floater("ULT " + Math.floor(v.ult) + "%", v.x, v.y - 90 * L.unit, "#ffd23a"); }
      else if (c === "heal") { if (!G.healSelf(name)) { const v = G.viewers.get(String(name).toLowerCase()); if (v) G.floater("heal ready in " + Math.max(1, Math.ceil(22 - (G.t - (v.healAt || -99)))) + "s", v.x, v.y - 90 * L.unit, "#7dff9a"); } }
      return;
    }
    if (e && text && !e.dead && gate("say" + name, 2.5)) { e.say = text.length > 28 ? text.slice(0, 27) + "..." : text; e.sayT = 3; }
  };
  const likeAcc = {};
  EV.like = function (name, n) {
    name = name || "A viewer"; n = Math.max(1, n | 0); likeAcc[name] = (likeAcc[name] || 0) + n; const B = Math.max(1, G.S.likeBatch | 0);
    let k = 0; while (likeAcc[name] >= B && k++ < 3) { likeAcc[name] -= B; G.drop(name, sideOf(name)); }
    if (Object.keys(likeAcc).length > 400) for (const x in likeAcc) if (!likeAcc[x]) delete likeAcc[x];
  };
  EV.follow = function (name) { if (name && gate("f" + name, 30)) G.reinforce(name, sideOf(name), 3, "followed"); };
  EV.share = function (name) { if (name && gate("s" + name, 30)) G.reinforce(name, sideOf(name), 4, "shared the stream"); };
  /* gifts arrive as streaks (repeatCount climbs): only the new part of a streak counts, the closing event adds nothing twice */
  const streaks = new Map();
  EV.gift = function (name, giftName, per, repeat, end) {
    name = name || "A viewer"; per = Math.max(1, +per || 1); repeat = Math.max(1, +repeat || 1);
    const key = name + "|" + giftName; let st = streaks.get(key);
    if (!st || G.t - st.t > 14 || repeat < st.last) st = { last: 0, total: 0, titan: false };
    const delta = repeat - st.last; st.t = G.t; if (delta <= 0) { streaks.set(key, st); return; }
    st.last = repeat; st.total += delta * per; streaks.set(key, st); if (streaks.size > 200) for (const [k, v] of streaks) if (G.t - v.t > 30) streaks.delete(k);
    const team = sideOf(name);
    if (per >= 100 || st.total >= 100) { if (!st.titan) { st.titan = true; G.gift(name, team, per, delta, st.total); } else { const t = G.titan; if (t && t.owner === name && !t.dead) { t.hp = Math.min(t.maxHp, t.hp + per * delta * 4); t.until += 4; } } }
    else G.gift(name, team, per, delta, st.total);
  };

  /* ---------- TikFinity desktop app: ws://localhost:21213/ ---------- */
  const T = G.tik = { ws: null, state: "off", want: false, retry: 0, last: 0 };
  const setStat = (txt, cls) => { const s = $("wsstat"); if (s) { s.textContent = txt; s.className = "stat " + (cls || ""); } };
  const pick = (d, ...ks) => { for (const k of ks) if (d[k] != null && d[k] !== "") return d[k]; return undefined; };
  T.handle = function (raw) {
    let m; try { m = typeof raw === "string" ? JSON.parse(raw) : raw; } catch (e) { return; } if (!m) return;
    const ty = String(m.event || m.type || m.eventType || "").toLowerCase(), d = m.data || m.payload || m;
    const name = pick(d, "nickname", "uniqueId", "username", "userName", "user", "displayName", "unique_id");
    T.last = Date.now(); G.liveSeen = true;
    if (ty === "chat" || ty === "comment") EV.chat(name, pick(d, "comment", "message", "text", "content"));
    else if (ty === "gift") EV.gift(name, pick(d, "giftName", "gift_name", "name") || "Gift", pick(d, "diamondCount", "diamond_count", "coins", "giftValue", "value") || 1, pick(d, "repeatCount", "repeat_count", "count") || 1, pick(d, "repeatEnd", "repeat_end"));
    else if (ty === "like") EV.like(name, pick(d, "likeCount", "like_count", "count") || 1);
    else if (ty === "follow") EV.follow(name);
    else if (ty === "share") EV.share(name);
    else if (ty === "member" || ty === "join" || ty === "roomuser_join") { if (G.S.memberJoin) EV.join(name); }
  };
  T.connect = function () {
    const url = (G.S.ws || "").trim(); if (!url || url === "off") { setStat("TikFinity off", ""); return; }
    T.want = true; if (T.ws) { try { T.ws.onclose = null; T.ws.close(); } catch (e) {} }
    setStat("Connecting to " + url + " ...", ""); let ws;
    try { ws = new WebSocket(url); } catch (e) { setStat("Bad address: " + url, "bad"); return; }
    T.ws = ws; T.state = "connecting";
    ws.onopen = () => { T.state = "on"; T.retry = 0; setStat("Connected to TikFinity - live TikTok events are flowing", "ok"); G.say && G.say("TikTok LIVE connected", "#6fe39a", 1800); };
    ws.onmessage = ev => T.handle(ev.data);
    ws.onerror = () => {};
    ws.onclose = () => { T.state = "off"; if (!T.want) return; T.retry = Math.min(T.retry + 1, 6); setStat("TikFinity not found at " + url + " - retrying (is TikFinity open? Or use the Node bridge, see TIKTOK_GAME.md)", "bad"); setTimeout(() => { if (T.want && T.state !== "on") T.connect(); }, 4000 + T.retry * 2000); };
  };
  T.disconnect = () => { T.want = false; if (T.ws) { try { T.ws.close(); } catch (e) {} } T.state = "off"; setStat("Not connected", ""); };
  $("wsbtn").onclick = () => { G.saveSettings(); if (T.state === "on" || T.want) { T.disconnect(); $("wsbtn").textContent = "Connect"; } else { T.connect(); $("wsbtn").textContent = "Disconnect"; } };
  if (G.S.ws && G.S.ws !== "off" && !G.q.get("sim")) { setTimeout(() => { T.connect(); $("wsbtn").textContent = "Disconnect"; }, 600); }

  /* ---------- simulator + AI bot war ---------- */
  const SIM = G.sim = {};
  const names = ["Marrow_TV", "PixelWitch", "sogg", "nootnoot42", "QueenBaklava", "DoomFridge", "lilcactus", "VoidRunner", "Benny_Bits", "theGoose", "mx_kayla", "AFHxReaper", "Cinder", "Brynn", "Kestrel", "Tamsin"];
  const anyName = () => { const l = [...G.viewers.values()].filter(e => !e.dead); return l.length && Math.random() < .8 ? G.pick(l).name : G.pick(names) + (Math.random() * 90 | 0); };
  SIM.join = () => EV.join(G.pick(names) + (Math.random() * 900 | 0));
  SIM.command = () => { const n = anyName(); const v = G.viewers.get(n.toLowerCase()); if (v) v.ult = 100;
    EV.chat(n, G.pick(["!ult", "!ult", "!heal", "!mage", "!archer", "!druid", "!warrior", "!red", "!blue"])); };
  SIM.likes = () => EV.like(anyName(), 20);
  SIM.follow = () => EV.follow(anyName());
  SIM.share = () => EV.share(anyName());
  SIM.rose = () => EV.gift(anyName(), "Rose", 1, 1, true);
  SIM.roseCombo = () => { const n = anyName(); for (let i = 1; i <= 10; i++) setTimeout(() => EV.gift(n, "Rose", 1, i, i === 10), i * 160); };
  SIM.champion = () => EV.gift(anyName(), "Doughnut", 30, 1, true);
  SIM.galaxy = () => EV.gift(anyName(), "Galaxy", 1000, 1, true);
  const BTN = [["Viewer Join", "join"], ["Chat Command", "command"], ["20x Likes", "likes"], ["Follow", "follow"], ["Share", "share"], ["Rose 1x", "rose"], ["Rose 10x Combo", "roseCombo"], ["Champion Gift", "champion"], ["Galaxy Boss Transform", "galaxy"]];
  const grid = $("sim"); for (const [label, fn] of BTN) { const b = document.createElement("button"); b.textContent = label; b.onclick = () => { G.audio.init(); SIM[fn](); }; grid.appendChild(b); }
  const sb = document.createElement("button"); sb.textContent = "New Round"; sb.onclick = () => { G.castle[0].hp = 0; G.castleHit(0, 1); }; grid.appendChild(sb);

  let botT = 0, evT = 6, titanT = 90;
  G.stepBots = function (dt) {
    if (!G.S.bots) return; botT -= dt;
    if (botT <= 0) { botT = .9; const c = [0, 0]; for (const e of G.ents) if (!e.dead && e.kind === "hero" && e.team < 2) c[e.team]++;
      for (const t of [0, 1]) { const want = G.S.botsPerSide - c[t]; for (let i = 0; i < Math.min(2, want); i++) G.spawnBot(t); } }
    if (!G.S.autoEvents || G.tik.state === "on" || G.round.over) return;
    evT -= dt; titanT -= dt; if (evT > 0) return; evT = G.rand(3, 8);
    const bots = G.ents.filter(e => e.bot && !e.dead), who = () => (bots.length ? G.pick(bots).name : anyName()); const r = Math.random();
    if (r < .38) EV.like(who(), G.S.likeBatch); else if (r < .5) EV.follow(who() + "_f"); else if (r < .56) EV.share(who() + "_s");
    else if (r < .74) EV.gift(who(), "Rose", 1, 1 + (Math.random() * 5 | 0), true); else if (r < .84) EV.gift(who(), "Doughnut", 5 + (Math.random() * 60 | 0), 1, true);
    else if (r < .88 && titanT <= 0 && !G.titan) { titanT = 150; EV.gift(who(), "Galaxy", 1000, 1, true); } else { const b = G.pick(bots); if (b) { b.ult = 100; } }
  };
})();
