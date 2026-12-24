"""Rohdaten -> site/data/map.json"""
import json,math,os,re,glob,unicodedata,datetime,difflib
import numpy as np
from PIL import Image
from fetch import B,raw
out=os.path.join(raw,'..','data');os.makedirs(out,exist_ok=True)
Z=14;NN=2**Z
fx=lambda lon:(lon+180)/360*NN
fy=lambda lat:(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*NN
T=[tuple(map(int,os.path.basename(f)[:-4].split('_'))) for f in glob.glob(raw+'/dem14/*.png')]
x0=min(t[0] for t in T);y0=min(t[1] for t in T);x1=max(t[0] for t in T);y1=max(t[1] for t in T)
dem=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256),'f4')
for x,y in T:
    a=np.asarray(Image.open(f'{raw}/dem14/{x}_{y}.png').convert('RGB')).astype('f4')
    dem[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
def ele(la,lo):
    c=(fx(lo)-x0)*256-.5;r=(fy(la)-y0)*256-.5;c=min(max(c,0),dem.shape[1]-2);r=min(max(r,0),dem.shape[0]-2)
    i,j=int(r),int(c);u,v=r-i,c-j
    return float((dem[i,j]*(1-v)+dem[i,j+1]*v)*(1-u)+(dem[i+1,j]*(1-v)+dem[i+1,j+1]*v)*u)
def dist(a,b):
    x=math.radians(b[1]-a[1])*math.cos(math.radians((a[0]+b[0])/2));return math.hypot(x,math.radians(b[0]-a[0]))*6371000
def norm(s):
    s=unicodedata.normalize('NFKD',(s or '').lower().replace('ß','ss')).encode('ascii','ignore').decode();return re.sub(r'[^a-z0-9]+',' ',s).strip()
E=json.load(open(raw+'/ski.json'));ts=E['osm3s']['timestamp_osm_base'];E=E['elements']
LR=json.load(open(raw+'/at_skiwelt.details.json'))
S,W,N_,Ea=B
nodes=[];idx={}
def node(key,la,lo):
    if key not in idx: idx[key]=len(nodes);nodes.append([round(la,6),round(lo,6),round(ele(la,lo),1)])
    return idx[key]
aux=0
def line(w,step=40):
    global aux
    r=[]
    g=w['geometry']
    for k,(n,p) in enumerate(zip(w['nodes'],g)):
        if k and step:
            q=g[k-1];d=dist((q['lat'],q['lon']),(p['lat'],p['lon']));m=int(d//step)
            for t in range(1,m+1):
                f=t/(m+1);aux+=1;r.append(node(('a',aux),q['lat']+(p['lat']-q['lat'])*f,q['lon']+(p['lon']-q['lon'])*f))
        r.append(node(n,p['lat'],p['lon']))
    return r
inb=lambda g:all(S<=p['lat']<=N_ and W<=p['lon']<=Ea for p in g)
LT={'t-bar','j-bar','platter','drag_lift','rope_tow','magic_carpet','chair_lift','gondola','cable_car','mixed_lift'}
KIND={'gondola':'gondola','chairlift':'chair','drag_lift':'drag','carpet':'carpet'}
kind=lambda t:'gondola' if t in('gondola','cable_car') else 'chair' if t in('chair_lift','mixed_lift') else 'carpet' if t=='magic_carpet' else 'drag'
# --- Lifte
stn={e['id'] for e in E if e['type']=='node' and e['tags'].get('aerialway')=='station'}
lifts=[]
for e in E:
    t=e.get('tags',{})
    if e['type']!='way' or t.get('aerialway') not in LT or not inb(e['geometry']) or len(e['nodes'])<2: continue
    p=line(e,0);ids=e['nodes'][:];z=[nodes[i][2] for i in p]
    if z[-1]<z[0]-3: p.reverse();ids.reverse()
    k=kind(t['aerialway']);both=k=='gondola' and t.get('oneway')!='yes' or t.get('oneway')=='no' and k=='gondola'
    st=[0]+[i for i in range(1,len(p)-1) if k=='gondola' and ids[i] in stn]+[len(p)-1]
    lifts.append(dict(id=e['id'],n=t.get('name') or '',r=t.get('ref') or '',t=t['aerialway'],k=k,o=int(t['aerialway:occupancy']) if t.get('aerialway:occupancy','').isdigit() else None,c=int(t['aerialway:capacity']) if t.get('aerialway:capacity','').isdigit() else None,both=both,stops=st,p=p))
    L=sum(dist(nodes[a],nodes[b]) for a,b in zip(p,p[1:]))
    try: du=float(t.get('aerialway:duration',''))*60
    except ValueError: du=0
    if du and .3<L/du<9: lifts[-1]['s']=round(du)   # Fahrzeit laut OSM in Sekunden
    for k,q in (('aerialway:bubble','bub'),('aerialway:heating','heat')):
        if t.get(k) in('yes','no'): lifts[-1][q]=t[k]=='yes'
# Zuordnung zu LiftRadar: Nummer + Name + Höhe + Länge
def sim(a,b): return difflib.SequenceMatcher(None,norm(a),norm(b)).ratio()
cand=[]
for i,l in enumerate(lifts):
    zz=[nodes[l['p'][0]][2],nodes[l['p'][-1]][2]];L=sum(dist(nodes[a],nodes[b]) for a,b in zip(l['p'],l['p'][1:]))
    for j,q in enumerate(LR['lifts']):
        s=2*sim(l['n'],q['name'])
        rm=l['r'] and l['r']==q['ref'];s+=2 if rm else 0
        if q['map_bottom_m']:
            dz=abs(zz[0]-q['map_bottom_m'])+abs(zz[1]-q['map_top_m']);s+=1.5 if dz<40 else 0 if dz<100 else -3
        if q['map_length_m']: s+=.8 if abs(L-q['map_length_m'])<.08*q['map_length_m']+15 else -.5
        if s>2.6: cand.append((s,i,j))
ui,uj=set(),set()
for s,i,j in sorted(cand,reverse=True):
    if i in ui or j in uj: continue
    ui.add(i);uj.add(j);q=LR['lifts'][j];l=lifts[i];l['lr']=q['id'];l['r']=q['ref'] if q['ref']!='0' else l['r']
    if s<4.2: print('  unsicher %.1f'%s,l['n'],l['r'],'<->',q['name'],q['ref'])
print('Lifte',len(lifts),'zugeordnet',len(ui),'ohne OSM:',[(q['ref'],q['name']) for j,q in enumerate(LR['lifts']) if j not in uj])
# --- Pisten
DM={'novice':'easy','easy':'easy','intermediate':'intermediate','advanced':'difficult','expert':'ski_route','freeride':'ski_route'}
REFONLY=re.compile(r'^\s*[\d]+[a-z]?\s*[-–]?\s+(?=\D)')
pistes=[];areas=[]
def lrmatch(refs,name,d):
    c=[q for q in LR['slopes'] if q['ref']!='0' and set(re.split(r'\s*,\s*',q['ref']))&set(refs)] if refs else []
    if refs and len(refs)>1: c=[q for q in c if set(re.split(r'\s*,\s*',q['ref']))==set(refs)] or c
    if not c and name and len(norm(name))>5: c=[q for q in LR['slopes'] if sim(q['name'],name)>.88]
    if len(c)>1: c=[q for q in c if q['difficulty']==DM.get(d)] or c
    if len(c)>1 and name:
        b=max(sim(q['name'],name) for q in c)
        if b>.75: c=[q for q in c if sim(q['name'],name)>b-.03]
    return c
for e in E:
    t=e.get('tags',{})
    if t.get('piste:type') not in('downhill','connection','snow_park') or any(k.startswith('disused:piste') for k in t) or t.get('piste:abandoned')=='yes' or t.get('abandoned')=='yes' or t.get('piste:status') in('abandoned','closed'): continue
    d=t.get('piste:difficulty') or ('easy' if t['piste:type']=='connection' else 'unknown')
    r=(t.get('piste:ref') or t.get('ref') or '').strip();n=(t.get('piste:name') or t.get('name') or '').strip()
    if r and n.startswith(r[:2]): n=REFONLY.sub('',n)
    q=re.match(r'^(\d{1,3}[a-f]?)\s*[-–]?\s+(?=\D)',n) or re.search(r'\b(\d{2,3}[a-f])\b',n)
    if not r and q and 'rennstrecke' not in n.lower(): r=q[1];n=REFONLY.sub('',n)   # Nummer steht nur im Namen
    if n==r or re.fullmatch(r'\d+[a-z]?',n): r=r or n;n=''
    refs=[x for x in re.split(r'[;,]\s*|\s+und\s+',r) if x]
    m=lrmatch(refs,n,d) if not re.match(r'^[A-E]\d',r) else []
    if m and all(q['difficulty']=='ski_route' for q in m) or re.search(r'skiroute',n.lower()): d='route'
    elif d in('expert','freeride'): d='route'
    if m and not n and len({q['name'] for q in m})==1: n=m[0]['name']
    if not r and n: # Nummer aus der Statusliste, nur bei eindeutigem Namen
        c={q['ref'] for q in LR['slopes'] if q['ref']!='0' and norm(q['name'])==norm(n)}
        if norm(n)=='familienabfahrt' and e['type']=='way' and e['geometry'][0]['lat']<47.43: c={'110c'}  # Westendorf hat die Nummern ab 110
        if len(c)==1: r=c.pop();m=m or lrmatch([r],n,d)
    if e['type']=='relation':
        o=[[[p['lat'],p['lon']] for p in q['geometry']] for q in e['members'] if q['type']=='way' and q['role']!='inner']
        areas+= [dict(d=d,g=[[round(a,5),round(b,5)] for a,b in g]) for g in o if len(g)>3 and g[0]==g[-1] and all(S<=a<=N_ and W<=b<=Ea for a,b in g)];continue
    if not inb(e['geometry']): continue
    if t.get('area')=='yes' or e['nodes'][0]==e['nodes'][-1] and t.get('oneway')!='yes':
        areas.append(dict(d=d,g=[[round(p['lat'],5),round(p['lon'],5)] for p in e['geometry']]));continue
    p=line(e);z=[nodes[i][2] for i in p];both=False
    if z[-1]>z[0]+4 and t.get('oneway')!='yes' or z[-1]>z[0]+12: p.reverse()
    L=sum(dist(nodes[a],nodes[b]) for a,b in zip(p,p[1:]))
    if abs(z[-1]-z[0])<max(3,.025*L) and t.get('oneway')!='yes': both=True
    pistes.append(dict(id=e['id'],n=n,r=r,d=d,p=p,both=both,lr=[q['id'] for q in m]))
# Fehlt einem Teilstück die Nummer, gilt die des direkt anschließenden Stücks mit gleichem Namen und gleicher Farbe
def fillrefs(pistes):
    key=lambda n:re.sub(r'[^a-zäöüß0-9]','',n.lower());add=[]
    for p in pistes:
        if p['r'] or not p['n']: continue
        m=[q for q in pistes if q['r'] and q['d']==p['d'] and key(q['n'])==key(p['n']) and set(q['p'])&set(p['p'])]
        if len({q['r'] for q in m})==1: add.append((p,m[0]))
    for p,q in add: p['r']=q['r'];p['lr']=p['lr'] or q['lr'];print('Nummer ergänzt:',p['n'],p['r'])
fillrefs(pistes)
# --- Verbindungen: Liftstationen und Pistenenden mit nahen Punkten verknüpfen
used=sorted({i for f in pistes+lifts for i in f['p']} - {i for l in lifts for k,i in enumerate(l['p']) if k not in l['stops']})
P=np.array([nodes[i] for i in used]);cosl=math.cos(math.radians(47.48));XY=np.c_[np.radians(P[:,1])*cosl,np.radians(P[:,0])]*6371000
own={}
for f in pistes+lifts:
    for i in f['p']: own.setdefault(i,set()).add(id(f))
links=set()
def link(i,R,far):
    q=nodes[i];xy=np.array([math.radians(q[1])*cosl,math.radians(q[0])])*6371000
    d=np.hypot(*(XY-xy).T);o=np.argsort(d);seen=set(own[i]);cnt=0
    for j in o:
        a=used[j]
        if d[j]>far or (d[j]>R and cnt>=2 and R!=150) or d[j]>220 and cnt>=2: break
        if d[j]>R and cnt>=2 and abs(P[j][2]-q[2])>4: continue
        if a==i or own[a]<=seen or abs(P[j][2]-q[2])>12+.35*d[j]: continue
        seen|=own[a];links.add((min(i,a),max(i,a)));cnt+=1
for l in lifts:
    for k in l['stops']: link(l['p'][k],150,300)
for p in pistes: link(p['p'][0],45,45);link(p['p'][-1],60,140)
links=[l for l in links if l[0]!=l[1]]
# --- SkiWelt-Bereich
sw=np.array([nodes[i][:2] for f in lifts if f.get('lr') for i in f['p']]+[nodes[i][:2] for f in pistes if f['lr'] for i in f['p']])
def near(la,lo,R): return float(np.min(np.hypot((sw[:,1]-lo)*cosl,sw[:,0]-la))*111195)<R
# --- Orte
pois=[];seen=[]
def cen(e):
    if e['type']=='node': return e['lat'],e['lon']
    b=e['bounds'];return (b['minlat']+b['maxlat'])/2,(b['minlon']+b['maxlon'])/2
for e in E:
    t=e.get('tags',{});n=t.get('name')
    if not n or 'piste:type' in t or 'aerialway' in t: continue
    la,lo=cen(e)
    if not(S<=la<=N_ and W<=lo<=Ea): continue
    am=t.get('amenity');to=t.get('tourism')
    hutn=re.search(r'alm|h[uü]tte|st[uü]berl|jausen|berggasthof|panorama|bergrestaurant|salve',n.lower())
    if t.get('natural')=='peak': k='peak'
    elif 'place' in t: k='place'
    elif am=='parking':
        k='parking'
        if not near(la,lo,400): continue
    elif to in('alpine_hut','wilderness_hut') or am in('restaurant','cafe','bar','pub','fast_food','biergarten') or to and hutn:
        z=ele(la,lo)
        if near(la,lo,250): k='hut' if (to=='alpine_hut' or hutn or z>950) else 'food'
        elif to=='alpine_hut': k='hut'
        else: continue
    else: continue
    if any(norm(n)==a and dist((la,lo),b)<250 for a,b in seen): continue
    seen.append((norm(n),(la,lo)))
    x=dict(k=k,n=n,c=[round(la,5),round(lo,5),round(float(t['ele'])) if re.fullmatch(r'\d+(\.\d+)?',t.get('ele','')) else round(ele(la,lo))])
    if k=='place': x['v']=t['place']
    w=t.get('website') or t.get('contact:website');ph=t.get('phone') or t.get('contact:phone')
    if k in('hut','food'):
        if w and w.startswith('http'): x['w']=w
        if ph: x['tel']=ph
    pois.append(x)
roads=[[[round(p['lat'],5),round(p['lon'],5)] for p in e['geometry']] for e in E if e['type']=='way' and 'highway' in e['tags'] and 'piste:type' not in e['tags'] and e['tags']['highway'] in('primary','secondary','tertiary')]
rail=[[[round(p['lat'],5),round(p['lon'],5)] for p in e['geometry']] for e in E if e['type']=='way' and e['tags'].get('railway')=='rail']
json.dump(dict(bounds=[S,W,N_,Ea],osm=ts[:10],nodes=nodes,pistes=pistes,areas=areas,lifts=lifts,links=links,pois=pois,roads=roads,rail=rail),open(out+'/map.json','w'),ensure_ascii=False,separators=(',',':'))
keep=lambda q:{k:q[k] for k in('id','name','ref','status')}
json.dump(dict(fetched_at=LR['fetched_at'],lifts=[keep(q) for q in LR['lifts']],slopes=[keep(q) for q in LR['slopes']]),open(out+'/status.json','w'),ensure_ascii=False,separators=(',',':'))
import collections
print('Pisten',len(pistes),'mit Status',sum(bool(p['lr']) for p in pistes),'Flächen',len(areas),'Knoten',len(nodes),'Links',len(links),collections.Counter(p['k'] for p in pois),os.path.getsize(out+'/map.json'))
print('LR-Pisten ohne Zuordnung',len(LR['slopes'])-len({i for p in pistes for i in p['lr']}), 'LR ids eindeutig',len({q['id'] for q in LR['slopes']}),len({q['id'] for q in LR['lifts']}))
print('Mittelstationen',[(l['n'],[round(nodes[l['p'][k]][2]) for k in l['stops']]) for l in lifts if len(l['stops'])>2])
np.save(raw+'/dem.npy',dem);json.dump([x0,y0],open(raw+'/dem0.json','w'))
