# fightoverlay

A Twitch stream overlay for [JestSayin96](https://twitch.tv/JestSayin96). Viewers who
talk in chat become adventurers who march in from the left. Monsters and bosses come
from the right. They meet in the middle and fight.

## Battle Game mode (TikTok LIVE)

A separate, full-screen interactive mode lives in `game.html` (also reachable as `index.html?mode=game`, or with the **BATTLE GAME**
button in the overlay's setup). It has a painted multi-lane battlefield, vertical 9:16 and landscape 16:9 layouts, an on-screen action
legend, a top-3 MVP board, castle HP bars, a boss bar, and viewer mechanics for chat commands, likes, follows/shares and three gift tiers.
Events arrive over a local WebSocket (`ws://localhost:21213`), with a built-in simulator and AI bots for offline play.
The OBS overlay is untouched and remains the default. Setup, URLs and bridge instructions: [tools/BRIDGE.md](tools/BRIDGE.md).

## Running it

**In OBS:** add a Browser source pointing at

```
https://jestsayin96.github.io/fightoverlay/?channel=YOURTWITCHNAME
```

Set it to **1920x1080**, and untick both **Shutdown source when not visible** and
**Refresh browser when scene becomes active** — either one wipes your viewers' hats and
points on every scene change. Put the source above your gameplay in the scene.

That is all the chat avatars need. Twitch allows anonymous chat reading, so there is no
token, no Client ID, and nothing to sign in to.

You can also leave the channel off the URL and set it in the panel: right-click the
source, choose **Interact**, press `S`, type the channel and press START.

## Running it on another channel

Nothing is hardcoded to one channel, so a second streamer does not need a copy, a fork
or a deploy of their own. They point their own OBS at the same hosted page with their
own name on it:

```
https://jestsayin96.github.io/fightoverlay/?channel=THEIRNAME
```

Their viewers' progress lives in their own browser, under a save key of their own (see
**Progress saves**), so the two channels never see each other's levels, coins or hats.

For follows, subs and channel points they need their **own** Twitch application — those
are tied to a broadcaster's account, not to this page. They register one as described
below and set its OAuth Redirect URL to this same page.

The trade-off worth saying out loud: they are running *this* copy. If this Pages site
changes or goes away, theirs changes or goes away with it.

Note that doing this is permitted by the [LICENSE](LICENSE); hosting their own public
copy is not.

## Optional: follows, subs and channel points

These need a Twitch token with three scopes:

- `moderator:read:followers`
- `channel:read:redemptions`
- `channel:read:subscriptions`

Generate one at twitchtokengenerator.com and type the Client ID and token into the
setup panel. They are stored in your browser only and are never sent anywhere except
Twitch.

**Never put the token in the URL.** This page is public; a token in a query string is
visible to anyone with the link.

With a token connected:

| Event | What happens |
|---|---|
| Follow | They join the monster side |
| Subscribe | They join the heroes, crowned |
| Channel points — title contains `boss`/`raid`/`titan` | Summons a boss |
| Channel points — title contains `loot`/`chest`/`treasure` | Drops a chest |
| Channel points — title contains `monster`/`mob`/`horde` | Spawns a tougher monster |

## Chat commands

Actions: `!jump` `!dance` `!wave` `!sit` `!hug name` `!attack name` `!bomb` `!explode` `!hat` `!color red` `!vstats` `!hideavatar`

Points: `!vshop` `!vpoints` `!vbuy crown` `!vgive name 10` `!vtop` `!vavatar mage`

Minigames: `!vslots 10` for points. Soccer, basketball, battle royale and duels are **channel point rewards** (name a reward with `soccer`, `basketball`, `royale` or `duel` in its title). Soccer (6-a-side: GK, 2 DF, MF, 2 FW) and basketball (5-a-side: PG, SG, SF, PF, C) are heroes vs monsters, first to 10 wins (golden goal if still tied after 15 min). Every player shows a position tag. Chatters play, followers fill empty hero spots (and walk off when it ends), spawned monsters fill the other side. Royale runs about 6 min. In a duel everyone else stands back on their own side (heroes left, monsters right) and the two duellers fight in the middle ring. Suggested price 500 points, no cooldowns: redemptions go into an in-order queue (the HUD shows `NEXT:`) and start one after another.

Broadcaster and mods only: `!vmass dance`. Bosses are
deliberately not a free command - viewers summon them with channel points, and
a free equivalent would make the reward worthless. `!monster` and `!loot` do
not exist for the same reason.

Fun: `!v8ball will I win` · `!vroll 2d6` · `!vlog` shows the battle log · `!vhelp`

Floor: `!vlounge` parks the monsters. `!vwar` brings the horde back.
Mods: `!vmass dance`

**Every command starts with `!v`.** No exceptions - `!vjump`, `!vshop`, `!vroll`,
`!v8ball`, all of them. This channel also runs Bellmire HD, which reserves the whole
`v` prefix, so nothing here can ever collide with it. Working out ownership name by
name meant a round of churn for viewers every time either side added a command; one
rule ends that. Typing a bare name answers once with where the command lives.



## Abilities

Each viewer's signature spell is derived from their username, so the same person always
casts the same thing. Fireball, Chain Lightning, Whirlwind, Holy Smite, Frost Nova,
Venom Cloud, Mending Light, Crescent Slash — and Meteor once they reach level 10. The
spell also decides their class and silhouette.

The broadcaster is always the hooded Jester Mage: his own character, drawn from his
artwork (`tools/source/mage_jester.jpg`, animated by `tools/make_jester.py`). No shop item
or class command can change it.

## Progress saves

Levels, kills, deaths, hats and colours are kept in the browser's local storage, so your
regulars keep their characters between streams. **Wipe Save** in the setup panel resets
everyone to level 1, for the current channel only.

The ledger is keyed per channel (`jv-save-v1:<channel>`), so running two channels in one
browser keeps their audiences separate. Progress saved under the older single global key
is carried across on first load rather than reset — the first channel to load claims it,
and a marker stops any later channel inheriting a stranger's levels.

It is per browser, so OBS and your desktop browser each keep their own copy, and clearing
site data clears it.

## Tuning

Everything worth adjusting is in the `T` block near the top of the script:

| Setting | Does |
|---|---|
| `stripTop` / `stripBot` | How high up the screen the fighters stand |
| `march` | Walking speed in px/sec |
| `heroHold` / `mobHold` | Where each side waits when there is nothing to fight |
| `maxHeroes` / `maxMobs` | How many bodies on screen at once |
| `idleSpawn` / `idleFloor` | How often monsters wander in during dead air |
| `engage` | How close they get before swinging |

Character size is the `depth()` function just below the render header.

## Keys (for testing outside OBS)

`S` setup · `D` demo · `B` boss · `M` monster · `H` hero · `L` loot
`G` hangout · `R` royale · `K` hoop · `V` show/hide the battle log

These only work when the page has focus, so in OBS you need **Interact**. They are not
shown on screen — that corner now carries hints aimed at viewers instead.

## License

**Copyright (c) 2026 Jose Luis Estrada (JestSayin96). All rights reserved.
Proprietary — not open source, not public domain.** See [LICENSE](LICENSE).

This repository is public so GitHub Pages can serve it, and a browser overlay has to
transmit its own source in order to render. Neither is a licence.

**You may not** sell it, redistribute it, host a public copy, extract or re-draw its
artwork for another project, or train a model on it.

The characters, effects and castles in `sprites/` were made for this project. A few files
(19 loot icons, 30 unused monster sprites) are third-party CC0 and are **not** claimed -
[LICENSES.md](LICENSES.md) lists exactly which. The commit history timestamps how each
sprite and line of code was made. Infringing copies are met with DMCA notices to the
host, the storefront and the payment processor.

**Permission is available and often granted to anyone who asks first** — open an
[issue](https://github.com/jestsayin96/fightoverlay/issues). Asking costs you a message.

## Parade mode (check any unit's moves)

Open the page with `?parade=heroes` or `?parade=monsters` to walk every unit through its moves, one at a time.
Add `&ponly=H5` (heroes are H1..H41, monsters M1..M71, alphabetical by art folder) to test one unit, and `&pspeed=1` for normal speed.
Example: `index.html?parade=monsters&ponly=M14`.
