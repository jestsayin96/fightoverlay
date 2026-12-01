import numpy as np, math, random
from PIL import Image
N=12; S=64
def hexc(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16) for i in (0,2,4))
RAMPS={
 'fire':['#fffbe0','#ffe36b','#ffa927','#e8531d','#a02a1a','#4a1d1f'],
 'ice':['#ffffff','#d6f6ff','#8fdcf5','#4aa8e0','#2c68b8','#1c3470'],
 'tox':['#f4ffd0','#c6f24a','#7ed12e','#3f9a2a','#1f5e2a','#103a26'],
 'water':['#ffffff','#d9f4ff','#8fd8f2','#4aa7dd','#2a6cb5','#1b3d78'],
 'dust':['#f3ead7','#d4c3a2','#a88f6c','#7a6249','#53402f','#33261d'],
 'smoke':['#e8e4f0','#bdb6cc','#8e869f','#625b73','#403a4f','#26212f'],
 'shock':['#ffffff','#fff0b0','#ffd060','#e89a30','#a85a22','#5a301c'],
}
def noise(seed,sc):
    r=np.random.RandomState(seed); g=r.rand(S//sc+3,S//sc+3)
    ys,xs=np.mgrid[0:S,0:S]/sc; x0=xs.astype(int);y0=ys.astype(int);fx=xs-x0;fy=ys-y0
    fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy)
    a=g[y0,x0];b=g[y0,x0+1];c=g[y0+1,x0];d=g[y0+1,x0+1]
    return a*(1-fx)*(1-fy)+b*fx*(1-fy)+c*(1-fx)*fy+d*fx*fy
NZ=[noise(i,6)*0.6+noise(i+50,3)*0.4 for i in range(N+2)]
def colr(ramp,v): # v 0..1 (0 bright) -> color
    r=RAMPS[ramp]; i=min(len(r)-1,max(0,int(v*len(r)))); return hexc(r[i])
class F:
    def __init__(s): s.a=np.zeros((S,S,4),np.uint8)
    def px(s,x,y,c,a=255):
        x=int(round(x));y=int(round(y))
        if 0<=x<S and 0<=y<S: s.a[y,x]=(*c,a)
    def blob(s,cx,cy,rx,ry,erode,ramp,noiseimg,shade=1.0,rim=0.0,bias=0.0):
        ys,xs=np.mgrid[0:S,0:S]; dx=(xs-cx)/max(rx,.5); dy=(ys-cy)/max(ry,.5)
        d=np.sqrt(dx*dx+dy*dy)+ (noiseimg-0.5)*0.9
        m=d<1.0-erode
        for y,x in zip(*np.where(m)):
            v=min(1,max(0,d[y,x]+bias+(dy[y,x]*0.18)))  # upper-left light
            s.a[y,x]=(*colr(ramp,v*shade),255)
def save(frames,name):
    sh=Image.new('RGBA',(S*N,S),(0,0,0,0))
    for i,f in enumerate(frames): sh.paste(Image.fromarray(f.a,'RGBA'),(S*i,0))
    sh.save(f'/tmp/vfx/{name}.png')
def sparks(f,t,n,seed,ramp,cx,cy,speed,grav,life0=0.0,maxr=30):
    r=random.Random(seed)
    for i in range(n):
        ang=r.uniform(0,6.283);sp=r.uniform(.5,1)*speed;l0=r.uniform(0,.2)+life0
        tt=t-l0
        if tt<0 or tt>0.8: continue
        x=cx+math.cos(ang)*sp*tt*maxr*1.4;y=cy+math.sin(ang)*sp*tt*maxr*1.2+grav*tt*tt*maxr
        c=colr(ramp,0.05+tt*0.8)
        f.px(x,y,c);f.px(x+1,y,c);f.px(x,y+1,c)
        if tt<0.35: f.px(x-math.cos(ang),y-math.sin(ang),colr(ramp,0.3+tt*0.8))
def explosion(ramp,name,R=33,smoke='smoke',cy=34,spk=18):
    fr=[]
    for i in range(N):
        t=i/(N-1);f=F()
        grow=min(1,t/0.45)**0.6; r=R*grow*(1 if t<0.6 else 1-(t-0.6)*0.45)
        er=max(0,(t-0.5)*1.25)
        if t>0.45: f.blob(32,cy-int(t*6),r*1.0,r*0.92,er,ramp,NZ[i],shade=0.55+0.45*t,bias=0.15+t*0.5)
        else: f.blob(32,cy,r,r*0.92,er,ramp,NZ[i],shade=1.0,bias=0.0)
        if t<0.3: f.blob(32,cy,R*0.55*(1-t/0.3),R*0.5*(1-t/0.3),0,ramp,NZ[(i+3)%N],shade=0.12,bias=-0.3)
        if t>0.5:
            for k in range(3):
                a=k*2.1+0.5;pr=r*0.55
                f.blob(32+math.cos(a)*pr,cy-4-(t-0.5)*16+math.sin(a)*pr*.6,8+4*(1-t),7+4*(1-t),er+0.1,ramp,NZ[(i+k)%N],shade=1.0,bias=0.55)
        sparks(f,t,spk,7,ramp,32,cy,1.0,0.7)
        fr.append(f)
    save(fr,name)
def nova(ramp,name,ground=False,spikes=False):
    fr=[]
    cy=44 if ground else 32; ry=0.42 if ground else 1.0
    for i in range(N):
        t=i/(N-1);f=F();R=4+27*min(1,t/0.85)**0.7;th=max(1,int(6*(1-t)**1.2+1))
        ys,xs=np.mgrid[0:S,0:S];dx=xs-32;dy=(ys-cy)/ry
        d=np.sqrt(dx*dx+dy*dy)+(NZ[i]-.5)*3
        ring=(d>R-th)&(d<R)
        for y,x in zip(*np.where(ring)):
            v=(R-d[y,x])/max(th,1)*0.6+t*0.35
            f.a[y,x]=(*colr(ramp,min(1,v)),int(255*(1-max(0,t-0.75)*3)))
        if t<0.7:
            inner=(d<R-th)&(d>R-th-6*(1-t))
            for y,x in zip(*np.where(inner)):
                if (x+y)%2==0: f.a[y,x]=(*colr(ramp,0.5+t*0.4),150)
        if t<0.25: f.blob(32,cy,8*(1-t/0.25)+2,(8*(1-t/0.25)+2)*ry*1.4,0,ramp,NZ[i],shade=0.1)
        if spikes:
            for k in range(10):
                a=k*0.628+0.3;l=R*0.9*min(1,t*2.2)*(1-max(0,t-.6)*2)
                if l>1:
                    for s_ in range(int(l*0.35)): 
                        rr=R+s_*1.0-1;w=max(0,int((l*0.35-s_)/3))
                        for o in range(-w,w+1): f.px(32+math.cos(a)*rr-math.sin(a)*o,cy+(math.sin(a)*rr+math.cos(a)*o)*ry,colr(ramp,0.05+s_/(l*.35)*0.5))
        sparks(f,t,14,3,ramp,32,cy,0.9,0.0,0.05)
        fr.append(f)
    save(fr,name)
def hammer(name):
    fr=[]
    for i in range(N):
        t=i/(N-1);f=F();cy=46
        # dust puffs along ground
        for k in range(7):
            side=-1 if k%2 else 1;kk=k//2
            x=32+side*(4+t*22*(0.5+kk*0.25));r=6+8*math.sin(min(1,t*1.3)*3.14)*(1-kk*0.15)
            f.blob(x,cy-r*0.4-t*4,r,r*0.8,max(0,t-0.45)*1.6,'dust',NZ[(i+k)%N],shade=0.9,bias=0.1+t*.3)
        if t<0.3: f.blob(32,cy-4,16*(1-t/0.3)+3,(16*(1-t/0.3)+3)*0.6,0,'shock',NZ[i],shade=0.2)
        # cracks
        for k,(ang,L) in enumerate([(-0.3,22),(0.25,26),(math.pi+0.3,22),(math.pi-0.25,25),(-1.2,12),(math.pi+1.2,12)]):
            l=L*min(1,t*3)*(1 if t<.7 else 1-(t-.7)*3)
            for s_ in range(int(max(0,l))): f.px(32+math.cos(ang)*s_,cy+4+abs(math.sin(ang))*s_*0.5+((s_//4)%2),colr('dust',0.8))
        # rocks
        r=random.Random(5)
        for k in range(14):
            ang=r.uniform(-2.7,-0.45);sp=r.uniform(.6,1.0);tt=t-r.uniform(0,.1)
            if tt<0: continue
            x=32+math.cos(ang)*sp*tt*44;y=cy+math.sin(ang)*sp*tt*52+tt*tt*58
            if y<cy+3:
                c=colr('dust',0.3+0.3*(k%2))
                for ox,oy in((0,0),(1,0),(0,1),(1,1),(2,1)): f.px(x+ox,y+oy,c)
                f.px(x,y+2,colr('dust',0.85))
        fr.append(f)
    save(fr,name)
def splash(name):
    fr=[]
    for i in range(N):
        t=i/(N-1);f=F();cy=46
        # ripple ellipse
        R=5+27*min(1,t/0.9)
        ys,xs=np.mgrid[0:S,0:S];d=np.sqrt((xs-32)**2+((ys-cy)/0.35)**2)
        for y,x in zip(*np.where((d>R-2)&(d<R))): f.a[y,x]=(*colr('water',0.15+t*.5),int(255*(1-t*.8)))
        # central column
        h=36*math.sin(min(1,t*1.5)*3.14)*(1-t*.35)
        if h>1:
            w=8*(1-t*.45)
            f.blob(32,cy-h/2,w,h/2+1,max(0,t-.5),'water',NZ[i],shade=0.8,bias=0.0)
        # crown sheets
        for side in (-1,1):
            for q in range(int(26*min(1,t*2.0)*(1-max(0,t-.55)*1.8)+0.5)):
                u=q/26.0;x=32+side*(3+u*20*(0.4+0.6*min(1,t*1.6)));y=cy-math.sin(u*3.14*0.9)*(26*math.sin(min(1,t*1.4)*3.14)+2)+u*u*6
                c=colr('water',0.1+u*0.5)
                f.px(x,y,c);f.px(x,y+1,c);f.px(x+side,y+1,colr('water',0.6))
        # droplets
        r=random.Random(9)
        for k in range(34):
            ang=r.uniform(-2.9,-0.25);sp=r.uniform(.5,1);tt=t-r.uniform(0,.12)
            if tt<0: continue
            x=32+math.cos(ang)*sp*tt*36;y=cy+math.sin(ang)*sp*tt*58+tt*tt*66
            if y<cy+2:
                c=colr('water',0.1+0.2*(k%3))
                for ox,oy in((0,0),(1,0),(0,1),(1,1)): f.px(x+ox,y+oy,c)
                f.px(x,y+2,colr('water',0.5))
        fr.append(f)
    save(fr,name)
def puff(name,ramp='smoke',n=6,bubbles=False,loop=False):
    fr=[]
    for i in range(N):
        t=i/(N-1);f=F();cy=40
        base=math.sin(min(1,t/0.55)*1.57)
        er=max(0,(t-0.5)*2.1)
        for k in range(n):
            a=k*6.283/n+0.4;pr=17*base
            x=32+math.cos(a)*pr;y=cy+math.sin(a)*pr*0.55-t*8*(1 if not bubbles else .4)
            rr=(11+5*(k%3))*(0.4+0.6*base)
            f.blob(x,y,rr,rr*0.85,er,ramp,NZ[(i+k)%N],shade=0.95,bias=0.1+0.1*(k%3)+t*.25)
        f.blob(32,cy-4-t*8,13*base,11*base,er,ramp,NZ[i],shade=0.6,bias=0.0)
        if bubbles:
            r=random.Random(2)
            for k in range(8):
                tt=(t*1.4+r.random())%1;x=32+r.uniform(-16,16);y=cy+8-tt*30*(1)
                if t<0.85: 
                    for (ox,oy) in((0,0),(1,0),(0,1),(1,1)): f.px(x+ox,y+oy,colr(ramp,0.1))
                    f.px(x,y,(255,255,255))
        else:
            # ghost wisp
            if t>0.3:
                for k in range(3):
                    x=32+(k-1)*10+math.sin(t*8+k)*3;y=cy-6-(t-.3)*34
                    f.px(x,y,colr(ramp,0.2));f.px(x,y+1,colr(ramp,0.4));f.px(x,y+2,colr(ramp,0.6))
        fr.append(f)
    save(fr,name)
if __name__=='__main__':
    explosion('fire','bigexplosion'); explosion('fire','firenova',R=28,spk=30)
    explosion('tox','toxicexplosion'); explosion('ice','frostexplosion',smoke='ice')
    nova('ice','frostnova',spikes=True); nova('shock','shockwave',ground=True)
    hammer('hammersmash'); splash('watersplash'); puff('deathpoof'); puff('poisoncloud','tox',bubbles=True)
    names='bigexplosion firenova toxicexplosion frostexplosion frostnova shockwave hammersmash watersplash deathpoof poisoncloud'.split()
    im=Image.new('RGBA',(S*N,S*len(names)),(34,30,44,255))
    for r,n in enumerate(names): im.alpha_composite(Image.open(f'/tmp/vfx/{n}.png'),(0,S*r))
    im.save('/tmp/vfx/all.png')
