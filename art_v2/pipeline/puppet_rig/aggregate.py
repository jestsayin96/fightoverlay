import json, glob, os, sys
sys.path.insert(0, '/home/claude')
from PIL import Image, ImageDraw
from roster import R
U = '/tmp/kn/units'; man = {}
for f in glob.glob(U + '/manifest_*.json'): man.update(json.load(open(f)))
col = {'pass': (70, 190, 90), 'warn': (230, 190, 60), 'fail': (220, 70, 70), 'error': (220, 70, 220)}
names = [r['name'] for r in R if r['name'] in man]
TW, TH, C = 220, 180, 8; rows = (len(names) + C - 1) // C
sh = Image.new('RGB', (C * TW, rows * (TH + 34)), (30, 32, 40)); d = ImageDraw.Draw(sh)
for i, n in enumerate(names):
    x, y = (i % C) * TW, (i // C) * (TH + 34)
    p = f'{U}/{n}/idle.png'
    if os.path.exists(p):
        t = Image.open(p).crop((0, 0, 220, 180)); b = Image.new('RGBA', (TW, TH), (54, 58, 70, 255)); b.alpha_composite(t); sh.paste(b.convert('RGB'), (x, y + 18))
    d.rectangle([x, y, x + TW - 2, y + 15], fill=col[man[n]['status']]); d.text((x + 4, y + 2), f"{n} [{man[n].get('archetype','?').replace('humanoid_','h_').replace('auto_','')}]", fill=(0, 0, 0))
sh.save(f'{U}/master_sheet.png')
cnt = {}
for v in man.values(): cnt[v['status']] = cnt.get(v['status'], 0) + 1
md = [f'# Batch manifest', '', f'Units built: {len(man)} / {len(R)} (knight + mage = baselines `dark_knight`, `battle_mage`)', f'Status: {cnt}', '',
      '| unit | role | family | archetype | status | notes |', '|---|---|---|---|---|---|']
for r in R:
    v = man.get(r['name'])
    if v: md.append(f"| {r['name']} | {r.get('role','?')} | {v.get('family','?')} | {v.get('archetype','?')} | {v.get('status','?')} | {'; '.join(v.get('warnings',[]))} |")
open(f'{U}/MANIFEST.md', 'w').write('\n'.join(md)); print(cnt, sh.size)
