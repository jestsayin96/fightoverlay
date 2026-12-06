# Morning TODO / isolated items
- Monster secondaries (67 monsters, batch `batch7-monsters`): `attack2.png` currently REUSES each monster's primary attack strip body motion; the secondary differs by kind, VFX style (quake/fan/flurry/spit/breath/drop/ring), colour and timing only. Bespoke secondary strips (distinct body pose) are a follow-up for the hero-weapon monsters.
- Monster ultimates: all monsters have elite 4-beat `U()` via `registerMobUlts`; bosses use the larger finisher. Regular mobs never fire ultimates.
- Hero batch 6D (bard, sage, alchemist, engineer): code/kinds in place; strips pending ComfyUI raws (`log_c4c.txt`).
- Recuts engineer_b, archer_a, monk_b, frost_assassin_b: scope unclear; not done.
- 6D heroes bard/sage/alchemist/engineer: attack2 temporarily reuses primary strip (fallback so build is consistent); bespoke secondary strips pending ComfyUI raws.
- bard & sage 6D rebuild ISOLATED: idle_2 head seam gap 14-18 px (>12) after 2+ fixes (neck sweep, extended head poly); oversized hat/hood heads. Live units keep prior strips + fallback attack2. Raws: raw_c4c on PC.

## Review branch `review/recuts` (LOCAL ONLY, NOT PUSHED; main/live = batch7c-docs-v24)
Contains first-pass rebuilds: archer (REDO, new raw `raw_a2/archer.png` from seed 81002, cleaned via ESRGAN+Canny), engineer (= engineer_b raw), monk (= monk_b raw), frost_assassin (= frost_assassin_b raw), alchemist (6D raw from raw_c4c). Each has new primary + secondary (`attack2`) strips; seam <=12 px and face coverage <=4% pass on both. Parade now flags monsters elite/boss so their ultimates appear in capture videos (test mode only).
- NOTE: engineer rebuilt from engineer_b; the 6D `engineer` raw (raw_c4c) was not used. Recut specs are the same files as the units' specs.
- Caveat archer redo: cleaned image still has a long arrow/string line crossing the body lower-left and a loose string tail below the bow; please judge the video. 81004/81006 are alternates (arrow direction worse).
- bard/sage isolated (see above).
- Approve -> merge `review/recuts` into main, bump BUILD_ID, push.

## IMPORTANT - found during night capture
- The monster elite/boss ultimate registration (`registerMobUlts`) was accidentally placed INSIDE the generated V2 block and got wiped on the next `gen_v2_table.py` run, so LIVE main (`batch7c-docs-v24`) is missing the new generic elite/boss monster ultimates (hand-written ones such as skeleton, orc_warrior, goblin, troll, bosses remain). Fixed on branch `review/recuts` (commit 65627c6): now placed after `/*V2_ATK_END*/`, survives regeneration, bosses get an extra epic finisher on top of existing ults. Banner check (cut-in frames @2fps): skeleton 5, ogre 4, dragon 3, lich 4, minotaur 3, demonking 3, hydra 3, golem 4, werewolf 4, bandit_boss 4; heroes archer 6, engineer 5, monk 7, frost_assassin 5, alchemist 4.
- To publish: merge `review/recuts` into main, bump BUILD_ID, push (not done - waiting on your review).
