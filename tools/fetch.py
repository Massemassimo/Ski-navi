"""Holt Rohdaten: OSM (Overpass), Höhen (Terrarium), Liftstatus (LiftRadar)."""
import math,os,sys,time,urllib.request,urllib.parse
B=(47.385,12.07,47.585,12.37) # S,W,N,E
raw=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','raw')
UA={'User-Agent':'ski-map-build/1.0'}
def get(u,data=None):
    return urllib.request.urlopen(urllib.request.Request(u,data,UA),timeout=300).read()
Q='''[out:json][timeout:280][bbox:%s,%s,%s,%s];
(way["piste:type"];relation["piste:type"];way["aerialway"];node["aerialway"="station"];
nwr["tourism"~"alpine_hut|wilderness_hut|hotel|guest_house|chalet|apartment"]["name"]["ele"];
nwr["tourism"="alpine_hut"];
nwr["amenity"~"^(restaurant|cafe|bar|pub|fast_food|biergarten)$"]["name"];
node["natural"="peak"]["name"];node["place"~"town|village|hamlet"]["name"];
way["highway"~"^(primary|secondary|tertiary)$"];way["railway"="rail"];
nwr["amenity"="parking"]["name"];)->.a;.a out body geom;''' % B
Q2='''[out:json][timeout:280][bbox:%s,%s,%s,%s];
(way["landuse"="forest"];relation["landuse"="forest"];way["natural"~"^(wood|water|scrub)$"];relation["natural"~"^(wood|water)$"];
way["natural"~"^(bare_rock|scree)$"];relation["natural"~"^(bare_rock|scree)$"];way["landuse"="residential"];)->.a;.a out body geom;''' % B
def op(q,f):
    import json
    for t in range(12):
        h='https://overpass.kumi.systems/api/interpreter' if t%4 else 'https://overpass-api.de/api/interpreter'
        try:
            d=get(h,urllib.parse.urlencode({'data':q}).encode()); j=json.loads(d)
            if j.get('remark') or not j['elements']: raise ValueError(j.get('remark','leer'))
            open(f'{raw}/{f}','wb').write(d); print(f,len(d),h,j['osm3s'],flush=True); return
        except Exception as e: print(h,str(e)[:80],flush=True); time.sleep(4)
    print('Overpass nicht erreichbar:',f)
if __name__=='__main__':
    op(Q,'ski.json'); time.sleep(5); op(Q2,'land.json')
    z=14; n=2**z
    X=lambda lon:int((lon+180)/360*n)
    Y=lambda lat:int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
    os.makedirs(raw+'/dem',exist_ok=True)
    for x in range(X(B[1]),X(B[3])+1):
        for y in range(Y(B[2]),Y(B[0])+1):
            open(f'{raw}/dem/{x}_{y}.png','wb').write(get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'))
    print('dem ok')
    for f in ('at/skiwelt.json','at/skiwelt.details.json'):
        d=get('https://liftradar.eu/json/'+f); open(raw+'/'+f.replace('/','_'),'wb').write(d); print(f,len(d))
