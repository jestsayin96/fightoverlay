import json, sys
from PIL import Image, ImageDraw
D=sys.argv[1]; names=sys.argv[2].split(','); out=sys.argv[3]; Z=1.5
M=json.load(open(D+'/fx_meta.json'))['effects']
rows=[]
for n in names:
    e=M[n]; s=Image.open(f'{D}/{n}.png'); fw,fh=e['frame_w'],e['frame_h']
    rows.append((n,e,[s.crop((i*fw,0,(i+1)*fw,fh)) for i in range(e['frames'])]))
W=max(sum(int(f.width*Z) for f in fr) for _,_,fr in rows)+10
H=sum(int(fr[0].height*Z)+22 for _,_,fr in rows)+10
sh=Image.new('RGBA',(W,H),(34,36,46,255)); d=ImageDraw.Draw(sh); y=6
for n,e,fr in rows:
    d.text((6,y),f"{n} {e['frames']}f {e['frame_w']}x{e['frame_h']} anchor({e['anchor']['x']},{e['anchor']['y']}) loop={e['loop']}",fill=(255,255,255,255)); y+=16
    x=0
    for f in fr:
        t=Image.new('RGBA',(int(f.width*Z),int(f.height*Z)),(52,56,68,255)); t.alpha_composite(f.resize(t.size,Image.LANCZOS)); sh.paste(t,(x,y)); x+=t.width
    y+=int(fr[0].height*Z)+6
sh.convert('RGB').save(out); print(sh.size)
