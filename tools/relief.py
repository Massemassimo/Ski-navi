"""Geländebild: Schummerung + Wald + Fels + Wasser + Ortsflächen, passend zu Web-Mercator."""
import json,numpy as np
from PIL import Image,ImageDraw,ImageFilter
from fetch import B,raw
import math
dem=np.load(raw+'/dem.npy');x0,y0=json.load(open(raw+'/dem0.json'));N=2**14
S,W,No,Ea=B
fx=lambda lo:((lo+180)/360*N-x0)*256
fy=lambda la:((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*N-y0)*256
L,T,R,Bo=[round(v) for v in(fx(W),fy(No),fx(Ea),fy(S))]
d=dem[T:Bo,L:R]
# leicht glätten gegen Stufen
k=np.array([1,4,6,4,1],'f4')/16
for ax in(0,1): d=np.apply_along_axis(lambda v:np.convolve(np.pad(v,2,'edge'),k,'valid'),ax,d)
h,w=d.shape;print(w,h)
gy,gx=np.gradient(d,6.45);
def shade(az,alt,z=1.3):
    a,e=math.radians(az),math.radians(alt);nz=1/np.sqrt(1+(z*gx)**2+(z*gy)**2)
    return np.clip((-z*gx*math.sin(a)+z*gy*math.cos(a))*nz*math.cos(e)+nz*math.sin(e),0,1)
sh=.7*shade(315,42)+.3*shade(270,55)
flat=.7*math.sin(math.radians(42))+.3*math.sin(math.radians(55))
sh=(sh-flat).astype('f4')
E=json.load(open(raw+'/land.json'))['elements']
M={k:Image.new('L',(w,h),0) for k in('wood','rock','water','res')}
def rings(ms):
    segs=[[(p['lon'],p['lat']) for p in m['geometry'] if p] for m in ms if m.get('geometry')];segs=[s for s in segs if len(s)>1];o=[]
    while segs:
        r=segs.pop()
        while r[0]!=r[-1]:
            for i,s in enumerate(segs):
                if s[0]==r[-1]: r=r+s[1:]
                elif s[-1]==r[-1]: r=r+s[::-1][1:]
                else: continue
                segs.pop(i);break
            else: break
        o.append(r)
    return o
P=lambda r:[(fx(a)-L,fy(b)-T) for a,b in r]
for rel in(True,False):
  for e in E:
    if (e['type']=='relation')!=rel: continue
    t=e['tags'];k='wood' if t.get('landuse')=='forest' or t.get('natural')=='wood' else 'rock' if t.get('natural') in('bare_rock','scree') else 'water' if t.get('natural')=='water' else 'res' if t.get('landuse')=='residential' else None
    if not k: continue
    if rel:
        tmp=Image.new('L',(w,h),0);dr=ImageDraw.Draw(tmp)
        for role,v in(('o',255),('i',0)):
            for r in rings([m for m in e['members'] if m['type']=='way' and (m['role']=='inner')==(role=='i')]):
                if len(r)>3: dr.polygon(P(r),fill=v)
        M[k].paste(255,mask=tmp)
    elif len(e['geometry'])>3: ImageDraw.Draw(M[k]).polygon(P([(p['lon'],p['lat']) for p in e['geometry']]),fill=255)
# Pistenschneisen aus dem Wald nehmen
mp=json.load(open(raw+'/../data/map.json'));dr=ImageDraw.Draw(M['wood'])
for a in mp['areas']: dr.polygon(P([(b,a_) for a_,b in a['g']]),fill=0)
for p in mp['pistes']: dr.line(P([(mp['nodes'][i][1],mp['nodes'][i][0]) for i in p['p']]),fill=0,width=5)
m={k:np.asarray(v.filter(ImageFilter.GaussianBlur(.8))).astype('f4')/255 for k,v in M.items()}
rng=np.random.default_rng(1);nz=np.asarray(Image.fromarray((rng.random((h,w))*255).astype('u1')).filter(ImageFilter.GaussianBlur(1.1))).astype('f4')/255-.5
C=lambda *c:np.array(c,'f4')
img=np.empty((h,w,3),'f4');img[:]=C(247,250,253)
def mix(k,c,a): 
    global img
    f=(m[k]*a)[...,None];img=img*(1-f)+C(*c)*f
mix('res',(232,226,222),.9);mix('rock',(203,207,216),.55);mix('wood',(168,190,186),.92)
img+=(nz*m['wood']*70)[...,None]
dark=np.clip(-sh,0,1)[...,None];lite=np.clip(sh,0,1)[...,None]
img=img*(1-dark*1.0)+C(70,96,150)*dark*1.0
img=img+(255-img)*np.clip(lite*1.1,0,.8)
mix('water',(150,192,222),1)
Image.fromarray(np.clip(img,0,255).astype('u1')).save(raw+'/../data/relief.webp',quality=72,method=4)
Image.fromarray(np.clip(img,0,255).astype('u1')).resize((w//3,h//3)).save(raw+'/relief_prev.jpg',quality=80)
