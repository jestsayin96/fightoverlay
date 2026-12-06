# art_v2 in the live overlay

`index.html` now loads art_v2. Nothing else about the overlay changed.

## What is wired in
- **Units**: `V2_TABLE` (embedded in index.html) swaps 113 sprite keys to `art_v2/units/<name>/` sheets. Old keys are replaced in place (`knight`, `mage`, `druid`, `mob_wraith` keep their old art: no launch-ready v2). The streamer is `jester` -> `streamer_jester`, never re-tinted.
- **Pools**: new heroes join `HERO_SPRITES`, new monsters join `MOB_SPRITES`. Bosses use their existing `boss_*` keys. NOTE: a viewer with no saved class gets their class from a hash over the pool, so adding heroes reshuffles those viewers once.
- **Size**: each unit is drawn at `V2_TABLE[key][2]` px tall (about 98 for people, 70-82 for small beasts, 118-134 for bosses before the boss multipliers). `?v2scale=1.2` enlarges every v2 unit. Edit `art_v2/overlay_scale.json`/`tools/gen_v2_table.py`, then run `python3 art_v2/tools/gen_v2_table.py` to rewrite the embedded tables.
- **Loading**: sheets load the first time a unit appears; a background trickle warms the rest. They are shrunk once on load to draw size.
- **Element VFX**: plain projectiles draw the element bolt (`<el>_projectile`) and impact (`<el>_impact`), spells show `<el>_charge` at the hand, healers show `heal`. Colour -> element by hue.
- **Ultimates**: after a unit's own Ultimate fires, `v2UltShow` adds the element sigil (under the unit), charge, chained bursts + hit sparks + shake, lane dim, and a portrait cut-in with the skill banner. New heroes get an Ultimate from the element table; original ones keep theirs.

## Switches (URL params on the browser-source address)
| param | effect |
|---|---|
| `?v2=0` | old art + no v2 effects (rollback) |
| `?v2scale=1.2` | scale all v2 units |
| `?ult2=0` | no Ultimate presentation layer |
| `?ultcutin=0` | no portrait cut-in (sigil/bursts/shake stay) |
| `?ultcompact=1` | fast compact cut-in |

Per-unit element/skill/hits and all timings live in `art_v2/ultimate/ultimate_config.json`.

## Known follow-ups
druid is now launch-ready. wraith still uses old art (source art needs regenerating) and skeleton_blue_mage is parked (see MORNING_TODO.md).
Old third-party-era art remains for any key with no v2 equivalent: see PROVENANCE_AND_LICENSING.md.
