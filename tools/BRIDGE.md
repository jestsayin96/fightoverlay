# Battle Game: TikTok LIVE setup

The Battle Game (`game.html`, or `index.html?mode=game`) is a full-screen interactive mode. The OBS Twitch
overlay in `index.html` is a separate mode and is unaffected by anything here.

Open it with:

| What | URL |
|---|---|
| Vertical 9:16 (1080x1920, TikTok LIVE default) | `game.html?aspect=vertical` |
| Landscape 16:9 (1920x1080) | `game.html?aspect=landscape` |
| Same thing from the overlay URL | `index.html?mode=game&aspect=vertical` |
| Clean capture (no panels) | add `&sim=0&ui=0&start=1` (setup has a **COPY CAPTURE URL** button) |
| Different socket address | add `&ws=ws://localhost:21213` |
| Fake viewers, offline | add `&demo=1` |

Other parameters: `bots=0` (no AI bots), `botcount=14` (bots per side), `connect=0` (never open the socket), `speed=2`.
Keys: **S** simulator, **G** setup, **A** aspect, **P** pause, **H** hide every panel.

## What the game listens for

A WebSocket client (default `ws://localhost:21213`, change it in setup or with `?ws=`). It reconnects on its own.
Each message is JSON, one event or an array. Standardized shape:

```json
{ "type": "gift", "user": { "id": "maya", "name": "Maya" }, "giftName": "Rose", "diamonds": 1, "repeat": 10 }
```

| type | fields used |
|---|---|
| `chat` | `user`, `text` (commands: `!join !red !blue !warrior !mage !archer !druid !ult !heal`) |
| `gift` | `user`, `giftName`, `diamonds` (coins per gift, `diamondCount`), `repeat` (`repeatCount`) |
| `like` | `user`, `likeCount` (every 15 likes from one viewer = one support drop) |
| `follow`, `share`, `member` | `user` |

The game also accepts the raw shapes the common tools emit: `{event, data}` envelopes, `uniqueId` / `nickname`,
`comment`, `giftName`, `diamondCount`, `repeatCount`, `likeCount`, `giftDetails.*`, and Streamer.bot's
`{event:{type}, data}`. A streakable gift that is still mid-streak (`repeatEnd:false`) is ignored; it counts once when the streak ends.

Gift tiers use the per-gift coin value (`diamonds`), and `repeat` scales the effect:

* **1-4 coins** (Rose, GG): full heal, +1 level per repeat, secondary attack burst. A 10x combo is +10 levels and a bigger burst.
* **5-99 coins**: named Elite Champion ally (up to 3 for a big combo) plus a team Ultimate with a banner.
* **100+ coins**: the gifter becomes a Titan raid boss with a boss bar; everyone else fights it. Back to normal (+levels) when it dies or after 95 s.

## Option A: the local bridge (this repo)

```
node tools/tiktok-bridge.js <your_tiktok_username>
```

Needs Node 18+ and `npm i tiktok-live-connector` once (only for talking to TikTok; the socket, webhook and `--demo` parts have no dependencies).
Start it while you are LIVE, then open the game. Other flags:

* `--demo` fake viewers (tests the whole pipe with no TikTok)
* `--no-tiktok` just the socket + webhook (for Option B/C below)
* `--port 21213`, `--host 127.0.0.1`, `--session <sessionid>` (optional, TikTok session cookie), `--quiet`

`tiktok-live-connector` is an unofficial, reverse-engineered library; TikTok can break it at any time. The bridge handles its v1
(`WebcastPushConnection`) and v2 (`TikTokLiveConnection`) APIs but was not run against a live TikTok stream in development.

## Option B: TikFinity

TikFinity publishes a local WebSocket event API at `ws://localhost:21213/`. With TikFinity running and connected to your LIVE,
leave the game's address at `ws://localhost:21213` and skip the bridge (do not run both: they use the same port).
Its payloads are read by the game's normalizer as `{event, data}` messages. If an event type does not show up, check it in the
browser console: unknown shapes are ignored silently.

## Option C: webhooks (TikFinity actions, Streamer.bot "Fetch URL", any tool that can call a URL)

Run `node tools/tiktok-bridge.js --no-tiktok --port 21214`, point the game at `ws://localhost:21214`, then have your tool call:

```
GET  http://localhost:21214/event?type=gift&user=NAME&giftName=Rose&diamonds=1&repeat=10
POST http://localhost:21214/event      {"type":"chat","user":"NAME","comment":"!join"}
```

`type` is one of `chat gift like follow share member`. Query/body field names: `user` (or `nickname`/`uniqueId`), `comment`, `giftName`, `diamonds`
(or `diamondCount`), `repeat` (or `repeatCount`), `likeCount`. Use your tool's own placeholders for the values.

## Showing it on TikTok LIVE

Add the capture URL as a browser/window source in TikTok LIVE Studio (or OBS, then stream that), sized 1080x1920 for vertical.
The bottom ~350 px and the right edge are left calm because TikTok's own chat and buttons sit there.

## Testing with no stream

Open the game, use the **Event Simulator** panel (Viewer Join, Chat Command, 20x Likes, Follow, Share, Rose 1x, Rose 10x Combo,
Champion Gift, Galaxy Boss Transform). AI bots keep the battle running. `node tools/verify.js` runs the same events headlessly.
