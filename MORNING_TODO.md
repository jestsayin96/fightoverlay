# Morning TODO (clean copy)
State: live main = `batch7c-docs-v24`. Everything below is on LOCAL branch `review/recuts`, tip `33267da`, NOT pushed. Nothing merges until you approve the clips.

## What the branch contains
- Heroes rebuilt (new primary + secondary strips, seam <=12 px and face <=4% pass on both): archer_REDO (seed 81002), bard_REDO and sage_REDO (seed 82004, small beret / snug hood), engineer_RECUT_b (from engineer_b raw; 6D engineer raw unused), monk_RECUT_b (monk_b raw), frost_assassin_RECUT_b (frost_assassin_b raw), alchemist (6D raw).
- Monster ultimates: `registerMobUlts` now sits after `/*V2_ATK_END*/` so it survives `gen_v2_table.py`. LIVE main lost it in an earlier regen, so live lacks the generic elite/boss ultimates and the boss epic finisher (hand-written ults still work). Fixed on the branch.
- 31 monsters got real alt-motion `attack2.png`.
- Parade test mode flags monsters elite/boss so ultimates show in captures (test mode only).

## Known caveats
- archer_REDO: cleaned image still has a stray string line across the body and a loose string tail below the bow. Alternates 81004/81006 are worse.
- monk and frost_assassin raws are tall, not chibi (gates pass).
- 36 monsters still use a primary-copy secondary: bandit_boss, bat, boar, crab, crocodile, dire_wolf, dragon, eyebeast, flamesprite, gargoyle, ghost, golem, harpy, hydra, iceelem, imp_flyer, lich, lizardman, mimic, minotaur, mushroom, ogre, ooze, phoenix, pumpkin, rock_elemental, shade, skeleton_mage, slime, swampy, toad, treant, wasp, wisp, worm, wyvern. Alt motion changed auto-fit scale >2% or clipped; fix needs a per-unit `scale_overrides.json` pin.
- The 31 alt monster strips had scale gate + verify only (no seam/face check). New motion is subtle; VFX carries most of the difference.
- Skeleton clip was captured before the final ultimate code; worth a recheck of the BONE RATTLE banner.

## Banner check (cut-in frames at 2 fps)
skeleton 5, ogre 4, dragon 3, lich 4, minotaur 3, demonking 3, hydra 3, golem 4, werewolf 4, bandit_boss 4, spider 4, bear 6; heroes archer 6, engineer 5, monk 7, frost_assassin 5, alchemist 4, bard 6, sage 7.

## To publish (only after your go-ahead)
Merge `review/recuts` into main, bump BUILD_ID, push, confirm the Pages deploy.
