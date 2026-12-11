/* ui.js - viewer-first HUD (castle bars, Top 3 MVP, legend, compact event banner, Titan bar, Ultimate banner)
   and the setup / simulator drawer. All DOM, scaled with the stage. */
(function () {
  "use strict";
  const G = window.G, L = G.L, $ = id => document.getElementById(id);
  const stage = $("stage"), cv = $("cv");
  stage.className = L.aspect === "vertical" ? "v" : "l";
  stage.style.width = L.W + "px"; stage.style.height = L.H + "px"; cv.width = L.W; cv.height = L.H;
  function fit() { const k = Math.min(innerWidth / L.W, innerHeight / L.H); stage.style.transform = "scale(" + k + ")"; G.scale = k; }
  addEventListener("resize", fit); fit();
  $("legend").style.top = L.legendY + "px";
  if (!G.S.hud) $("hud").classList.add("off");

  const UI = G.ui = {};
  /* ---------- compact event banner: one pill under the top HUD; a rush of events speeds up, never piles up ---------- */
  const queue = []; let cur = null, until = 0;
  UI.banner = function (text, color, ms) {
    if (queue.length > 7) queue.splice(0, queue.length - 4);
    queue.push({ text, color: color || "#fff", ms: ms || 2000 });
  };
  let pend = [], pendAt = 0;
  UI.joined = function (name, team) { pend.push([name, team]); if (!pendAt) pendAt = performance.now() + 700; };
  UI.ult = function (e) {
    const q = UI.ultQ = UI.ultQ || [];
    if (q.length > 3) q.shift();
    q.push({ dir: e.u.d, skill: e.u.s || "Brave Burst", who: e.name, color: G.COLORS[e.team] });
  };
  let ultUntil = 0;
  UI.update = function (now) {
    if (pendAt && now > pendAt) {
      pendAt = 0; const j = pend; pend = [];
      if (j.length === 1) UI.banner(j[0][0] + " joined the " + G.TEAMNAME[j[0][1]] + " army", G.COLORS[j[0][1]], 1500);
      else { const r = j.filter(x => x[1] === 0).length; UI.banner(j.length + " viewers joined (" + j.slice(0, 3).map(x => x[0]).join(", ") + (j.length > 3 ? "..." : "") + ")", "#fff", 1700); }
    }
    const b = $("banner");
    if (cur && now > until) { b.classList.remove("on"); cur = null; until = now + 90; }
    if (!cur && queue.length && now > until) {
      cur = queue.shift(); const rush = queue.length > 2; b.textContent = cur.text; b.style.borderColor = cur.color; b.style.color = "#fff";
      b.style.boxShadow = "0 0 18px " + cur.color + "88"; b.classList.add("on"); until = now + (rush ? 900 : cur.ms);
    }
    /* Ultimate banner */
    const u = $("ult");
    if (ultUntil && now > ultUntil) { u.classList.remove("on"); ultUntil = 0; }
    if (!ultUntil && UI.ultQ && UI.ultQ.length) {
      const q = UI.ultQ.shift(); const im = $("ultimg"); im.style.display = ""; im.onerror = () => { im.style.display = "none"; }; im.src = "art_v2/ultimate/portraits/" + q.dir + ".png";
      $("ultskill").textContent = q.skill.toUpperCase(); $("ultskill").style.color = q.color; $("ultwho").textContent = q.who;
      u.classList.remove("on"); void u.offsetWidth; u.classList.add("on"); ultUntil = now + 1500; G.audio.sfx("ult_boss");
    }
  };
  /* ---------- bars + MVP, refreshed a few times a second ---------- */
  let acc = 0, lastKey = "";
  UI.tick = function (dt) {
    acc += dt; if (acc < .25) return; acc = 0;
    for (const t of [0, 1]) { const c = G.castle[t], f = Math.max(0, c.hp / c.max); $(t ? "hpB" : "hpR").style.width = (f * 100).toFixed(1) + "%"; $(t ? "hpBt" : "hpRt").textContent = Math.ceil(c.hp) + " / " + c.max; }
    $("round").firstChild.nodeValue = "ROUND " + G.round.n; $("wins").textContent = "WINS  " + G.DB.wins[0] + " - " + G.DB.wins[1];
    const list = [...G.round.kills.values()].sort((a, b) => b.kills - a.kills || b.lvl - a.lvl).slice(0, 3);
    const key = list.map(x => x.n + x.kills + x.lvl).join("|");
    if (key !== lastKey) { lastKey = key; const ol = $("mvpl"); ol.innerHTML = "";
      if (!list.length) ol.innerHTML = "<li><span class='nm' style='opacity:.6'>Waiting for the first kill...</span></li>";
      list.forEach((x, i) => { const li = document.createElement("li"); li.innerHTML = "<span>" + (i + 1) + "</span><span class='dot' style='background:" + G.COLORS[x.team] + "'></span><span class='nm'></span><span class='k'>" + x.kills + "</span><span class='lv'>Lv" + x.lvl + "</span>"; li.querySelector(".nm").textContent = x.n; ol.appendChild(li); }); }
    const t = G.titan, bs = $("boss");
    if (t && !t.dead) { bs.classList.add("on"); $("bossname").textContent = "TITAN " + t.name; $("bosst").textContent = Math.max(0, Math.ceil(t.until - G.t)) + "s"; $("bosshp").style.width = (Math.max(0, t.hp / t.maxHp) * 100).toFixed(1) + "%"; }
    else bs.classList.remove("on");
  };

  /* ---------- drawer ---------- */
  const dr = $("drawer");
  const open = v => { dr.classList.toggle("open", v == null ? !dr.classList.contains("open") : v); };
  $("gear").onclick = () => open(); $("dclose").onclick = () => open(false);
  addEventListener("keydown", e => { if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key.toLowerCase();
    if (k === "s") open(); else if (k === "h") $("hud").classList.toggle("off"); });
  const go = a => { G.S.aspect = a; G.saveSettings(); const u = new URL(location.href); u.searchParams.set("aspect", a); location.href = u.toString(); };
  $("aV").onclick = () => go("vertical"); $("aL").onclick = () => go("landscape");
  $(L.aspect === "vertical" ? "aV" : "aL").classList.add("on");
  const bind = (id, key, num) => { const el = $(id); if (el.type === "checkbox") { el.checked = !!G.S[key]; el.onchange = () => { G.S[key] = el.checked; G.saveSettings(); if (key === "sfx" || key === "amb") G.audio.init(); if (key === "amb" && G.audio.amb) G.audio.amb.g.gain.value = el.checked ? .22 : 0; }; }
    else { el.value = G.S[key]; el.oninput = () => { G.S[key] = num ? +el.value : el.value; G.saveSettings(); if (key === "vol") G.audio.setVol(+el.value); }; } };
  bind("tBots", "bots"); bind("tAuto", "autoEvents"); bind("tMember", "memberJoin"); bind("tSfx", "sfx"); bind("tAmb", "amb");
  bind("rVol", "vol", 1); bind("nBots", "botsPerSide", 1); bind("nMax", "maxHeroes", 1); bind("nLike", "likeBatch", 1); bind("wsurl", "ws");
  UI.openDrawer = open;
})();
