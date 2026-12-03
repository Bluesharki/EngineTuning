// Tanfolyam: navigáció, kvízek, fejezetek 1–10 / course: navigation, quizzes, chapters 1–10
const $=id=>document.getElementById(id);
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
function thrA(p){return 0.0045+(1-Math.cos(p*Math.PI/2));}
function mapFor(N,p){let M=60;for(let k=0;k<12;k++){const m=M/100,egr=egrOf(N,m,0,0),vf=veFresh(N,m,0,0,egr);
  const r=44*thrA(p)/(N/1000*vf),g=r/Math.sqrt(1+r*r);M=0.5*M+0.5*clamp(100*g,20,100);}return M;}
function opFix(N,MAP,afr){afr=afr||idealAfr(MAP);return evalPt(N,MAP,idealAdv(N,MAP,afr,0,0),afr,0,0);}
const fmt=(v,d=0)=>v==null||!isFinite(v)?'–':v.toFixed(d).replace('.',DEC);
const tile=(lab,v,unit,sub)=>`<div class="tile"><div class="lab">${lab}</div><div class="v">${v}${unit?` <small>${unit}</small>`:''}</div>${sub?`<div class="s">${sub}</div>`:''}</div>`;

// ---- tokens & canvas helpers
let C={};function readTokens(){const cs=getComputedStyle(document.documentElement);
  for(const k of['bg','panel','panel-2','ink','muted','line','ign','cam','afr','exh','bad','warn','good','grid','metal','metal-2','metal-3'])C[k]=cs.getPropertyValue('--'+k).trim();}
function rgba(hex,a){const h=hex.replace('#','');const n=parseInt(h.length===3?h.split('').map(c=>c+c).join(''):h,16);return`rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;}
function prep(cv){if(!cv.dataset.h)cv.dataset.h=cv.getAttribute('height');const dpr=window.devicePixelRatio||1,w=Math.max(200,cv.clientWidth),h=+cv.dataset.h;
  cv.style.height=h+'px';if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);}
  const ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);return{ctx,w,h};}
function niceTicks(a,b,n){const span=b-a;if(!(span>0))return[a];const step0=span/n,mag=Math.pow(10,Math.floor(Math.log10(step0)));const s=[1,2,2.5,5,10].map(x=>x*mag).find(x=>span/x<=n)||mag*10;
  const o=[];for(let v=Math.ceil(a/s)*s;v<=b+1e-9;v+=s)o.push(+v.toFixed(6));return o;}
function axes(ctx,w,h,pad,x0,x1,y0,y1,xt,yt,xl,yl,y2,xf){
  const X=v=>pad.l+(v-x0)/(x1-x0)*(w-pad.l-pad.r),Y=v=>h-pad.b-(v-y0)/(y1-y0)*(h-pad.t-pad.b);
  ctx.font='11px "IBM Plex Mono",monospace';ctx.lineWidth=1;ctx.strokeStyle=C.grid;ctx.fillStyle=C.muted;ctx.textAlign='right';ctx.textBaseline='middle';
  for(const v of yt){ctx.beginPath();ctx.moveTo(pad.l,Y(v));ctx.lineTo(w-pad.r,Y(v));ctx.stroke();ctx.fillText(String(v).replace('.',DEC),pad.l-6,Y(v));}
  ctx.textAlign='center';ctx.textBaseline='top';
  for(const v of xt){ctx.beginPath();ctx.moveTo(X(v),pad.t);ctx.lineTo(X(v),h-pad.b);ctx.stroke();ctx.fillText(xf?xf(v):String(v).replace('.',DEC),X(v),h-pad.b+5);}
  ctx.strokeStyle=C.line;ctx.beginPath();ctx.moveTo(pad.l,pad.t);ctx.lineTo(pad.l,h-pad.b);ctx.lineTo(w-pad.r,h-pad.b);ctx.stroke();
  ctx.fillStyle=C.muted;ctx.font='600 11px "Barlow Condensed",sans-serif';ctx.textAlign='right';ctx.textBaseline='bottom';
  ctx.fillText(xl.toUpperCase(),w-pad.r-2,h-pad.b-4);ctx.textAlign='left';ctx.textBaseline='top';ctx.fillText(yl.toUpperCase(),pad.l+4,2);
  if(y2){ctx.textAlign='right';ctx.fillText(y2.toUpperCase(),w-pad.r-2,2);}
  return{X,Y};}
function line(ctx,pts,color,wid,dash){ctx.strokeStyle=color;ctx.lineWidth=wid||2;ctx.setLineDash(dash||[]);ctx.beginPath();
  pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();ctx.setLineDash([]);}
function label(ctx,t,x,y,color,align,base,size){ctx.font=`600 ${size||12}px "Barlow Condensed",sans-serif`;ctx.fillStyle=color;ctx.textAlign=align||'left';ctx.textBaseline=base||'bottom';ctx.fillText(t,x,y);}
function dot(ctx,x,y,r,fill){ctx.fillStyle=fill;ctx.strokeStyle=C.panel;ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();ctx.stroke();}
function rightTicks(ctx,w,pad,ticks,Yf){ctx.fillStyle=C.muted;ctx.font='11px "IBM Plex Mono",monospace';ctx.textAlign='left';ctx.textBaseline='middle';for(const v of ticks)ctx.fillText(v,w-pad.r+5,Yf(v));}

// ---- chapters, progress
const HANGOLOPAD='https://claude.ai/artifact/BsprFg1UsvGiSVdnxtY1Do';
const CH=[
  {n:1,t:T("A négyütemű motor"),d:T("Mi történik egy hengerben: szívás, sűrítés, munka, kipufogás."),add:T("henger · dugattyú · szelepek"),ready:true},
  {n:2,t:T("A motor mint légszivattyú"),d:T("Miért a levegő szabja meg a nyomatékot, és mi a töltési fok."),add:T("lökettérfogat · fordulat · VE"),ready:true},
  {n:3,t:T("Fojtószelep és terhelés"),d:T("Pedál, vákuum, MAP, és miért nem egyenlő a pedál a terheléssel."),add:T("fojtószelep · MAP"),ready:true},
  {n:4,t:T("Üzemanyag és keverék"),d:T("AFR, lambda, dús és szegény keverék, katalizátor, befecskendezés."),add:T("AFR · lambda · befecskendező"),ready:true},
  {n:5,t:T("Gyújtás és MBT"),d:T("A lángfront ideje, a hengernyomás, és a legjobb előgyújtás."),add:T("előgyújtás · MBT"),ready:true},
  {n:6,t:T("Kopogás"),d:T("Öngyulladás, kopogási határ, oktánszám, hőmérséklet."),add:T("kopogási határ · oktán"),ready:true},
  {n:7,t:T("Az első tábla"),d:T("Hogyan olvas az ECU egy fordulat × MAP táblából, interpoláció."),add:T("2D térkép · interpoláció"),ready:true},
  {n:8,t:T("Vezérműtengely és VVT"),d:T("Szelepemelési görbék, és miért mást szeret alul és felül a motor."),add:T("szelepvezérlés · VVT"),ready:true},
  {n:9,t:T("Átfedés és belső EGR"),d:T("Fogyasztás részterhelésen, rázós alapjárat."),add:T("átfedés · EGR · égésstabilitás"),ready:true},
  {n:10,t:T("A teljes ECU"),d:T("Négy tábla együtt, hangolási sorrend, kopogásnapló."),add:T("mind a 4 tábla"),ready:true},
  {n:11,t:T("Fékpad és út: Hangolópad"),d:T("A teljes gyakorlótér: négy tábla, fékpad, teljesítménymérés és úton vezetés."),add:T("fékpad · jármű"),ready:true},
];
const LS='motor-tanfolyam-v1';let P={done:{},ans:{}};
try{const j=JSON.parse(localStorage.getItem(LS)||'null');if(j&&j.done)P={done:j.done||{},ans:j.ans||{}};}catch(e){}
window.onPadMissions=c=>{if(c>=3&&!P.done[11]){P.done[11]=true;saveP();renderNav(cur);}};
const saveP=()=>{try{localStorage.setItem(LS,JSON.stringify(P));}catch(e){}};
function renderNav(view){
  const toc=$('toc');let h=T("<li><a href=\"#attekintes\" {0}><span class=\"n\">·</span><span class=\"t\">Áttekintés</span><span></span></a></li>",view==='attekintes'?'aria-current="page"':'');
  for(const c of CH){const id='fejezet-'+c.n,ok=P.done[c.n]?'<span class="ok">✓</span>':'<span></span>';
    if(c.ready)h+=`<li><a href="#${id}" ${view===id?'aria-current="page"':''}><span class="n">${c.n}.</span><span class="t">${c.t}</span>${ok}</a></li>`;
    else if(c.ext)h+=`<li><a href="${c.ext}" target="_blank" rel="noopener"><span class="n">${c.n}.</span><span class="t">${c.t} ↗</span><span></span></a></li>`;
    else h+=`<li><span><span class="n">${c.n}.</span><span class="t">${c.t}</span><span></span></span></li>`;}
  toc.innerHTML=h;
  const done=Object.keys(P.done).length;$('prog').style.width=(done/CH.length*100)+'%';$('progtxt').textContent=T("{0} / {1} fejezet kész",done,CH.length);
  $('road').innerHTML=CH.map(c=>{const tag=P.done[c.n]?T("<span class=\"tag ok\">Kész</span>"):c.ready?T("<span class=\"tag go\">Elérhető</span>"):c.ext?T("<span class=\"tag go\">Gyakorlótér ↗</span>"):T("<span class=\"tag\">Hamarosan</span>");
    const inner=T("<div class=\"top\"><span class=\"n\">{0}. fejezet</span>{1}</div><div class=\"t\">{2}</div><div class=\"d\">{3}</div><div class=\"add\">+ {4}</div>",c.n,tag,c.t,c.d,c.add);
    return c.ready?T("<a href=\"#fejezet-{0}\">{1}</a>",c.n,inner):c.ext?`<a href="${c.ext}" target="_blank" rel="noopener">${inner}</a>`:`<div class="soon">${inner}</div>`;}).join('');}

// ---- quiz
const QUIZ={
 8:[{q:T("Mit változtat a VVT a szelepek működésén?"),o:[T("A szelepemelés magasságát"),T("A nyitás és zárás időpontját, a nyitás hossza és az emelés változatlan"),T("A szelepek számát")],a:1,why:T("A fázisváltó a vezérműtengelyt forgatja el a főtengelyhez képest, így az egész emelési görbe előrébb vagy hátrébb csúszik.")},
    {q:T("Teljes gázon, alacsony fordulaton hogyan érdemes állítani a szívó vezérlést?"),o:[T("Előre, hogy a szívószelep korán zárjon"),T("Hátra, hogy későn zárjon"),T("Mindegy")],a:0,why:T("Lassú levegőnél a késői zárás visszanyomná a beszívott levegőt. A korai zárás bent tartja.")},
    {q:T("Mi történik a kopogási határral, ha alacsony fordulaton előre állítod a szívó vezérlést?"),o:[T("Feljebb megy"),T("Lejjebb megy, mert több levegő marad bent, nagyobb lesz a hatásos sűrítés"),T("Nem változik")],a:1,why:T("Több és erősebben sűrített töltet forróbb véggázt jelent. Vezérlésállítás után a gyújtást újra kell ellenőrizni.")}],
 9:[{q:T("Mi a belső EGR?"),o:[T("Egy külön cső a kipufogóból a szívócsőbe"),T("Átfedéskor a hengerbe és a szívócsőbe visszaáramló, majd ott maradó égett gáz"),T("A kipufogógáz hűtése")],a:1,why:T("Részterhelésen a szívócsőben vákuum van, így átfedéskor az égett gáz visszaáramlik, és a következő ciklusban újra bent lesz.")},
    {q:T("Miért javul részterhelésen a fogyasztás némi átfedéssel?"),o:[T("Mert csökken a pumpálási veszteség, és hűvösebb az égés"),T("Mert dúsabb lesz a keverék"),T("Mert nő a töltési fok")],a:0,why:T("Az égett gáz kitölti a hengert, kisebb lesz a vákuum, és kevesebb hő vész el a falakon.")},
    {q:T("Miért kell alapjáraton kevés átfedés?"),o:[T("Mert alapjáraton kopog a motor"),T("Mert a nagy vákuum miatt sok égett gáz áramlik vissza, és instabil, rázós lesz az égés"),T("Mert alapjáraton nincs fojtószelep")],a:1,why:T("Alapjáraton kicsi a friss töltet, így kevés átfedés is nagy arányú belső EGR-t ad. Ez megnöveli a COV-t.")}],
 10:[{q:T("Melyik a jó hangolási sorrend?"),o:[T("Gyújtás, keverék, vezérlés"),T("Keverék, vezérlés, gyújtás, majd ellenőrzés"),T("Vezérlés, gyújtás, keverék")],a:1,why:T("A keverék és a vezérlés eltolja az MBT-t és a kopogási határt. Ezért a gyújtás jön utoljára, és utána még ellenőrizni kell.")},
    {q:T("Átállítottad a vezérlést egy cellában. Mit kell még megnézni?"),o:[T("Semmit"),T("A gyújtást abban a cellában, mert az MBT és a kopogási határ is elmozdulhatott"),T("Csak a keveréket")],a:1,why:T("A vezérlés a töltést és a belső EGR-t változtatja, és mindkettő hat a gyújtás korlátaira.")},
    {q:T("Mit mutat a kopogásnapló?"),o:[T("Azokat a cellákat, ahol mérés vagy vezetés közben kopogást érzékelt a motor"),T("A legnagyobb nyomatékú cellákat"),T("A keverék hibáit")],a:0,why:T("A napló a kopogásérzékelő jelzését rendeli a cellákhoz. Ezeket kell elsőként javítani.")}],

 5:[{q:T("Miért kell a szikrát a felső holtpont előtt adni?"),o:[T("Mert az égésnek idő kell, és a nyomásnak akkor kell a legnagyobbnak lennie, amikor a dugattyú már lefelé indul"),T("Mert a felső holtpontnál a gyertya nem tud szikrát adni"),T("Mert így kevesebb benzin kell")],a:0,why:T("Az égés 50–70°-ig tart. Ha a felső holtpontnál gyújtanánk, a nyomáscsúcs túl későn jönne, amikor a dugattyú már messze lent jár.")},
    {q:T("Mi történik, ha jóval az MBT előtt adjuk a szikrát?"),o:[T("Nő a nyomaték"),T("A nyomás a még felfelé mozgó dugattyú ellen dolgozik, a nyomaték csökken, és nő a kopogás veszélye"),T("Csak az EGT nő")],a:1,why:T("A felső holtpont előtti nyomás fékezi a dugattyút: ez a nyomásgörbén a piros terület.")},
    {q:T("Részterhelésen (kis MAP) több vagy kevesebb előgyújtás kell, mint teljes gázon?"),o:[T("Több"),T("Kevesebb"),T("Ugyanannyi")],a:0,why:T("A ritkább, több maradék gázt tartalmazó töltet lassabban ég, ezért korábban kell indítani.")}],
 6:[{q:T("Mi a kopogás?"),o:[T("A szelepek zörgése magas fordulaton"),T("A lángfront előtt a maradék keverék magától, egyszerre begyullad, és nyomáshullámot kelt"),T("A gyújtógyertya kimaradása")],a:1,why:T("A véggázt a terjedő láng összenyomja és felmelegíti. Ha túl forró lesz, öngyulladás történik, mielőtt a láng odaér.")},
    {q:T("Melyik emeli a kopogási határt (enged több előgyújtást)?"),o:[T("Melegebb szívott levegő"),T("Magasabb oktánszámú benzin"),T("Nagyobb terhelés")],a:1,why:T("Az oktánszám az öngyulladással szembeni ellenállást méri. A másik kettő rontja a helyzetet.")},
    {q:T("Hol jellemzően kopogáskorlátos egy szívómotor?"),o:[T("Alacsony fordulaton, nagy terhelésen"),T("Magas fordulaton, kis terhelésen"),T("Alapjáraton")],a:0,why:T("Nagy terhelésnél sűrű és forró a töltet, alacsony fordulaton pedig sok idő van az öngyulladásra.")}],
 7:[{q:T("Mit csinál az ECU, ha a munkapont két cella közé esik?"),o:[T("A közelebbi cella értékét használja"),T("A környező cellák távolság szerint súlyozott átlagát veszi (interpoláció)"),T("Hibakódot ad")],a:1,why:T("Ez a bilineáris interpoláció: a négy szomszédos cella súlyozott átlaga, ahol a közelebbi cella többet számít.")},
    {q:T("3000/min egyharmad úton van a 2500 és a 4000 oszlop között. A két cella 20° és 26°. Mennyi a kiolvasott érték?"),o:['20°','22°','23°','26°'],a:1,why:'20 + (26 − 20) × 1/3 = 22°.'},
    {q:T("Miért tesznek több oszlopot oda, ahol az ideális érték gyorsan változik?"),o:[T("Hogy a cellák közti egyenes szakaszok jól kövessék a görbét"),T("Mert ott gyakrabban jár a motor"),T("Mert az ECU így gyorsabb")],a:0,why:T("A cellák között a tábla egyenessel közelít. Ahol a görbe erősen hajlik, sűrűbb pontok kellenek, különben a cellák között nagy marad a hiba.")}],

 1:[{q:T("Melyik ütemben ad munkát a motor?"),o:[T("Szívás"),T("Sűrítés"),T("Munka"),T("Kipufogás")],a:2,why:T("Csak a munkaütemben nyom a táguló, égő gáz a dugattyúra. A másik három ütemben a motor maga dolgozik: szív, sűrít, kitol.")},
    {q:T("Hány főtengely-fordulat alatt megy végbe egy teljes négyütemű ciklus?"),o:[T("Egy"),T("Kettő"),T("Négy")],a:1,why:T("Minden ütem fél fordulat (180°), négy ütem tehát 720°, azaz két fordulat.")},
    {q:T("Mikor van mindkét szelep zárva?"),o:[T("Szíváskor és kipufogáskor"),T("Sűrítéskor és a munkaütemben"),T("Soha")],a:1,why:T("A sűrítéshez és az égéshez a hengernek légmentesen zárva kell lennie, különben a nyomás elszökne.")}],
 2:[{q:T("Ha a fordulat kétszeresére nő, és a töltési fok nem változik, mennyi levegőt szív a motor másodpercenként?"),o:[T("Ugyanannyit"),T("Kétszer annyit"),T("Négyszer annyit")],a:1,why:T("Kétszer annyi szívóütem jut egy másodpercre, és mindegyik ugyanannyit tölt.")},
    {q:T("Mit jelent a 85%-os töltési fok?"),o:[T("A motor a teljesítménye 85%-án megy"),T("A henger elméleti térfogatának 85%-ában jut be levegő"),T("A keverék 85%-a levegő")],a:1,why:T("A VE azt mutatja, mennyi levegő jut be ténylegesen ahhoz képest, amennyi a lökettérfogatba elméletileg beférne.")},
    {q:T("Miért van a teljesítménycsúcs magasabb fordulaton, mint a nyomatékcsúcs?"),o:[T("Mert a teljesítmény a nyomaték és a fordulat szorzata, és a növekvő fordulat egy darabig ellensúlyozza a csökkenő nyomatékot"),T("Mert magas fordulaton nő a töltési fok"),T("Mert magas fordulaton dúsabb a keverék")],a:0,why:T("P = T × n. Amíg a fordulat gyorsabban nő, mint ahogy a nyomaték esik, a teljesítmény tovább emelkedik.")}],
 3:[{q:T("Mit mér a MAP-szenzor?"),o:[T("A gázpedál állását"),T("A szívócső nyomását a fojtószelep után"),T("A kipufogógáz oxigéntartalmát")],a:1,why:T("A MAP (manifold absolute pressure) a szívócsőben uralkodó abszolút nyomás, ez a motor terhelésének mértéke.")},
    {q:T("Ugyanaz a 20%-os pedálállás 1500/min-en és 6000/min-en. Hol nagyobb a MAP?"),o:['1500/min-en','6000/min-en',T("Egyforma")],a:0,why:T("Alacsony fordulaton a motor kevés levegőt kér, a résen át a szívócső szinte feltöltődik. 6000-en sokkal több levegőt szívna, ezért a nyomás leesik.")},
    {q:T("Miért rosszabb a benzinmotor hatásfoka kis terhelésen?"),o:[T("Mert szíváskor a dugattyúnak vákuum ellen kell dolgoznia (pumpálási veszteség)"),T("Mert kisebb a súrlódás"),T("Mert ilyenkor mindig dús a keverék")],a:0,why:T("A félig zárt fojtószelep mögötti vákuum ellen szívni munka, és ez a munka nem jut a kerekekhez.")}],
 4:[{q:T("Mit jelent a λ = 1,00?"),o:[T("Pont annyi levegő jut a benzinhez, amennyi a teljes elégetéséhez kell (14,7 : 1)"),T("Ugyanannyi kg levegő és benzin"),T("A legnagyobb teljesítmény keveréke")],a:0,why:T("λ a tényleges és a sztöchiometrikus arány hányadosa. 1,00-nál nem marad sem oxigén, sem benzin.")},
    {q:T("Miért futtatják a motort teljes gázon dúsan (λ ≈ 0,87)?"),o:[T("Mert így a legnagyobb a nyomaték, és a többlet benzin hűt"),T("Mert így kevesebbet fogyaszt"),T("Mert a katalizátor így dolgozik a legjobban")],a:0,why:T("Dúsan biztosan az összes oxigén elég, a párolgó többlet benzin pedig hűti a töltetet, ami a kopogás ellen is segít.")},
    {q:T("Részterhelésen miért λ = 1,00 a cél?"),o:[T("Mert a háromutas katalizátor csak e keskeny sáv körül tudja egyszerre átalakítani a CO-t, a HC-t és az NOx-et"),T("Mert ott a legnagyobb a teljesítmény"),T("Mert így hidegebb a motor")],a:0,why:T("A CO és a HC elégetéséhez oxigén kell, az NOx redukálásához oxigénhiány. A kettő csak λ = 1 körül teljesül egyszerre.")}],
};
function renderQuiz(n){const el=document.querySelector(`[data-quiz="${n}"]`);const qs=QUIZ[n];const ans=P.ans[n]||{};
  const nOk=qs.filter((q,i)=>ans[i]===q.a).length;el.classList.toggle('done',nOk===qs.length);
  let h=T("<div class=\"quiz-h\"><h2>Ellenőrizd magad</h2><span class=\"quiz-count\">{0} / {1} helyes</span></div><p class=\"note\">Ha mindhárom kérdésre helyesen válaszolsz, a fejezet készre vált.</p>",nOk,qs.length);
  qs.forEach((q,i)=>{const a=ans[i];h+=`<div class="q"><div class="qt">${i+1}. ${q.q}</div><div class="opts">`+
    q.o.map((o,j)=>`<button class="opt ${a===j?(j===q.a?'right':'wrong'):''}" data-q="${i}" data-o="${j}">${o}</button>`).join('')+`</div>`+
    (a!=null?`<div class="fb ${a===q.a?'right':'wrong'}">${a===q.a?T("<b>Helyes.</b> "):T("<b>Nem egészen.</b> Próbáld újra. ")}${a===q.a?q.why:''}</div>`:'')+`</div>`;});
  el.innerHTML=h;
  el.querySelectorAll('button.opt').forEach(b=>b.onclick=()=>{P.ans[n]=P.ans[n]||{};P.ans[n][+b.dataset.q]=+b.dataset.o;
    if(qs.every((q,i)=>P.ans[n][i]===q.a))P.done[n]=true;saveP();renderQuiz(n);renderNav(cur);});}

// ---- router
const VIEWS=['attekintes','fejezet-1','fejezet-2','fejezet-3','fejezet-4','fejezet-5','fejezet-6','fejezet-7','fejezet-8','fejezet-9','fejezet-10','fejezet-11'];let cur='attekintes';
function route(){let v=location.hash.replace('#','');if(!VIEWS.includes(v))v='attekintes';const changed=v!==cur;if(changed&&cur==='fejezet-11'&&window.PAD)PAD.leave();cur=v;
  for(const s of document.querySelectorAll('[data-view]'))s.hidden=s.dataset.view!==v;
  renderNav(v);const n=+v.split('-')[1];if(n&&QUIZ[n])renderQuiz(n);if(changed)window.scrollTo(0,0);
  INIT[v]&&INIT[v]();drawStatic();}
window.addEventListener('hashchange',route);

// =========================== 1. FEJEZET: motor
const E={th:20,play:!RM,spd:120,labels:true};
const STROKES=[
  {n:T("Szívás"),c:'afr',pis:T("dugattyú lefelé"),val:T("szívószelep nyitva"),t:T("A dugattyú lefelé mozog, a hengerben leesik a nyomás, és a nyitott szívószelepen át beáramlik a levegő-benzin keverék.")},
  {n:T("Sűrítés"),c:'cam',pis:T("dugattyú felfelé"),val:T("mindkét szelep zárva"),t:T("A felfelé mozgó dugattyú a keveréket kb. tizenegyed térfogatra nyomja össze. Nő a nyomás és a hőmérséklet. A felső holtpont előtt pattan a szikra.")},
  {n:T("Munka"),c:'ign',pis:T("dugattyú lefelé"),val:T("mindkét szelep zárva"),t:T("A meggyújtott keverék néhány ezredmásodperc alatt elég, a nyomás 50–70 bar fölé ugrik, és lenyomja a dugattyút. Ez hajtja a főtengelyt.")},
  {n:T("Kipufogás"),c:'exh',pis:T("dugattyú felfelé"),val:T("kipufogószelep nyitva"),t:T("A kipufogószelep kinyit, a felfelé mozgó dugattyú kitolja az elégett gázt. A ciklus végén már a szívószelep is nyit, és minden kezdődik elölről.")}];
const IVO=708,IDUR=244,EVO=488,EDUR=244,SPARK=345;
function liftAt(th,open,dur){const t=((th-open)%720+720)%720/dur;return t<=1?Math.pow(Math.sin(Math.PI*t),1.4):0;}
const RR=43,LL=145;
function pinDist(th){const a=th*Math.PI/180;return RR*Math.cos(a)+Math.sqrt(LL*LL-RR*RR*Math.sin(a)**2);}
function gasStyle(th){
  if(th<40)return rgba(mixHex(C.exh,C.afr,th/40),0.3);
  if(th<180)return rgba(C.afr,0.3);
  if(th<SPARK){const v=(RR+LL-pinDist(180)+5)/(RR+LL-pinDist(th)+5);return rgba(C.afr,Math.min(0.85,0.3*v));}
  if(th<540){const f=clamp((th-SPARK)/(540-SPARK),0,1);return rgba(mixHex(C.ign,C.exh,Math.pow(f,0.7)),0.85-0.4*f);}
  return rgba(C.exh,0.42);}
function mixHex(a,b,f){const p=h=>{const n=parseInt(h.replace('#',''),16);return[n>>16&255,n>>8&255,n&255];};const A=p(a),B=p(b);
  return'#'+A.map((v,i)=>Math.round(v+(B[i]-v)*f).toString(16).padStart(2,'0')).join('');}
function drawEngine(){const cv=$('cEngine');if(!cv.offsetParent)return;const{ctx,w,h}=prep(cv);const th=E.th;
  const s=Math.min(1.3,(h-24)/345,(w-16)/250),cx=w/2,top=12;const X=x=>cx+x*s,Y=y=>top+y*s;
  const y0=12,yD=62,pinTDC=yD+4+26,crankY=pinTDC+LL+RR;
  const pinY=crankY-pinDist(th),pTop=pinY-26;const a=th*Math.PI/180;const cpx=RR*Math.sin(a),cpy=crankY-RR*Math.cos(a);
  const li=liftAt(th,IVO,IDUR),le=liftAt(th,EVO,EDUR);
  // cylinder walls
  ctx.fillStyle=C['metal'];ctx.fillRect(X(-52),Y(yD),9*s,(210-yD)*s);ctx.fillRect(X(43),Y(yD),9*s,(210-yD)*s);
  // gas
  ctx.save();ctx.beginPath();ctx.moveTo(X(-43),Y(pTop));ctx.lineTo(X(-43),Y(yD));ctx.quadraticCurveTo(X(0),Y(yD-22),X(43),Y(yD));ctx.lineTo(X(43),Y(pTop));ctx.closePath();
  ctx.fillStyle=C.panel;ctx.fill();ctx.fillStyle=gasStyle(th);ctx.fill();ctx.clip();
  if(th>=SPARK&&th<420){const f=(th-SPARK)/(420-SPARK);ctx.fillStyle=rgba(C.ign,0.55*(1-f)+0.25);ctx.beginPath();ctx.arc(X(0),Y(yD-10),f*110*s,0,7);ctx.fill();}
  ctx.restore();
  // head
  ctx.fillStyle=C['metal-2'];ctx.beginPath();ctx.moveTo(X(-110),Y(y0));ctx.lineTo(X(110),Y(y0));ctx.lineTo(X(110),Y(yD));ctx.lineTo(X(43),Y(yD));ctx.quadraticCurveTo(X(0),Y(yD-22),X(-43),Y(yD));ctx.lineTo(X(-110),Y(yD));ctx.closePath();ctx.fill();
  const port=(sg,fill)=>{ctx.fillStyle=fill;ctx.beginPath();[[-110,18],[-48,18],[-10,yD-13],[-36,yD-11],[-62,38],[-110,38]].forEach(([x,y],i)=>i?ctx.lineTo(X(sg*x),Y(y)):ctx.moveTo(X(sg*x),Y(y)));ctx.closePath();ctx.fill();};
  port(1,C.panel);if(li>0.05)port(1,rgba(C.afr,0.35));port(-1,C.panel);if(le>0.05)port(-1,rgba(C.exh,0.4));
  // flow chevrons
  const chev=(intake,col,amt)=>{if(amt<0.08)return;ctx.strokeStyle=col;ctx.lineWidth=2;const ph=(performance.now()/450)%1;
    for(let k=0;k<3;k++){const f=(k+ph)/3;const px=intake?-104+f*66:36+f*66,py=intake?27+f*10:37-f*10;
      ctx.beginPath();ctx.moveTo(X(px)-4,Y(py)-5);ctx.lineTo(X(px)+4,Y(py));ctx.lineTo(X(px)-4,Y(py)+5);ctx.stroke();}};
  if(E.play){chev(true,C.afr,li);chev(false,C.exh,le);}
  // valves
  const valve=(x,l,col)=>{const ys=yD-11+l*9;ctx.fillStyle=col;ctx.fillRect(X(x-1.6),Y(y0-12),3.2*s,(ys-y0+12)*s);
    ctx.beginPath();ctx.moveTo(X(x-14),Y(ys+2));ctx.lineTo(X(x+14),Y(ys+2));ctx.lineTo(X(x+4),Y(ys-4));ctx.lineTo(X(x-4),Y(ys-4));ctx.closePath();ctx.fill();};
  valve(-23,li,C['metal-3']);valve(23,le,C['metal-3']);
  // spark plug
  ctx.fillStyle=C['metal-3'];ctx.fillRect(X(-4),Y(y0-16),8*s,(yD-10-y0+16)*s);ctx.fillStyle=C.ink;ctx.fillRect(X(-1),Y(yD-12),2*s,3*s);
  if(th>=SPARK-6&&th<SPARK+10){ctx.strokeStyle=C.ign;ctx.lineWidth=2;for(let k=0;k<8;k++){const an=k*Math.PI/4;ctx.beginPath();ctx.moveTo(X(0)+Math.cos(an)*3,Y(yD-9)+Math.sin(an)*3);ctx.lineTo(X(0)+Math.cos(an)*12,Y(yD-9)+Math.sin(an)*12);ctx.stroke();}}
  // piston
  ctx.fillStyle=C.metal;ctx.fillRect(X(-42),Y(pTop),84*s,46*s);ctx.strokeStyle=C['metal-3'];ctx.lineWidth=1.2;
  for(const r of[5,9,13]){ctx.beginPath();ctx.moveTo(X(-42),Y(pTop+r));ctx.lineTo(X(42),Y(pTop+r));ctx.stroke();}
  // rod
  ctx.strokeStyle=C['metal-2'];ctx.lineCap='round';ctx.lineWidth=13*s;ctx.beginPath();ctx.moveTo(X(0),Y(pinY));ctx.lineTo(X(cpx),Y(cpy));ctx.stroke();ctx.lineCap='butt';
  ctx.fillStyle=C['metal-3'];ctx.beginPath();ctx.arc(X(0),Y(pinY),5*s,0,7);ctx.fill();
  // crank
  const phi=a-Math.PI/2;ctx.fillStyle=C['metal-3'];ctx.beginPath();ctx.moveTo(X(0),Y(crankY));ctx.arc(X(0),Y(crankY),36*s,phi+Math.PI-1.1,phi+Math.PI+1.1);ctx.closePath();ctx.fill();
  ctx.strokeStyle=C['metal-3'];ctx.lineWidth=18*s;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(X(0),Y(crankY));ctx.lineTo(X(cpx),Y(cpy));ctx.stroke();ctx.lineCap='butt';
  ctx.fillStyle=C['metal-2'];ctx.beginPath();ctx.arc(X(0),Y(crankY),11*s,0,7);ctx.fill();
  ctx.fillStyle=C.metal;ctx.beginPath();ctx.arc(X(cpx),Y(cpy),9*s,0,7);ctx.fill();
  ctx.strokeStyle=C.line;ctx.setLineDash([3,4]);ctx.lineWidth=1;ctx.beginPath();ctx.arc(X(0),Y(crankY),RR*s,0,7);ctx.stroke();ctx.setLineDash([]);
  // direction arrow on the piston
  const st=Math.floor(th/180)%4,down=st===0||st===2;ctx.fillStyle=C[STROKES[st].c];const ax=X(-24),ay=Y(pTop+31);
  ctx.beginPath();if(down){ctx.moveTo(ax-7,ay-7);ctx.lineTo(ax+7,ay-7);ctx.lineTo(ax,ay+7);}else{ctx.moveTo(ax-7,ay+7);ctx.lineTo(ax+7,ay+7);ctx.lineTo(ax,ay-7);}ctx.fill();
  // labels
  if(E.labels){const L=(t,axm,aym,tx,ty,right)=>{ctx.strokeStyle=C.muted;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(X(axm),Y(aym));ctx.lineTo(X(tx),Y(ty));ctx.stroke();label(ctx,t,X(tx)+(right?4:-4),Y(ty),C.ink,right?'left':'right','middle',13);};
    L(T("Szívószelep"),-23,yD-14,-60,yD+22,false);L(T("Kipufogószelep"),23,yD-14,60,yD+22,true);
    L(T("Gyújtógyertya"),3,y0-14,60,y0-10,true);L(T("Dugattyú"),-36,pTop+34,-60,pTop+40,false);
    L(T("Hajtókar"),cpx/2,(pinY+cpy)/2,60,(pinY+cpy)/2,true);L(T("Főtengely"),-20,crankY+22,-60,crankY+30,false);}
}
function drawTimeline(){const cv=$('cTimeline');if(!cv.offsetParent)return;const{ctx,w,h}=prep(cv);const pad={l:72,r:14};
  const X=v=>pad.l+v/720*(w-pad.l-pad.r);
  STROKES.forEach((s,i)=>{ctx.fillStyle=rgba(C[s.c],0.22);ctx.fillRect(X(i*180)+1,8,X(180)-X(0)-2,24);
    label(ctx,s.n,X(i*180+90),21,C.ink,'center','middle',14);});
  label(ctx,T("ÜTEM"),pad.l-8,20,C.muted,'right','middle',11);label(ctx,T("SZÍVÓ"),pad.l-8,46,C.muted,'right','middle',11);label(ctx,T("KIPUFOGÓ"),pad.l-8,64,C.muted,'right','middle',11);label(ctx,T("SZIKRA"),pad.l-8,82,C.muted,'right','middle',11);
  const seg=(a,b,y,col)=>{ctx.fillStyle=col;const draw=(p,q)=>ctx.fillRect(X(p),y,X(q)-X(p),10);if(b>720){draw(a,720);draw(0,b-720);}else draw(a,b);};
  // lift curves
  const curve=(open,col,y)=>{ctx.fillStyle=rgba(col,0.85);ctx.beginPath();ctx.moveTo(X(0),y+10);for(let t=0;t<=720;t+=4)ctx.lineTo(X(t),y+10-liftAt(t,open,IDUR)*12);ctx.lineTo(X(720),y+10);ctx.closePath();ctx.fill();};
  curve(IVO,C.afr,38);curve(EVO,C.exh,56);
  ctx.fillStyle=C.ign;ctx.beginPath();ctx.moveTo(X(SPARK),74);ctx.lineTo(X(SPARK)+5,82);ctx.lineTo(X(SPARK),90);ctx.lineTo(X(SPARK)-5,82);ctx.closePath();ctx.fill();
  ctx.font='11px "IBM Plex Mono",monospace';ctx.fillStyle=C.muted;ctx.textAlign='center';ctx.textBaseline='top';
  for(const v of[0,180,360,540,720]){ctx.strokeStyle=C.line;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(X(v),6);ctx.lineTo(X(v),96);ctx.stroke();
    ctx.fillText(v+'°',X(v),99);label(ctx,v%360===0?T("FHP"):T("AHP"),X(v),126,C.muted,'center','bottom',11);}
  const x=X(E.th);ctx.strokeStyle=C.ink;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,4);ctx.lineTo(x,96);ctx.stroke();
  ctx.fillStyle=C.ink;ctx.beginPath();ctx.moveTo(x-6,0);ctx.lineTo(x+6,0);ctx.lineTo(x,7);ctx.fill();
  cv._X=v=>pad.l+v/720*(w-pad.l-pad.r);cv._inv=px=>clamp((px-pad.l)/(w-pad.l-pad.r)*720,0,719.9);}
function engineInfo(){const st=Math.floor(E.th/180)%4,s=STROKES[st];
  $('strokeCard').innerHTML=T("<div class=\"lab\">Most</div><div class=\"name\" style=\"color:var(--{0})\">{1}. {2}</div><div class=\"meta\">{3}–{4}° · {5} · {6} · főtengely {7}°</div><p>{8}</p>",s.c,st+1,s.n,st*180,st*180+180,s.pis,s.val,Math.round(E.th),s.t);
  const off={1:0,2:540,3:180,4:360};
  $('cyls').innerHTML=[1,2,3,4].map(c=>{const t=((E.th-off[c])%720+720)%720,k=Math.floor(t/180);return T("<div class=\"cyl {0}\"><b>{1}. henger</b><span style=\"color:var(--{2})\">{3}</span></div>",k===2&&t<430?'fire':'',c,STROKES[k].c,STROKES[k].n);}).join('');}
let lastInfo=-1;
function tickEngine(dt){if(E.play)E.th=(E.th+E.spd*dt)%720;drawEngine();drawTimeline();const k=Math.round(E.th);if(k!==lastInfo){lastInfo=k;engineInfo();}}
function setPlay(p){E.play=p;$('e-play').textContent=p?T("Szünet"):T("Lejátszás");$('e-play').setAttribute('aria-pressed',p);}
$('e-play').onclick=()=>setPlay(!E.play);
$('e-next').onclick=()=>{E.th=((Math.floor(E.th/180)+1)*180+2)%720;setPlay(false);lastInfo=-1;};
[['e-spd1',40],['e-spd2',120],['e-spd3',360]].forEach(([id,v])=>$(id).onclick=()=>{E.spd=v;['e-spd1','e-spd2','e-spd3'].forEach(x=>$(x).setAttribute('aria-pressed',x===id));});
$('e-lab').onclick=()=>{E.labels=!E.labels;$('e-lab').setAttribute('aria-pressed',E.labels);};
$('cTimeline').addEventListener('pointerdown',e=>{const cv=$('cTimeline');if(!cv._inv)return;const r=cv.getBoundingClientRect();E.th=cv._inv(e.clientX-r.left);setPlay(false);lastInfo=-1;});
setPlay(E.play);

// =========================== 2. FEJEZET: levegő
const A={parts:[],N:3000};
function airOp(N){const M=mapFor(N,1);return opFix(N,M,12.8);}
let AIRMAX=0;
function initAir(){if(!AIRMAX){for(let n=1000;n<=7500;n+=250)AIRMAX=Math.max(AIRMAX,airOp(n).air);}updAir();}
function updAir(){const N=+$('a-rpm').value;A.N=N;const o=airOp(N);A.o=o;
  $('a-rpmv').innerHTML=`${N} <small>1/min</small>`;
  const perCyl=o.air/(N/120)/4*1000;
  $('a-tiles').innerHTML=tile(T("Levegőáram"),fmt(o.air,1),'g/s',T("{0} kg/óra",fmt(o.air*3.6,0)))+tile(T("Töltési fok"),fmt(o.vf*100,0),'%',T("{0} cm³ a 500-ból",fmt(o.vf*500,0)))+
    tile(T("Hengerenként"),fmt(perCyl,0),'mg',T("ciklusonként"))+tile(T("Nyomaték"),fmt(o.T,0),'Nm',T("teljes gázon"))+tile(T("Teljesítmény"),fmt(o.P,1),'kW',T("{0} LE",fmt(o.P*1.341,0)));
  $('a-eq1').textContent=T("levegő = ρ × V × n/120 × VE = 1,164 g/l × 2,0 l × {0}/120 × {1} ≈ {2} g/s",N,fmt(o.vf,2),fmt(o.air,1));
  $('a-eq2').textContent=`P = T × n / 9549 = ${fmt(o.T,0)} Nm × ${N} / 9549 ≈ ${fmt(o.P,1)} kW`;
  drawVE();drawTP();}
function drawAir(dt){const cv=$('cAir');if(!cv.offsetParent)return;const{ctx,w,h}=prep(cv);const o=A.o;if(!o)return;
  const px0=10,px1=w*0.68,py=h/2,ph=56,cx0=w*0.72,cx1=Math.min(w-14,cx0+150),cy0=24,cy1=h-24;
  ctx.fillStyle=C['panel-2'];ctx.fillRect(px0,py-ph/2,px1-px0,ph);ctx.strokeStyle=C.line;ctx.lineWidth=2;ctx.strokeRect(px0,py-ph/2,px1-px0,ph);
  // cylinder
  ctx.strokeStyle=C.ink;ctx.lineWidth=2;ctx.strokeRect(cx0,cy0,cx1-cx0,cy1-cy0);
  const fill=(cy1-cy0)*o.vf;ctx.fillStyle=rgba(C.afr,0.32);ctx.fillRect(cx0+1,cy1-fill,cx1-cx0-2,fill);
  ctx.setLineDash([4,4]);ctx.strokeStyle=C.muted;ctx.beginPath();ctx.moveTo(cx0,cy0);ctx.lineTo(cx1,cy0);ctx.stroke();ctx.setLineDash([]);
  label(ctx,'500 cm³ (100%)',(cx0+cx1)/2,cy0-4,C.muted,'center','bottom',12);
  label(ctx,`VE ${Math.round(o.vf*100)}%`,(cx0+cx1)/2,cy1-fill+16,C.ink,'center','middle',18);
  ctx.fillStyle=C['panel-2'];ctx.fillRect(px1-2,py-ph/2+2,cx0-px1+4,ph-4);
  label(ctx,T("LÉGSZŰRŐ →"),px0+6,py-ph/2-6,C.muted,'left','bottom',12);label(ctx,T("SZÍVÓCSŐ"),px1-6,py-ph/2-6,C.muted,'right','bottom',12);
  const speed=RM?0:40+300*(o.air/AIRMAX);const want=46;
  while(A.parts.length<want)A.parts.push({x:px0+Math.random()*(cx0-px0),y:py+(Math.random()-0.5)*(ph-14)});
  ctx.fillStyle=C.afr;for(const p of A.parts){p.x+=speed*dt;if(p.x>cx0+6){p.x=px0+Math.random()*10;p.y=py+(Math.random()-0.5)*(ph-14);}
    ctx.globalAlpha=0.85;ctx.beginPath();ctx.arc(p.x,p.y,3.2,0,7);ctx.fill();
    if(speed>120){ctx.globalAlpha=0.25;ctx.fillRect(p.x-speed*0.05,p.y-1,speed*0.05,2);}}
  ctx.globalAlpha=1;}
function drawVE(){const cv=$('cVE');if(!cv.offsetParent)return;const{ctx,w,h}=prep(cv);const pad={l:40,r:12,t:18,b:24};
  const{X,Y}=axes(ctx,w,h,pad,1000,7500,50,100,[1000,2000,3000,4000,5000,6000,7000],[50,60,70,80,90,100],'1/min','VE %');
  const pts=[];for(let n=1000;n<=7500;n+=100)pts.push([X(n),Y(airOp(n).vf*100)]);
  ctx.fillStyle=rgba(C.afr,0.1);ctx.beginPath();ctx.moveTo(X(1000),Y(50));pts.forEach(p=>ctx.lineTo(...p));ctx.lineTo(X(7500),Y(50));ctx.fill();
  line(ctx,pts,C.afr,2.4);const o=A.o;dot(ctx,X(A.N),Y(o.vf*100),6,C.afr);label(ctx,`${Math.round(o.vf*100)}%`,X(A.N)+(A.N>6000?-9:9),Y(o.vf*100)-8,C.ink,A.N>6000?'right':'left');}
let TPC=null;
function drawTP(){const cv=$('cTP');if(!cv.offsetParent)return;const{ctx,w,h}=prep(cv);const pad={l:40,r:38,t:18,b:24};
  if(!TPC){TPC=[];for(let n=1000;n<=7500;n+=100)TPC.push(airOp(n));}
  const{X,Y}=axes(ctx,w,h,pad,1000,7500,0,220,[1000,2000,3000,4000,5000,6000,7000],[0,50,100,150,200],'1/min','Nm','kW');
  const PY=v=>Y(v*220/140);rightTicks(ctx,w,pad,[0,35,70,105,140],PY);
  line(ctx,TPC.map(e=>[X(e.N),Y(e.T)]),C.ign,2.4);line(ctx,TPC.map(e=>[X(e.N),PY(e.P)]),C.afr,2.4);
  const pt=TPC.reduce((a,e)=>e.T>a.T?e:a),pp=TPC.reduce((a,e)=>e.P>a.P?e:a);
  label(ctx,`max ${pt.T.toFixed(0)} Nm @ ${pt.N}`,X(pt.N),Y(pt.T)-8,C.ign,'center');label(ctx,`max ${pp.P.toFixed(0)} kW @ ${pp.N}`,X(pp.N),PY(pp.P)-8,C.afr,'right');
  const o=A.o;ctx.strokeStyle=C.ink;ctx.setLineDash([2,3]);ctx.beginPath();ctx.moveTo(X(A.N),pad.t);ctx.lineTo(X(A.N),h-pad.b);ctx.stroke();ctx.setLineDash([]);
  dot(ctx,X(A.N),Y(o.T),5,C.ign);dot(ctx,X(A.N),PY(o.P),5,C.afr);}
$('a-rpm').oninput=updAir;

// =========================== 3. FEJEZET: fojtószelep
const T3={L:[],R:[],needle:30};
function thOp(){const N=+$('t-rpm').value,p=+$('t-ped').value/100;const M=mapFor(N,p);return{N,p,M,o:opFix(N,M)};}
function updThr(){const{N,p,M,o}=thOp();T3.s={N,p,M,o};
  $('t-pedv').innerHTML=`${Math.round(p*100)} <small>%</small>`;$('t-rpmv').innerHTML=`${N} <small>1/min</small>`;
  const wot=opFix(N,mapFor(N,1));
  $('t-tiles').innerHTML=tile('MAP',fmt(M,0),'kPa',T("vákuum {0} kPa",fmt(101-M,0)))+tile(T("Levegőáram"),fmt(o.air,1),'g/s',T("a teljes gáz {0}%-a",fmt(o.air/wot.air*100,0)))+
    tile(T("Nyomaték"),fmt(o.T,0),'Nm',T("teljes gázon {0} Nm",fmt(wot.T,0)))+tile(T("Pumpálási veszteség"),fmt(o.pmep*15.915,1),'Nm',`${fmt(o.pmep,2)} bar`)+tile(T("Szelepállás"),fmt(p*90,0),'°',T("0° = zárva, 90° = nyitva"));
  drawPM();}
function drawThrottle(dt){const cv=$('cThrottle');if(!cv.offsetParent||!T3.s)return;const{ctx,w,h}=prep(cv);const{N,p,M,o}=T3.s;
  const yc=h/2+6,ph=110,x0=8,x1=w-8,xp=w*0.42,D=ph-8;
  ctx.fillStyle=C['panel-2'];ctx.fillRect(x0,yc-ph/2,x1-x0,ph);ctx.strokeStyle=C.line;ctx.lineWidth=2;ctx.strokeRect(x0,yc-ph/2,x1-x0,ph);
  // particles
  const sp=RM?0:1;const flow=o.air/80;
  const nL=60,nR=Math.round(60*M/100);
  while(T3.L.length<nL)T3.L.push({x:x0+Math.random()*(xp-x0),y:yc+(Math.random()-0.5)*(ph-10)});
  while(T3.R.length<nR)T3.R.push({x:xp+Math.random()*(x1-xp),y:yc+(Math.random()-0.5)*(ph-10)});
  if(T3.R.length>nR)T3.R.length=nR;
  const jit=p=>{p.x+=(Math.random()-0.5)*30*dt*sp;p.y+=(Math.random()-0.5)*30*dt*sp;p.y=clamp(p.y,yc-ph/2+5,yc+ph/2-5);};
  const gap=D/2*(1-Math.cos(p*Math.PI/2));
  ctx.fillStyle=C.afr;
  for(const q of T3.L){jit(q);q.x+=(10+flow*60)*dt*sp;if(q.x>xp-4){q.x=x0+Math.random()*20;}ctx.globalAlpha=0.8;ctx.beginPath();ctx.arc(q.x,q.y,3,0,7);ctx.fill();}
  for(const q of T3.R){jit(q);q.x+=(20+flow*260)*dt*sp;if(q.x>x1-4){q.x=xp+6;const up=Math.random()<0.5;q.y=up?yc-ph/2+5+Math.random()*Math.max(2,gap):yc+ph/2-5-Math.random()*Math.max(2,gap);}
    ctx.globalAlpha=0.8;ctx.beginPath();ctx.arc(q.x,q.y,3,0,7);ctx.fill();}
  ctx.globalAlpha=1;
  // plate
  const an=p*Math.PI/2;const dx=Math.sin(an)*D/2,dy=Math.cos(an)*D/2;
  ctx.strokeStyle=C.ink;ctx.lineWidth=6;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(xp-dx,yc+dy);ctx.lineTo(xp+dx,yc-dy);ctx.stroke();ctx.lineCap='butt';
  ctx.fillStyle=C.ink;ctx.beginPath();ctx.arc(xp,yc,5,0,7);ctx.fill();
  label(ctx,T("LÉGKÖR · 100 kPa"),x0+4,yc-ph/2-6,C.muted,'left','bottom',12);label(ctx,T("SZÍVÓCSŐ · {0} kPa",Math.round(M)),x1-4,yc-ph/2-6,C.ink,'right','bottom',13);
  label(ctx,T("fojtószelep"),xp,yc+ph/2+16,C.muted,'center','middle',12);label(ctx,T("→ hengerek"),x1-4,yc+ph/2+16,C.muted,'right','middle',12);}
function drawGauge(dt){const cv=$('cGauge');if(!cv.offsetParent||!T3.s)return;const{ctx,w,h}=prep(cv);const M=T3.s.M;
  T3.needle+=(M-T3.needle)*Math.min(1,dt*6);const v=RM?M:T3.needle;
  const cx=w/2,cy=h*0.62,R=Math.min(w*0.42,h*0.52);const A0=Math.PI*0.85,A1=Math.PI*2.15;const ang=x=>A0+(x-0)/100*(A1-A0);
  const zone=(a,b,col)=>{ctx.strokeStyle=col;ctx.lineWidth=12;ctx.beginPath();ctx.arc(cx,cy,R,ang(a),ang(b));ctx.stroke();};
  zone(0,100,C['panel-2']);zone(20,40,rgba(C.cam,0.55));zone(40,85,rgba(C.afr,0.4));zone(85,100,rgba(C.ign,0.6));
  ctx.font='11px "IBM Plex Mono",monospace';ctx.fillStyle=C.muted;ctx.textAlign='center';ctx.textBaseline='middle';
  for(let t=0;t<=100;t+=20){const a=ang(t);ctx.fillText(t,cx+Math.cos(a)*(R-24),cy+Math.sin(a)*(R-24));}
  const a=ang(v);ctx.strokeStyle=C.ink;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+Math.cos(a)*(R-8),cy+Math.sin(a)*(R-8));ctx.stroke();
  ctx.fillStyle=C.ink;ctx.beginPath();ctx.arc(cx,cy,6,0,7);ctx.fill();
  label(ctx,`${Math.round(v)} kPa`,cx,cy+28,C.ink,'center','middle',26);label(ctx,'MAP',cx,cy+50,C.muted,'center','middle',13);
  label(ctx,T("alapjárat"),cx+Math.cos(ang(30))*(R+14),cy+Math.sin(ang(30))*(R+14),C.cam,'right','middle',12);
  label(ctx,T("részterhelés"),cx,cy-R-10,C.afr,'center','bottom',12);
  label(ctx,T("teljes terhelés"),cx+Math.cos(ang(93))*(R+14),cy+Math.sin(ang(93))*(R+14),C.ign,'left','middle',12);}
function drawPM(){const cv=$('cPM');if(!cv.offsetParent||!T3.s)return;const{ctx,w,h}=prep(cv);const pad={l:40,r:12,t:18,b:24};const{N,p,M}=T3.s;
  const{X,Y}=axes(ctx,w,h,pad,0,100,20,100,[0,20,40,60,80,100],[20,40,60,80,100],T("pedál %"),'MAP kPa');
  const refs=[1000,3000,6500].filter(r=>Math.abs(r-N)>500);
  refs.forEach((r,i)=>{const pts=[];for(let q=0;q<=100;q+=2)pts.push([X(q),Y(mapFor(r,q/100))]);line(ctx,pts,C.muted,1.3,[2+i*2,3]);
    label(ctx,`${r}`,X(12)+4,Y(mapFor(r,0.12))-2,C.muted);});
  const pts=[];for(let q=0;q<=100;q+=1)pts.push([X(q),Y(mapFor(N,q/100))]);line(ctx,pts,C.afr,2.6);
  dot(ctx,X(p*100),Y(M),6,C.afr);label(ctx,`${N}/min · ${Math.round(M)} kPa`,X(p*100)+(p>0.6?-10:10),Y(M)+(M>85?18:-8),C.ink,p>0.6?'right':'left');
  $('t-leg').innerHTML=T("<span><i style=\"background:var(--afr)\"></i>{0} 1/min (most)</span><span><i style=\"background:var(--muted)\"></i>szaggatott: {1} 1/min</span>",N,refs.join(', '));}
$('t-ped').oninput=updThr;$('t-rpm').oninput=updThr;

// =========================== 4. FEJEZET: keverék
const F={mode:'wot',mol:[],state:'mix',t:0};
function fOp(){const N=F.mode==='wot'?4000:2500,M=F.mode==='wot'?mapFor(4000,1):50,lam=+$('f-lam').value;return{N,M,lam,o:opFix(N,M,14.7*lam)};}
function updFuel(){const s=fOp();F.s=s;const{N,M,lam,o}=s;
  $('f-lamv').innerHTML=`${fmt(lam,2)} <small>AFR ${fmt(lam*14.7,1)}</small>`;
  const best=(()=>{let b=0;for(let l=0.7;l<=1.4;l+=0.01)b=Math.max(b,opFix(N,M,14.7*l).T);return b;})();
  const inj=o.fuel/(N/120)/4*1000,pw=inj/3.1+0.9,cyc=120000/N;
  $('f-tiles').innerHTML=tile(T("Nyomaték"),fmt(o.T,0),'Nm',T("a legjobb {0}%-a",fmt(o.T/best*100,0)))+tile('EGT',fmt(o.egt,0),'°C',T("kipufogógáz"))+
    tile(T("Fogyasztás (BSFC)"),o.bsfc?fmt(o.bsfc,0):'–',o.bsfc?'g/kWh':'',T("kevesebb = jobb"))+tile(T("Benzin / henger"),fmt(inj,1),'mg',T("{0} g/s összesen",fmt(o.fuel,2)))+
    tile(T("Befecskendezés"),fmt(pw,1),'ms',T("kitöltés {0}%",fmt(pw/cyc*100,0)))+tile(T("Égés"),o.cov>5?T("rángat"):o.cov>3?T("egyenetlen"):T("stabil"),'',`COV ${fmt(o.cov,1)}%`);
  $('f-wot').setAttribute('aria-pressed',F.mode==='wot');$('f-cru').setAttribute('aria-pressed',F.mode!=='wot');
  if(F.state!=='mix')newMix();drawLam();drawCat();}
function newMix(){const lam=+$('f-lam').value;const nf=Math.round(10/lam),no=40;F.mol=[];
  const add=(type,n)=>{for(let i=0;i<n;i++)F.mol.push({type,x:Math.random(),y:Math.random(),vx:(Math.random()-0.5)*0.25,vy:(Math.random()-0.5)*0.25});};
  add('f',nf);add('o',no);F.state='mix';$('f-burn').textContent=T("Gyújtás");$('f-molres').textContent=T("{0} benzin-csomag, {1} oxigén-csomag. Egy benzin 4 oxigénnel ég el.",nf,no);}
function burn(){if(F.state!=='mix'){newMix();return;}const f=F.mol.filter(m=>m.type==='f'),o=F.mol.filter(m=>m.type==='o');
  const k=Math.min(f.length,Math.floor(o.length/4));f.slice(0,k).forEach(m=>m.type='p');o.slice(0,k*4).forEach(m=>m.type='x');
  F.state='burn';F.t=0;$('f-burn').textContent=T("Új keverék");
  const lf=f.length-k,lo=o.length-k*4;
  $('f-molres').innerHTML=lf>0?T("<b style=\"color:var(--ign)\">Dús:</b> elfogyott az összes oxigén, {0} benzin-csomag el nem égve távozik (CO, HC).",lf):
    lo>0?T("<b style=\"color:var(--afr)\">Szegény:</b> minden benzin elégett, {0} oxigén-csomag felesleg marad (több NOx, forróbb égés).",lo):T("<b style=\"color:var(--good)\">Sztöchiometrikus:</b> minden benzin és minden oxigén elfogyott.");}
function drawMol(dt){const cv=$('cMol');if(!cv.offsetParent)return;const{ctx,w,h}=prep(cv);
  ctx.strokeStyle=C.line;ctx.lineWidth=2;ctx.strokeRect(4,4,w-8,h-8);
  if(F.state==='burn'){F.t+=dt;if(F.t<0.6){ctx.fillStyle=rgba(C.ign,0.35*(1-F.t/0.6));ctx.fillRect(5,5,w-10,h-10);}}
  const sp=RM?0:1;
  for(const m of F.mol){if(m.type==='x'&&F.state==='burn'&&F.t>0.4)continue;
    m.x+=m.vx*dt*sp;m.y+=m.vy*dt*sp;if(m.x<0.03||m.x>0.97)m.vx*=-1;if(m.y<0.05||m.y>0.95)m.vy*=-1;m.x=clamp(m.x,0.03,0.97);m.y=clamp(m.y,0.05,0.95);
    const x=8+m.x*(w-16),y=8+m.y*(h-16);
    if(m.type==='f'){ctx.fillStyle=C.ign;ctx.beginPath();ctx.arc(x,y,6,0,7);ctx.fill();}
    else if(m.type==='o'||(m.type==='x'&&!(F.state==='burn'&&F.t>0.4))){ctx.fillStyle=m.type==='x'?rgba(C.ign,0.8):C.afr;ctx.beginPath();ctx.arc(x-3,y,3.4,0,7);ctx.arc(x+3,y,3.4,0,7);ctx.fill();}
    else if(m.type==='p'){ctx.fillStyle=F.state==='burn'&&F.t<0.4?C.ign:C.muted;ctx.beginPath();ctx.arc(x,y,5,0,7);ctx.fill();ctx.beginPath();ctx.arc(x+9,y+4,4,0,7);ctx.fill();}}
  label(ctx,T("● benzin"),12,h-12,C.ign,'left','bottom',12);label(ctx,T("●● oxigén"),70,h-12,C.afr,'left','bottom',12);label(ctx,T("● égéstermék"),138,h-12,C.muted,'left','bottom',12);}
function drawLam(){const cv=$('cLam');if(!cv.offsetParent||!F.s)return;const{ctx,w,h}=prep(cv);const pad={l:40,r:40,t:18,b:24};const{N,M,lam,o}=F.s;
  const xs=[],ts=[],es=[];for(let l=0.70;l<=1.401;l+=0.01){const e=opFix(N,M,14.7*l);xs.push(l);ts.push(e.T);es.push(e.egt);}
  const tmax=Math.max(...ts)*1.15,tmin=Math.min(0,Math.min(...ts));const e0=Math.min(...es)-30,e1=Math.max(...es)+30;
  const{X,Y}=axes(ctx,w,h,pad,0.7,1.4,tmin,tmax,[0.7,0.8,0.9,1.0,1.1,1.2,1.3,1.4],niceTicks(tmin,tmax,4),'lambda','Nm','EGT °C',v=>v.toFixed(1).replace('.',DEC));
  const EY=v=>h-pad.b-(v-e0)/(e1-e0)*(h-pad.t-pad.b);rightTicks(ctx,w,pad,niceTicks(e0,e1,4),EY);
  const band=(a,b,col,txt)=>{ctx.fillStyle=col;ctx.fillRect(X(a),pad.t,X(b)-X(a),h-pad.t-pad.b);if(txt)label(ctx,txt,(X(a)+X(b))/2,pad.t+12,C.ink,'center','middle',11);};
  band(0.86,0.88,rgba(C.ign,0.18),T("max nyomaték"));band(0.99,1.01,rgba(C.good,0.25),T("kat."));band(1.25,1.4,rgba(C.bad,0.08),'');label(ctx,T("gyújtáskimaradás"),X(1.325),pad.t+12,C.bad,'center','middle',11);
  line(ctx,xs.map((x,i)=>[X(x),EY(es[i])]),C.muted,1.5,[4,3]);line(ctx,xs.map((x,i)=>[X(x),Y(ts[i])]),C.ign,2.6);
  ctx.strokeStyle=C.ink;ctx.setLineDash([2,3]);ctx.beginPath();ctx.moveTo(X(lam),pad.t);ctx.lineTo(X(lam),h-pad.b);ctx.stroke();ctx.setLineDash([]);
  dot(ctx,X(lam),Y(o.T),6,C.ign);label(ctx,`${o.T.toFixed(0)} Nm`,X(lam)+(lam>1.2?-9:9),Y(o.T)+16,C.ink,lam>1.2?'right':'left');}
function catEff(l){return{co:10+89/(1+Math.exp(-(l-0.990)/0.004)),hc:20+78/(1+Math.exp(-(l-0.988)/0.006)),nox:8+90/(1+Math.exp((l-1.006)/0.004))};}
function drawCat(){const cv=$('cCat');if(!cv.offsetParent||!F.s)return;const{ctx,w,h}=prep(cv);const pad={l:40,r:12,t:18,b:24};const lam=F.s.lam;
  const{X,Y}=axes(ctx,w,h,pad,0.95,1.05,0,100,[0.95,0.97,0.99,1.01,1.03,1.05],[0,25,50,75,100],T("lambda (nagyítva)"),'%',null,v=>v.toFixed(2).replace('.',DEC));
  ctx.fillStyle=rgba(C.good,0.18);ctx.fillRect(X(0.995),pad.t,X(1.005)-X(0.995),h-pad.t-pad.b);
  const cols={co:C.cam,hc:C.warn,nox:C.exh};for(const k of['co','hc','nox']){const pts=[];for(let l=0.95;l<=1.0501;l+=0.001)pts.push([X(l),Y(catEff(l)[k])]);line(ctx,pts,cols[k],2.2);}
  if(lam>=0.95&&lam<=1.05){ctx.strokeStyle=C.ink;ctx.setLineDash([2,3]);ctx.beginPath();ctx.moveTo(X(lam),pad.t);ctx.lineTo(X(lam),h-pad.b);ctx.stroke();ctx.setLineDash([]);
    const c=catEff(lam);label(ctx,T("λ {0} · legrosszabb: {1}%",lam.toFixed(2).replace('.',DEC),Math.round(Math.min(c.co,c.hc,c.nox))),X(lam)+(lam>1.0?-8:8),pad.t+14,C.ink,lam>1.0?'right':'left','middle',12);}
  else label(ctx,lam<0.95?T("← λ a skálán kívül (dús): CO és HC nem alakul át"):T("λ a skálán kívül (szegény): NOx nem alakul át →"),w/2,pad.t+14,C.bad,'center','middle',12);}
$('f-lam').oninput=updFuel;$('f-wot').onclick=()=>{F.mode='wot';updFuel();};$('f-cru').onclick=()=>{F.mode='cru';updFuel();};$('f-burn').onclick=burn;


// =========================== közös: égés és hengernyomás
function withEnv(o,fn){const s={oct:ENV.oct,iat:ENV.iat};Object.assign(ENV,o);try{return fn();}finally{Object.assign(ENV,s);}}
const GEO=(()=>{const B=0.086,S=0.086,r=S/2,l=0.145,A=Math.PI*B*B/4,Vd=A*S,Vc=Vd/10;
  return{r,l,A,Vd,Vc,V:t=>{const a=t*Math.PI/180;return Vc+A*(r+l-(r*Math.cos(a)+Math.sqrt(l*l-r*r*Math.sin(a)**2)));},
    s:t=>{const a=t*Math.PI/180;return r+l-(r*Math.cos(a)+Math.sqrt(l*l-r*r*Math.sin(a)**2));}};})();
function burnDur(N,MAP,lam){const m=MAP/100,egr=egrOf(N,m,0,0);return(5+mbtOf(N,m,egr,lam))/0.58;}
function wiebe(t,ts,dur){return t<ts?0:1-Math.exp(-5*Math.pow((t-ts)/dur,3));}
function cylP(N,MAP,adv,lam){const dur=burnDur(N,MAP,lam),ts=-adv,Q=1250*MAP/100*Math.min(1,1/lam),g=1.32;
  let p=MAP*950,pm=p;const out=[];
  for(let t=-180;t<=180;t+=0.5){const v=GEO.V(t),dV=GEO.V(t+0.5)-v,dQ=Q*(wiebe(t+0.5,ts,dur)-wiebe(t,ts,dur));
    out.push({t,p:p/1e5,pm:pm/1e5,x:wiebe(t,ts,dur)});p+=((g-1)*dQ-g*p*dV)/v;pm+=(-g*pm*dV)/v;}
  return{out,dur,ts};}

// =========================== 5. FEJEZET
const G5={th:-50,play:!RM};
function g5(){const N=+$('g-rpm').value,MAP=+$('g-map').value,adv=+$('g-adv').value,afr=idealAfr(MAP),lam=afr/14.7;
  return withEnv({oct:300},()=>{const o=evalPt(N,MAP,adv,afr,0,0);const cyl=cylP(N,MAP,adv,lam);
    const sw=[];for(let a=0;a<=50;a+=0.5){const e=evalPt(N,MAP,a,afr,0,0);sw.push([a,e.T,e.egt]);}
    const best=evalPt(N,MAP,o.mbt,afr,0,0);return{N,MAP,adv,afr,lam,o,cyl,sw,best};});}
function updG5(){const s=g5();G5.s=s;const{N,MAP,adv,o,cyl,best}=s;
  $('g-advv').innerHTML=T("{0} <small>° FHP előtt</small>",fmt(adv,1));$('g-rpmv').innerHTML=`${N} <small>1/min</small>`;$('g-mapv').innerHTML=`${MAP} <small>kPa</small>`;
  const pk=cyl.out.filter(q=>q.t>-60&&q.t<120).reduce((a,q)=>q.p>a.p?q:a);const c50=cyl.out.find(q=>q.x>=0.5);
  $('g-tiles').innerHTML=tile(T("Nyomaték"),fmt(o.T,0),'Nm',T("az MBT-n elérhető {0}%-a",fmt(o.T/best.T*100,1)))+tile('MBT',fmt(o.mbt,1),'°',adv<o.mbt-1?T("{0}°-kal késő vagy",fmt(o.mbt-adv,1)):adv>o.mbt+1?T("{0}°-kal korai vagy",fmt(adv-o.mbt,1)):T("eltaláltad"))+
    tile(T("Nyomáscsúcs"),fmt(pk.p,0),'bar',`${fmt(pk.t,0)}° ${pk.t>=0?T("FHP után"):T("FHP előtt")}`)+tile(T("Fele elégett"),c50?fmt(c50.t,0):'–','°',c50?(c50.t>=0?T("FHP után"):T("FHP előtt")):'')+
    tile(T("Égés hossza"),fmt(cyl.dur,0),'°',`${fmt(cyl.dur/(6*N)*1000,1)} ms`)+tile('EGT',fmt(o.egt,0),'°C',T("kipufogógáz"));
  drawPT();drawGS();}
function drawPT(){const cv=$('cPT');if(!cv.offsetParent||!G5.s)return;const{ctx,w,h}=prep(cv);const pad={l:40,r:12,t:18,b:24};const{cyl,adv}=G5.s;
  const D=cyl.out.filter(q=>q.t>=-60&&q.t<=100);const pmax=Math.max(40,...D.map(q=>q.p))*1.12;
  const{X,Y}=axes(ctx,w,h,pad,-60,100,0,pmax,[-60,-40,-20,0,20,40,60,80,100],niceTicks(0,pmax,5),T("forgattyúszög °"),'bar');
  for(const q of D){if(q.p-q.pm<0.3)continue;ctx.fillStyle=q.t<0?rgba(C.bad,0.22):rgba(C.good,0.2);ctx.fillRect(X(q.t)-1,Y(q.p),X(q.t+0.5)-X(q.t)+1.5,Y(q.pm)-Y(q.p));}
  line(ctx,D.map(q=>[X(q.t),Y(q.pm)]),C.muted,1.4,[4,3]);line(ctx,D.map(q=>[X(q.t),Y(q.p)]),C.ign,2.6);
  ctx.strokeStyle=C.ink;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(X(0),pad.t);ctx.lineTo(X(0),h-pad.b);ctx.stroke();label(ctx,T("FHP"),X(0)+4,pad.t+10,C.ink,'left','middle',12);
  const sx=X(-adv);ctx.strokeStyle=C.ign;ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(sx,pad.t);ctx.lineTo(sx,h-pad.b);ctx.stroke();ctx.setLineDash([]);label(ctx,T("szikra"),sx-4,pad.t+10,C.ign,'right','middle',12);
  const pk=D.reduce((a,q)=>q.p>a.p?q:a);dot(ctx,X(pk.t),Y(pk.p),5,C.ign);label(ctx,`${pk.p.toFixed(0)} bar`,X(pk.t)+8,Y(pk.p)-4,C.ink,'left','bottom',12);
  const t=G5.th;if(t>=-60&&t<=100){ctx.strokeStyle=rgba(C.afr,0.9);ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(X(t),pad.t);ctx.lineTo(X(t),h-pad.b);ctx.stroke();}}
function drawFlame(){const cv=$('cFlame');if(!cv.offsetParent||!G5.s)return;const{ctx,w,h}=prep(cv);const{cyl}=G5.s;const t=G5.th;
  const bw=Math.min(w-40,150),cx=w/2,x0=cx-bw/2,top=30,k=bw/86,stroke=86*k,clr=7*k;
  const sPos=GEO.s(t)*1000*k;const pTop=top+clr+sPos;
  ctx.fillStyle=C['metal'];ctx.fillRect(x0-8,top,8,clr+stroke+60);ctx.fillRect(x0+bw,top,8,clr+stroke+60);ctx.fillStyle=C['metal-2'];ctx.fillRect(x0-8,top-14,bw+16,14);
  ctx.save();ctx.beginPath();ctx.rect(x0,top,bw,pTop-top);ctx.clip();ctx.fillStyle=rgba(C.afr,0.28);ctx.fillRect(x0,top,bw,pTop-top);
  const x=wiebe(t,cyl.ts,cyl.dur);if(x>0){const R=Math.sqrt(x)*Math.hypot(bw/2,pTop-top)*1.05;const gr=ctx.createRadialGradient(cx,top,0,cx,top,Math.max(1,R));
    gr.addColorStop(0,rgba(C.ign,0.85));gr.addColorStop(0.85,rgba(C.ign,0.6));gr.addColorStop(1,rgba(C.warn,0.9));ctx.fillStyle=gr;ctx.beginPath();ctx.arc(cx,top,R,0,7);ctx.fill();}
  ctx.restore();
  ctx.fillStyle=C['metal-3'];ctx.fillRect(cx-4,top-22,8,14);
  if(t>=cyl.ts&&t<cyl.ts+6){ctx.strokeStyle=C.ign;ctx.lineWidth=2;for(let i=0;i<8;i++){const a=i*Math.PI/4;ctx.beginPath();ctx.moveTo(cx+Math.cos(a)*3,top+4+Math.sin(a)*3);ctx.lineTo(cx+Math.cos(a)*11,top+4+Math.sin(a)*11);ctx.stroke();}}
  ctx.fillStyle=C.metal;ctx.fillRect(x0+1,pTop,bw-2,40);ctx.strokeStyle=C['metal-3'];for(const r of[5,9]){ctx.beginPath();ctx.moveTo(x0+1,pTop+r);ctx.lineTo(x0+bw-1,pTop+r);ctx.stroke();}
  label(ctx,`${t<0?Math.abs(Math.round(t))+T("° FHP előtt"):t===0?T("FHP"):Math.round(t)+T("° FHP után")}`,cx,h-30,C.ink,'center','middle',16);
  label(ctx,T("elégett: {0}%",Math.round(x*100)),cx,h-10,C.muted,'center','middle',13);}
function drawGS(){const cv=$('cGS');if(!cv.offsetParent||!G5.s)return;const{ctx,w,h}=prep(cv);const pad={l:40,r:44,t:18,b:24};const{sw,adv,o}=G5.s;
  const ts=sw.map(q=>q[1]);let t0=Math.min(...ts),t1=Math.max(...ts);const rg=Math.max(10,t1-t0);t0-=rg*0.08;t1+=rg*0.12;
  const{X,Y}=axes(ctx,w,h,pad,0,50,t0,t1,[0,10,20,30,40,50],niceTicks(t0,t1,4),T("előgyújtás °"),'Nm','EGT °C');
  const e0=Math.min(...sw.map(q=>q[2]))-20,e1=Math.max(...sw.map(q=>q[2]))+20;const EY=v=>h-pad.b-(v-e0)/(e1-e0)*(h-pad.t-pad.b);rightTicks(ctx,w,pad,niceTicks(e0,e1,3),EY);
  line(ctx,sw.map(q=>[X(q[0]),EY(q[2])]),C.muted,1.3,[4,3]);line(ctx,sw.map(q=>[X(q[0]),Y(q[1])]),C.ign,2.6);
  const mx=X(o.mbt);ctx.strokeStyle=C.ink;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(mx,pad.t);ctx.lineTo(mx,h-pad.b);ctx.stroke();ctx.setLineDash([]);label(ctx,`MBT ${fmt(o.mbt,1)}°`,mx+4,h-pad.b-8,C.ink,'left','bottom',12);
  dot(ctx,X(adv),Y(o.T),6,C.ign);}
function tickG5(dt){if(G5.play){G5.th+=dt*(RM?0:45);if(G5.th>100)G5.th=-60;}drawFlame();drawPT();}
$('g-play').onclick=()=>{G5.play=!G5.play;$('g-play').textContent=G5.play?T("Szünet"):T("Lejátszás");$('g-play').setAttribute('aria-pressed',G5.play);};
$('g-mbt').onclick=()=>{$('g-adv').value=Math.round(G5.s.o.mbt*2)/2;updG5();};
for(const id of['g-adv','g-rpm','g-map'])$(id).oninput=updG5;

// =========================== 6. FEJEZET
const K6={th:-40,play:!RM,spots:[]};
for(let i=0;i<4;i++){const a=Math.random()*Math.PI*2;K6.spots.push({a,r:0.78+Math.random()*0.15});}
function k6(){const N=+$('k-rpm').value,MAP=+$('k-map').value,adv=+$('k-adv').value,lam=+$('k-lam').value,iat=+$('k-iat').value,oct=+$('k-oct').value;
  return withEnv({oct,iat},()=>{const o=evalPt(N,MAP,adv,14.7*lam,0,0);const cyl=cylP(N,MAP,adv,lam);
    const sw=[];for(let a=0;a<=50;a+=0.5)sw.push([a,evalPt(N,MAP,a,14.7*lam,0,0).T]);
    const grid=[];for(let M=30;M<=100;M+=5)for(let n=1000;n<=7000;n+=250){const m=M/100,l=idealAfr(M)/14.7,egr=egrOf(n,m,0,0);grid.push([n,M,mbtOf(n,m,egr,l)-(klOf(n,m,egr,l,0)-2)]);}
    return{N,MAP,adv,lam,iat,oct,o,cyl,sw,grid};});}
function updK6(){const s=k6();K6.s=s;const{N,MAP,adv,lam,iat,o,cyl}=s;
  $('k-advv').innerHTML=`${fmt(adv,1)} <small>°</small>`;$('k-rpmv').innerHTML=`${N} <small>1/min</small>`;$('k-mapv').innerHTML=`${MAP} <small>kPa</small>`;
  $('k-lamv').innerHTML=`${fmt(lam,2)} <small>AFR ${fmt(lam*14.7,1)}</small>`;$('k-iatv').innerHTML=`${iat} <small>°C</small>`;
  const kn=o.kn;s.xk=kn>0?clamp(0.92-0.06*kn,0.4,0.92):2;const kp=cyl.out.find(q=>q.x>=s.xk);s.tk=kp?kp.t:999;
  const safe=Math.min(o.mbt,o.kl-2);const st=kn>3?['bad',T("Erős kopogás")]:kn>0?['bad',T("Kopog")]:kn>-2?['warn',T("Határon")]:['good',T("Nincs kopogás")];
  $('k-tiles').innerHTML=tile(T("Állapot"),`<span style="color:var(--${st[0]})">${st[1]}</span>`,'',kn>0?T("{0}°-kal a határ fölött",fmt(kn,1)):T("tartalék {0}°",fmt(-kn,1)))+
    tile(T("Kopogási határ"),fmt(o.kl,1),'°',T("e fölött kopog"))+tile('MBT',fmt(o.mbt,1),'°',T("legjobb nyomaték"))+tile(T("Javasolt gyújtás"),fmt(safe,1),'°',o.mbt>o.kl-2?T("kopogáskorlátos"):T("MBT-korlátos"))+tile(T("Nyomaték"),fmt(o.T,0),'Nm','');
  drawKS();drawKM();}
function drawTop(){const cv=$('cTop');if(!cv.offsetParent||!K6.s)return;const{ctx,w,h}=prep(cv);const{cyl,xk,tk}=K6.s;const t=K6.th;
  const cx=w/2,cy=h/2-8,R=Math.min(w/2-16,h/2-30);
  ctx.fillStyle=C['metal-2'];ctx.beginPath();ctx.arc(cx,cy,R+10,0,7);ctx.fill();ctx.fillStyle=rgba(C.afr,0.3);ctx.beginPath();ctx.arc(cx,cy,R,0,7);ctx.fill();
  ctx.fillStyle=C['metal-3'];[[-0.45,-0.45],[0.45,-0.45],[-0.45,0.45],[0.45,0.45]].forEach(([a,b])=>{ctx.globalAlpha=0.35;ctx.beginPath();ctx.arc(cx+a*R,cy+b*R,R*0.28,0,7);ctx.fill();});ctx.globalAlpha=1;
  const x=wiebe(t,cyl.ts,cyl.dur);const knocked=t>=tk;
  ctx.save();ctx.beginPath();ctx.arc(cx,cy,R,0,7);ctx.clip();
  if(knocked){const f=clamp((t-tk)/4,0,1);ctx.fillStyle=rgba(C.ign,0.75);ctx.beginPath();ctx.arc(cx,cy,R*Math.sqrt(Math.min(x,xk)),0,7);ctx.fill();
    ctx.fillStyle=rgba(C.bad,0.85);for(const s of K6.spots){ctx.beginPath();ctx.arc(cx+Math.cos(s.a)*s.r*R,cy+Math.sin(s.a)*s.r*R,R*(0.08+0.6*f),0,7);ctx.fill();}
    for(let i=0;i<3;i++){const rr=((t-tk)*R/6+i*R/3)%(R*1.1);ctx.strokeStyle=rgba(C.ink,Math.max(0,0.6-(t-tk)/40));ctx.lineWidth=2;ctx.beginPath();ctx.arc(cx,cy,rr,0,7);ctx.stroke();}}
  else if(x>0){const r=R*Math.sqrt(x);const gr=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.max(1,r));gr.addColorStop(0,rgba(C.ign,0.8));gr.addColorStop(0.9,rgba(C.ign,0.6));gr.addColorStop(1,rgba(C.warn,0.95));
    ctx.fillStyle=gr;ctx.beginPath();ctx.arc(cx,cy,r,0,7);ctx.fill();
    if(x>0.25){ctx.setLineDash([3,3]);ctx.strokeStyle=C.muted;ctx.lineWidth=1;ctx.beginPath();ctx.arc(cx,cy,(r+R)/2,0,7);ctx.stroke();ctx.setLineDash([]);}}
  ctx.restore();ctx.fillStyle=C.ink;ctx.beginPath();ctx.arc(cx,cy,4,0,7);ctx.fill();
  const msg=knocked?T("Kopogás: a véggáz magától begyulladt"):x<=0?T("szikrára vár"):x<0.25?T("a láng elindul a gyertyától"):T("a láng összenyomja a széleken a véggázt");
  label(ctx,msg,cx,h-14,knocked?C.bad:C.ink,'center','middle',14);
  label(ctx,`${t<0?Math.abs(Math.round(t))+T("° FHP előtt"):Math.round(t)+T("° FHP után")}`,cx,14,C.muted,'center','middle',12);}
function knockOsc(t,s){if(t<s.tk)return 0;const per=6*s.N/6500,A=Math.min(22,3+3*s.o.kn);return A*Math.exp(-(t-s.tk)/18)*Math.sin(2*Math.PI*(t-s.tk)/per);}
function drawKP(){const cv=$('cKP');if(!cv.offsetParent||!K6.s)return;const{ctx,w,h}=prep(cv);const pad={l:40,r:12,t:18,b:22};const s=K6.s;
  const D=s.cyl.out.filter(q=>q.t>=-40&&q.t<=70);const P=D.map(q=>q.p+knockOsc(q.t,s));const pmax=Math.max(40,...P)*1.1;
  const{X,Y}=axes(ctx,w,h,pad,-40,70,0,pmax,[-40,-20,0,20,40,60],niceTicks(0,pmax,4),T("forgattyúszög °"),'bar');
  line(ctx,D.map((q,i)=>[X(q.t),Y(P[i])]),s.o.kn>0?C.bad:C.ign,2);
  ctx.strokeStyle=C.ink;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(X(0),pad.t);ctx.lineTo(X(0),h-pad.b);ctx.stroke();
  const t=K6.th;ctx.strokeStyle=rgba(C.afr,0.9);ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(X(t),pad.t);ctx.lineTo(X(t),h-pad.b);ctx.stroke();
  if(s.o.kn>0&&s.tk<70)label(ctx,T("nyomáshullám"),X(s.tk)+6,pad.t+12,C.bad,'left','middle',12);}
function drawSens(){const cv=$('cSens');if(!cv.offsetParent||!K6.s)return;const{ctx,w,h}=prep(cv);const s=K6.s;const pad={l:40,r:12};
  label(ctx,T("KOPOGÁSÉRZÉKELŐ"),pad.l,10,C.muted,'left','middle',11);const mid=h/2+6,X=t=>pad.l+(t+40)/110*(w-pad.l-pad.r);
  ctx.strokeStyle=C.line;ctx.beginPath();ctx.moveTo(pad.l,mid);ctx.lineTo(w-pad.r,mid);ctx.stroke();
  ctx.strokeStyle=s.o.kn>0?C.bad:C.muted;ctx.lineWidth=1.3;ctx.beginPath();
  for(let t=-40;t<=Math.min(70,K6.th);t+=0.25){const noise=Math.sin(t*7.3)*1.2+Math.sin(t*13.1)*0.8;const v=noise+(t>=s.tk?knockOsc(t,s)*1.4:0);const y=mid-v*1.4;t===-40?ctx.moveTo(X(t),y):ctx.lineTo(X(t),y);}ctx.stroke();}
function drawKS(){const cv=$('cKS');if(!cv.offsetParent||!K6.s)return;const{ctx,w,h}=prep(cv);const pad={l:40,r:12,t:18,b:24};const{sw,o,adv}=K6.s;
  const ts=sw.map(q=>q[1]);let t0=Math.min(...ts),t1=Math.max(...ts);const rg=Math.max(10,t1-t0);t0-=rg*0.08;t1+=rg*0.12;
  const{X,Y}=axes(ctx,w,h,pad,0,50,t0,t1,[0,10,20,30,40,50],niceTicks(t0,t1,4),T("előgyújtás °"),'Nm');
  const kx=X(clamp(o.kl,0,50));ctx.fillStyle=rgba(C.bad,0.13);ctx.fillRect(kx,pad.t,w-pad.r-kx,h-pad.t-pad.b);
  if(o.kl<50){ctx.strokeStyle=C.bad;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(kx,pad.t);ctx.lineTo(kx,h-pad.b);ctx.stroke();label(ctx,T("kopogási határ {0}°",fmt(o.kl,1)),kx+(kx>w-150?-4:4),pad.t+10,C.bad,kx>w-150?'right':'left','middle',12);}
  const mx=X(clamp(o.mbt,0,50));ctx.strokeStyle=C.ink;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(mx,pad.t);ctx.lineTo(mx,h-pad.b);ctx.stroke();ctx.setLineDash([]);label(ctx,`MBT ${fmt(o.mbt,1)}°`,mx-4,h-pad.b-8,C.ink,'right','bottom',12);
  line(ctx,sw.map(q=>[X(q[0]),Y(q[1])]),C.ign,2.6);dot(ctx,X(adv),Y(o.T),6,o.kn>0?C.bad:C.ign);}
function drawKM(){const cv=$('cKM');if(!cv.offsetParent||!K6.s)return;const{ctx,w,h}=prep(cv);const pad={l:40,r:12,t:18,b:24};const{grid,N,MAP}=K6.s;
  const{X,Y}=axes(ctx,w,h,pad,875,7125,27.5,102.5,[1000,2000,3000,4000,5000,6000,7000],[30,40,50,60,70,80,90,100],'1/min','MAP kPa');
  const cw=X(1125)-X(875),ch=Y(30)-Y(35);
  for(const[n,M,d]of grid){ctx.fillStyle=d<=0?rgba(C.good,0.28):rgba(C.warn,clamp(0.25+d/14,0.25,0.95));ctx.fillRect(X(n)-cw/2,Y(M)-ch/2,cw+0.5,ch+0.5);
    if(d>0&&(n%1000===0)&&M%10===0)label(ctx,`−${Math.round(d)}`,X(n),Y(M),C.ink,'center','middle',10);}
  ctx.strokeStyle=C.ink;ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(X(N),Y(MAP),7,0,7);ctx.stroke();}
function tickK6(dt){if(K6.play){K6.th+=dt*(RM?0:30);if(K6.th>70)K6.th=-40;}drawTop();drawKP();drawSens();}
$('k-play').onclick=()=>{K6.play=!K6.play;$('k-play').textContent=K6.play?T("Szünet"):T("Lejátszás");$('k-play').setAttribute('aria-pressed',K6.play);};
$('k-safe').onclick=()=>{const o=K6.s.o;$('k-adv').value=Math.round(Math.min(o.mbt,o.kl-2)*2)/2;updK6();};
for(const id of['k-adv','k-rpm','k-map','k-lam','k-iat'])$(id).oninput=updK6;$('k-oct').onchange=updK6;

// =========================== 7. FEJEZET
const R7=[1000,2500,4000,5500,7000],M7=[30,50,75,100];
const base7=()=>M7.map(M=>R7.map(N=>Math.round((12+3.2*N/1000+22*(1-M/100))*2)/2));
const ideal7=(N,M)=>idealAdv(N,M,idealAfr(M),0,0);
const idealRaw7=(N,M)=>{const m=M/100,l=idealAfr(M)/14.7,egr=egrOf(N,m,0,0);return Math.min(mbtOf(N,m,egr,l),klOf(N,m,egr,l,0)-2);};
let T7={tb:base7(),sel:[3,1],err:false,anim:null};
try{const j=JSON.parse(localStorage.getItem('motor-tanfolyam-t7')||'null');if(j&&j.length===4&&j[0].length===5)T7.tb=j;}catch(e){}
const save7=()=>{try{localStorage.setItem('motor-tanfolyam-t7',JSON.stringify(T7.tb));}catch(e){}};
function look7(N,M){const[r0,r1,fr]=axPos(R7,N),[m0,m1,fm]=axPos(M7,M);const t=T7.tb;
  const cells=[[m0,r0,(1-fr)*(1-fm)],[m0,r1,fr*(1-fm)],[m1,r0,(1-fr)*fm],[m1,r1,fr*fm]];
  const agg={};for(const[a,b,wt]of cells){const k=a+','+b;agg[k]=(agg[k]||0)+wt;}
  return{v:cells.reduce((s,[a,b,wt])=>s+t[a][b]*wt,0),agg,fr,fm,r0,r1,m0,m1};}
function axPos(ax,v){const L=ax.length;if(v<=ax[0])return[0,0,0];if(v>=ax[L-1])return[L-1,L-1,0];let i=0;while(v>=ax[i+1])i++;return[i,i+1,(v-ax[i])/(ax[i+1]-ax[i])];}
function updT7(){const N=+$('m-rpm').value,M=+$('m-map').value;$('m-rpmv').innerHTML=`${N} <small>1/min</small>`;$('m-mapv').innerHTML=`${M} <small>kPa</small>`;
  const L=look7(N,M);const id=idealRaw7(N,M);
  let h='<thead><tr><th style="text-align:right">kPa \\ 1/min</th>'+R7.map(r=>`<th style="text-align:center">${r}</th>`).join('')+'</tr></thead><tbody>';
  for(let mi=M7.length-1;mi>=0;mi--){h+=`<tr><th style="text-align:right">${M7[mi]}</th>`;
    for(let ri=0;ri<R7.length;ri++){const v=T7.tb[mi][ri],wt=L.agg[mi+','+ri],sel=T7.sel[0]===mi&&T7.sel[1]===ri,d=v-ideal7(R7[ri],M7[mi]);
      const hue=215-205*clamp((v-5)/40,0,1);
      h+=`<td data-m="${mi}" data-r="${ri}" style="cursor:pointer;font-size:15px;background:hsla(${hue},75%,50%,${wt?0.45:0.22});${sel?'outline:2px solid var(--ink);outline-offset:-2px;':''}${wt?'font-weight:700;':''}">${fmt(v,1)}`+
        (wt?`<div style="font-size:11px;color:var(--ink)">${Math.round(wt*100)}%</div>`:'')+(T7.err&&Math.abs(d)>=0.5?`<div style="font-size:11px;color:${Math.abs(d)>1?'var(--bad)':'var(--muted)'}">${d>0?'+':''}${fmt(d,1)}</div>`:'')+`</td>`;}h+='</tr>';}
  $('m-tbl').innerHTML=h+'</tbody>';
  $('m-tbl').querySelectorAll('td').forEach(td=>td.onclick=()=>{T7.sel=[+td.dataset.m,+td.dataset.r];updT7();});
  const parts=Object.entries(L.agg).filter(([,wt])=>wt>0.001).map(([k,wt])=>{const[a,b]=k.split(',').map(Number);return`${Math.round(wt*100)}% × ${fmt(T7.tb[a][b],1)}°`;});
  let err=L.v-id;if(Math.abs(err)<0.05)err=0;
  $('m-read').innerHTML=T("<div class=\"lab\">Az ECU most ezt olvassa ki</div><div class=\"name\">{0}°</div><div class=\"meta\">{1}</div>",fmt(L.v,1),parts.join(' + '))+
    T("<p>Ideális ebben a pontban: <b>{0}°</b>. Eltérés: <b style=\"color:{1}\">{2}{3}°</b>{4}.</p>",fmt(id,1),Math.abs(err)>2?'var(--bad)':Math.abs(err)>1?'var(--warn)':'var(--good)',err>0?'+':'',fmt(err,1),err>2?T(" (túl korai, kopogásveszély)"):err<-2?T(" (túl késő, nyomatékveszteség)"):'');
  let ok=0;for(let mi=0;mi<4;mi++)for(let ri=0;ri<5;ri++)if(Math.abs(T7.tb[mi][ri]-ideal7(R7[ri],M7[mi]))<=1)ok++;
  $('m-task').innerHTML=T("<div class=\"lab\">Feladat</div><p style=\"margin-top:4px\">Állítsd be mind a 20 cellát az ideális érték ±1°-os környezetébe. Az <b>Eltérés mutatása</b> gomb segít.</p><div class=\"meta\" style=\"font-size:14px;color:{0}\">{1} / 20 cella rendben{2}</div>",ok===20?'var(--good)':'var(--ink)',ok,ok===20?T(" · Kész! Most nézd meg a grafikonon, hol marad mégis hiba a cellák között."):'');
  $('m-selinfo').textContent=T("kijelölve: {0}/min, {1} kPa",R7[T7.sel[1]],M7[T7.sel[0]]);
  requestAnimationFrame(()=>{const wrap=$('m-wrap'),c=(mi,ri)=>wrap.querySelector(`td[data-m="${mi}"][data-r="${ri}"]`);const a=c(L.m0,L.r0),b=c(L.m1,L.r1);if(!a||!b)return;
    const cx=x=>x.offsetLeft+x.offsetWidth/2,cy=x=>x.offsetTop+x.offsetHeight/2;$('m-cur').style.left=(cx(a)+(cx(b)-cx(a))*L.fr)+'px';$('m-cur').style.top=(cy(a)+(cy(b)-cy(a))*L.fm)+'px';});
  T7.N=N;T7.M=M;drawML();}
function drawML(){const cv=$('cML');if(!cv.offsetParent)return;const{ctx,w,h}=prep(cv);const pad={l:40,r:12,t:18,b:24};const M=T7.M;
  const id=[],tb=[];for(let n=1000;n<=7000;n+=50){id.push([n,idealRaw7(n,M)]);tb.push([n,look7(n,M).v]);}
  const all=[...id,...tb].map(q=>q[1]);const y0=Math.floor(Math.min(...all)/5)*5-2,y1=Math.ceil(Math.max(...all)/5)*5+2;
  const{X,Y}=axes(ctx,w,h,pad,1000,7000,y0,y1,R7,niceTicks(y0,y1,5),'1/min',T("előgyújtás °"));
  ctx.fillStyle=rgba(C.bad,0.12);ctx.beginPath();id.forEach(([n,v],i)=>i?ctx.lineTo(X(n),Y(v)):ctx.moveTo(X(n),Y(v)));for(let i=tb.length-1;i>=0;i--)ctx.lineTo(X(tb[i][0]),Y(tb[i][1]));ctx.closePath();ctx.fill();
  line(ctx,id.map(([n,v])=>[X(n),Y(v)]),C.muted,2,[5,3]);line(ctx,tb.map(([n,v])=>[X(n),Y(v)]),C.ign,2.6);
  for(const n of R7)dot(ctx,X(n),Y(look7(n,M).v),5,C.ign);
  ctx.strokeStyle=C.ink;ctx.setLineDash([2,3]);ctx.beginPath();ctx.moveTo(X(T7.N),pad.t);ctx.lineTo(X(T7.N),h-pad.b);ctx.stroke();ctx.setLineDash([]);
  label(ctx,`${M} kPa`,w-pad.r-4,pad.t+10,C.ink,'right','middle',13);}
function bump7(d){const[mi,ri]=T7.sel;T7.tb[mi][ri]=clamp(T7.tb[mi][ri]+d,0,50);save7();updT7();}
$('m-plus').onclick=()=>bump7(0.5);$('m-minus').onclick=()=>bump7(-0.5);
$('m-wrap').tabIndex=0;$('m-wrap').addEventListener('keydown',e=>{if(e.key==='+'||e.key==='='){bump7(0.5);e.preventDefault();}if(e.key==='-'){bump7(-0.5);e.preventDefault();}});
$('m-err').onclick=()=>{T7.err=!T7.err;$('m-err').setAttribute('aria-pressed',T7.err);updT7();};
let reset7=0;$('m-reset').onclick=()=>{if(Date.now()-reset7<4000){T7.tb=base7();save7();$('m-reset').textContent=T("Alapértékek");updT7();reset7=0;return;}reset7=Date.now();$('m-reset').textContent=T("Biztos? Kattints újra");setTimeout(()=>$('m-reset').textContent=T("Alapértékek"),4000);};
$('m-rpm').oninput=updT7;$('m-map').oninput=updT7;
const PATH7=[[0,1000,30],[1.2,1400,100],[5.5,6800,100],[6.5,3600,38],[9,2600,45],[11,2400,45],[12.5,1000,30]];
$('m-path').onclick=()=>{T7.anim={t:0};$('m-path').textContent=T("Lejátszás…");};
function tickT7(dt){if(!T7.anim)return;T7.anim.t+=dt;const t=T7.anim.t;let i=0;while(i<PATH7.length-2&&t>PATH7[i+1][0])i++;const a=PATH7[i],b=PATH7[i+1];const f=clamp((t-a[0])/(b[0]-a[0]),0,1);
  $('m-rpm').value=Math.round((a[1]+(b[1]-a[1])*f)/50)*50;$('m-map').value=Math.round(a[2]+(b[2]-a[2])*f);updT7();
  if(t>=PATH7[PATH7.length-1][0]){T7.anim=null;$('m-path').textContent=T("Útvonal lejátszása");}}


// =========================== 8. FEJEZET: VVT
const V8={th:-200,play:!RM};
const IV8=ci=>({open:-2-ci,dur:244}),EV8=ce=>({open:-233+ce,dur:236});
function lift8(t,v){const x=(t-v.open)/v.dur;return x>=0&&x<=1?Math.pow(Math.sin(Math.PI*x),1.4):0;}
function wot8(N,ci,ce){const afr=12.8;return evalPt(N,98,idealAdv(N,98,afr,ci,ce),afr,ci,ce);}
function updV8(){const ci=+$('v-ci').value,ce=+$('v-ce').value,N=+$('v-rpm').value;
  $('v-civ').innerHTML=T("{0} <small>° előre</small>",ci);$('v-cev').innerHTML=T("{0} <small>° késve</small>",ce);$('v-rpmv').innerHTML=`${N} <small>1/min</small>`;
  const o=wot8(N,ci,ce),o0=wot8(N,0,0);const iv=IV8(ci),ev=EV8(ce);const ivc=iv.open+iv.dur-180,ovl=Math.max(0,ev.open+ev.dur-iv.open);
  V8.s={ci,ce,N,o};
  $('v-tiles').innerHTML=tile(T("Töltési fok"),fmt(o.vf*100,1),'%',T("alapállásban {0}%",fmt(o0.vf*100,1)))+tile(T("Nyomaték"),fmt(o.T,0),'Nm',T("{0}{1} Nm az alapálláshoz",o.T>=o0.T?'+':'',fmt(o.T-o0.T,1)))+
    tile(T("Szívószelep zár"),fmt(ivc,0),'°',T("az alsó holtpont után"))+tile(T("Átfedés"),fmt(ovl,0),'°',T("mindkét szelep nyitva"))+
    tile(T("Legjobb szívó itt"),fmt(optI(N),0),'°',T("teljes gázon"))+tile(T("Kopogási határ"),fmt(o.kl,1),'°',T("alapállásban {0}°",fmt(o0.kl,1)));
  drawLift();drawVE8();}
function drawLift(){const cv=$('cLift');if(!cv.offsetParent||!V8.s)return;const{ctx,w,h}=prep(cv);const pad={l:34,r:12,t:28,b:24};const{ci,ce}=V8.s;
  const{X,Y}=axes(ctx,w,h,pad,-270,290,0,1.12,[-180,-90,0,90,180,270],[0,0.5,1],T("forgattyúszög °"),T("emelés"),null,v=>v===0?T("FHP"):v===-180||v===180?T("AHP"):v+'°');
  const iv=IV8(ci),ev=EV8(ce),iv0=IV8(0),ev0=EV8(0);
  ctx.fillStyle=rgba(C.warn,0.35);ctx.beginPath();let st=false;for(let t=-270;t<=290;t+=1){const m=Math.min(lift8(t,iv),lift8(t,ev));if(m>0.001){if(!st){ctx.moveTo(X(t),Y(0));st=true;}ctx.lineTo(X(t),Y(m));}}if(st){ctx.lineTo(X(ev.open+ev.dur),Y(0));ctx.closePath();ctx.fill();}
  const curve=(v,col,wd,dash)=>{const p=[];for(let t=-270;t<=290;t+=2)p.push([X(t),Y(lift8(t,v))]);line(ctx,p,col,wd,dash);};
  curve(ev0,rgba(C.exh,0.35),1.5,[4,3]);curve(iv0,rgba(C.afr,0.35),1.5,[4,3]);curve(ev,C.exh,2.6);curve(iv,C.afr,2.6);
  const ivc=iv.open+iv.dur;ctx.strokeStyle=C.afr;ctx.setLineDash([2,3]);ctx.beginPath();ctx.moveTo(X(ivc),Y(0));ctx.lineTo(X(ivc),pad.t);ctx.stroke();ctx.setLineDash([]);
  label(ctx,T("szívó zár: {0}° AHP után",Math.round(ivc-180)),X(ivc)+(X(ivc)>w-170?-4:4),pad.t-8,C.afr,X(ivc)>w-170?'right':'left','middle',12);
  label(ctx,T("kipufogás"),X(-90),Y(1.06),C.exh,'center','middle',13);label(ctx,T("szívás"),X(120),Y(1.06),C.afr,'center','middle',13);
  const t=((V8.th+270)%560+560)%560-270;ctx.strokeStyle=C.ink;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(X(t),pad.t);ctx.lineTo(X(t),h-pad.b);ctx.stroke();}
function lobe(ctx,cx,cy,r,nose,col){ctx.fillStyle=col;ctx.beginPath();for(let a=0;a<=Math.PI*2+0.01;a+=0.05){const d=Math.cos(a-nose);const rr=r+r*0.55*Math.pow(Math.max(0,d),4);const x=cx+Math.cos(a)*rr,y=cy+Math.sin(a)*rr;a?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();ctx.fill();
  ctx.fillStyle=C.panel;ctx.beginPath();ctx.arc(cx,cy,r*0.25,0,7);ctx.fill();}
function drawCams(){const cv=$('cCams');if(!cv.offsetParent||!V8.s)return;const{ctx,w,h}=prep(cv);const{ci,ce}=V8.s;const t=V8.th;
  const r=Math.min(30,w/10),cy=70,xs=[w*0.28,w*0.72];
  [[EV8(ce),C.exh,T("Kipufogó"),T("{0}° késve",ce)],[IV8(ci),C.afr,T("Szívó"),T("{0}° előre",ci)]].forEach(([v,col,name,ph],i)=>{const cx=xs[i];const L=lift8(((t+270)%560+560)%560-270,v);
    const mid=v.open+v.dur/2;const nose=Math.PI/2+((t-mid)/2)*Math.PI/180;
    ctx.strokeStyle=C.line;ctx.setLineDash([3,3]);ctx.beginPath();ctx.arc(cx,cy,r*1.7,0,7);ctx.stroke();ctx.setLineDash([]);
    lobe(ctx,cx,cy,r,nose,C['metal-2']);
    const vy=cy+r*1.6+L*r*0.55;ctx.fillStyle=col;ctx.fillRect(cx-3,vy,6,70);ctx.beginPath();ctx.moveTo(cx-20,vy+74);ctx.lineTo(cx+20,vy+74);ctx.lineTo(cx+6,vy+64);ctx.lineTo(cx-6,vy+64);ctx.closePath();ctx.fill();
    ctx.fillStyle=C['metal-3'];ctx.fillRect(cx-24,cy+r*1.6+70+4+ 6,48,4);
    label(ctx,name,cx,16,C.ink,'center','middle',15);label(ctx,ph,cx,h-12,col,'center','middle',14);});
  label(ctx,T("a bütyök fele olyan gyorsan forog, mint a főtengely"),w/2,h-32,C.muted,'center','middle',12);}
function drawVE8(){const cv=$('cVE8');if(!cv.offsetParent||!V8.s)return;const{ctx,w,h}=prep(cv);const pad={l:40,r:12,t:18,b:24};const{ci,ce,N}=V8.s;
  const base=[],mine=[],best=[];for(let n=1000;n<=7000;n+=100){base.push([n,wot8(n,0,0).vf*100]);mine.push([n,wot8(n,ci,ce).vf*100]);best.push([n,wot8(n,optI(n),optE(n)).vf*100]);}
  const{X,Y}=axes(ctx,w,h,pad,1000,7000,55,100,[1000,2000,3000,4000,5000,6000,7000],[60,70,80,90,100],'1/min','VE %');
  line(ctx,base.map(([n,v])=>[X(n),Y(v)]),C.muted,1.8,[5,3]);line(ctx,best.map(([n,v])=>[X(n),Y(v)]),C.ink,1.6,[1.5,3]);line(ctx,mine.map(([n,v])=>[X(n),Y(v)]),C.cam,2.6);
  dot(ctx,X(N),Y(wot8(N,ci,ce).vf*100),6,C.cam);}
function tickV8(dt){if(V8.play)V8.th+=dt*(RM?0:120);if(V8.th>290)V8.th=-270;drawCams();drawLift();}
for(const id of['v-ci','v-ce','v-rpm'])$(id).oninput=updV8;
$('v-best').onclick=()=>{const N=+$('v-rpm').value;$('v-ci').value=Math.round(optI(N));$('v-ce').value=Math.round(optE(N));updV8();};
$('v-zero').onclick=()=>{$('v-ci').value=0;$('v-ce').value=0;updV8();};

// =========================== 9. FEJEZET: átfedés, EGR
const X9={parts:[],cyc:[],acc:0};
function x9op(N,M,ci,ce){const afr=idealAfr(M);return evalPt(N,M,idealAdv(N,M,afr,ci,ce),afr,ci,ce);}
function updX9(){const ci=+$('x-ci').value,ce=+$('x-ce').value,N=+$('x-rpm').value,M=+$('x-map').value;
  $('x-civ').innerHTML=T("{0} <small>° előre</small>",ci);$('x-cev').innerHTML=T("{0} <small>° késve</small>",ce);$('x-rpmv').innerHTML=`${N} <small>1/min</small>`;$('x-mapv').innerHTML=`${M} <small>kPa</small>`;
  const o=x9op(N,M,ci,ce),o0=x9op(N,M,0,0);X9.s={ci,ce,N,M,o};
  const d=(a,b,dec,unit,better)=>{const v=a-b;if(Math.abs(v)<Math.pow(10,-dec)/2)return T("alapálláshoz képest nincs változás");const good=better==='low'?v<0:v>0;return T("<span style=\"color:var(--{0})\">{1}{2} {3}</span> az alapálláshoz",good?'good':'bad',v>0?'+':'',fmt(v,dec),unit);};
  $('x-tiles').innerHTML=tile(T("Belső EGR"),fmt(o.egr*100,1),'%',T("átfedés {0}°",fmt(5+ci+ce,0)))+
    tile(T("Fogyasztás (BSFC)"),o.bsfc?fmt(o.bsfc,0):'–',o.bsfc?'g/kWh':'',o.bsfc&&o0.bsfc?d(o.bsfc,o0.bsfc,0,'g/kWh','low'):'')+
    tile(T("Pumpálási veszteség"),fmt(o.pmep*15.915,1),'Nm',d(o.pmep*15.915,o0.pmep*15.915,1,'Nm','low'))+
    tile('MBT',fmt(o.mbt,1),'°',T("{0}{1}° az alapálláshoz",o.mbt>=o0.mbt?'+':'',fmt(o.mbt-o0.mbt,1)))+
    tile(T("Égés szórása (COV)"),`<span style="color:var(--${o.cov>5?'bad':o.cov>3?'warn':'good'})">${fmt(o.cov,1)}</span>`,'%',o.cov>5?T("ráz, rángat"):o.cov>3?T("érezhető"):T("nyugodt"))+
    tile(T("Nyomaték"),fmt(o.T,0),'Nm',T("azonos MAP-on"));
  $('x-maplab').textContent=M>=90?T("Nyomaték a két vezérlés függvényében (teljes gázon ez a cél)"):T("Fogyasztás (BSFC) a két vezérlés függvényében");
  drawBM();}
function drawBack(dt){const cv=$('cBack');if(!cv.offsetParent||!X9.s)return;const{ctx,w,h}=prep(cv);const{o,M}=X9.s;
  const cx=w/2,bw=Math.min(170,w*0.4),top=70,bot=h-30,x0=cx-bw/2;
  ctx.fillStyle=C['metal'];ctx.fillRect(x0-8,top,8,bot-top);ctx.fillRect(x0+bw,top,8,bot-top);
  ctx.fillStyle=C['metal-2'];ctx.fillRect(8,top-50,w-16,50);
  ctx.fillStyle=C.panel;ctx.fillRect(8,top-40,x0-8+bw*0.35,22);ctx.fillRect(x0+bw*0.65,top-40,w-16-(x0+bw*0.65)+8,22);
  ctx.fillRect(x0+bw*0.12,top-18,bw*0.26,18);ctx.fillRect(x0+bw*0.62,top-18,bw*0.26,18);
  ctx.fillStyle=C.panel;ctx.fillRect(x0,top,bw,bot-top);ctx.fillStyle=C.metal;ctx.fillRect(x0,bot-34,bw,34);
  label(ctx,T("SZÍVÓCSŐ · {0} kPa",M),12,top-56,C.afr,'left','bottom',12);label(ctx,T("KIPUFOGÓ · ~102 kPa"),w-12,top-56,C.exh,'right','bottom',12);
  const n=70,want=Math.round(n*o.egr);
  if(X9.parts.length!==n){X9.parts=[];for(let i=0;i<n;i++)X9.parts.push({x:Math.random(),y:Math.random(),g:i<want});}
  X9.parts.forEach((p,i)=>{p.g=i<want;p.x+=(Math.random()-0.5)*0.02*(RM?0:1);p.y+=(Math.random()-0.5)*0.02*(RM?0:1);p.x=clamp(p.x,0.03,0.97);p.y=clamp(p.y,0.03,0.97);
    ctx.fillStyle=p.g?C.exh:C.afr;ctx.globalAlpha=0.85;ctx.beginPath();ctx.arc(x0+6+p.x*(bw-12),top+6+p.y*(bot-top-46),3.2,0,7);ctx.fill();});ctx.globalAlpha=1;
  const flow=o.egr>0.04&&M<92?o.egr:0;X9.ph=((X9.ph||0)+dt*(RM?0:0.6))%1;
  if(flow){ctx.fillStyle=C.exh;const k=Math.round(4+flow*40);for(let i=0;i<k;i++){const f=(i/k+X9.ph)%1;let x,y;
      if(f<0.45){x=w-14-(f/0.45)*(w-14-(x0+bw*0.75));y=top-29;}else if(f<0.7){x=x0+bw*0.75-((f-0.45)/0.25)*bw*0.5;y=top+5+((f-0.45)/0.25)*20;}else{x=x0+bw*0.25-((f-0.7)/0.3)*(x0+bw*0.25-14);y=top-29;}
      ctx.globalAlpha=0.9;ctx.beginPath();ctx.arc(x,y,3,0,7);ctx.fill();}ctx.globalAlpha=1;
    label(ctx,T("← égett gáz áramlik vissza a szívócsőbe és a hengerbe"),cx,h-10,C.exh,'center','middle',13);}
  else label(ctx,M>=92?T("teljes gáz: nincs nyomáskülönbség, alig áramlik vissza"):T("kevés átfedés: alig áramlik vissza"),cx,h-10,C.muted,'center','middle',13);}
function drawCOV(dt){const cv=$('cCOV');if(!cv.offsetParent||!X9.s)return;const{ctx,w,h}=prep(cv);const{o}=X9.s;
  X9.acc+=dt*(RM?0:1);const gauss=()=>{let s=0;for(let i=0;i<6;i++)s+=Math.random();return(s-3)/Math.sqrt(0.5);};
  while(X9.acc>0.12||X9.cyc.length<40){X9.acc=Math.max(0,X9.acc-0.12);const mis=o.cov>6&&Math.random()<(o.cov-6)/25;X9.cyc.push(mis?0.08+Math.random()*0.15:Math.max(0.2,1+gauss()*o.cov/100));if(X9.cyc.length>40)X9.cyc.shift();}
  const pad={l:12,r:12,t:26,b:20},bw=(w-pad.l-pad.r)/40;const Y=v=>h-pad.b-v/1.6*(h-pad.t-pad.b);
  ctx.strokeStyle=C.line;ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(pad.l,Y(1));ctx.lineTo(w-pad.r,Y(1));ctx.stroke();ctx.setLineDash([]);
  X9.cyc.forEach((v,i)=>{ctx.fillStyle=v<0.3?C.bad:Math.abs(v-1)>0.08?C.warn:C.ign;ctx.fillRect(pad.l+i*bw+1,Y(v),bw-2,Y(0)-Y(v));});
  label(ctx,T("EGYMÁST KÖVETŐ CIKLUSOK · COV {0}%",fmt(o.cov,1)),pad.l,12,C.muted,'left','middle',12);label(ctx,T("átlag"),w-pad.r,Y(1)-6,C.muted,'right','bottom',11);}
function drawBM(){const cv=$('cBM');if(!cv.offsetParent||!X9.s)return;const{ctx,w,h}=prep(cv);const pad={l:44,r:14,t:20,b:28};const{N,M,ci,ce}=X9.s;
  const useT=M>=90,vals=[];let vmin=1e9,vmax=-1e9,best=null;
  for(let e=0;e<=40;e+=2.5)for(let i=0;i<=50;i+=2.5){const r=x9op(N,M,i,e);const v=useT?r.T:(r.bsfc&&r.bsfc<3000?-r.bsfc:null);vals.push({i,e,v,cov:r.cov});
    if(v!=null){vmin=Math.min(vmin,v);vmax=Math.max(vmax,v);if(r.cov<=5&&(!best||v>best.v))best={i,e,v};}}
  const{X,Y}=axes(ctx,w,h,pad,-1.25,51.25,-1.25,41.25,[0,10,20,30,40,50],[0,10,20,30,40],T("szívó előre °"),T("kipufogó késve °"));
  const cw=X(2.5)-X(0),ch=Y(0)-Y(2.5);const dark=document.documentElement.dataset.theme==='dark'||(!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme: dark)').matches);
  for(const c of vals){let col=C['panel-2'];if(c.v!=null){const f=vmax>vmin?Math.pow((c.v-vmin)/(vmax-vmin),1.5):1;col=dark?`hsl(178,${40+f*30}%,${14+f*44}%)`:`hsl(178,${40+f*30}%,${90-f*58}%)`;}
    ctx.fillStyle=col;ctx.fillRect(X(c.i)-cw/2,Y(c.e)-ch/2,cw+0.5,ch+0.5);if(c.cov>5){ctx.fillStyle=rgba(C.warn,0.5);ctx.fillRect(X(c.i)-cw/2,Y(c.e)-ch/2,cw+0.5,ch+0.5);}}
  if(best){const bx=X(best.i),by=Y(best.e);ctx.strokeStyle=C.ink;ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(bx-6,by-6);ctx.lineTo(bx+6,by+6);ctx.moveTo(bx+6,by-6);ctx.lineTo(bx-6,by+6);ctx.stroke();
    label(ctx,useT?T("legjobb {0} Nm",best.v.toFixed(0)):T("legjobb {0} g/kWh",(-best.v).toFixed(0)),Math.min(bx+10,w-120),by-10,C.ink,'left','bottom',12);}
  ctx.strokeStyle=C.panel;ctx.lineWidth=5;ctx.beginPath();ctx.arc(X(ci),Y(ce),7,0,7);ctx.stroke();ctx.strokeStyle=C.ink;ctx.lineWidth=2.2;ctx.beginPath();ctx.arc(X(ci),Y(ce),7,0,7);ctx.stroke();}
function tickX9(dt){drawBack(dt);drawCOV(dt);}
for(const id of['x-ci','x-ce','x-rpm','x-map'])$(id).oninput=updX9;
const x9set=(n,m)=>{$('x-rpm').value=n;$('x-map').value=m;updX9();};
$('x-idle').onclick=()=>x9set(850,30);$('x-cru').onclick=()=>x9set(2500,50);$('x-wot').onclick=()=>x9set(3000,100);

// =========================== 10. FEJEZET: teljes ECU
const DEP={nodes:{
  op:{x:10,y:160,w:130,t:T("Munkapont"),s:T("fordulat × MAP")},
  afr:{x:200,y:30,w:140,t:T("Keverék"),s:T("AFR tábla"),c:'exh'},cin:{x:200,y:115,w:140,t:T("Szívó VVT"),s:T("tábla"),c:'afr'},cex:{x:200,y:200,w:140,t:T("Kipufogó VVT"),s:T("tábla"),c:'cam'},ign:{x:200,y:285,w:140,t:T("Gyújtás"),s:T("tábla"),c:'ign'},
  ve:{x:420,y:60,w:150,t:T("Töltés (VE)"),s:T("mennyi levegő")},egr:{x:420,y:150,w:150,t:T("Belső EGR"),s:T("maradék gáz")},mbt:{x:420,y:240,w:150,t:'MBT',s:T("legjobb gyújtás")},kl:{x:420,y:315,w:150,t:T("Kopogási határ"),s:T("max. gyújtás")},
  tq:{x:660,y:20,w:180,t:T("Nyomaték")},bsfc:{x:660,y:90,w:180,t:T("Fogyasztás")},egt:{x:660,y:160,w:180,t:'EGT'},cov:{x:660,y:230,w:180,t:T("Égésstabilitás")},kn:{x:660,y:300,w:180,t:T("Kopogás")}},
 edges:[['op','afr'],['op','cin'],['op','cex'],['op','ign'],
  ['afr','tq'],['afr','bsfc'],['afr','egt'],['afr','kl'],['afr','mbt'],
  ['cin','ve'],['cin','egr'],['cin','kl'],['cex','ve'],['cex','egr'],
  ['ve','tq'],['egr','mbt'],['egr','kl'],['egr','bsfc'],['egr','cov'],
  ['ign','tq'],['ign','egt'],['ign','kn'],['mbt','tq'],['kl','kn']],
 txt:{op:T("A fordulat és a MAP jelöli ki, melyik cellából olvas mind a négy tábla."),afr:T("A keverék közvetlenül hat a nyomatékra, a fogyasztásra és az EGT-re. A dúsabb keverék kicsit emeli a kopogási határt, a nagyon dús vagy szegény az MBT-t is eltolja."),
  cin:T("A szívó vezérlés a töltést és (az átfedésen át) a belső EGR-t változtatja. Alacsony fordulaton előre állítva lejjebb viszi a kopogási határt."),cex:T("A kipufogó vezérlés a töltést és az átfedést, így a belső EGR-t állítja."),
  ign:T("A gyújtás a nyomatékot, az EGT-t és a kopogást befolyásolja. Önmagában nem változtat semmilyen korláton, csak azt dönti el, hol állsz hozzájuk képest."),
  ve:T("Több levegő, több nyomaték."),egr:T("A belső EGR lassítja az égést (nő az MBT), védi a kopogás ellen, csökkenti a fogyasztást, de túl sok instabil égést okoz."),mbt:T("Az MBT az a gyújtás, ahol a nyomaték a legnagyobb. A keverék és a belső EGR tolja el."),kl:T("A kopogási határ fölött kopog a motor. A terhelés, a fordulat, a keverék, a vezérlés, az oktán és a levegő hőmérséklete mozgatja."),
  tq:T("A nyomaték a töltésen, a keveréken és azon múlik, milyen közel van a gyújtás az MBT-hez."),bsfc:T("A fogyasztás a keveréken és a belső EGR-en (pumpálási veszteség) múlik."),egt:T("Az EGT nő a késő gyújtással és az enyhén szegény keverékkel."),cov:T("A túl sok belső EGR, főleg alapjáraton, egyenetlen égést okoz."),kn:T("Kopogás akkor van, ha a gyújtás a kopogási határ fölött van.")}};
let depSel=null;
function drawDep(){const svg=$('dep');const N=DEP.nodes,H=44;let s=T("<defs><marker id=\"ar\" viewBox=\"0 0 8 8\" refX=\"7\" refY=\"4\" markerWidth=\"7\" markerHeight=\"7\" orient=\"auto\"><path d=\"M0,0 L8,4 L0,8 z\" fill=\"currentColor\"/></marker></defs>");
  const rel=e=>depSel&&(e[0]===depSel||e[1]===depSel);
  for(const e of DEP.edges){const a=N[e[0]],b=N[e[1]];const x1=a.x+a.w,y1=a.y+H/2,x2=b.x-2,y2=b.y+H/2,mx=(x1+x2)/2;const hot=rel(e);
    const col=hot?(N[e[0]].c?`var(--${N[e[0]].c})`:'var(--ink)'):'var(--line)';
    s+=`<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" fill="none" stroke="${col}" stroke-width="${hot?2.4:1.2}" style="color:${col}" marker-end="url(#ar)" opacity="${depSel&&!hot?0.35:1}"/>`;}
  for(const[k,n]of Object.entries(N)){const on=depSel===k||(depSel&&DEP.edges.some(e=>(e[0]===depSel&&e[1]===k)||(e[1]===depSel&&e[0]===k)));const col=n.c?`var(--${n.c})`:'var(--muted)';
    s+=`<g data-k="${k}" style="cursor:pointer" opacity="${depSel&&!on?0.45:1}"><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${H}" rx="5" fill="var(--panel)" stroke="${depSel===k?'var(--ink)':col}" stroke-width="${depSel===k?2.5:1.4}"/>`+
      `<text x="${n.x+12}" y="${n.y+(n.s?19:27)}" fill="var(--ink)" style="font:700 16px var(--f-disp)">${n.t}</text>`+(n.s?`<text x="${n.x+12}" y="${n.y+35}" fill="var(--muted)" style="font:12px var(--f-mono)">${n.s}</text>`:'')+`</g>`;}
  s+=T("<text x=\"270\" y=\"374\" text-anchor=\"middle\" fill=\"var(--muted)\" style=\"font:600 12px var(--f-disp);letter-spacing:.08em\">TÁBLÁK</text><text x=\"495\" y=\"374\" text-anchor=\"middle\" fill=\"var(--muted)\" style=\"font:600 12px var(--f-disp);letter-spacing:.08em\">A MOTORBAN</text><text x=\"750\" y=\"374\" text-anchor=\"middle\" fill=\"var(--muted)\" style=\"font:600 12px var(--f-disp);letter-spacing:.08em\">EREDMÉNY</text>");
  svg.innerHTML=s;svg.querySelectorAll('g[data-k]').forEach(g=>g.onclick=()=>{depSel=depSel===g.dataset.k?null:g.dataset.k;drawDep();});
  $('dep-txt').textContent=depSel?DEP.txt[depSel]:T("Válassz egy dobozt, és kiemelődik, mire hat és mi hat rá.");}
const I10={cell:[2000,100],snap:null};
function i10op(){const[N,M]=I10.cell;const afr=+$('i-afr').value,ci=+$('i-ci').value,ce=+$('i-ce').value,adv=+$('i-adv').value;return{N,M,afr,ci,ce,adv,o:evalPt(N,M,adv,afr,ci,ce)};}
function updI10(){const s=i10op();const{o,afr,ci,ce,adv}=s;
  $('i-afrv').innerHTML=`${fmt(afr,1)} <small>λ ${fmt(afr/14.7,2)}</small>`;$('i-civ').innerHTML=`${ci} <small>°</small>`;$('i-cev').innerHTML=`${ce} <small>°</small>`;$('i-advv').innerHTML=`${fmt(adv,1)} <small>°</small>`;
  const safe=Math.min(o.mbt,o.kl-2),S0=I10.snap;
  const dl=(v,k,dec,unit,better)=>{if(!S0)return'';const d=v-S0[k];if(Math.abs(d)<Math.pow(10,-dec)/2)return T("nem változott");const good=better==='low'?d<0:better==='high'?d>0:null;
    return`<span style="color:var(--${good==null?'ink':good?'good':'bad'})">${d>0?'+':''}${fmt(d,dec)} ${unit}</span>`;};
  const vals={T:o.T,mbt:o.mbt,kl:o.kl,safe,bsfc:o.bsfc||0,egt:o.egt,cov:o.cov};s.vals=vals;I10.s=s;
  const st=o.kn>0?['bad',T("Kopog")]:adv<safe-3?['warn',T("Késő")]:['good',T("Rendben")];
  $('i-tiles').innerHTML=tile(T("Gyújtásod"),`<span style="color:var(--${st[0]})">${st[1]}</span>`,'',o.kn>0?T("{0}°-kal a határ fölött",fmt(o.kn,1)):T("optimum: {0}°",fmt(safe,1)))+
    tile(T("Nyomaték"),fmt(o.T,0),'Nm',dl(o.T,'T',1,'Nm','high'))+tile('MBT',fmt(o.mbt,1),'°',dl(o.mbt,'mbt',1,'°'))+tile(T("Kopogási határ"),fmt(o.kl,1),'°',dl(o.kl,'kl',1,'°','high'))+
    tile(T("Gyújtás célértéke"),fmt(safe,1),'°',dl(safe,'safe',1,'°'))+tile(T("Fogyasztás"),o.bsfc?fmt(o.bsfc,0):'–','g/kWh',dl(o.bsfc||0,'bsfc',0,'g/kWh','low'))+tile('EGT',fmt(o.egt,0),'°C',dl(o.egt,'egt',0,'°C','low'))+tile('COV',fmt(o.cov,1),'%',dl(o.cov,'cov',1,'%','low'));
  $('i-snapinfo').textContent=S0?T("A változások a rögzített kiindulóponthoz képest látszanak."):T("Rögzíts egy kiindulópontot, aztán állíts valamit.");}
function setCell10(i){const cells=[[2000,100],[2500,50],[6000,100]];I10.cell=cells[i];['i-c1','i-c2','i-c3'].forEach((id,k)=>$(id).setAttribute('aria-pressed',k===i));
  const[N,M]=cells[i];$('i-afr').value=r01(idealAfr(M));$('i-ci').value=0;$('i-ce').value=0;$('i-adv').value=Math.round(Math.min(...(()=>{const e=evalPt(N,M,10,idealAfr(M),0,0);return[e.mbt,e.kl-2];})())*2)/2;I10.snap=null;updI10();}
function r01(x){return Math.round(x*10)/10;}
$('i-c1').onclick=()=>setCell10(0);$('i-c2').onclick=()=>setCell10(1);$('i-c3').onclick=()=>setCell10(2);
for(const id of['i-afr','i-ci','i-ce','i-adv'])$(id).oninput=updI10;
$('i-snap').onclick=()=>{I10.snap={...I10.s.vals};updI10();};
$('i-fix').onclick=()=>{const o=I10.s.o;$('i-adv').value=Math.round(Math.min(o.mbt,o.kl-2)*2)/2;updI10();};
let i10init=false;function initI10(){drawDep();if(!i10init){i10init=true;setCell10(0);}else updI10();}

// ---- loop
const INIT={'fejezet-8':updV8,'fejezet-9':updX9,'fejezet-10':initI10,'fejezet-11':()=>{if(window.PAD)PAD.enter();},'fejezet-5':updG5,'fejezet-6':updK6,'fejezet-7':updT7,'fejezet-1':()=>{lastInfo=-1;},'fejezet-2':initAir,'fejezet-3':updThr,'fejezet-4':()=>{if(!F.mol.length)newMix();updFuel();}};
const TICK={'fejezet-8':tickV8,'fejezet-9':tickX9,'fejezet-5':tickG5,'fejezet-6':tickK6,'fejezet-7':tickT7,'fejezet-1':tickEngine,'fejezet-2':drawAir,'fejezet-3':dt=>{drawThrottle(dt);drawGauge(dt);},'fejezet-4':drawMol};
function drawStatic(){if(cur==='fejezet-8')drawVE8();if(cur==='fejezet-9')drawBM();if(cur==='fejezet-5'){drawGS();}if(cur==='fejezet-6'){drawKS();drawKM();}if(cur==='fejezet-7')updT7();if(cur==='fejezet-2'){drawVE();drawTP();}if(cur==='fejezet-3')drawPM();if(cur==='fejezet-4'){drawLam();drawCat();}}
let last=0;function frame(ts){const dt=last?Math.min(0.05,(ts-last)/1000):0.016;last=ts;const f=TICK[cur];if(f)f(dt);requestAnimationFrame(frame);}
const retheme=()=>{readTokens();drawStatic();};const mq=matchMedia('(prefers-color-scheme: dark)');mq.addEventListener?mq.addEventListener('change',retheme):mq.addListener(retheme);
new MutationObserver(retheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
let rz=0;window.addEventListener('resize',()=>{cancelAnimationFrame(rz);rz=requestAnimationFrame(drawStatic);});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(drawStatic);
readTokens();route();requestAnimationFrame(frame);
