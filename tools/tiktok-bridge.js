#!/usr/bin/env node
/* Jester's Village - Copyright (c) 2026 Jose Luis Estrada (JestSayin96). All rights reserved. Proprietary; see LICENSE. */
/* TikTok LIVE -> Battle Game event bridge.
 *
 *   node tools/tiktok-bridge.js <tiktok_username>          # real stream
 *   node tools/tiktok-bridge.js --demo                      # fake events, no TikTok needed
 *   node tools/tiktok-bridge.js --no-tiktok                 # just the socket + webhook (TikFinity / Streamer.bot -> here)
 *
 * Options:  --port 21213   --host 127.0.0.1   --session <tiktok sessionid cookie, optional>
 *
 * What it does: runs a tiny WebSocket server (default ws://localhost:21213, the address the game
 * connects to) and re-broadcasts every event to the game as standardized JSON:
 *   { type: "chat"|"gift"|"like"|"follow"|"share"|"member",
 *     user: { id, name }, text, giftName, diamonds, repeat, likeCount, totalLikeCount }
 * The same port also accepts webhooks, so TikFinity / Streamer.bot can push events in over HTTP:
 *   POST http://localhost:21213/event   body = JSON (one event or an array)
 *   GET  http://localhost:21213/event?type=gift&user=NAME&giftName=Rose&diamonds=1&repeat=10
 *   GET  http://localhost:21213/health
 *
 * No npm dependencies are needed for the socket/webhook/--demo parts. Only talking to TikTok
 * itself needs:   npm i tiktok-live-connector
 * (written against v1 `WebcastPushConnection` and v2 `TikTokLiveConnection`; both are handled).
 */
"use strict";
const http = require("http");
const crypto = require("crypto");

const argv = process.argv.slice(2);
const flag = (n) => argv.includes("--" + n);
const opt = (n, d) => { const i = argv.indexOf("--" + n); return i > -1 && argv[i + 1] ? argv[i + 1] : d; };
const PORT = +opt("port", 21213), HOST = opt("host", "127.0.0.1");
const username = argv.find((a, i) => !a.startsWith("--") && (i === 0 || !argv[i - 1].startsWith("--") || ["demo", "no-tiktok"].includes(argv[i - 1].slice(2)))) || "";

/* ---------------- tiny RFC 6455 server (text frames out, ignores what clients send) ---------------- */
const clients = new Set();
function frame(str) {
  const p = Buffer.from(str, "utf8"), n = p.length;
  const h = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x81; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })();
  return Buffer.concat([h, p]);
}
function broadcast(ev) {
  const buf = frame(JSON.stringify(ev));
  for (const c of clients) { try { c.write(buf); } catch (_) { clients.delete(c); } }
  if (!flag("quiet")) console.log(new Date().toISOString().slice(11, 19), ev.type.padEnd(6), ev.user.name, ev.type === "gift" ? `${ev.giftName} x${ev.repeat} (${ev.diamonds}c)` : ev.type === "chat" ? ev.text : ev.type === "like" ? "+" + ev.likeCount : "");
}
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" };
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  if (u.pathname === "/health") { res.writeHead(200, cors); return res.end(JSON.stringify({ ok: true, clients: clients.size })); }
  if (u.pathname === "/event") {
    const done = (list) => { let n = 0; for (const e of list) { const ev = normalize(e); if (ev) { broadcast(ev); n++; } } res.writeHead(n ? 200 : 400, cors); res.end(JSON.stringify({ sent: n })); };
    if (req.method === "GET") return done([Object.fromEntries(u.searchParams)]);
    let body = ""; req.on("data", (d) => { body += d; if (body.length > 1e6) req.destroy(); });
    req.on("end", () => { try { const j = JSON.parse(body || "{}"); done(Array.isArray(j) ? j : [j]); } catch (_) { res.writeHead(400, cors); res.end('{"error":"bad json"}'); } });
    return;
  }
  res.writeHead(200, { "Content-Type": "text/plain", ...cors }); res.end("Jester's Village TikTok bridge. WebSocket on this port; POST /event for webhooks.\n");
});
server.on("upgrade", (req, sock) => {
  const key = req.headers["sec-websocket-key"];
  if (!key) return sock.destroy();
  const acc = crypto.createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + acc + "\r\n\r\n");
  clients.add(sock);
  console.log("game connected (" + clients.size + " client" + (clients.size > 1 ? "s" : "") + ")");
  sock.on("data", (b) => { if ((b[0] & 15) === 8) { try { sock.end(Buffer.from([0x88, 0])); } catch (_) {} } }); // answer close frames; everything else is ignored
  sock.on("close", () => clients.delete(sock)); sock.on("error", () => clients.delete(sock));
});

/* ---------------- normalise whatever we are handed into the game's standard event ---------------- */
const TYPES = { chat: "chat", comment: "chat", gift: "gift", like: "like", follow: "follow", share: "share", member: "member", join: "member" };
function normalize(m) {
  if (!m || typeof m !== "object") return null;
  const d = m.data && typeof m.data === "object" ? m.data : m;
  let t = m.type || m.event || (m.event && m.event.type); if (t && typeof t === "object") t = t.type;
  t = TYPES[String(t || "").toLowerCase().replace(/[^a-z]/g, "")];
  if (!t) return null;
  const usr = d.user && typeof d.user === "object" ? d.user : {};
  const id = d.uniqueId || usr.uniqueId || d.userId || usr.userId || (typeof m.user === "string" ? m.user : "") || d.username || d.nickname || "viewer";
  const name = d.nickname || usr.nickname || (typeof m.user === "string" ? m.user : "") || d.uniqueId || usr.uniqueId || d.username || String(id);
  const gd = d.giftDetails || d.gift || {};
  return {
    type: t, user: { id: String(id), name: String(name) }, text: String(d.comment ?? d.text ?? d.message ?? ""),
    giftName: String(d.giftName ?? gd.giftName ?? gd.name ?? "Gift"),
    diamonds: +(d.diamondCount ?? d.diamonds ?? d.coins ?? gd.diamondCount ?? gd.diamond_count ?? 0) || 0,
    repeat: +(d.repeatCount ?? d.repeat ?? 1) || 1,
    likeCount: +(d.likeCount ?? d.count ?? 1) || 1, totalLikeCount: +(d.totalLikeCount ?? 0) || 0,
  };
}

/* ---------------- TikTok LIVE (optional dependency) ---------------- */
function startTikTok(user) {
  let lib; try { lib = require("tiktok-live-connector"); } catch (_) {
    console.error("tiktok-live-connector is not installed.  Run:  npm i tiktok-live-connector"); process.exit(1);
  }
  const Conn = lib.TikTokLiveConnection || lib.WebcastPushConnection;
  const conn = new Conn(user.replace(/^@/, ""), opt("session", "") ? { sessionId: opt("session", "") } : {});
  const on = (n, f) => conn.on(n, f);
  on("chat", (d) => push("chat", d));
  on("member", (d) => push("member", d));
  on("like", (d) => push("like", d));
  on("follow", (d) => push("follow", d));
  on("share", (d) => push("share", d));
  on("gift", (d) => {
    // a streak of one gift type is reported many times as it grows: forward it once, when it ends
    const gt = d.giftType ?? d.giftDetails?.giftType;
    if (gt === 1 && d.repeatEnd === false) return;
    push("gift", d);
  });
  function push(type, d) { const ev = normalize({ type, data: d }); if (ev) broadcast(ev); }
  const go = () => conn.connect().then((s) => console.log("connected to @" + user + (s && s.roomId ? " (room " + s.roomId + ")" : ""))).catch((e) => { console.error("TikTok connect failed:", e && e.message || e, "- retrying in 15s"); setTimeout(go, 15000); });
  on("disconnected", () => { console.log("TikTok disconnected - retrying in 10s"); setTimeout(go, 10000); });
  go();
}

/* ---------------- demo feed ---------------- */
function startDemo() {
  const names = ["maya", "jin", "kai_x", "bluefox", "Lumi", "neo99", "tess", "orbit", "quartz", "pip"];
  const pick = (a) => a[(Math.random() * a.length) | 0];
  console.log("demo feed running - fake viewers will chat, like, follow and send gifts");
  setInterval(() => {
    const u = pick(names) + ((Math.random() * 20) | 0), r = Math.random(), base = { user: { id: u, name: u } };
    if (r < 0.5) broadcast(Object.assign({ type: "chat", text: pick(["gg", "!join", "!red", "!blue", "!mage", "!archer", "!ult", "!heal", "go go go"]), diamonds: 0, repeat: 1, likeCount: 1, giftName: "" }, base));
    else if (r < 0.75) broadcast(Object.assign({ type: "like", text: "", likeCount: 5 + ((Math.random() * 25) | 0), giftName: "", diamonds: 0, repeat: 1 }, base));
    else if (r < 0.83) broadcast(Object.assign({ type: pick(["follow", "share"]), text: "", likeCount: 1, giftName: "", diamonds: 0, repeat: 1 }, base));
    else broadcast(Object.assign({ type: "gift", text: "", likeCount: 1 }, base, r < 0.95 ? { giftName: "Rose", diamonds: 1, repeat: pick([1, 3, 10]) } : r < 0.99 ? { giftName: "Doughnut", diamonds: 30, repeat: 1 } : { giftName: "Galaxy", diamonds: 1000, repeat: 1 }));
  }, 700);
}

server.listen(PORT, HOST, () => {
  console.log(`Battle Game bridge: ws://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}   (webhook: POST http://localhost:${PORT}/event)`);
  if (flag("demo")) startDemo();
  else if (!flag("no-tiktok")) { if (!username) { console.log("no username given: running socket + webhook only (use --demo for fake events)"); } else startTikTok(username); }
});
server.on("error", (e) => { console.error(e.code === "EADDRINUSE" ? `port ${PORT} is already in use (is TikFinity running its own socket there? then point the game at it directly and skip this bridge)` : e.message); process.exit(1); });
module.exports = { normalize };
