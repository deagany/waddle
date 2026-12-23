from shot import *
V={'world':'SA.Map.world0()','na':'SA.Map.flyTo(-108,42,SA.Map.kOf(4))','alps':'SA.Map.flyTo(9,46.3,SA.Map.kOf(13))','alps3':'SA.Map.flyTo(11,47.1,SA.Map.kOf(45))','tahoe':'SA.App.fitGroup(SA.App.favGroups()[0])','sel':"SA.App.preview('palisades')",'colorado':"SA.App.showPlace(SA.World.places('colorado')[0])",'hokkaido':"SA.App.showPlace(SA.World.places('hokkaido')[0])"}
OV="""()=>{const M=SA.Map,h=M.hits;let n=0;for(let i=0;i<h.length;i++)for(let j=i+1;j<h.length;j++){const a=h[i],b=h[j];if(Math.abs(a.x-b.x)<(a.w+b.w)/2&&Math.abs(a.y-b.y)<(a.h+b.h)/2)n++}return [h.length,n,M.lay.level,+M.zu().toFixed(1),+M.lay.ms.toFixed(1)]}"""
if __name__=='__main__':
  with sync_playwright() as p:
    b=p.chromium.launch(); E=[]
    for th in ('dark','light'):
        c=ctx(b,th=th); pg=page(c,E); pg.wait_for_timeout(3500); f=[]
        for n,js in V.items():
            if n!='sel': pg.evaluate("SA.App.preview(null)")
            pg.evaluate(js); pg.wait_for_timeout(3500); f.append(OUT+f'{th}-m-{n}.png'); pg.screenshot(path=f[-1]); print(th,n,pg.evaluate(OV))
        sheet(f[:4],f'{th}m1.png'); sheet(f[4:],f'{th}m2.png'); c.close()
    print(set(E)); b.close()
