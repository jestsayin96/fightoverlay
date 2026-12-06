# Morning TODO / isolated items
- Monster secondaries (67 monsters, batch `batch7-monsters`): `attack2.png` currently REUSES each monster's primary attack strip body motion; the secondary differs by kind, VFX style (quake/fan/flurry/spit/breath/drop/ring), colour and timing only. Bespoke secondary strips (distinct body pose) are a follow-up for the hero-weapon monsters.
- Monster ultimates: all monsters have elite 4-beat `U()` via `registerMobUlts`; bosses use the larger finisher. Regular mobs never fire ultimates.
- Hero batch 6D (bard, sage, alchemist, engineer): code/kinds in place; strips pending ComfyUI raws (`log_c4c.txt`).
- Recuts engineer_b, archer_a, monk_b, frost_assassin_b: scope unclear; not done.
- 6D heroes bard/sage/alchemist/engineer: attack2 temporarily reuses primary strip (fallback so build is consistent); bespoke secondary strips pending ComfyUI raws.
