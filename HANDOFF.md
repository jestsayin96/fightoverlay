# Handoff (current state)

Live: https://jestsayin96.github.io/fightoverlay/  (GitHub Pages from `main`, workflow `pages.yml`).
Everything is one `index.html` plus asset files. No frameworks or bundlers; it must load as a bare file in OBS.

## Rules that never bend
- `node tools/verify.js` must pass before every commit (`git config core.hooksPath tools/hooks`). Never skip it.
- After every push run `gh run list --limit 3`. A "Deployment failed, try again later" is transient: push a new commit or run the workflow again. Report and bump `BUILD_ID` on every update.
- Art is 100% locally generated (SDXL + OpenPose ControlNet + BiRefNet), CC0, or ours. See LICENSES.md.
- Cell spec is 220x180, foot anchor (90,170), frames idle 4 / walk 6 / attack 7 / death 4. Effects stay separate strips.
- Roster numbers are alphabetical by art folder: heroes H1..H41, monsters M1..M71 (see `PARADE_ROSTER`).
- Never hand-edit the generated blocks V2_TABLE / V2_FX / V2_ULT / V2_ATK. Run `python3 art_v2/tools/gen_v2_table.py`.

## How attacks work
- `AKD` in index.html defines attack kinds: melee (chop, stab, thrust, fist, bite, claw, slam), shots (bow, volley, crossbow, gun, cast, throw, lob, spit, breath) and heal.
- `art_v2/attack_kinds.json` maps every unit to [primary, secondary] and may override the `muzzle`. Otherwise the generator measures the muzzle on the release frame (frame 4 for shots, 3 for melee/throws).
- Shots spawn on the release frame at the unit's muzzle, mirrored by game facing. flipX never enters the maths.
- Healers (`SUPPORT`) walk to wounded allies and heal; each class has one fixed signature spell (`CLASS_AB`).

## Rig v3 (recutting a unit)
See `art_v2/pipeline/puppet_rig/README_RIG.md`. Short version: write `specs/<unit>.json`, run
`RAW=<raw dir> OUT=/tmp/rb NOSMEAR=1 python3 art_v2/pipeline/puppet_rig/batch_build.py <unit>`, check the QA line and the render,
copy the strips and sprite_meta.json into `art_v2/units/<unit>/`, regenerate tables, parade-check, verify, bump, push.

## Status
- Smear removed from all attack strips except frost_assassin (needs a re-roll).
- Recut with rig v3: barbarian, crossbowman, deathknight, hunter, medic.
- Waiting on new raws from the PC (`art_v2/docs/REROLL_PROMPTS.md`; one-click `RUN_REROLL6.bat` in `_staging\batch`): engineer, archer, lancer, frost_assassin, monk, spearman, streamer_jester.
- Monsters have bite/claw/slam/spit/breath kinds. Monster recuts and per-monster signatures are still to do.
- Per-frame face-crossing QA is built into the rig build (`qa_frames`); all five recut units pass.

## Parade (visual QA)
`?parade=heroes&ponly=H5&pspeed=1` or `?parade=monsters&ponly=M14` steps one unit through every move.

## Pipeline & rules (Batch 6/7 additions)
- Rig QA gates: seam gap <= 12 px, face coverage <= 4% on primary AND secondary (`attack2.png`) strips. Fix seams by raising spec `neck`.
- Secondary strip = `attack2.png` + `holds.attack2` in sprite_meta; kinds carry `strip:"attack2"`. REL_FRAME entry required per new kind in `gen_v2_table.py`.
- Ultimates: `ultFour` (4 beats, hold_ms 1500, charge_ms 900); healers/supports `ultSupportFour`. Monsters: `MOBFX` table (style+colour) drives `m2_<name>` secondaries (waves 100+) and `registerMobUlts` (elite 4-beat; boss = larger finisher). Regular (non-elite, non-boss) mobs never ult (`tryUltimate` gate).
- Monster facing: raws drawn facing right (spec `flip:true` if raw faces left), engine flips toward heroes via `e.face`. Heroes rebuilt from right-facing raws must be removed from `FACES_LEFT`.
- `scale_overrides.json` for per-unit size fixes.
- Art pipeline (local only): SDXL + OpenPose side-view pose reference + Canny ControlNet cleanup, RealESRGAN anime x4 upscaler (never 1.5x latent denoise), BiRefNet masks, SAM 2 point prompts when faster. Auto-pick cleanest seed, save candidate sheets to morning_review.
- Known gaps: see MORNING_TODO.md (monster/6D secondary strips reuse primary body motion).

## Lessons / tooling added (Dec 2026 overnight)
- NEVER put hand-written code inside the generated blocks (`V2_TABLE`, `V2_FX`, `V2_ULT`, `V2_ATK`); `gen_v2_table.py` rewrites them. Monster ultimates live in `registerMobUlts`, placed after `/*V2_ATK_END*/`.
- Recut workflow: raw (right-facing chibi, 1024², `<unit>.png` + `<unit>_mask.png`) -> hand-traced spec (head poly, face ellipse, weapon caps, armR poly, neck/shoulder/fist/ground/tip) -> `/tmp/tune.py`-style neck sweep (raise `neck` until idle_2/attack_4 seam <=12 px) -> secondary build with `SPEC_ATTACK` (windup x1.3, hold list [100,170,160,60,100,120,150]) -> install as attack/attack2 -> `gen_v2_table.py` -> `verify.js`.
- Oversized hats/hoods fail the seam gap; re-roll with "small tight cap / snug hood" in the prompt rather than fighting the rig.
- Spec-less monsters: `ATK_ALT=1 python3 batch_build.py <unit>` builds an alternate attack strip for attack2. Gate on final_scale within 2% of the unit's existing strip; otherwise pin with `scale_overrides.json`.
- `?parade=monsters` flags monsters elite/boss so their ultimates play in capture videos.
- Review flow: close-ups from `/tmp/zoom/caph.sh` / `capm.sh`, banner check counts cut-in frames.

## Battle Game mode (batch12-game-v33)
- Standalone: `game.html` + `game/{art,game,hud}.js` + generated `game/roster.js` (read-only copy of the V2 unit rows/FX meta for the units the game uses; regenerate it if `art_v2` scales change). `index.html` only has the `?mode=game` hand-off in `<head>`, the setup mode toggle, and `BUILD_ID`. The OBS code path is byte-for-byte unchanged.
- `node tools/verify.js` now also runs the game in both aspects with simulated events, a live bridge test and the hand-off test (`--no-game` skips them). The pre-commit hook runs it when `game.html`, `game/*` or the bridge change too.
- Bridge + TikFinity/Streamer.bot setup: `tools/BRIDGE.md`. `tools/tiktok-bridge.js` has no dependencies except the optional `tiktok-live-connector`; the live-TikTok path was not run against a real stream.
- BUILD_ID lives in two places that verify keeps in step: `index.html` and `JV.BUILD` in `game/game.js`.
