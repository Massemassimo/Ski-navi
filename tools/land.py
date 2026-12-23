import fetch,json,time,urllib.parse
q='[out:json][timeout:120][bbox:%s,%s,%s,%s];(way["landuse"="forest"];relation["landuse"="forest"];way["natural"~"^(wood|water|bare_rock|scree)$"];relation["natural"~"^(wood|water|bare_rock)$"];way["landuse"="residential"];);out body geom;'%fetch.B
for t in range(40):
    try:
        d=fetch.get('https://overpass.kumi.systems/api/interpreter',urllib.parse.urlencode({'data':q}).encode());j=json.loads(d)
        if j.get('remark') or not j['elements']: raise ValueError(j.get('remark'))
        open(fetch.raw+'/land.json','wb').write(d);print('ok',len(d),j['osm3s']['timestamp_osm_base'],flush=True);break
    except Exception as e: print(t,str(e)[:70],flush=True);time.sleep(12)
