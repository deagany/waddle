const w=require('./scene.js'),fs=require('fs');
for(let [k,v] of Object.entries(w.assets)) if(!v.includes('</defs></svg>'))fs.writeFileSync('svg/'+k+'.svg',v)
w.types.forEach((type,i)=>fs.writeFileSync('svg/scene-'+i+'.svg',w.scene({type,time:w.times[i%6]})))
