Continue the fightoverlay polish. Read HANDOFF.md first, then LICENSES.md.

Order: (1) check `gh run list --limit 3` and the live BUILD_ID, (2) if new raws are in `_staging\batch\raw_reroll6`, pick the cleanest seed per unit,
rename to `<unit>.png` + `<unit>_mask.png` in `raw`, write the unit spec and recut with rig v3, (3) monster signatures and per-frame face-crossing QA,
(4) parade-check every change, run `node tools/verify.js`, bump BUILD_ID, commit and push, confirm the deploy.

Rules: one index.html, no frameworks, art 100% local or CC0, never skip verify, never hand-edit generated tables.
Commit messages end with the Co-Authored-By and Claude-Session lines used in earlier commits.
