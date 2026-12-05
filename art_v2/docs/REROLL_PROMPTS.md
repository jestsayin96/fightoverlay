# Local re-roll pack (face-on / defective raws)

All generation is 100% local. Models and licenses (verified before use):
- SDXL Base 1.0 - CreativeML Open RAIL++-M (commercial use allowed, use restrictions apply)
- xinsir OpenPose ControlNet for SDXL - Apache-2.0
- BiRefNet (background removal) - MIT
No LoRAs, no cloud generators.

## Units to re-roll and why
| Unit | Problem in current raw | Needed |
|---|---|---|
| engineer (H15) | two stacked heads (doubled figure) | clean single figure, side view facing right, gun in front hand |
| archer (H2) | two bows in one image | one bow, drawn at full draw, side view facing right |
| frost_assassin (H16) | no raw exists | side view facing right, dagger forward |
| lancer (H20) | face-on 3/4, weapon ambiguous | true side view facing right, lance horizontal at hip height |
| monk, spearman, streamer_jester | face-on | true side view facing right |

## Settings (ComfyUI, same as earlier batches)
- Checkpoint: sd_xl_base_1.0, 1024x1024, DPM++ 2M Karras, 30 steps, CFG 6.5
- ControlNet: OpenPose (xinsir), strength 0.85, pose sheet = standing side view, facing right, feet on ground line y~960, arms per unit below
- Roll 6 seeds per unit, pick the cleanest; run BiRefNet for `<unit>_mask.png`
- Output: `<unit>.png` (1024x1024 RGB) + `<unit>_mask.png` into `_staging\batch\raw\`

## Prompt template
Positive: `chibi game character sprite, full body, strict side view facing right, single character, one head, <unit description>, clean thick black outline, flat cel shading, plain solid background, no text`
Negative: `two heads, extra head, duplicate character, extra weapon, two bows, front view, 3/4 view, back view, cropped, blurry, text, watermark`

## Per-unit description
- engineer: `young engineer with goggles cap, brown hair, brass gear armor, holding a long rifle-style steam gun in both hands pointing right`
- archer: `forest elf archer, pale hair, green tunic, one longbow held forward in left hand, right hand drawing the string`
- frost_assassin: `ice assassin, hooded, pale blue cloak, one curved dagger in the front hand, frost trim`
- lancer: `knight in teal armor with gold trim and horned helm, one long lance held level pointing right`
- monk: `bald martial monk, orange robe, wrapped fists in guard stance`
- spearman: `soldier in leather armor holding one long spear level pointing right`
- streamer_jester: `court jester, two-tone hat with bells, holding a small prop in front hand`

Pose reference: arms forward for gun/bow/lance units, so the rig's anchors (fist, shoulder, neck) are visible.
