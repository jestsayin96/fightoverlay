# Adding a unit to Jester's Village art pipeline

1. **Describe** it: add a line to `roster.py` -> `u(name, role, family, size, description)`.
   family: `hum` (humanoid, uses OpenPose), `beast`, `blob`, `flyer`. size: S/M/L/XL (target height 100/124/142/158 cell-px).
   Casters/ranged: add the name to `CASTER` in `batch_build.py` (they get the staff/cast attack set).
2. **Generate art** (local only): ComfyUI + SDXL Base 1.0 (+ xinsir OpenPose ControlNet for humanoids) via `batch/gen_batch3.py` with a jobs JSON
   `[{"name","fam","desc","seed"}]`. Use a plain-background prompt (no aura/halo/frame). BiRefNet writes `<name>_mask.png`.
   Reject images with baked backgrounds, cropped limbs, or multiple characters; re-roll with a new seed.
3. **Rig + render**: `python3 batch_build.py <name>` -> `<name>/{idle,walk,attack,death}.png` (horizontal strips, 220x180 cells, foot anchor x=90,y=170) + GIFs + `sprite_meta.json`.
4. **Check**: `python3 tools/test_all.py <staging>`; `python3 tools/make_configs.py ...` refreshes `overlay_scale.json` and ultimate portraits.
5. **Ultimate**: add `units.<name> = {element, skill, hits}` in `ultimate/ultimate_config.json`.
Effects (fire/ice/lightning/poison/dark/heal/shield sigil+charge+projectile+impact, hit_spark) are separate reusable strips in `vfx/` - never bake them into unit strips.
