#!/usr/bin/env python3
"""Regenerate the V2 sprite table embedded in index.html (between the V2_TABLE markers).
Source of truth: art_v2/overlay_scale.json, art_v2/launch_roster.json, units/<n>/sprite_meta.json.
Per-unit on-screen height is TARGET_FH[key]; edit V2_HEIGHT_OVERRIDES below or the in-page V2_RENDER_SCALE."""
import json, re, os, sys
import numpy as np
from PIL import Image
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
_so = os.path.join(root, 'scale_overrides.json')
SCALE_OV = json.load(open(_so))['units'] if os.path.exists(_so) else {}
# sheets whose art natively faces LEFT (re-checked against the raw idle frames, 2026-12-06: bear/boar/demonking/lich/minotaur/lion/wolf/worm face RIGHT and were removed; crocodile/dire_wolf/dragon/drake/hydra/serpent/scorpion/rat/phoenix/wyvern face LEFT and were added); drawn mirrored
FACES_LEFT = {'chort','cyclops','demon','ghoul','gnoll','ice_golem','imp','kobold','lizardman','mimic','panther','swampy','toad','vampire','crocodile','dire_wolf','dragon','drake','hydra','serpent','scorpion','rat','phoenix','wyvern'}
# units whose raw art was mirrored by the rig (specs/<unit>.json "flip") already face right in their strips
def _rig_flipped(n):
    try: return json.load(open(os.path.join(root, 'units', n, 'sprite_meta.json'))).get('facing') == 'right'
    except Exception: return False
FACES_LEFT = {n for n in FACES_LEFT if not _rig_flipped(n)}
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
        scale = round(fh / SCALE_OV.get(n, s['idle_h_px']), 4)
        h = meta['holds']
        out[k] = [n, scale, fh, h['idle'], h['walk'], h['attack'], h['death'], 1 if k=='jester' else 0, 1 if n in FACES_LEFT else 0] + ([h['attack2']] if h.get('attack2') else [])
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

# ---- V2_ATK: per-unit attack kinds + MUZZLE (where a shot / flash / thrust tip starts) ----
# Muzzle is measured on the release frame of the unit's own attack strip, AS DRAWN (mirrored first for FACES_LEFT
# sheets so the figure faces right), then converted to game px relative to the feet: [forward, height].
# The game mirrors `forward` by its own facing (e.face); flipX never enters it. Override per unit in attack_kinds.json.
AK = json.load(open(os.path.join(root, 'attack_kinds.json')))['units']
REL_FRAME = {'lance': 4, 'skyfall': 4, 'hammer': 4, 'forgeslam': 4, 'mace': 4, 'dawn': 4, 'shortsword': 4, 'blades': 4, 'scimitar': 4, 'whirl': 4, 'rapier': 4, 'riposte': 4, 'staff': 4, 'palm': 4, 'spear': 4, 'pierce': 4, 'bow': 4, 'crossbow': 4, 'gun': 4, 'cast': 4, 'volley': 4, 'throw': 3, 'lob': 3, 'heal': 4, 'spit': 4, 'breath': 4, 'scythe': 4, 'reapwave': 4, 'axechop': 4, 'groundslam': 4, 'katana': 4, 'iaido': 4, 'vchop': 4, 'rchop': 4, 'hsword': 4, 'cutlass': 4, 'thunderslam': 4, 'frenzy': 4, 'smite': 4, 'lunge': 4, 'kunai': 4, 'dirk': 4, 'rustblade': 4, 'icedirk': 4, 'shadowcut': 4, 'fangstrike': 4, 'robbery': 4, 'frostlance': 4, 'skyvolley': 4, 'thornfan': 4, 'deadeye': 4, 'ballista': 4, 'axesmash': 4, 'rustsword': 4, 'stabber': 4, 'clubsmash': 4, 'cleave': 4, 'boneslash': 4, 'flurry': 4, 'stomp': 4, 'emberbolt': 4, 'flamewave': 4, 'frostshard': 4, 'iceline': 4, 'sparkbolt': 4, 'chainbolt': 4, 'gemorb': 4, 'elemtrio': 4, 'bonebolt': 4, 'graspburst': 4, 'hexbolt': 4, 'hellfire': 4, 'hexorb': 4, 'cauldron': 4, 'spiritorb': 4, 'summonstrike': 4, 'syringe': 4, 'sunbolt': 4, 'smitebolt': 4, 'leafdart': 4, 'notebolt': 4, 'sagebolt': 4, 'healmedic': 4, 'healcleric': 4, 'healpriest': 4, 'healshaman': 4, 'healbard': 4, 'healsage': 4, 'flaskhurl': 4, 'brewburst': 4, 'steamshot': 4, 'gearmines': 4, 'm2_bandit_boss': 4, 'm2_bat': 4, 'm2_bear': 4, 'm2_beetle': 4, 'm2_bigzombie': 4, 'm2_boar': 4, 'm2_chort': 4, 'm2_crab': 4, 'm2_crocodile': 4, 'm2_cyclops': 4, 'm2_demon': 4, 'm2_demonking': 4, 'm2_dire_wolf': 4, 'm2_dragon': 4, 'm2_drake': 4, 'm2_eyebeast': 4, 'm2_fire_golem': 4, 'm2_flamesprite': 4, 'm2_gargoyle': 4, 'm2_ghost': 4, 'm2_ghoul': 4, 'm2_gnoll': 4, 'm2_goblin_shaman': 4, 'm2_golem': 4, 'm2_harpy': 4, 'm2_harpy_warrior': 4, 'm2_hydra': 4, 'm2_ice_golem': 4, 'm2_iceelem': 4, 'm2_imp': 4, 'm2_imp_flyer': 4, 'm2_iron_golem': 4, 'm2_jelly': 4, 'm2_kobold': 4, 'm2_lich': 4, 'm2_lion': 4, 'm2_lizardman': 4, 'm2_masked_orc': 4, 'm2_mimic': 4, 'm2_minotaur': 4, 'm2_mummy': 4, 'm2_mushroom': 4, 'm2_ogre': 4, 'm2_ooze': 4, 'm2_panther': 4, 'm2_phoenix': 4, 'm2_pumpkin': 4, 'm2_rat': 4, 'm2_rock_elemental': 4, 'm2_scarecrow': 4, 'm2_scorpion': 4, 'm2_serpent': 4, 'm2_shade': 4, 'm2_skeleton_mage': 4, 'm2_slime': 4, 'm2_spider': 4, 'm2_swampy': 4, 'm2_toad': 4, 'm2_treant': 4, 'm2_vampire': 4, 'm2_wasp': 4, 'm2_werewolf': 4, 'm2_wisp': 4, 'm2_wolf': 4, 'm2_worm': 4, 'm2_wyvern': 4, 'm2_zombie': 4}
def measure_muzzle(n, kind, flip, frame=None):
    im = Image.open(os.path.join(root, 'units', n, 'attack.png')).convert('RGBA')
    f = REL_FRAME.get(kind, 3) if frame is None else frame
    c = im.crop((f*220, 0, f*220+220, 180))
    if flip: c = c.transpose(Image.FLIP_LEFT_RIGHT)
    a = np.array(c)[..., 3] > 40
    # forward half only (x > anchor), ignoring baked smear-orange is unnecessary: strips are smear-free after the recut
    ys, xs = np.where(a)
    if len(xs) == 0: return None
    xmax = np.percentile(xs, 99)
    sel = (xs >= xmax - 10)
    return float(xmax - 90), float(170 - np.median(ys[sel]))
atk = {}
for k, row in out.items():
    n = row[0]; ent = AK.get(n)
    if ent is None: continue
    kinds = ent['k']; flip = row[8]; scl = row[1]
    mz = ent.get('muzzle') or measure_muzzle(n, kinds[0], flip, ent.get('frame'))
    atk[k] = [kinds[0], kinds[1], round(mz[0]*scl, 1) if mz else None, round(mz[1]*scl, 1) if mz else None]
sections.append(('V2_ATK', 'const V2_ATK = ' + json.dumps(atk, separators=(',', ':')) + ';'))
new = idx
for name, body in sections:
    r = embed(new, name, body)
    if r is None: print('missing marker', name); sys.exit(1)
    new = r
open(os.path.join(repo, 'index.html'), 'w').write(new)
print('tables updated: units', len(out), 'fx', len(fx), 'ult units', len(ult['units']), 'atk', len(atk))
