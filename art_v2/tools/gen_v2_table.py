#!/usr/bin/env python3
"""Regenerate the V2 sprite table embedded in index.html (between the V2_TABLE markers).
Source of truth: art_v2/overlay_scale.json, art_v2/launch_roster.json, units/<n>/sprite_meta.json.
Per-unit on-screen height is TARGET_FH[key]; edit V2_HEIGHT_OVERRIDES below or the in-page V2_RENDER_SCALE."""
import json, re, os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
repo = os.path.dirname(root)
idx = open(os.path.join(repo, 'index.html')).read()
sc = json.load(open(os.path.join(root, 'overlay_scale.json')))['units']
lr = json.load(open(os.path.join(root, 'launch_roster.json')))
launch = set(lr['launch']) if isinstance(lr['launch'], list) else set(lr['launch'].keys())
BOSS = ['ogre','demon','bigzombie','dragon','lich','minotaur','hydra','deathknight','demonking']
BOSS_FH = {'demonking':134,'hydra':120,'deathknight':122,'minotaur':120}
old = {m.group(1): int(m.group(2)) for m in re.finditer(r'defSprite\("([\w]+)", FILES4, \{[^}]*?fh:(\d+)', idx)}
# V2_HEIGHT_OVERRIDES: key -> on-screen px (pre boss multiplier)
V2_HEIGHT_OVERRIDES = {}
# sheets whose art natively faces LEFT (checked by eye in the overlay, 2026-12-05); drawn mirrored
FACES_LEFT = {'bard','bear','boar','chort','cyclops','demon','demonking','elementalist','frost_assassin','ghoul','gnoll','goblin','ice_golem','imp','kobold','lich','lion','lizardman','medic','mimic','minotaur','necromancer','ninja','orc_warrior','panther','skeleton','stormcaller','swampy','toad','troll','vampire','wolf','worm'}
out = {}
for n in sorted(launch):
    if n == 'jester': continue
    s = sc[n]; role = s['role']; fam = s['family']
    meta = json.load(open(os.path.join(root, 'units', n, 'sprite_meta.json')))
    if n == 'streamer_jester': keys = ['jester']
    elif n == 'skeleton': keys = ['mob_skelet']   # old key name for the skeleton
    elif role == 'hero':
        keys = [n] + (['mob_'+n] if ('mob_'+n) in old else []) + (['boss_'+n] if ('boss_'+n) in old else [])
    else:
        keys = (['boss_'+n] if n in BOSS else ['mob_'+n])
        if n in old: keys.append(n)
    if n in BOSS and 'boss_'+n not in keys: keys.append('boss_'+n)
    for k in keys:
        if n in BOSS and k == 'boss_'+n: fh = BOSS_FH.get(n, 118)
        elif k in old and old[k] < 98 and fam in ('beast','blob','flyer'): fh = min(98, max(70, round(old[k]*1.25)))
        elif role == 'monster' and fam in ('beast','blob','flyer') and k not in old: fh = 82
        else: fh = 98
        fh = V2_HEIGHT_OVERRIDES.get(k, fh)
        scale = round(fh / s['idle_h_px'], 4)
        h = meta['holds']
        out[k] = [n, scale, fh, h['idle'], h['walk'], h['attack'], h['death'], 1 if k=='jester' else 0, 1 if n in FACES_LEFT else 0]
def embed(idx, name, body):
    pat = r'/\*%s_BEGIN\*/.*?/\*%s_END\*/' % (name, name)
    rep = '/*%s_BEGIN*/\n%s\n/*%s_END*/' % (name, body, name)
    return re.sub(pat, lambda m: rep, idx, flags=re.S) if ('%s_BEGIN' % name) in idx else None
fxm = json.load(open(os.path.join(root, 'vfx', 'fx_meta.json')))['effects']
fx = {k: [v['frame_w'], v['frame_h'], v['frames'], 1 if v.get('loop') else 0, v['anchor']['x'], v['anchor']['y'], v['holds_ms']] for k, v in fxm.items()}
uc = json.load(open(os.path.join(root, 'ultimate', 'ultimate_config.json')))
ult = {k: uc[k] for k in ('toggles', 'lane', 'cutin', 'chain', 'elements', 'units')}
sections = [('V2_TABLE', 'const V2_TABLE = ' + json.dumps(out, separators=(',', ':')) + ';'),
            ('V2_FX', 'const V2_FX = ' + json.dumps(fx, separators=(',', ':')) + ';'),
            ('V2_ULT', 'const V2_ULT = ' + json.dumps(ult, separators=(',', ':')) + ';')]
new = idx
for name, body in sections:
    r = embed(new, name, body)
    if r is None: print('missing marker', name); sys.exit(1)
    new = r
open(os.path.join(repo, 'index.html'), 'w').write(new)
print('tables updated: units', len(out), 'fx', len(fx), 'ult units', len(ult['units']))
