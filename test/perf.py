import harness as H,json
from playwright.sync_api import sync_playwright
OBS="""window.__l=0;window.__c=0;window.__i=0;const O=(t,f,x)=>new PerformanceObserver(l=>l.getEntries().forEach(f)).observe(Object.assign({type:t,buffered:true},x));
O('largest-contentful-paint',e=>__l=e.startTime);O('layout-shift',e=>{if(!e.hadRecentInput)__c+=e.value});O('event',e=>{if(e.interactionId)__i=Math.max(__i,e.duration)},{durationThreshold:16})"""
JS="""async()=>{const o={lcp:Math.round(__l),cls:+__c.toFixed(3)};const R=performance.getEntriesByType('resource');o.html_kb=Math.round(performance.getEntriesByType('navigation')[0].encodedBodySize/1024);
o.data_kb=Math.round(R.filter(r=>r.name.includes('/data/')).reduce((a,r)=>a+r.encodedBodySize,0)/1024);o.lookups=SA.Net.locations;
const m=[];SA.Map.flyTo(9,46.3,45000/SA.Map.W);await new Promise(r=>setTimeout(r,6000));for(let i=0;i<60;i++){const t=performance.now();SA.Map.tf=SA.Map.tf.translate(-2/SA.Map.tf.k,0);SA.Map.draw(t);m.push(performance.now()-t)}m.sort((a,b)=>a-b);o.draw_p50=+m[30].toFixed(1);o.draw_p95=+m[57].toFixed(1);return o}"""
with sync_playwright() as p:
    b=p.chromium.launch()
    for n,port in(('before',8131),('after',8132)):
        c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,timezone_id='America/Los_Angeles'); H.install(c); pg=c.new_page(); s=c.new_cdp_session(pg)
        s.send('Emulation.setCPUThrottlingRate',{'rate':4}); s.send('Network.enable'); s.send('Network.emulateNetworkConditions',{'offline':False,'latency':150,'downloadThroughput':1.6e6/8,'uploadThroughput':750e3/8})
        pg.add_init_script(OBS); pg.goto(f'http://localhost:{port}/index.html'); pg.wait_for_timeout(16000); r=pg.evaluate(JS)
        for v in('forecast','favorites','explore'): pg.click(f'nav a[data-v={v}]'); pg.wait_for_timeout(1500)
        r['inp']=pg.evaluate('__i'); print(n,json.dumps(r),flush=True); c.close()
    b.close()
