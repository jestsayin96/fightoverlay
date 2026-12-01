import random, math
from PIL import Image, ImageDraw
W,H=160,80
def hx(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
class C:
    def __init__(s): s.im=Image.new('RGBA',(W,H),(0,0,0,0)); s.p=s.im.load()
    def px(s,x,y,c):
        if 0<=x<W and 0<=y<H: s.p[int(x),int(y)]=c
    def rect(s,x0,y0,x1,y1,c):
        for y in range(y0,y1+1):
            for x in range(x0,x1+1): s.px(x,y,c)
    def poly(s,pts,c):
        d=ImageDraw.Draw(s.im); d.polygon(pts,fill=c)
    def outline(s,c):
        o=Image.new('RGBA',(W,H),(0,0,0,0));op=o.load()
        for y in range(H):
            for x in range(W):
                if s.p[x,y][3]==0:
                    for dx,dy in((1,0),(-1,0),(0,1),(0,-1)):
                        nx,ny=x+dx,y+dy
                        if 0<=nx<W and 0<=ny<H and s.p[nx,ny][3]>0: op[x,y]=c;break
        s.im.alpha_composite(o)
def bricks(c,x0,y0,x1,y1,ramp,seed,bh=4,bw=8,mortar=None):
    r=random.Random(seed)
    for row,y in enumerate(range(y0,y1+1,bh)):
        off=(bw//2)*(row%2)
        x=x0-off
        while x<=x1:
            v=min(len(ramp)-2,r.choice([1,1,2,2,2,3]))
            for yy in range(y,min(y+bh,y1+1)):
                for xx in range(max(x,x0),min(x+bw,x1+1)):
                    lx=xx-x;ly=yy-y
                    col=ramp[v]
                    if ly==0 or lx==0: col=ramp[max(0,v-1)] if (lx==0 or ly==0) and ly<bh-1 else col
                    if ly==bh-1 or lx==bw-1: col=ramp[min(len(ramp)-1,v+1)]
                    if mortar and (ly==bh-1 or lx==bw-1): col=mortar
                    c.px(xx,yy,col)
            x+=bw
def shade_side(c,x0,y0,x1,y1,dark,w=3):
    for y in range(y0,y1+1):
        for k in range(w):
            if (c.p[x1-k,y][3]>0): 
                a=c.p[x1-k,y];c.p[x1-k,y]=tuple(int(a[i]*(0.72+0.07*k)) for i in range(3))+(255,)
def light_side(c,x0,y0,x1,y1,w=2):
    for y in range(y0,y1+1):
        for k in range(w):
            a=c.p[x0+k,y]
            if a[3]>0: c.p[x0+k,y]=tuple(min(255,int(a[i]*(1.22-0.07*k))) for i in range(3))+(255,)
def crenel(c,x0,x1,ytop,ramp,spike=None,seed=1):
    # merlons 5 wide, 3 gap, height 5
    x=x0
    while x+4<=x1:
        c.rect(x,ytop,x+4,ytop+5,ramp[2])
        c.rect(x,ytop,x+4,ytop,ramp[1]);c.rect(x,ytop,x,ytop+5,ramp[1]);c.rect(x+4,ytop+1,x+4,ytop+5,ramp[3])
        if spike:
            c.px(x+2,ytop-1,spike);c.px(x+2,ytop-2,spike);c.px(x+2,ytop-3,spike)
        x+=8
def arch(c,cx,ybase,w,h,fill,rim):
    for y in range(ybase-h,ybase+1):
        for x in range(cx-w//2,cx+w//2+1):
            top=ybase-h+ (w//2)
            if y>=top or ((x-cx)**2+(y-top)**2<=(w//2)**2): c.px(x,y,fill)
    for y in range(ybase-h-1,ybase+1):
        for x in range(cx-w//2-1,cx+w//2+2):
            top=ybase-h+(w//2)
            inside=(y>=top and cx-w//2<=x<=cx+w//2) or ((x-cx)**2+(y-top)**2<=(w//2)**2)
            out=(y>=top and cx-w//2-1<=x<=cx+w//2+1) or ((x-cx)**2+(y-top)**2<=(w//2+1.5)**2)
            if out and not inside: c.px(x,y,rim)
def window(c,x,y,w,h,glow,frame):
    c.rect(x-1,y-1,x+w,y+h,frame);c.rect(x,y,x+w-1,y+h-1,glow[0])
    c.rect(x,y+h//2,x+w-1,y+h-1,glow[1]);c.px(x,y,glow[2]);c.px(x+w//2,y+h//2,frame) if w>=3 else None
def flame(c,x,y,cols,seed):
    r=random.Random(seed)
    c.px(x,y,cols[0]);c.px(x,y-1,cols[1]);c.px(x-1,y,cols[1]);c.px(x+1,y,cols[1]);c.px(x,y+1,cols[2]);c.px(x,y-2,cols[2]);c.px(x-1,y+1,cols[3]);c.px(x+1,y+1,cols[3])
def roof(c,x0,x1,ybase,ytip,ramp,seed,tile=3):
    cx=(x0+x1)/2
    for y in range(ytip,ybase+1):
        t=(y-ytip)/max(1,ybase-ytip); half=(x1-x0)/2*t
        for x in range(int(cx-half),int(cx+half)+1):
            row=(y-ytip)//tile; v=2+((x+row*2)//3)%2
            col=ramp[v]
            if (y-ytip)%tile==tile-1: col=ramp[min(len(ramp)-1,v+1)]
            if x<cx-half+2: col=ramp[1]
            if x>cx+half-2: col=ramp[min(len(ramp)-1,4)]
            c.px(x,y,col)
def banner(c,x,y,w,h,main,trim,emblem):
    c.rect(x,y,x+w-1,y+h-1,main);c.rect(x,y,x,y+h-1,trim);c.rect(x+w-1,y,x+w-1,y+h-1,trim)
    for i in range(w//2+1): c.px(x+i,y+h+i//2,main);c.px(x+w-1-i,y+h+i//2,main)
    c.rect(x,y,x+w-1,y,trim);c.px(x+w//2,y+h//2,emblem);c.px(x+w//2,y+h//2+1,emblem);c.px(x+w//2-1,y+h//2,emblem);c.px(x+w//2+1,y+h//2,emblem)
def village():
    c=C();R=lambda L:[hx(h) for h in L]
    stone=R(['#a9b0c4','#8f97ad','#767e97','#5f6680','#4a5068']);dark=hx('#1b1a2a')
    wood=R(['#a9763d','#8a5a2c','#6a431f','#4a2d14']);slate=R(['#7a8fb8','#5f77a8','#4a6296','#394f7c','#2c3e63','#1f2d4a'])
    gold=R(['#fff0a8','#ffd34d','#e6a028','#a8651c']);grass=R(['#8fd05a','#5fb04a','#3f8a3f','#2a6035'])
    # ground strip
    # left keep
    c.rect(6,26,40,79,stone[2]);bricks(c,6,26,40,79,stone,3,mortar=stone[4]);shade_side(c,6,26,40,79,0,4);light_side(c,6,26,40,79,2)
    c.rect(4,22,42,26,stone[1]);bricks(c,4,22,42,26,stone[:3],5,bh=5,bw=9)  # corbel band
    crenel(c,5,40,17,stone)
    roof(c,12,34,16,0,slate,4)
    c.px(23,0,dark);
    # flagpole + flag
    for y in range(-0,0): pass
    # curtain wall
    c.rect(40,46,116,79,stone[2]);bricks(c,40,46,116,79,stone,7,mortar=stone[4]);light_side(c,40,46,116,79,1)
    c.rect(40,43,116,46,stone[1]);crenel(c,42,116,38,stone)
    # wall walkway shading under merlons
    for x in range(40,117): c.px(x,46,stone[0]);c.px(x,47,stone[4])
    # gate tower right
    c.rect(104,24,148,79,stone[2]);bricks(c,104,24,148,79,stone,11,mortar=stone[4]);shade_side(c,104,24,148,79,0,4);light_side(c,104,24,148,79,2)
    c.rect(102,20,150,24,stone[1]);bricks(c,102,20,150,24,stone[:3],12,bh=5,bw=9)
    crenel(c,103,148,15,stone)
    roof(c,110,142,14,1,slate,13)
    # towers' arrow slits & windows
    window(c,13,34,5,7,[gold[1],gold[2],gold[0]],dark);window(c,28,34,5,7,[gold[1],gold[2],gold[0]],dark)
    for x in (12,28): c.rect(x+1,56,x+2,61,dark)
    window(c,107,32,4,7,[gold[1],gold[2],gold[0]],dark);window(c,142,32,4,7,[gold[1],gold[2],gold[0]],dark)
    # gate arch + door + portcullis
    arch(c,126,79,22,34,dark,stone[4]);arch(c,126,79,18,31,wood[2],dark)
    for x in range(118,135):
        for y in range(52,80):
            if c.p[x,y]==wood[2] and (x-118)%4==0: c.p[x,y]=wood[1]
    for y in (60,70): c.rect(118,y,134,y+1,hx('#3a3a48'))
    for y in (60,70):
        for x in (119,126,133): c.px(x,y,hx('#9aa0b8'))
    c.rect(126,52,126,79,dark)
    # portcullis spikes at top of arch
    for x in range(119,134,2): c.px(x,49,hx('#6e7690'));c.px(x,50,hx('#6e7690'))
    # banners
    banner(c,116,26,7,16,hx('#3b64c8'),gold[2],gold[0]);banner(c,132,26,7,16,hx('#3b64c8'),gold[2],gold[0])
    # torches
    for tx in (112,141):
        c.rect(tx,58,tx,62,wood[2]);flame(c,tx,56,[hx('#fff6c0'),hx('#ffd34d'),hx('#f08a28'),hx('#c0401e')],tx)
    # wall details: window slits, cracks, ivy
    for x in (56,76,96): c.rect(x,56,x,61,dark);c.rect(x+1,56,x+1,61,stone[4])
    r=random.Random(9)
    for k in range(40):
        x=r.randint(6,46);y=r.randint(30,79)
        if r.random()<.55 and x<44: c.px(x,y,grass[r.randint(1,3)])
    for k in range(24):
        x=r.randint(40,100);y=r.randint(60,79)
        if r.random()<.5: c.px(x,y,grass[r.randint(1,3)])
    # grass at foot
    for x in range(0,152):
        if r.random()<.5: c.px(x,79,grass[r.randint(0,2)]);
        if r.random()<.18: c.px(x,78,grass[r.randint(0,1)])
    c.outline(dark)
    # flag after outline
    for y in range(-0,0): pass
    return c
def demon():
    c=C();R=lambda L:[hx(h) for h in L]
    ob=R(['#6a4a7a','#523a66','#3e2c50','#2e2040','#1e1530']);dark=hx('#0d0814')
    red=R(['#ff9a5c','#e8472a','#b02a24','#7a1a22','#4a1018']);lava=R(['#fff6a8','#ffd24d','#ff8a2a','#e8381c','#9a1a14'])
    bone=R(['#f2e8d0','#cdbfa0','#9a8a70','#6a5c4a'])
    # left side tower (outer) & curtain wall: mirror of village but fortress. Keep wall from x=8 to 98, great tower x=100..150 (outward right)
    # curtain wall
    c.rect(8,48,100,79,ob[2]);bricks(c,8,48,100,79,ob,21,mortar=ob[4]);light_side(c,8,48,100,79,1)
    c.rect(8,44,100,48,red[3]);
    for x in range(8,101): c.px(x,44,red[2]);c.px(x,48,red[4])
    crenel(c,9,100,39,ob,spike=red[1])
    # lava veins in wall
    r=random.Random(5)
    for k in range(6):
        x=r.randint(14,92);y=r.randint(52,64)
        for s_ in range(r.randint(5,9)):
            c.px(x,y,lava[2+(s_%2)]);x+=r.choice([-1,0,1]);y+=1
    # left outer spire tower
    c.rect(10,22,34,79,ob[2]);bricks(c,10,22,34,79,ob,22,mortar=ob[4]);shade_side(c,10,22,34,79,0,4);light_side(c,10,22,34,79,2)
    c.rect(8,18,36,22,red[3]);crenel(c,9,35,13,ob,spike=red[1])
    for i in range(0,22):
        half=int(12*(1-i/22));cx=22
        for x in range(cx-half,cx+half+1):
            col=red[3] if x>cx else (red[1] if x<cx-half+2 else red[2]);c.px(x,12-i,col)
    c.px(22,-1,dark)
    # great keep right
    c.rect(100,16,150,79,ob[2]);bricks(c,100,16,150,79,ob,23,mortar=ob[4]);shade_side(c,100,16,150,79,0,5);light_side(c,100,16,150,79,2)
    c.rect(97,12,153,16,red[3]);
    for x in range(97,154): c.px(x,12,red[1]);c.px(x,16,red[4])
    crenel(c,98,153,7,ob,spike=red[1])
    # horned spires on keep
    for sx in (108,125,142):
        for i in range(0,14):
            half=int(4*(1-i/14));
            for x in range(sx-half,sx+half+1): c.px(x,6-i if 6-i>=0 else 0,red[3] if x>sx else red[2])
        c.px(sx,0,red[0])
    # horns on top of great arch (skull) 
    # gate arch: lava
    arch(c,125,79,26,38,dark,ob[4]);arch(c,125,79,22,35,hx('#1a0a10'),dark)
    for y in range(58,80):
        for x in range(114,137):
            if c.p[x,y]==hx('#1a0a10'):
                t=(y-58)/22;c.p[x,y]=lava[3] if t>0.75 else (lava[4] if t>0.4 else hx('#2a0d12'))
    for x in range(114,137):
        for y in range(70,80):
            if c.p[x,y][3]>0 and c.p[x,y]!=dark: 
                if (x+y)%3==0: c.p[x,y]=lava[1]
                elif (x+y)%3==1: c.p[x,y]=lava[2]
    # teeth portcullis
    for x in range(115,136,3):
        for y in range(46,56): c.px(x,y,hx('#6a6070') if y<54 else bone[1])
        c.px(x,56,bone[0])
    # skull above gate
    sx,sy=125,28
    c.rect(sx-6,sy,sx+6,sy+9,bone[1]);c.rect(sx-5,sy-1,sx+5,sy-1,bone[1]);c.rect(sx-6,sy,sx-6,sy+9,bone[2]);c.rect(sx+5,sy,sx+6,sy+9,bone[3])
    c.rect(sx-4,sy+3,sx-2,sy+5,dark);c.rect(sx+2,sy+3,sx+4,sy+5,dark);c.px(sx-3,sy+4,lava[1]);c.px(sx+3,sy+4,lava[1]);c.px(sx,sy+6,dark);c.px(sx,sy+7,dark)
    for x in (sx-4,sx-2,sx,sx+2,sx+4): c.px(x,sy+9,dark)
    for i in range(7): c.px(sx-7-i//2,sy-1-i,bone[1]);c.px(sx+7+i//2,sy-1-i,bone[1])
    # glowing windows
    for (x,y) in ((105,34),(143,34),(105,50),(143,50)): window(c,x,y,4,6,[lava[2],lava[3],lava[0]],dark)
    for (x,y) in ((16,30),(26,30),(16,42)): window(c,x,y,4,6,[lava[2],lava[3],lava[0]],dark)
    # braziers
    for bx in (112,139):
        c.rect(bx-2,66,bx+2,66,hx('#3a3a48'));c.rect(bx,67,bx,72,hx('#3a3a48'))
        flame(c,bx,64,[lava[0],lava[1],lava[2],lava[3]],bx);c.px(bx,62,lava[2]);c.px(bx-1,63,lava[3])
    # banners
    banner(c,60,50,7,14,red[3],red[1],lava[1]);banner(c,78,50,7,14,red[3],red[1],lava[1])
    # embers & cracks
    for k in range(40):
        x=r.randint(8,150);y=r.randint(50,79)
        if c.p[x,y][3]>0 and r.random()<.3: c.px(x,y,red[3] if r.random()<.5 else ob[1])
    c.outline(dark)
    # ground lava glow
    for x in range(0,154):
        if r.random()<.5: c.px(x,79,lava[3+r.randint(0,1)] if c.p[x,79][3]==0 else c.p[x,79])
    return c
if __name__=='__main__':
    v=village();d=demon()
    v.im.save('/tmp/castle/village.png');d.im.save('/tmp/castle/demon.png')
    im=Image.new('RGBA',(330,80),(42,58,42,255));im.alpha_composite(v.im,(0,0));im.alpha_composite(d.im,(170,0))
    im.resize((330*4,320),Image.NEAREST).save('/tmp/castle/prev.png')
