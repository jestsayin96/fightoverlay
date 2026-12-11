#!/usr/bin/env node
/* Jester's Village - TikTok LIVE bridge (optional fallback to the TikFinity Desktop App).
 * Connects to a TikTok LIVE with `tiktok-live-connector` and re-serves the events as a local
 * WebSocket on ws://localhost:21213/ in the {event, data} format game.html reads.
 *
 *   npm install tiktok-live-connector ws
 *   node tools/tiktok-bridge.js <tiktok_username> [port]
 *
 * Do not run this at the same time as TikFinity (same port).
 */
"use strict";
const user = (process.argv[2] || process.env.TIKTOK_USER || "").replace(/^@/, "");
const port = +(process.argv[3] || process.env.PORT || 21213);
if (!user) { console.error("Usage: node tools/tiktok-bridge.js <tiktok_username> [port]"); process.exit(1); }

let WebSocketServer, TikTokLiveConnection, WebcastEvent;
try { ({ WebSocketServer } = require("ws")); } catch (e) { console.error("Missing 'ws'. Run: npm install ws tiktok-live-connector"); process.exit(1); }
try { const m = require("tiktok-live-connector"); TikTokLiveConnection = m.TikTokLiveConnection || m.WebcastPushConnection; WebcastEvent = m.WebcastEvent || null; }
catch (e) { console.error("Missing 'tiktok-live-connector'. Run: npm install ws tiktok-live-connector"); process.exit(1); }

const wss = new WebSocketServer({ port });
const send = (event, data) => { const s = JSON.stringify({ event, data }); for (const c of wss.clients) if (c.readyState === 1) c.send(s); };
wss.on("listening", () => console.log("[bridge] game socket ready on ws://localhost:" + port + "/"));
wss.on("connection", () => console.log("[bridge] game connected (" + wss.clients.size + " client(s))"));

const who = d => ({ nickname: d.nickname || d.user?.nickname || d.uniqueId || d.user?.uniqueId || "viewer", uniqueId: d.uniqueId || d.user?.uniqueId || "" });
const ev = n => (WebcastEvent && WebcastEvent[n.toUpperCase()]) || n;
const lastGift = new Map();

function start() {
  const conn = new TikTokLiveConnection(user);
  const on = (name, fn) => conn.on(ev(name), fn);
  on("chat", d => send("chat", { ...who(d), comment: d.comment }));
  on("like", d => send("like", { ...who(d), likeCount: d.likeCount || 1 }));
  on("follow", d => send("follow", who(d)));
  on("share", d => send("share", who(d)));
  on("member", d => send("member", who(d)));
  on("gift", d => {
    const g = d.giftDetails || {}, coins = d.diamondCount || g.diamondCount || 1, type = g.giftType ?? d.giftType;
    const streaking = type === 1, key = (d.uniqueId || "") + "|" + (d.giftName || g.giftName);
    /* streakable gifts fire repeatedly; the game counts the delta, so just forward repeatCount + repeatEnd */
    send("gift", { ...who(d), giftName: d.giftName || g.giftName || "Gift", diamondCount: coins,
      repeatCount: d.repeatCount || 1, repeatEnd: streaking ? !!d.repeatEnd : true });
    lastGift.set(key, Date.now());
  });
  conn.connect().then(s => console.log("[bridge] connected to @" + user + " room " + (s.roomId || ""))).catch(e => {
    console.error("[bridge] connect failed: " + (e && e.message || e) + " - retrying in 15s"); setTimeout(start, 15000);
  });
  on("disconnected", () => { console.log("[bridge] TikTok disconnected - retrying in 10s"); setTimeout(start, 10000); });
}
start();
