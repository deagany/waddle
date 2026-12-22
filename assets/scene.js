const Waddle=(()=>{
const sky={Dawn:['695599','ffb6af'],Morning:['42afff','ffffdd'],Day:['008fea','a9eeff'],Sunset:['9253be','ffac73'],Dusk:['373486','fc89a3'],Night:['080f45','556de1']};
const types=['Clear','Partly cloudy','Light snow','Snow','Wind + snow','Blizzard','Rain','Wintry mix','Freezing rain','Fog','Thunderstorm','Wind'];
const path=(d,c,more='')=>'<path d="'+d+'" fill="'+c+'" '+more+'/>', dot=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>',g=(t,a)=>'<g transform="'+t+'">'+a+'</g>',at=(x,y,s,a)=>g('translate('+x+' '+y+') scale('+s+')',a),many=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join(''), grad=(id,a,b)=>'<linearGradient id="'+id+'" x2="0" y2="1"><stop stop-color="#'+a+'"/><stop offset="1" stop-color="#'+b+'"/></linearGradient>', ink='#101e47',red='#ff5546',white='#fff',gold='#ffac33',ice='url(#ice)',coat='url(#coat)',navy='url(#navy)';
const defs=grad('ice','ffffff','a4bcff')+grad('navy','283c77','091632')+grad('coat','ff7955','ef3044')+grad('leaf','08746d','082643')+grad('glasses','50eaff','4934c9')+grad('slope','e8fcff','7895ef');
const penguin=(wind=false,step=0)=>many(2,i=>at(28+44*i,94+(i?step:-step),1,path('M-16 0Q-7-15 10-6Q22 5 6 5H-10Q-18 5-16 0',gold)))+path('M14 60Q16 3 50 3T86 60Q90 95 50 95T14 60',navy)+path('M22 61Q17 8 50 23Q83 8 78 61Q77 90 50 90T22 61',ice)+dot(38,32,4,ink)+dot(62,32,4,ink)+dot(39,31,1,white)+dot(63,31,1,white)+path('M42 39Q50 31 58 39L50 44Z',gold)+path('M19 49Q-5 72 7 78Q21 75 25 52M81 49Q105 72 93 78Q79 75 75 52',navy)+path(wind?'M26 46Q4 42-12 27T-54 29L-50 45Q-27 35-9 48T31 56':'M22 45L-1 69L13 76L34 51',coat)+path('M16 42Q50 52 84 42Q94 48 84 57Q50 66 16 57Q6 48 16 42',coat);
const board=path('M0 13Q0 0 14 0H146Q160 0 160 13Q160 24 146 24H14Q0 24 0 13',navy)+path('M46 0H66L79 12L90 4L115 24H95L89 18L77 24Z','#518ffc');
const rider=(ride=false,step=0)=> (ride?'':g('translate(90 194) rotate(-82)',board))+many(2,i=>g('translate('+(i?71:41)+' 120) rotate('+(i?step:-step)+')',path('M-14-13H13L15 62H-16Z',navy)+path('M-16 58H14L20 69Q21 75 16 75H-16Z',ink)+path('M-16 71H20V75H-16Z','#5874aa')))+many(2,i=>g('translate('+(i?84:28)+' 64) rotate('+(i?-1:1)*(ride?75:14)+')',dot(0,48,11,ink)+path('M-12 42V5Q0-26 12 5V42Z',coat)))+path('M21 119L26 67Q56 35 86 67L91 119Q55 127 21 119',coat)+path('M55 64H57V122H55Z M32 90L35 92L30 106H27Z M80 90L77 92L82 106H85Z','#a52b4b')+dot(56,36,24,ink)+dot(56,41,19,'#ffc096')+dot(56,8,8,'#639cff')+path('M30 33Q33 5 56 6Q80 6 82 33Z','#2463c4')+path('M29 29Q56 23 83 29Q84 53 65 46L56 42L47 46Q28 53 29 29','url(#glasses)','stroke="white" stroke-width="3"')+path('M49 50Q56 54 63 50Q56 60 49 50',ink)+path('M26 53Q56 68 86 53L82 69Q56 79 30 69',coat)+(ride?at(-16,192,.91,board):'');
function tree(load){
return path('M-15-180H15L24 3H-24Z','#503753')+many(10,i=>{
let s=1.05-i*.092,y=-56-i*40;
return g('translate(0 '+y+') scale('+s+' '+(1-i*.041)+')',path('M0-158Q-68-61-155-16Q-177 2-133 0Q-94-2-64-18Q0 22 64-18Q103 6 150 0Q173-4 154-16Q68-61 0-158','url(#leaf)')+(load?g('translate(0 -14) scale(1 '+load+')',path('M0-100Q-72-61-155-16Q-177 3-133 0Q-94-2-64-18Q0 22 64-18Q103 6 150 0Q173-4 154-16Q70-60 0-100',ice)):'')+(i===9&&load>0?path('M0-158Q-34-112-96-64Q-53-53 0-79Q53-53 96-64Q34-112 0-158',ice):''))
})}
const peaks=path('M0 301L73 222L131 246L234 138L308 203L331 187L420 264V520H0Z','url(#slope)')+path('M130 247L234 138L203 213L202 191L174 231L184 205Z M234 138L308 203L259 180L270 198Z M302 211L331 187L366 217L330 201L316 220Z',white)+path('M0 320L124 212L216 288L365 217L420 229V520H0Z','#445acf')+path('M0 346L124 212L91 281L98 249Z M124 212L168 249L137 233Z M310 244L365 217L420 229L368 228L354 245L354 233Z','#97ccff');
const hill=path('M0 275Q147 319 239 250Q320 211 420 241V520H0Z','url(#slope)')+many(37,i=>at(i*12,340+18*Math.sin(i/6),.35+.25*Math.sin(i*7),path('M0-64L-12-28H-6L-22 0H22L6-28H12Z','#3852ac')))+path('M0 301Q217 377 420 310V520H0Z','#3955ad');
const cloud=path('M0 40Q2 18 34 24C45-8 95-8 101 24Q131 12 143 40Z',ice);
const sun=dot(0,0,49,'#ffeb9540')+dot(0,0,33,'#ffdf87'),moon=path('M-12-31A33 33 0 1 1-31 11A28 28 0 0 0-12-31','#fff5cb');
const frac=i=>Math.abs(Math.sin(i*412.12)*4387)%1;
const fog=many(5,i=>at((i%2)*-120,122+i*50,1,path('M0 0Q220-31 570 9Q420 63 0 38Z','#e4f0ff80')));
const gust=path('M0 13Q72 21 125 8Q171-6 152 14Q161 0 124 12Q66 28 0 13M28 26Q119 18 132 32Q121 25 28 26','#ffffffaa');
const flake=path('M0-5V5M-4-2.5L4 2.5M-4 2.5L4-2.5','none','stroke="white" stroke-width="1.5" stroke-linecap="round"');
const drop=path('M0 0L2 19Q0 25-1 20Z','#bcf5ff');
function weather(w,t){
let n=types.indexOf(w),wind=[4,5,11].includes(n),rain=[6,7,8,10].includes(n);
return (n===1?at(10,75,1,cloud)+at(226,40,1,cloud):'')+(n===9||n===5?fog:'')+(wind?many(4,i=>at(430-(t*145+i*211)%640,106+i*91,1,gust)):'')+(n===10?path('M325 46L281 139H308L273 206L347 112H318L369 46','#fff7bd'):'')+many([0,0,48,142,126,310,140,128,95,0,128,0][n]||0,i=>{
let x=(frac(i)*420+8400-(wind?202:rain?85:9)*t%8400)%420,y=(frac(i+941)*550+t*(rain?270:62)*(1+frac(i+89)))%550-24;
return g('translate('+x+' '+y+') rotate('+(wind?66:rain?18:0)+') scale('+(frac(i+7)*.72+.3)+')',rain&&(n!==7||i%2)?drop:wind?path('M0 0L1 13H-1Z',white):i%4?dot(0,0,2,white):flake)})
}
function actors(y,t,wind){
if(t>=3&&t<=9){
let u=(t-3)/6;
return many(2,i=>{
let a=u-i*.085,x=a*500-42,k=Math.max(0,Math.min(1,(a-.27)/.45)),h=4*k*(1-k)*96,b=276+.13*x-.00031*x*x-40*Math.exp(-((x-310)**2)/10500);
return at(x,b-h,1,g('rotate('+360*k+' 0 -17)',i?at(-11,-22,.22,penguin(true))+at(-16,-2,.2,board):at(-11,-41,.19,rider(true))))
})}
let a=t<0?0:Math.min(1,t/2.8),off=t<0?0:Math.sin(t*14),x=239+300*a;
return at(x,y-152,.78,rider(false,off*18))+at(367+300*Math.min(1,a*1.5),y,1,g('rotate('+off*9+')',at(-32,-65,.65,penguin(wind,off*5))))
}
function svg(body,box='0 0 420 520',id='wd'){
return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+box+'">'+('<defs>'+defs+'</defs>'+body).replaceAll('id="','id="'+id+'-').replaceAll('url(#','url(#'+id+'-')+'</svg>'}
function scene({time='Day',type='Clear',depth=24,load=.58,t=0,trick=-1,id='wd'}={}){
let n=types.indexOf(type),night=time==='Night',wet=n>=6&&n<=10,d=Math.max(0,Math.min(120,depth)),cam=Math.max(0,(d-24)*2.23),y=467-d*2.25+cam;
let atmosphere='<defs>'+grad('sky',...sky[time])+'</defs>'+path('M0 0H420V520H0Z','url(#sky)')+(night?many(55,i=>dot(frac(i)*420,frac(i+14)*209,frac(i+83)*1.7,white)):'')+at(316,['Dawn','Sunset'].includes(time)?162:85,1,night?moon:sun)+peaks+hill+(n>1&&n<11?many(n===1?2:6,i=>at(i*96-115,n===1?30:-14+28*Math.sin(i),1.45,cloud)):'')+(wet||n===5?path('M0 0H420V520H0Z','#19285666'):'');
let ground=path('M0 '+y+'q108-15 215 0H420V530H0Z',d?'url(#ice)':'#56bf85')+path('M0 '+(y+28)+'Q175 '+(y+65)+' 420 '+(y+18)+'V530H0Z',d?'#96a9fa55':'#22796f55');
let pair=actors(y,trick,[4,5,11].includes(n));
return svg(atmosphere+(trick>=3?pair:'')+at(48,467+cam,'1 1.2',tree(Math.max(0,Math.min(1,load))))+ground+(trick<3?pair:'')+(night?path('M0 0H420V520H0Z','#1a197942'):'')+weather(type,t),undefined,id)
}
let parts={penguin:[penguin(),'-4 0 104 102'],'penguin-wind':[penguin(true),'-55 0 155 103'],rider:[rider(),'0 -2 145 200'],'rider-jump':[rider(true),'-22 0 156 220'],board:[board,'0 0 160 24'],peaks:[peaks],ridge:[hill],cloud:[cloud,'0 0 145 42'],moon:[moon,'-36 -36 72 72'],sun:[sun,'-50 -50 100 100'],wind:[gust,'0 0 160 36'],drop:[drop,'-3 0 6 25'],snowflake:[flake,'-6 -6 12 12'],fog:[fog]};
[0,.25,.6,1].forEach((v,i)=>parts['pine-'+i]=[tree(v),'-180 -520 360 526']);
types.forEach(type=>parts['weather-'+type.toLowerCase().replaceAll(' ','-').replace('+','and')]=[weather(type,0)]);
return {scene,types,times:Object.keys(sky),assets:Object.fromEntries(Object.entries(parts).map(([k,a])=>[k,svg(...a)]))}
})();
if(typeof module!=='undefined')module.exports=Waddle;
