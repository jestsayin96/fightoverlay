import sys
from PIL import Image, ImageDraw
def sheet(units, out, base='/tmp/kn/units'):
    cols=[('idle',0),('walk',2),('attack',2),('attack',4),('death',1),('death',2),('death',3)]
    S=Image.new('RGB',(110+220*len(cols),180*len(units)),(42,46,58)); d=ImageDraw.Draw(S)
    for r,u in enumerate(units):
        d.text((4,r*180+4),u,fill=(255,255,255)); d.line((110,r*180+170,S.width,r*180+170),fill=(60,140,60))
        for c,(a,i) in enumerate(cols):
            im=Image.open(f'{base}/{u}/{a}.png').convert('RGBA'); i=min(i,im.width//220-1)
            S.paste(im.crop((i*220,0,i*220+220,180)),(110+c*220,r*180),im.crop((i*220,0,i*220+220,180)))
    S.save(out)
if __name__=='__main__': sheet(sys.argv[2].split(','),sys.argv[1])
