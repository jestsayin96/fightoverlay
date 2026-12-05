# Rig v3 (spec-driven recut)

One painted 1024x1024 raw (+ mask) is cut into pieces (wing, cape, armL, legB, legF, torso, head, weapon, armR), posed by an archetype table, and packed into 220x180 cells.

`specs/<unit>.json` fields: `flip`, `head` (polygons), `face` [cx,cy,rx,ry], `weapon` {polys, caps [x1,y1,x2,y2,halfwidth]}, `armR`/`armL` {polys}, anchors `neck shoulder shoulderL fist ground tip`,
`weapon_parent`, `behind_head` (pieces drawn behind the head), `preset` (bow, gun, thrust, chop) or `attack` rows (tr,dx,arm,wp,head,cape,cdx,armL,hold_ms; frame 4 is the release frame the engine keys to),
`fill_blur`, `fill_mul`, `hull_exclude`/`hull_k` (limit hidden-area fill to the body so no ghost trails appear).

QA built into the build: the face ellipse must be at least 97% inside the head piece, and no piece drawn above the head may own more than 1.5% of it. Per-frame QA (`unit_spec.qa_frames`): in every idle, walk, attack and death pose, pieces drawn above the head may cover at most 4% of the face, so a weapon or arm swinging across the face fails the build. `NOSMEAR=1` skips the old baked blade smear.
Use `/tmp`-style grids over the raw to read polygon coordinates, then iterate on the rendered attack frames.
