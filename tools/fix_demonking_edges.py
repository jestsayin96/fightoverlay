from PIL import Image
import sys
SRC='/home/claude/fightoverlay/sprites/demonking/'
PAD=16
def runs(ys):
    out=[];s=None;p=None
    for y in ys:
        if s is None: s=p=y
        elif y==p+1: p=y
        else: out.append((s,p));s=p=y
    if s is not None: out.append((s,p))
    return out
def cap(img,side):
    """img padded 160x128; extend straight clipped edge into a pointed wing tip"""
    p=img.load();ex=PAD if side<0 else PAD+127
    rows=[y for y in range(128) if p[ex,y][3]>0]
    for (y0,y1) in runs(rows):
        h=y1-y0+1
        if h<16: continue
        mid=(y0+y1)//2
        mem=(0x34,0x10,0x3c,255)
        out=(0x1d,0x19,0x22,255)
        L=min(16,h//2+4)
        # remove straight outline cols (2px) -> membrane, then taper beyond
        for k in range(0,L+1,2):
            top=y0-(k//2)+0
            bot=y1-int(k*1.1)
            if bot<top+1: break
            for y in range(top,bot+1):
                for dx in (0,1):
                    x=ex+side*(k+dx)
                    if 0<=x<160: p[x,y]=mem
        # outline pass around new shape
        shape=set()
        for y in range(128):
            for x in range(160):
                if side<0 and x<=ex+1 and p[x,y]==mem and x<ex: shape.add((x,y))
                if side>0 and x>=ex-1 and p[x,y]==mem and x>ex: shape.add((x,y))
        for (x,y) in list(shape):
            for dx,dy in ((-1,0),(1,0),(0,-1),(0,1),(-2,0),(2,0),(0,-2),(0,2),(-1,-1),(1,1),(-1,1),(1,-1)):
                nx,ny=x+dx,y+dy
                if 0<=nx<160 and 0<=ny<128 and p[nx,ny][3]==0: p[nx,ny]=out
        # re-cover the original straight outline on the inside so it becomes membrane
        for y in range(y0+2,y1-1):
            for dx in (0,1):
                x=ex-(side*0)+(side*dx)*(-1 if False else 1)
        # bone ridge along top of tip
        for k in range(0,L,2):
            y=y0-(k//2)
            x=ex+side*k
            if 0<=x<160 and 0<=y<128:
                p[x,y]=(0xa0,0x8a,0x72,255);p[x+side,y]=(0xa0,0x8a,0x72,255) if 0<=x+side<160 else p[x,y]
    return img
def pad(sheet,fixes):
    n=sheet.width//128;out=Image.new('RGBA',(160*n,128),(0,0,0,0))
    for i in range(n):
        f=Image.new('RGBA',(160,128),(0,0,0,0));f.paste(sheet.crop((128*i,0,128*i+128,128)),(PAD,0))
        q=f.load()
        if any(q[PAD,y][3]>0 for y in range(128)) and fixes: f=cap(f,-1)
        q=f.load()
        if any(q[PAD+127,y][3]>0 for y in range(128)) and fixes: f=cap(f,1)
        out.paste(f,(160*i,0))
    return out
if __name__=='__main__':
    for a in ('idle','walk'):
        s=Image.open(SRC+a+'.png').convert('RGBA');o=pad(s,True);o.save(f'/tmp/dkfix/{a}.png')
    im=Image.new('RGBA',(160*4,256),(40,50,40,255))
    im.alpha_composite(Image.open('/tmp/dkfix/idle.png'),(0,0));im.alpha_composite(Image.open('/tmp/dkfix/walk.png'),(0,128))
    im.resize((1280*1,512),Image.NEAREST).save('/tmp/dkfix/prev.png')
