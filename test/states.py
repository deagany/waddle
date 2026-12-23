from shot import *; import a2,time
R=[]
def ok(n,c,x=''): R.append((n,bool(c),x)); print(('ok   ' if c else 'FAIL ')+n,x)
U='http://localhost:8130/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(); E=[]
    def go(seed,wait=3500,url=U,**k): c=ctx(b,seed=seed,dpr=1,**k); pg=page(c,E,url); pg.wait_for_timeout(wait); return c,pg
    base={'units':'imperial'}
    # first visit, by time zone
    for tz,near in(('America/Los_Angeles',(-120,39)),('Europe/Paris',(6.4,45.4)),('Asia/Tokyo',(141.7,43.3)),('Pacific/Auckland',(170.3,-44.1))):
        c,pg=go(None,2500,tz=tz); v=pg.evaluate("SA.Map.view()"); ok('first visit '+tz,abs(v['lon']-near[0])<2 and abs(v['lat']-near[1])<2,f"{v} requests={pg.evaluate('SA.Net.requests')}"); 
        if 'Los' in tz: pg.screenshot(path=OUT+'st-first.png'); pg.evaluate("location.hash='favorites'"); pg.wait_for_timeout(1500); pg.screenshot(path=OUT+'st-nofav.png'); pg.evaluate("location.hash='compare'"); pg.wait_for_timeout(600); pg.screenshot(path=OUT+'st-nocmp.png')
        c.close()
    c,pg=go({**base,'favorites':['heavenly','palisades','niseko','rusutsu','chamonix'],'recent':['niseko']}); v=pg.evaluate("SA.Map.view()"); ok('favorites on 3 continents open on the most recent group',v['lon']>135,str(v)+str(pg.evaluate("SA.App.favGroups().map(g=>g.name+':'+g.list.length)")))
    pg.evaluate("SA.Map.jump(-105,39.5,40)"); pg.wait_for_timeout(500); 
    for v in('forecast','explore'): pg.evaluate(f"location.hash='{v}'"); pg.wait_for_timeout(500)
    ok('tab switch keeps the map',abs(pg.evaluate("SA.Map.view().lon")+105)<.05); pg.reload(); pg.wait_for_timeout(2500); ok('reload restores the map',abs(pg.evaluate("SA.Map.view().lon")+105)<.05); c.close()
    # data loading must not move a map the user moved
    H.MODE['delay']=1.5; c=ctx(b,dpr=1); pg=page(c,E); pg.wait_for_timeout(1200); pg.mouse.move(200,400); pg.mouse.down(); pg.mouse.move(120,300,steps=4); pg.mouse.up(); pg.wait_for_timeout(300); v1=pg.evaluate("SA.Map.view()"); pg.evaluate("location.hash='discover'"); pg.wait_for_timeout(400); pg.screenshot(path=OUT+'st-slow.png'); pg.evaluate("location.hash='explore'"); pg.wait_for_timeout(5000); v2=pg.evaluate("SA.Map.view()"); ok('late data never moves the map',v1==v2); c.close(); H.MODE['delay']=0
    # failure, then stale copy
    for m in('down','500'):
        H.MODE['net']=m; c,pg=go(SEED); t=pg.evaluate("document.getElementById('status').innerText"); z=pg.evaluate("SA.Map.lay.nodes.filter(n=>n.kind==='pill').length"); ok('service '+m+': message, no numbers',len(t)>20 and z==0,t.replace('\n',' ')); pg.screenshot(path=OUT+f'st-{m}.png'); pg.evaluate("location.hash='discover'"); pg.wait_for_timeout(2500); print('   ',pg.evaluate("document.getElementById('disc-body').innerText").replace('\n',' ')[-260:]); H.MODE['net']='ok'
        pg.evaluate("location.hash='explore'"); pg.click('#retry'); pg.wait_for_timeout(2500); ok('  retry recovers',pg.evaluate("Object.keys(SA.Data.mid).length")>4 and pg.evaluate("document.getElementById('status').hidden")); c.close()
    c,pg=go(SEED); pg.evaluate("""()=>new Promise(res=>{const t=SA.Cache.db.transaction('kv','readwrite').objectStore('kv');t.openCursor().onsuccess=e=>{const c=e.target.result;if(!c)return res();const v=c.value;v.t-=5*3600e3;if(v.v&&v.v.fetchedAt)v.v.fetchedAt-=5*3600e3;c.update(v);c.continue()}})"""); H.MODE['net']='down'; pg.reload(); pg.wait_for_timeout(3500); t=pg.evaluate("document.getElementById('status').innerText+' | '+document.getElementById('updated').innerText"); ok('expired cache is shown and labelled','saved forecast' in t and '5h' in t,t.replace('\n',' ')); H.MODE['net']='ok'; c.close()
    # location denied
    c,pg=go(base,url=U+'#discover'); pg.click('[data-scope=near]'); pg.wait_for_timeout(300); pg.click('[data-locate]'); pg.wait_for_timeout(800); ok('location denied',"blocked" in pg.evaluate("document.getElementById('disc-note').textContent")); pg.screenshot(path=OUT+'st-denied.png'); c.close()
    c,pg=go(base,url=U+'#discover',permissions=['geolocation'],geolocation={'latitude':38.64,'longitude':-121.27}); pg.click('[data-scope=near]'); pg.wait_for_timeout(300); pg.click('[data-locate]'); pg.wait_for_timeout(7000); r=pg.evaluate("[...document.querySelectorAll('.rank .nm')].map(e=>e.textContent)"); ok('near me ranks nearby resorts',len(r)>=3,str(r[:5]))
    for k in('past','storm','weekend','near','gems'): pg.click(f'[data-cat={k}]'); pg.wait_for_timeout(300); print('   ',k,pg.evaluate("[...document.querySelectorAll('.rank li')].slice(0,3).map(e=>e.innerText.replace(/\\n/g,' '))"))
    pg.click('[data-scope=world]'); pg.select_option('#disc-area','c:Switzerland'); pg.click('[data-cat=storm]'); pg.wait_for_timeout(7000); ok('country filter',all('Switzerland' in x for x in pg.evaluate("[...document.querySelectorAll('.rank .pl')].map(e=>e.textContent)")),pg.evaluate("document.querySelector('.cover').textContent").strip()[:170]); c.close()
    # search
    c,pg=go(base); 
    for q in('Tahoe','Hokkaido','Niseko','Colorado','French Alps','Whistler','squaw valley','Innsbruck','zermat','qqqqzz'):
        pg.evaluate("SA.App.openSearch()"); pg.fill('#q',q); pg.wait_for_timeout(200); print('   ',q,'->',pg.evaluate("[...document.querySelectorAll('#results b')].slice(0,4).map(e=>e.textContent)") or pg.evaluate("document.getElementById('results').innerText")); pg.evaluate("document.getElementById('dlg-search').close()")
    pg.evaluate("SA.App.openSearch()"); pg.fill('#q','French Alps'); pg.wait_for_timeout(200); pg.click('[data-place]'); pg.wait_for_timeout(1200); v=pg.evaluate("SA.Map.view()"); ok('region search opens the map there',5<v['lon']<8,str(v)); c.close()
    # old links and shared comparison
    for h,v in(('#forecast','forecast'),('#compare?ids=vail,heavenly&mode=local&win=7d','compare'),('#favorites','favorites'),('#explore','explore'),('#nothing','explore')):
        c,pg=go(SEED,2500,U+h); pg.evaluate("location.hash='explore'"); pg.wait_for_timeout(1200); m=pg.evaluate('SA.Map.view()'); h!='#explore' and pg.go_back(); pg.wait_for_timeout(400); ok('link '+h,abs(m['lon']+120)<1 and pg.evaluate("document.body.dataset.view")==v,str(pg.evaluate('SA.Compare.ids()')) if 'ids' in h else ''); c.close()
    # keyboard: marker list, sheet, escape
    c,pg=go(SEED); pg.evaluate("document.querySelector('#markerlist button').focus()"); t=pg.evaluate("[...document.querySelectorAll('#markerlist button')].map(e=>e.textContent)"); print('   ',t[:3]); i=[j for j,x in enumerate(t) if x.startswith('Heavenly')][0]; pg.evaluate(f"document.querySelectorAll('#markerlist button')[{i}].focus()"); pg.keyboard.press('Enter'); pg.wait_for_timeout(600); ok('keyboard opens a resort',pg.evaluate("document.activeElement.textContent")=='Heavenly'); pg.keyboard.press('Escape'); ok('escape closes it',pg.evaluate("SA.S.sel")is None); 
    c.close()
    H.CALLS.clear(); c,pg=go(SEED); pg.evaluate("location.hash='discover'"); pg.wait_for_timeout(2500); pg.evaluate("location.hash='explore'"); pg.wait_for_timeout(800); ids=[]
    from urllib.parse import urlparse,parse_qs
    for u in H.CALLS:
        q=parse_qs(urlparse(u).query)
        if q.get('days')==['8']: ids+=q['points'][0].split(';')
    ok('each resort asked for once per visit',len(ids)==len(set(ids)),f'{len(ids)} lookups, {len(H.CALLS)} requests'); c.close()
    # reduced motion: nothing keeps drawing; idle map draws nothing
    for rm in('reduce','no-preference'):
        c=ctx(b,dpr=1,reduced_motion=rm); pg=page(c,E); pg.wait_for_timeout(4500); n=pg.evaluate("async()=>{let n=0;const f=SA.App.frame;SA.App.frame=function(t){n++;return f.call(this,t)};await new Promise(r=>setTimeout(r,1500));return n}"); ok(f'idle map frames in 1.5s ({rm})',n<=1,str(n)); 
        pg.evaluate("location.hash='forecast'"); pg.wait_for_timeout(1000); pg.evaluate("document.querySelector('#v-forecast').scrollTop=900"); pg.wait_for_timeout(400); n=pg.evaluate("async()=>{let n=0;const f=SA.App.frame;SA.App.frame=function(t){n++;return f.call(this,t)};await new Promise(r=>setTimeout(r,1000));return n}"); ok(f'scene stops off screen ({rm})',n<=1,str(n)); c.close()
    # units, windows, layers
    c,pg=go(SEED)
    for l in('snow','depth','temp','wind','quality','score'):
        for w in(0,24,72,168): pg.evaluate("([l,w])=>{SA.Store.set('overlay',l);SA.Store.set('mapWin',w);SA.App.layerLabels();SA.Map.invalidate();SA.App.render()}",[l,w]); pg.wait_for_timeout(250); 
        o=pg.evaluate(a2.OV); print('   ',l,o[1],pg.evaluate("[document.getElementById('layerbtn').innerText,SA.App.nodes&&'',SA.Map.lay.nodes.filter(n=>n.text).slice(0,3).map(n=>n.text)]")); pg.screenshot(path=OUT+f'ly-{l}.png')
        if o[1]: ok('layer '+l,False)
    c.close(); json.dump(R,open('states.json','w')); print('ERRORS',set(E)); print(sum(1 for r in R if r[1]),'/',len(R)); b.close()
