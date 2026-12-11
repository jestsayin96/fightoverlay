# Jester's Village - TikTok LIVE Battle Game (`game.html`)

A standalone full-screen game for TikTok LIVE. It is separate from the OBS Twitch overlay (`index.html`), which is untouched.
It shares only the art and sound files in `art_v2/`, read-only.

**URL:** https://jestsayin96.github.io/fightoverlay/game.html

| Mode | URL |
|---|---|
| Vertical 9:16 (1080x1920, TikTok LIVE Studio default) | `game.html?aspect=vertical` |
| Landscape 16:9 (1920x1080) | `game.html?aspect=landscape` |
| Offline test (no connection attempt) | `game.html?sim=1` |

Other options: `?ws=ws://host:port/` (event source), `?bots=0` (no bot filler), `?hud=0`, `?speed=1.5`.
Keys: **S** opens the setup drawer, **H** hides the HUD. Settings save in the browser (`jvgame.settings.v1`).

## What viewers do

| Viewer action | Result |
|---|---|
| Comment / `!join` | Spawns a named hero. `!red` / `!blue` pick a side. `!warrior` `!mage` `!archer` `!druid` pick a class |
| `!ult` / `!heal` | Ultimate / heal (charged by fighting) |
| Tap / Likes (batch of 15 by default) | Healing rain, arrow barrage or berserk aura, credited to the viewer |
| Follow / Share | Elite reinforcement squad plus shoutout banner |
| Rose, GG (1 coin) | Full heal, +1 level or size, secondary attack burst |
| 5-99 coins | Named Elite Champion or monster ally plus Ultimate banner |
| 100+ coins (Galaxy, Lion...) | The gifter becomes a giant **Raid Boss / Titan** with a top-of-screen boss bar |

Combos count: a streak of small gifts totalling 100+ coins also summons the Titan.

## Connect to TikTok - Option A: TikFinity (recommended)

1. Open the **TikFinity Desktop App** and connect it to your TikTok LIVE.
2. Leave its local WebSocket on the default `ws://localhost:21213/`.
3. Open `game.html`. It connects on its own. Status shows in the setup drawer (press S). The URL there is editable.
4. In OBS, TikTok LIVE Studio, or TikTok LIVE Studio's window capture, add the page as a Browser Source / window. Size 1080x1920 (vertical) or 1920x1080.

## Connect to TikTok - Option B: Node bridge (no TikFinity)

```
npm install tiktok-live-connector ws
node tools/tiktok-bridge.js your_tiktok_username
```
It serves the same `ws://localhost:21213/` socket. Do not run it together with TikFinity. If it cannot connect, check that you are LIVE and the username is right.

## Testing without TikTok

Press S to open the drawer. Simulator buttons: Viewer Join, Chat Command, 20x Likes, Follow, Share, Rose 1x, Rose 10x Combo, Champion Gift, Galaxy Boss Transform, New Round.
**AI Bot War** (on by default) keeps both armies fighting non-stop, and random events fire while no TikTok source is connected.
Simulator names are never saved; viewers are saved only after real TikTok events arrive.

## Files

`game.html`, `game/{catalog,core,world,sim,ui,net,main}.js`, `game/game.css`.
`game/catalog.js` is generated read-only from `index.html` by `tools/gen_game_catalog.py`. Re-run it after new units are added.
