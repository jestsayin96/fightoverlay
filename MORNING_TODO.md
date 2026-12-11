# Morning TODO (clean copy, round 2)
State: live main = `batch7c-docs-v24`. Everything below is on LOCAL branch `review/recuts` (NOT pushed, BUILD_ID not bumped). Fixes commit: `fe74211` (on top of `33267da`); the docs-only commit after it is the branch tip. Nothing merges until you approve the clips.

## Round 2 fixes (this pass)
1. Facing. Heroes face RIGHT, monsters face LEFT. Two causes: (a) the parade's "walking off" phase turned monsters to face right and walked them back toward their own castle (that is the 0:36-0:54 drift); now everyone keeps advancing the way they face and exits past the far wall. (b) `FACES_LEFT` in `art_v2/tools/gen_v2_table.py` was wrong for many sheets. Re-checked against each unit's raw idle frame: bear, boar, demonking, lich, minotaur, lion, wolf, worm face RIGHT natively (removed from the set); crocodile, dire_wolf, dragon, drake, hydra, serpent, scorpion, rat, phoenix, wyvern face LEFT natively (added). Sheets that are front-facing/ambiguous (chort, cyclops, demon, ghoul, gnoll, ice_golem, imp, kobold, lizardman, mimic, panther, swampy, toad, vampire) were left as they were: please eyeball those.
2. Ultimate banner crop. The portraits (`art_v2/ultimate/portraits/`) were tight flat-bottomed crops of old raw art (some with a backdrop) drawn at 300 px, which read as an over-zoomed slice, and for heroes they did not match the current sprite (wrong hair/outfit/species, e.g. alchemist, priest, summoner, elementalist, sage, stormcaller, cryomancer, engineer, pyromancer, shaman). All 110 hero + monster portraits are now rebuilt by `art_v2/tools/make_mob_portraits.py` from each unit's own current idle frame (whole figure, trimmed, always facing right; the cut-in mirrors it for monsters). Covers every unit in the ultimate table that has a unit folder; `streamer_jester` is untouched (not regenerated; 'jester' skipped). Entries without a unit folder (`_default`, `knight`, `mage`) have no portrait file and are not on the roster.
3. Healer numbers. Two causes: the parade gave the hero 1e12 HP (heals printed as % of that) and consecutive ult ticks summed into one number. Parade hero now has 900 HP; each ult heal tick is its own popup, fanned up/sideways (no merging). Check priest, sage, shaman, medic.
4. Close-up framing. The old close-up was a fixed crop of the right side of the screen (wrong place for monsters, clipped lunges and effects). New capture: the lower view follows the fighter (centred between fighter and target, smoothed, clamped to the screen), widens for ranged fights, and zooms out to the full width while the ultimate banner is on screen so the banner is never cut.
5. archer_REDO. Stray string line and loose tail removed from the raw (seed 81002); strings redrawn as a V from the bow tips to the rear hand with the arrow along the centreline; weapon cap updated. Rebuilt primary and secondary; the rig QA gate passes for both. Judge the video.
6. Monster secondaries. Built with `SCALE_PIN=1` (hold the unit's existing fit scale; if the motion clips, retry with smaller `ALT_DAMP` instead of shrinking the figure). Now 57 of 67 monsters have a real alt-motion `attack2` (31 earlier + 26 new, plus jelly rebuilt because its first alt strip swelled to 2x). Details in `art_v2/pipeline/puppet_rig/scale_pins_report.json`.

## Still primary-copy secondary (10): no headroom
bat, boar, crab, dragon, eyebeast, gargoyle, hydra, imp_flyer, rock_elemental, wyvern. At the pinned scale their primary already sits at the cell edge, so any extra motion clips. Fixing them means re-cutting those units with more cell margin (changes their primary scale too), which I did not do without your say-so. Their secondary still differs by VFX style and timing.

## Gates
- `node tools/verify.js` passed on the fixes commit.
- Rig QA (seam <= 12 px, face <= 4%) passed on the rebuilt archer (primary + secondary). Other heroes unchanged since round 1 (all passed).
- Monsters have no head/face spec, so face-coverage cannot be measured for them. Instead `/tmp/chk_alt.py`-style checks ran on every attack2 strip: detached fragments (seam-break proxy), cell-edge contact, and silhouette size against idle. 67 strips checked, 0 flagged after jelly was rebuilt (10 identical to primary).

## Live vs branch (ultimates)
Live already has hand-written ultimates for: orc_warrior, skeleton, goblin, troll, ogre, demon, bigzombie, dragon, lich, minotaur, hydra, deathknight, demonking. The branch adds the generic elite 4-beat wiring (`registerMobUlts`) for every other monster (bear, spider, golem, werewolf, bandit_boss, ...) and the extra epic finisher on bosses. Live has no ult function for those other monsters.

## Needs your eyes
- Facing on the front-facing sheets listed in item 1, and that monsters now never walk right in the clips.
- Banner portraits on a few heroes and monsters (a quick scan of the contact sheet / clips).
- archer_REDO.
- Skeleton BONE RATTLE banner.

## Carried over from round 1 (these were dropped from the round-2 rewrite)
- Heroes rebuilt on the branch: archer_REDO, bard_REDO and sage_REDO (re-rolled raws, seed 82004 for both, small beret / snug hood), engineer_RECUT_b (built from the engineer_b raw; the 6D engineer raw was not used), monk_RECUT_b (monk_b raw), frost_assassin_RECUT_b (frost_assassin_b raw), alchemist (6D raw). Live main still has the older bard/sage/alchemist strips with a primary-copy secondary until you merge.
- monk and frost_assassin raws are tall full-body figures, not chibi. Gates pass, but judge the look.
- archer alternates 81004 / 81006 were worse (arrow direction); not used.
- Banner cut-in frames seen per clip (2 fps): every one of the 34 new clips shows the banner (14-35 frames at capture rate). Skeleton's banner is worth a look because its round-1 clip predated the final ultimate code.
- Parade-only change: monsters are flagged elite/boss in the test parade so their ultimates appear in captures. Test mode only; it does not affect the live game.

## Not verified by me
- I opened only a few of the 34 clips frame by frame (troll, priest, dragon). The rest were checked by script (banner frames present, no right-drift in position data), not by eye. In particular I have not eyeballed monk and frost_assassin edge clipping, or the sage/shaman/medic heal numbers.
- Hero facing (right) was not re-audited beyond the clips I opened; only monster sheets were audited against raw frames.
- The manifest's "SHOWS" column still carries some round-1 wording (for example "review branch" notes); the STATUS column is the current one.

## To publish (only after your go-ahead)
Merge `review/recuts` into main, bump BUILD_ID, push, confirm the Pages deploy.

## Published (2026-12-06, build batch10-final-v27) - supersedes batch8/batch9 notes
Done:
- SOUND tab: master volume, sound source (recorded / recorded only / old beeps), 8 per-category volumes, rapid-fire limiter, max sounds at once, pitch, pitch variation, tone, bass boost, room echo, stereo panning, loudness limiter, 12 test buttons. Saved and carried in the OBS link.
- 19 sound events / 47 .ogg files in art_v2/audio (manifest.json), made with Music Studio's AI Sound Maker (studio repo untouched). Missing files fall back to the old beeps.
- boar, crab, eyebeast, hydra, rock_elemental: re-cut 8-15% smaller with real secondary strips.
- druid: on the rig pipeline with a real secondary strip; ground patch removed and boots restored.
- wraith: new art generated locally (SDXL base + openpose ControlNet + BiRefNet, same as the rest of the roster), rig-built with a real secondary strip, on the v2 pipeline (the old two-figure art is gone).
- bat, dragon, gargoyle, imp_flyer, wyvern: own secondary strip (long wind-up, hover-lift, snap strike) re-sequenced from their attack frames. No new poses: the wing swing cannot be widened inside the 220x180 cell without shrinking them 34-39%.
- skeleton_blue_mage: parked on purpose (no source raw, crystal-splits defect, duplicates skeleton_mage). Strips stay in art_v2/units but it is not in launch_roster.

Still true / open:
- AUDIO LICENSE: Stable Audio Open = Stability Community License (free commercial use under USD 1M/yr revenue). Replace art_v2/audio before large-scale sale if that cap matters.
- Flyer secondaries are tempo/lift variations, not new wing poses. Real new poses need a bigger cell or a different rig.
- wraith faces front/three-quarter (ambiguous like other front-facing monsters); not in FACES_LEFT.
- Not checked by eye: contact sheets 2-6, hero facing, every clip, and the sounds by ear (decode/playback tests only).

## batch11 (v30 memory, v31 subs)
- Memory: unit sheets load on demand and unload after 90 s unused; dyed copies and portrait cut-ins expire the same way (`?memgc=0` turns it off). The 5 s load-everything warm-up is gone, so a unit's first appearance can pop in a beat late.
- Subs and the streamer are permanent (HEROES tab: SUBSCRIBERS STAY, MAX PERMANENT SUBS, SUB GOLD GLOW, STREAMER ALWAYS IN). Subs are recognised from their Twitch badge the first time they chat after this update, then remembered.

## game.html (TikTok LIVE battle game) - built Dec 10
- Standalone; `index.html` untouched. See TIKTOK_GAME.md. Try `game.html?aspect=vertical&sim=1`.
- Needs a real-stream test with TikFinity (event field names are parsed tolerantly; tell me if anything is ignored).
- Overlay perf note (not applied, per your instruction): shadowBlur on elites/gold subs was ~40% of frame time in a headless test.
