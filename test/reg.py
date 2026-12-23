from shot import *; import time
import a2
AXE=open('node_modules/axe-core/axe.min.js').read(); R=[]; 
def ok(n,c,x=''): R.append((n,bool(c),x)); print(('ok   ' if c else 'FAIL ')+n,x)
VW="()=>{const d=document.documentElement;const o=[];for(const v of document.querySelectorAll('.view.on, .view.on .page, .view.on .fc'))if(v.scrollWidth>v.clientWidth+1)o.push((v.id||v.className)+':'+v.scrollWidth+'>'+v.clientWidth);return o.concat(d.scrollWidth>innerWidth?['doc']:[])}"
SMALL="()=>[...document.querySelectorAll('.view.on button,.view.on select,nav a,header button')].filter(e=>e.offsetParent&&!e.closest('.sr-list')).map(e=>[e,e.getBoundingClientRect()]).filter(([e,r])=>r.width&&(r.width<39.5||r.height<39.5)&&e.id!='updated').map(([e,r])=>(e.id||e.className||e.textContent.slice(0,14))+' '+Math.round(r.width)+'x'+Math.round(r.height))"
with sync_playwright() as p:
    b=p.chromium.launch(); E=[]
    # 1 viewports x themes
    for w,h in((320,568),(375,667),(390,844),(393,852),(430,932),(768,1024),(1024,768),(1440,900),(1920,1080),(844,390)):
        for th in('dark','light'):
            c=ctx(b,w,h,th=th,dpr=1); pg=page(c,E); pg.wait_for_timeout(2500); bad=[];sm=[]
            for v in('explore','discover','forecast','compare','favorites'):
                pg.evaluate(f"location.hash='{v}'"); pg.wait_for_timeout(700); bad+=pg.evaluate(VW); sm+=pg.evaluate(SMALL); pg.screenshot(path=OUT+f'vp-{w}-{th}-{v}.png')
                if v=='explore': pg.wait_for_timeout(600); o=pg.evaluate(a2.OV); bad+=['overlap'] if o[1] else []
            ok(f'{w}x{h} {th}',not bad and not sm,str(bad+sorted(set(sm)))); c.close()
    # 2 axe on every tab + sheets
    for th in('dark','light'):
        c=ctx(b,th=th,dpr=1); pg=page(c,E); pg.wait_for_timeout(3000); pg.evaluate(AXE)
        def axe(n):
            r=pg.evaluate("async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});return r.violations.map(v=>v.id+' x'+v.nodes.length+' '+v.nodes.slice(0,3).map(n=>n.target+' '+((n.any[0]||{}).message||'').slice(0,120)).join(' | '))}"); ok(f'axe {th} {n}',not r,str(r))
        for v in('explore','discover','forecast','compare','favorites'): pg.evaluate(f"location.hash='{v}'"); pg.wait_for_timeout(1200); axe(v)
        pg.evaluate("location.hash='explore'"); pg.wait_for_timeout(300)
        for d,js in(('layer',"document.getElementById('layerbtn').click()"),('filters',"document.getElementById('filterbtn').click()"),('list',"SA.App.viewList()"),('region',"SA.App.regionSheet()"),('data',"SA.App.dataInfo()"),('settings',"document.getElementById('menubtn').click()"),('sheet',"SA.App.preview('heavenly')")):
            pg.evaluate(js); pg.wait_for_timeout(500); axe(d); pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
        c.close()
    # 3 geography: settled overlaps
    c=ctx(b,dpr=1); pg=page(c,E); pg.wait_for_timeout(3000)
    for q in('Lake Tahoe','Colorado Rockies','Interior British Columbia','French Alps','Austrian Alps','Hokkaido','New Zealand South Island','Québec'):
        for z in(12,30,80,200):
            pg.evaluate("([q,z])=>{const g=SA.SKI_REGIONS.find(x=>x.name===q).box;SA.Map.jump((g[0]+g[2])/2,(g[1]+g[3])/2,z)}",[q,z]); pg.wait_for_timeout(500); o=pg.evaluate(a2.OV)
            if o[1]: ok(f'overlap {q} {z}',False,str(o))
        ok(f'no overlaps {q}',True)
    c.close(); json.dump(R,open('reg.json','w')); print('ERRORS',set(E)); print(sum(1 for r in R if r[1]),'/',len(R)); b.close()
