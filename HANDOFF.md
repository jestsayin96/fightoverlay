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
