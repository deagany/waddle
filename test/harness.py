"""Stand-in weather, terrain and fonts for browser checks. SYNTHETIC DATA, for layout testing only."""
import json,math,time,io,re,os
from urllib.parse import urlparse,parse_qs
import numpy as np
from PIL import Image
LAB=os.environ.get('WADDLE_LAB','/home/claude/lab')   # folder with node_modules (fontsource, axe-core) and land.geojson; SITE=os.environ.get('SITE','/home/claude/waddle'); CALLS=[]
def h(*a):
    x=math.sin(sum(v*k for v,k in zip(a,(12.9898,78.233,37.719,4.581))))*43758.5453; return x-math.floor(x)
def series(lat,lon,elev,past,days):
    now=int(time.time()); off=round(lon/15)*3600
    t0=(now+off)//86400*86400-off-past*86400; n=(past+days)*24
    e=elev if elev is not None else 1200
    q=h(lat,lon); storm=h(lon,lat); keys={k:[] for k in ['temperature_2m','relative_humidity_2m','precipitation','rain','snowfall','snow_depth','weather_code','cloud_cover','visibility','wind_speed_10m','wind_direction_10m','wind_gusts_10m','freezing_level_height','is_day']}
    base=(14-abs(lat)*.42) - e*.0052 + (0 if lat>0 else 9); d=.5+2.2*q*max(0,1-max(0,base+2)/8); T=[]
    for i in range(n):
        ts=t0+i*3600; lh=((ts+off)%86400)/3600
        temp=base+4*math.sin((lh-9)/24*2*math.pi)+3*math.sin(i/37+q*9)
        w=max(0,math.sin(i/(17+20*storm)+storm*20)-.35-.35*(1-storm)); mm=w*2.6*(.4+q)
        sn=temp<1; s=mm*.7 if sn else 0; r=0 if sn else mm
        d=max(0,d+s/100*.8-(.002*max(0,temp)));
        g=18+42*w+18*h(i//5,lat,lon)
        for k,v in dict(temperature_2m=round(temp,1),relative_humidity_2m=min(99,round(62+36*min(1,w*2))),precipitation=round(mm,2),rain=round(r,2),snowfall=round(s,2),snow_depth=round(d,3),weather_code=(75 if s>1 else 73 if s>.1 else 63 if r>.1 else 3 if w>0 else (0 if math.sin(i/30+q*5)>0 else 2)),cloud_cover=round(min(100,20+160*w+30*q)),visibility=round(max(400,24000-60000*w)),wind_speed_10m=round(g*.55,1),wind_direction_10m=round(240+60*math.sin(i/20)),wind_gusts_10m=round(g,1),freezing_level_height=round(e+temp/.0065) if e+temp/.0065>0 else 0,is_day=1 if 7<=lh<17 else 0).items(): keys[k].append(v)
        T.append(ts)
    keys['time']=T
    return dict(latitude=lat,longitude=lon,elevation=e,utc_offset_seconds=off,hourly=keys)
def daily(lat,lon,past):
    now=int(time.time()); off=round(lon/15)*3600; t0=(now+off)//86400*86400-off-past*86400
    return dict(latitude=lat,longitude=lon,utc_offset_seconds=off,daily=dict(time=[t0+i*86400 for i in range(past+1)],snowfall_sum=[round(max(0,h(i,lat,lon)-.6)*50,1) for i in range(past+1)]))
_grid=None
def noise(u,v,seed):
    ui=np.floor(u).astype(np.int64);vi=np.floor(v).astype(np.int64);fu=u-ui;fv=v-vi
    def r(a,b): 
        x=np.sin((a%4096)*127.1+(b%4096)*311.7+seed*74.7)*43758.5453; return x-np.floor(x)
    s=lambda f:f*f*f*(f*(f*6-15)+10); fu=s(fu);fv=s(fv)
    return (r(ui,vi)*(1-fu)+r(ui+1,vi)*fu)*(1-fv)+(r(ui,vi+1)*(1-fu)+r(ui+1,vi+1)*fu)*fv
_land=None
def landmask(lon,lat):
    global _land
    if _land is None:
        from PIL import ImageDraw
        W=7200;H=3600; im=Image.new('L',(W,H)); dr=ImageDraw.Draw(im)
        g=json.load(open(LAB+'/land.geojson'))
        for f in g['features'] if 'features' in g else [g]:
            G=f['geometry']; P=G['coordinates'] if G['type']=='MultiPolygon' else [G['coordinates']]
            for p in P:
                for i,ring in enumerate(p):
                    u=[];o=0
                    for j,(x,y) in enumerate(ring):
                        if j and x-ring[j-1][0]>180: o-=360
                        if j and x-ring[j-1][0]<-180: o+=360
                        u.append((x+o,y))
                    for k in (-360,0,360): dr.polygon([((x+k+180)*20,(90-y)*20) for x,y in u],fill=0 if i else 255)
        _land=np.asarray(im)
    return _land[np.clip(((90-lat)*20).astype(int),0,3599),((lon+180)*20).astype(int)%7200]>0
TC={}
def tile(z,x,y):
    k=(z,x,y)
    if k in TC: return TC[k]
    n=2**z; px=(np.arange(256)+.5)/256; X,Y=np.meshgrid((x+px)/n,(y+px)/n)
    lon=X*360-180; lat=np.degrees(np.arctan(np.sinh(np.pi*(1-2*Y))))
    e=np.zeros_like(X); amp=1; tot=0
    for o in range(4,min(z+5,14)):
        f=2.0**o; r=1-np.abs(2*noise(X*f,Y*f,o)-1); e+=amp*r**2; tot+=amp; amp*=.78 if o>6 else .52
    e=e/tot; big=noise(X*24,Y*24,3); e=np.clip((e-.22)*5200*(.35+1.1*big),5,4600)
    e=np.where(landmask(lon,lat),e,-50); v=e+32768
    a=np.stack([v//256,v%256,(v*256)%256],-1).astype(np.uint8); b=io.BytesIO(); Image.fromarray(a).save(b,'PNG'); TC[k]=b.getvalue(); return TC[k]
MODE={'net':'ok','delay':0}
def install(ctx):
    def wx(route):
        u=urlparse(route.request.url); q=parse_qs(u.query); CALLS.append(route.request.url)
        if MODE['net']=='down': return route.abort()
        if MODE['net']=='500': return route.fulfill(status=500,json={'error':True,'reason':'test'})
        if MODE['delay']: time.sleep(MODE['delay'])
        if 'points' in q:
            P=[(p.split(',')+[''])[:3] for p in q['points'][0].split(';')]
            return route.fulfill(json=[series(float(a),float(b),float(c) if c else None,int(q['past'][0]),int(q['days'][0])) for a,b,c in P])
        if 'daily' in q: return route.fulfill(json=daily(float(q['latitude'][0]),float(q['longitude'][0]),int(q['past_days'][0])))
        la=q['latitude'][0].split(',');lo=q['longitude'][0].split(',');el=q.get('elevation',[','.join(['']*len(la))])[0].split(',')
        route.fulfill(json=[series(float(a),float(b),float(c) if c else None,int(q['past_days'][0]),int(q['forecast_days'][0])) for a,b,c in zip(la,lo,el)])
    ctx.route(re.compile(r'supabase\.co|open-meteo\.com'),wx)
    ctx.route('**/terrarium/**',lambda r:(r.abort() if MODE['net']=='down' else r.fulfill(body=tile(*map(int,re.search(r'terrarium/(\d+)/(\d+)/(\d+)',r.request.url).groups())),content_type='image/png',headers={'access-control-allow-origin':'*'})))
    css=''.join("@font-face{font-family:'%s';font-weight:%d;src:url(https://fonts.gstatic.com/%s/%s-latin-%d-normal.woff2)}"%(F,w,f,f,w) for F,f,ws in (('Fredoka','fredoka',(500,600,700)),('Nunito Sans','nunito-sans',(500,700,800))) for w in ws)
    ctx.route('**/fonts.googleapis.com/**',lambda r:r.fulfill(body=css,content_type='text/css'))
    ctx.route('**/fonts.gstatic.com/**',lambda r:r.fulfill(path=LAB+'/node_modules/@fontsource/'+r.request.url.split('gstatic.com/')[1].replace('/','/files/',1),headers={'access-control-allow-origin':'*'}))
    ctx.route(re.compile(r'api\.weather\.gov|caltrans|avalanche\.org|dot\.ca\.gov'),lambda r:r.fulfill(json={'features':[],'data':[]}))
