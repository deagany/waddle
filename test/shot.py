import harness as H,json,sys,os
from playwright.sync_api import sync_playwright
from PIL import Image
OUT='/home/claude/lab/after/'; os.makedirs(OUT,exist_ok=True)
SEED={'units':'imperial','favorites':['heavenly','northstar','palisades','kirkwood','sierraattahoe'],'compare':['heavenly','palisades','kirkwood'],'last':'palisades','recent':['palisades'],'home':{'lat':38.64,'lon':-121.27,'label':'your location'}}
def ctx(b,w=390,h=844,th='dark',seed=SEED,dpr=2,**k):
    c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=dpr,color_scheme=th,timezone_id=k.pop('tz','America/Los_Angeles'),locale='en-US',**k); H.install(c)
    if seed is not None: c.add_init_script("if(!localStorage.getItem('driftline.v1'))localStorage.setItem('driftline.v1',JSON.stringify(%s))"%json.dumps(seed))
    return c
def page(c,errs,url='http://localhost:8130/index.html'):
    pg=c.new_page(); pg.on('pageerror',lambda e:errs.append((e.stack or str(e))[:420])); pg.on('console',lambda m:errs.append('console '+m.text[:200]) if m.type=='error' and 'Failed to load' not in m.text and 'ERR_' not in m.text else None); pg.goto(url); return pg
def sheet(files,out,h=844,cols=None):
    ims=[Image.open(f).convert('RGB') for f in files]; ims=[i.resize((round(i.width*h/i.height),h)) for i in ims]; w=Image.new('RGB',(sum(i.width for i in ims)+12*(len(ims)-1),h),'#888'); x=0
    for i in ims: w.paste(i,(x,0)); x+=i.width+12
    w.save(out)
