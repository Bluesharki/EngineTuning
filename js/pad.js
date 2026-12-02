// Hangolópad (11. fejezet), saját motormodell-példánnyal / Tuning Bench (chapter 11), with its own engine model instance
(function(){

// ==MODEL==
const RPM_AX=[800,1200,1600,2000,2500,3000,3500,4000,4500,5000,5500,6000,6500,7000,7500];
const MAP_AX=[25,30,40,50,60,70,80,90,95,100];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const ENV={oct:95,iat:30};
function veBase(N){const n=N/1000;return 0.80+0.19*Math.exp(-Math.pow((n-4.8)/2.6,2));}
function optI(N){return clamp(44-6*N/1000,0,50);}
function optE(N){return clamp(6+2.2*N/1000,0,40);}
function egrOf(N,m,ci,ce){return clamp(0.03+0.0042*(ci+ce)*Math.max(0.05,1.04-m)*Math.sqrt(2000/Math.max(N,600)),0,0.45);}
function veFresh(N,m,ci,ce,egr){const dI=ci-optI(N),dE=ce-optE(N);
  const cv=1-(0.00011*dI*dI+0.00008*dE*dE)*(0.3+0.7*m);return veBase(N)*cv*(1-egr);}
function mbtOf(N,m,egr,lam){return 12+18*(1-Math.exp(-N/2500))+18*(1-m)+40*egr+30*Math.max(0,lam-1)+12*Math.max(0,0.88-lam);}
function klOf(N,m,egr,lam,ci){return 54-52*Math.pow(m,1.5)+4.0*N/1000+1.5*(ENV.oct-95)+22*Math.max(0,0.97-lam)-0.15*(ENV.iat-30)-0.08*(ci-20)+30*egr;}
function covOf(N,egr,lam,d){return 1.2+95*Math.pow(Math.max(0,egr-0.1),1.5)+25*Math.max(0,lam-1.08)+Math.max(0,(1100-N)/500)+0.08*Math.max(0,-d-10);}
// evaluate at fixed MAP
function evalPt(N,MAP,adv,afr,ci,ce){
  const m=MAP/100,n=N/1000,lam=afr/14.7;
  const egr=egrOf(N,m,ci,ce), vf=veFresh(N,m,ci,ce,egr);
  const mbt=mbtOf(N,m,egr,lam), kl=klOf(N,m,egr,lam,ci);
  const d=adv-mbt; let sf=d<0?1-0.00045*d*d:1-0.0007*d*d;
  const kn=adv-kl; if(kn>3) sf*=1-0.01*(kn-3); sf=Math.max(0.2,sf);
  const af=Math.max(0.3,1-3.0*Math.pow(lam-0.88,2));
  const etaD=1+0.5*egr-1.5*egr*egr;
  const cov=covOf(N,egr,lam,d); const covF=cov>3?Math.max(0.4,1-0.012*Math.pow(cov-3,1.5)):1;
  const dens=293/(ENV.iat+273);
  const imep=14.6*vf*m*dens*sf*af*etaD*covF;
  const fmep=0.75+0.1*n+0.012*n*n;
  const pmep=(101-MAP)/100*(1-1.6*Math.min(egr,0.3))+0.004*n*n;
  const bmep=imep-fmep-pmep;
  const T=bmep*15.915, P=T*N/9549;
  const air=1.204*dens*2.0*N/120*vf*m; const fuel=air/(lam*14.7);
  const bsfc=P>0.5?fuel*3600/P:null;
  let egt=380+45*n+2.2*MAP+13*Math.max(0,-d)-6*Math.max(0,d)+(lam<1.05?500*(lam-0.87):90-300*(lam-1.05));
  egt=clamp(egt,250,1100);
  return {N,MAP,adv,afr,lam,ci,ce,egr,vf,mbt,kl,kn,cov,imep,fmep,pmep,bmep,T,P,air,fuel,bsfc,egt,ovl:ci+ce};
}
function idealAfr(MAP){const w=clamp((MAP-80)/15,0,1);return 14.7*(1-w)+12.8*w;}
function idealAdv(N,MAP,afr,ci,ce){const m=MAP/100,lam=afr/14.7,egr=egrOf(N,m,ci,ce);
  return Math.round(Math.min(mbtOf(N,m,egr,lam),klOf(N,m,egr,lam,ci)-2)*2)/2;}
function camObj(N,MAP,ci,ce,afr,adv){
  if(adv==null) adv=idealAdv(N,MAP,afr,ci,ce);
  const r=evalPt(N,MAP,adv,afr,ci,ce); const w=clamp((MAP-75)/20,0,1);
  const eff=r.bmep/(r.vf*MAP/100/r.lam); // bmep per fuel
  let o=w*r.bmep+(1-w)*eff*0.6; if(r.cov>5) o-=0.5*(r.cov-5);
  return {o,r};
}
function bestCam(N,MAP){const afr=idealAfr(MAP);let best=null;
  for(let ci=0;ci<=50;ci+=2.5)for(let ce=0;ce<=40;ce+=2.5){const {o}=camObj(N,MAP,ci,ce,afr);if(!best||o>best.o)best={o,ci,ce};}
  return best;}
// ==/MODEL==

// ==APP==
const $=id=>document.getElementById(id);
const NR=RPM_AX.length, NM=MAP_AX.length;
const META={
  ign:{name:T("Gyújtás"),unit:'° BTDC',step:0.5,min:-10,max:50,dec:1,color:'--ign',lo:5,hi:45},
  afr:{name:T("Keverék"),unit:'AFR',step:0.1,min:10.5,max:17,dec:1,color:'--exh',lo:12,hi:15.2},
  cin:{name:T("Szívó VVT"),unit:T("° előre"),step:1,min:0,max:50,dec:0,color:'--cam',lo:0,hi:50},
  cex:{name:T("Kipufogó VVT"),unit:T("° késve"),step:1,min:0,max:40,dec:0,color:'--afr',lo:0,hi:40},
};
const KEYS=['ign','afr','cin','cex'];
function mk(f){const t=[];for(let mi=0;mi<NM;mi++){t.push([]);for(let ri=0;ri<NR;ri++)t[mi].push(f(RPM_AX[ri],MAP_AX[mi]));}return t;}
const r05=x=>Math.round(x*2)/2, r01=x=>Math.round(x*10)/10;
function baseTables(){return{
  ign:mk((N,M)=>r05(clamp(12+3.2*N/1000+22*(1-M/100),8,42))),
  afr:mk((N,M)=>r01(M>=90?13.4:M>=80?13.8:14.2)),
  cin:mk(()=>0), cex:mk(()=>0)};}
function axPos(ax,v){const L=ax.length;if(v<=ax[0])return[0,0,0];if(v>=ax[L-1])return[L-1,L-1,0];
  let i=0;while(v>=ax[i+1])i++;return[i,i+1,(v-ax[i])/(ax[i+1]-ax[i])];}
function interp(t,N,MAP){const[r0,r1,fr]=axPos(RPM_AX,N),[m0,m1,fm]=axPos(MAP_AX,MAP);
  return t[m0][r0]*(1-fr)*(1-fm)+t[m0][r1]*fr*(1-fm)+t[m1][r0]*(1-fr)*fm+t[m1][r1]*fr*fm;}
function thrA(p){return 0.0045+(1-Math.cos(p*Math.PI/2));}
function solveMap(N,p,tb,camOv){let MAP=60;
  for(let k=0;k<10;k++){const ci=camOv?camOv[0]:interp(tb.cin,N,MAP),ce=camOv?camOv[1]:interp(tb.cex,N,MAP);
    const m=MAP/100,egr=egrOf(N,m,ci,ce),vf=veFresh(N,m,ci,ce,egr);
    const r=44*thrA(p)/(N/1000*vf),g=r/Math.sqrt(1+r*r);MAP=0.5*MAP+0.5*clamp(100*g,20,100);}
  return MAP;}
function opAt(N,p,tb){const MAP=solveMap(N,p,tb);
  return evalPt(N,MAP,interp(tb.ign,N,MAP),interp(tb.afr,N,MAP),interp(tb.cin,N,MAP),interp(tb.cex,N,MAP));}
function pedalFor(N,MAP,tb){let a=0,b=1;for(let k=0;k<22;k++){const c=(a+b)/2;if(solveMap(N,c,tb)<MAP)a=c;else b=c;}return(a+b)/2;}

// ---- state
const S={tb:null,tab:'ign',sel:{a:[5,4],b:[5,4]},hint:false,undo:[],klog:new Set(),ideal:null,best:null,dynoWot:true};
const LS='na-tune-v1';
function load(){try{const j=JSON.parse(localStorage.getItem(LS)||'null');
  if(j&&j.tb&&KEYS.every(k=>Array.isArray(j.tb[k])&&j.tb[k].length===NM&&j.tb[k][0].length===NR)){S.tb=j.tb;
    if(j.oct)ENV.oct=+j.oct;if(j.iat!=null)ENV.iat=+j.iat;return;}}catch(e){}S.tb=baseTables();}
function save(){try{localStorage.setItem(LS,JSON.stringify({tb:S.tb,oct:ENV.oct,iat:ENV.iat}));}catch(e){}}

function computeIdeal(){
  const best=[],ideal={afr:mk((N,M)=>r01(idealAfr(M))),cin:[],cex:[],ign:[]};
  for(let mi=0;mi<NM;mi++){best.push([]);ideal.cin.push([]);ideal.cex.push([]);ideal.ign.push([]);
    for(let ri=0;ri<NR;ri++){const N=RPM_AX[ri],M=MAP_AX[mi];const b=bestCam(N,M);best[mi].push(b);
      ideal.cin[mi].push(b.ci);ideal.cex[mi].push(b.ce);ideal.ign[mi].push(idealAdv(N,M,ideal.afr[mi][ri],b.ci,b.ce));}}
  S.best=best;S.ideal=ideal;}
function cellIdeal(key,mi,ri){const N=RPM_AX[ri],M=MAP_AX[mi],t=S.tb;
  if(key==='ign')return idealAdv(N,M,t.afr[mi][ri],t.cin[mi][ri],t.cex[mi][ri]);
  return S.ideal[key][mi][ri];}
function cellEval(mi,ri){const t=S.tb;return evalPt(RPM_AX[ri],MAP_AX[mi],t.ign[mi][ri],t.afr[mi][ri],t.cin[mi][ri],t.cex[mi][ri]);}

// ---- css tokens
let C={};function readTokens(){const cs=getComputedStyle(document.documentElement);
  for(const k of['bg','panel','panel-2','ink','muted','line','ign','cam','afr','exh','bad','warn','good','grid','heat-bad-l','heat-good-l'])C[k]=cs.getPropertyValue('--'+k).trim();}

// ---- table UI
function buildTabs(){const el=$('tabs');el.innerHTML='';
  for(const k of KEYS){const b=document.createElement('button');b.className='tab';b.role='tab';b.textContent=META[k].name;
    b.setAttribute('aria-selected',k===S.tab);b.style.setProperty('--tabc',`var(${META[k].color})`);
    b.onclick=()=>{S.tab=k;buildTabs();renderTable();update();};el.appendChild(b);}
  const m=META[S.tab];$('stepinfo').textContent=T("lépés {0} {1}",m.step,m.unit);$('cellval').step=m.step;
  $('legendtxt').textContent={ign:T("Érték: előgyújtás fokban a felső holtpont előtt. Piros sarok: naplózott kopogás."),
    afr:T("Érték: cél levegő/üzemanyag arány (14,7 = λ 1,00)."),cin:T("Érték: szívó vezérműtengely előre állítása (fok)."),
    cex:T("Érték: kipufogó vezérműtengely késleltetése (fok).")}[S.tab];}
function hue(k,v){const m=META[k];const f=clamp((v-m.lo)/(m.hi-m.lo),0,1);return 215-205*f;}
function renderTable(){const tb=$('map'),k=S.tab,m=META[k],t=S.tb[k];
  let h='<thead><tr><th class="rh">kPa</th>'+RPM_AX.map(r=>`<th>${r}</th>`).join('')+'</tr></thead><tbody>';
  for(let mi=NM-1;mi>=0;mi--){h+=`<tr><th class="rh">${MAP_AX[mi]}</th>`;
    for(let ri=0;ri<NR;ri++)h+=`<td data-m="${mi}" data-r="${ri}"></td>`;h+='</tr>';}
  tb.innerHTML=h+'</tbody>';paintCells();}
function inSel(mi,ri){const{a,b}=S.sel;return mi>=Math.min(a[0],b[0])&&mi<=Math.max(a[0],b[0])&&ri>=Math.min(a[1],b[1])&&ri<=Math.max(a[1],b[1]);}
function paintCells(){const k=S.tab,m=META[k],t=S.tb[k];
  for(const td of $('map').querySelectorAll('td')){const mi=+td.dataset.m,ri=+td.dataset.r,v=t[mi][ri];
    td.style.background=`hsla(${hue(k,v)},75%,50%,var(--cell-a))`;
    let html=v.toFixed(m.dec);td.className='';
    if(inSel(mi,ri))td.classList.add('sel');
    if(k==='ign'&&S.klog.has(mi+','+ri))td.classList.add('klog');
    if(S.hint){const id=cellIdeal(k,mi,ri);let d=v-id;
      if(k==='ign'){const e=cellEval(mi,ri);if(e.kn>0)td.classList.add('knk');}
      if(Math.abs(d)>=m.step*0.99)html+=`<span class="d" style="color:${Math.abs(d)>m.step*6?'var(--bad)':'var(--muted)'}">${d>0?'+':''}${d.toFixed(m.dec)}</span>`;}
    td.innerHTML=html;}
  const{a,b}=S.sel;$('cellval').placeholder=S.tb[k][b[0]][b[1]].toFixed(m.dec);}
function selCells(){const{a,b}=S.sel,o=[];for(let mi=Math.min(a[0],b[0]);mi<=Math.max(a[0],b[0]);mi++)for(let ri=Math.min(a[1],b[1]);ri<=Math.max(a[1],b[1]);ri++)o.push([mi,ri]);return o;}
function pushUndo(){S.undo.push({k:S.tab,t:S.tb[S.tab].map(r=>r.slice())});if(S.undo.length>80)S.undo.shift();}
function edit(fn){pushUndo();const k=S.tab,m=META[k],snap=S.tb[k].map(r=>r.slice());
  for(const[mi,ri]of selCells()){let v=fn(S.tb[k][mi][ri],mi,ri,snap);v=clamp(Math.round(v/m.step)*m.step,m.min,m.max);
    S.tb[k][mi][ri]=+v.toFixed(2);if(k==='ign')S.klog.delete(mi+','+ri);}
  afterEdit();}
function afterEdit(){save();paintCells();update();renderScores();}
function bump(dir,mult){const m=META[S.tab];edit(v=>v+dir*m.step*mult);}
function smooth(){edit((v,mi,ri,s)=>{let sum=0,n=0;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const x=mi+a,y=ri+b;if(x>=0&&x<NM&&y>=0&&y<NR){const w=a||b?1:2;sum+=s[x][y]*w;n+=w;}}return sum/n;});}
function setSel(a,b){S.sel={a,b:b||a};paintCells();}

// mouse selection
let drag=false;
$('map').addEventListener('mousedown',e=>{const td=e.target.closest('td');if(!td)return;const c=[+td.dataset.m,+td.dataset.r];
  if(e.shiftKey)setSel(S.sel.a,c);else setSel(c);drag=true;$('tblwrap').focus({preventScroll:true});e.preventDefault();});
$('map').addEventListener('mouseover',e=>{if(!drag)return;const td=e.target.closest('td');if(td)setSel(S.sel.a,[+td.dataset.m,+td.dataset.r]);});
window.addEventListener('mouseup',()=>drag=false);
$('map').addEventListener('dblclick',e=>{const td=e.target.closest('td');if(!td)return;goTo(RPM_AX[+td.dataset.r],MAP_AX[+td.dataset.m]);});
$('map').addEventListener('touchstart',e=>{const td=e.target.closest('td');if(td)setSel([+td.dataset.m,+td.dataset.r]);},{passive:true});
$('tblwrap').addEventListener('keydown',e=>{
  const{b}=S.sel;let mv=null;
  if(e.key==='ArrowUp')mv=[1,0];else if(e.key==='ArrowDown')mv=[-1,0];else if(e.key==='ArrowLeft')mv=[0,-1];else if(e.key==='ArrowRight')mv=[0,1];
  if(mv){const n=[clamp(b[0]+mv[0],0,NM-1),clamp(b[1]+mv[1],0,NR-1)];e.shiftKey?setSel(S.sel.a,n):setSel(n);e.preventDefault();return;}
  if(e.key==='+'||e.key==='='||e.key==='PageUp'){bump(1,e.shiftKey?5:1);e.preventDefault();return;}
  if(e.key==='-'||e.key==='_'||e.key==='PageDown'){bump(-1,e.shiftKey?5:1);e.preventDefault();return;}
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){undo();e.preventDefault();return;}
  if(/^[0-9.,]$/.test(e.key)){const i=$('cellval');i.value=e.key==','?'.':e.key;i.focus();e.preventDefault();}
});
$('cellval').addEventListener('keydown',e=>{if(e.key==='Enter'){applyVal();$('tblwrap').focus({preventScroll:true});}if(e.key==='Escape'){$('cellval').value='';$('tblwrap').focus();}});
function applyVal(){const v=parseFloat(String($('cellval').value).replace(',','.'));if(isNaN(v))return;edit(()=>v);$('cellval').value='';}
function undo(){const u=S.undo.pop();if(!u)return;S.tb[u.k]=u.t;if(u.k!==S.tab){S.tab=u.k;buildTabs();renderTable();}afterEdit();}
$('bplus').onclick=()=>bump(1,1);$('bminus').onclick=()=>bump(-1,1);$('bset').onclick=applyVal;$('bsmooth').onclick=smooth;$('bundo').onclick=undo;
$('bhint').onclick=()=>{S.hint=!S.hint;$('bhint').setAttribute('aria-pressed',S.hint);paintCells();};
$('bideal').onclick=()=>edit((v,mi,ri)=>cellIdeal(S.tab,mi,ri));
let resetArm=0;$('breset').onclick=()=>{const b=$('breset');
  if(Date.now()-resetArm<4000){S.undo=[];S.tb=baseTables();S.klog.clear();resetArm=0;b.textContent=T("Alaptérkép");afterEdit();return;}
  resetArm=Date.now();b.textContent=T("Biztos? Mind a 4 tábla");setTimeout(()=>{if(Date.now()-resetArm>=3900){b.textContent=T("Alaptérkép");}},4000);};

// ---- controls
function goTo(N,MAP){if(S.mode==='road')return;$('rpm').value=N;const p=pedalFor(N,MAP,S.tb);$('pedal').value=Math.round(p*100);update();}
for(const b of document.querySelectorAll('[data-op]'))b.onclick=()=>{const[n,p]=b.dataset.op.split(',');$('rpm').value=n;$('pedal').value=p;update();};
$('rpm').oninput=update;$('pedal').oninput=update;
$('iat').oninput=()=>{ENV.iat=+$('iat').value;envChanged();};
$('oct').onchange=()=>{ENV.oct=+$('oct').value;envChanged();};
let envT=0;function envChanged(){update();save();clearTimeout(envT);envT=setTimeout(()=>{computeIdeal();renderScores();paintCells();update();},60);}

// ---- readouts
const fmt=(v,d=0)=>v==null||!isFinite(v)?'–':v.toFixed(d);
function tile(lab,v,unit,sub,state){return `<div class="tile${state?' state-'+state:''}"><span class="lab">${lab}</span><span class="v">${v}${unit?` <small>${unit}</small>`:''}</span><span class="s">${sub||'&nbsp;'}</span></div>`;}
function knockState(kn){return kn>2?['bad',T("Erős kopogás")]:kn>0?['bad',T("Kopog")]:kn>-2?['warn',T("Határon")]:['good',T("Nincs")];}
let OP=null;
function update(light){
  const N=S.mode==='road'?Math.round(S.road.N):+$('rpm').value,p=+$('pedal').value/100;
  $('rpmv').innerHTML=`${N} <small>1/min</small>`;$('pedalv').innerHTML=`${Math.round(p*100)} <small>%</small>`;$('iatv').innerHTML=`${ENV.iat} <small>°C</small>`;
  const o=opAt(N,p,S.tb);OP=o;
  if(o.kn>0){const[mi]=nearest(MAP_AX,o.MAP),[ri]=nearest(RPM_AX,N);S.klog.add(mi+','+ri);}
  const ks=knockState(o.kn);const best=Math.min(o.mbt,o.kl-2);
  const P=o.P;
  $('readouts').innerHTML=(S.mode==='road'?tile(T("Sebesség"),fmt(S.road.v*3.6,0),'km/h',T("{0}. fokozat{1}",S.road.gear+1,S.road.slip?T(" · kuplung csúszik"):'')):'')+
    tile('MAP',fmt(o.MAP,0),'kPa',T("vákuum {0} kPa",fmt(101-o.MAP,0)))+
    tile(T("Nyomaték"),fmt(o.T,0),'Nm',`BMEP ${fmt(o.bmep,1)} bar`)+
    tile(T("Teljesítmény"),fmt(Math.max(0,P),1),'kW',T("{0} LE",fmt(Math.max(0,P)*1.341,0)))+
    tile(T("Gyújtás"),fmt(o.adv,1),'°',T("MBT {0} · határ {1}",fmt(o.mbt,1),fmt(o.kl,1)),o.kn>0?'bad':o.adv<best-4?'warn':'')+
    tile(T("Kopogás"),`<span class="pill ${ks[0]==='good'?'':ks[0]}">${ks[1]}</span>`,'',T("tartalék {0}°",fmt(-o.kn,1)),ks[0]==='bad'?'bad':'')+
    tile('Lambda',fmt(o.lam,2),'',`AFR ${fmt(o.afr,1)}`,(o.MAP>=90&&o.lam>0.95)?'warn':'')+
    tile('EGT',fmt(o.egt,0),'°C',T("kipufogógáz"),o.egt>950?'bad':o.egt>900?'warn':'')+
    tile('BSFC',o.bsfc?fmt(o.bsfc,0):'–',o.bsfc?'g/kWh':'',T("üzemanyag {0} l/h",fmt(o.fuel*3.6/0.745,1)))+
    tile(T("Átfedés"),fmt(o.ovl,0),'°',T("szívó {0} · kip. {1}",fmt(o.ci,0),fmt(o.ce,0)))+
    tile(T("Belső EGR"),fmt(o.egr*100,1),'%',T("friss VE {0}%",fmt(o.vf*100,0)))+
    tile(T("Égés COV"),fmt(o.cov,1),'%',o.cov>5?T("rázós, instabil"):o.cov>3?T("érezhető"):T("stabil"),o.cov>5?'bad':o.cov>3?'warn':'');
  drawCursor(o);drawSweep(o);if(S.mode==='road'){drawTrail();drawRoad();}
  if(!light){insights(o,N,p);drawCam(o);drawPedal(N,p,o);drawDyno(N,p);}
  if(S.tab==='ign')paintKlogOnly();
}
function nearest(ax,v){let bi=0;for(let i=1;i<ax.length;i++)if(Math.abs(ax[i]-v)<Math.abs(ax[bi]-v))bi=i;return[bi];}
function paintKlogOnly(){for(const td of $('map').querySelectorAll('td')){const key=td.dataset.m+','+td.dataset.r;td.classList.toggle('klog',S.klog.has(key));}}
function drawCursor(o){const wrap=$('tblwrap'),cur=$('cursor');const[r0,r1,fr]=axPos(RPM_AX,o.N),[m0,m1,fm]=axPos(MAP_AX,o.MAP);
  const c=(mi,ri)=>wrap.querySelector(`td[data-m="${mi}"][data-r="${ri}"]`);const a=c(m0,r0),b=c(m1,r1);if(!a||!b)return;
  const cx=x=>x.offsetLeft+x.offsetWidth/2,cy=x=>x.offsetTop+x.offsetHeight/2;
  cur.style.left=(cx(a)+(cx(b)-cx(a))*fr)+'px';cur.style.top=(cy(a)+(cy(b)-cy(a))*fm)+'px';
  cur.style.background=`var(${META[S.tab].color})`;
  for(const td of wrap.querySelectorAll('td.cur')){td.classList.remove('cur');td.style.removeProperty('--curw');}
}

// ---- insights
function insights(o,N,p){const L=[];
  if(S.mode==='road'){if(N<2200&&p>0.6)L.push(['warn',T("<b>Lugging: alacsony fordulat, nagy gáz.</b> A dugattyú lassan mozog, a töltetnek sok ideje van magától begyulladni, ezért itt a legalacsonyabb a kopogási határ. Válts vissza, vagy tartsd lent a gyújtást ezekben a cellákban.")]);
    else if(S.road.v>8&&p<0.4&&Math.abs(S.road.a||0)<0.25)L.push(['',T("<b>Állandó tempó.</b> {0} km/h-hoz {1}. fokozatban {2}% pedál és {3} kPa kell. A hétköznapi vezetés ezekben az utazó cellákban zajlik, ezek határozzák meg leginkább a fogyasztást.",fmt(S.road.v*3.6,0),S.road.gear+1,Math.round(p*100),fmt(o.MAP,0))]);}const best=Math.min(o.mbt,o.kl-2);const lossPct=(adv)=>{const e=evalPt(o.N,o.MAP,adv,o.afr,o.ci,o.ce);return e.T;};
  if(o.kn>0)L.push(['bad',T("<b>Kopogás.</b> A gyújtás ({0}°) {1}°-kal a kopogási határ ({2}°) fölött van. Vegyél el előgyújtást ebben a cellában, vagy emeld a határt: dúsabb keverék, hidegebb levegő, magasabb oktán.",fmt(o.adv,1),fmt(o.kn,1),fmt(o.kl,1))]);
  else if(o.adv<best-2.5){const t1=lossPct(best);L.push(['warn',T("<b>Késő gyújtás.</b> {0}°-kal az elérhető optimum ({1}°) alatt vagy. Ez kb. {2} Nm veszteség, és a későn égő keverék {3} °C-kal melegebb kipufogót ad.",fmt(best-o.adv,1),fmt(best,1),fmt(Math.max(0,t1-o.T),1),fmt(13*Math.max(0,o.mbt-o.adv),0))]);}
  else if(o.adv>o.mbt+2)L.push(['warn',T("<b>Túl korai gyújtás.</b> Az MBT {0}°, te {1}°-on vagy: az égési nyomás már a felfelé jövő dugattyú ellen dolgozik, a nyomaték csökken.",fmt(o.mbt,1),fmt(o.adv,1))]);
  else L.push(['good',T("<b>Gyújtás rendben.</b> {0}° az optimum ({1}°) közelében.",fmt(o.adv,1),fmt(best,1))]);
  if(o.mbt>o.kl-2)L.push(['',T("<b>Kopogáskorlátos pont.</b> Itt az MBT ({0}°) a kopogási határ fölé esne, ezért nem érhető el. Alacsony fordulat és nagy terhelés: lassú dugattyú, sok idő az öngyulladásra.",fmt(o.mbt,1))]);
  else L.push(['',T("<b>MBT-korlátos pont.</b> A kopogási határ ({0}°) bőven az MBT ({1}°) fölött van, itt a legjobb nyomaték biztonságosan elérhető.",fmt(o.kl,1),fmt(o.mbt,1))]);
  const alt=N<4000?6000:1500;const mAlt=solveMap(alt,p,S.tb);
  L.push(['',T("<b>Terhelés.</b> {0}% pedál {1} 1/min-en {2} kPa-t ad. Ugyanez a pedál {3}-on {4} kPa lenne, mert {5}.",Math.round(p*100),N,fmt(o.MAP,0),alt,fmt(mAlt,0),alt>N?T("magasabb fordulaton a motor több levegőt kér, és a fojtószelep jobban fojt"):T("alacsony fordulaton kevés levegő is elég, így a szívócső hamar közel légköri nyomásra töltődik"))]);
  if(o.cov>5)L.push(['bad',T("<b>Instabil égés (COV {0}%).</b> {1}° átfedés mellett {2}% maradék gáz kerül a hengerbe. Alacsony terhelésen ez túl sok: csökkentsd a szívó előre állítását vagy a kipufogó késleltetését.",fmt(o.cov,1),fmt(o.ovl,0),fmt(o.egr*100,0))]);
  else if(o.MAP<85&&o.ovl<10)L.push(['warn',T("<b>Kihasználatlan átfedés.</b> Részterhelésen némi átfedés (belső EGR) csökkenti a fojtási veszteséget és a fogyasztást. Nézd meg a vezérlés-térképen, merre javul a BSFC.")]);
  else if(o.MAP>=90){const oi=optI(N);L.push(['',T("<b>Teljes gáz vezérlés.</b> Ezen a fordulaton kb. {0}° szívó előre állítás tölt a legjobban. {1}",fmt(oi,0),N<3500?T("Alacsony fordulaton a korai szívószelep-zárás bent tartja a levegőt."):T("Magas fordulaton a késői zárás kihasználja a beáramló levegő lendületét."))]);}
  if(o.MAP>=90&&o.lam>0.93)L.push(['warn',T("<b>Szegény teljes gázon.</b> λ {0}: kevesebb nyomaték, magasabb EGT ({1} °C) és alacsonyabb kopogási határ. Célozz λ 0,86–0,88-ra (12,6–13,0 AFR).",fmt(o.lam,2),fmt(o.egt,0))]);
  else if(o.MAP<=80&&Math.abs(o.lam-1)>0.02)L.push(['warn',T("<b>Keverék részterhelésen.</b> λ {0}. Itt λ 1,00 (14,7 AFR) a cél, hogy a katalizátor dolgozni tudjon{1}.",fmt(o.lam,2),o.lam<1?T(", a dúsítás itt csak fogyasztást ad"):'')]);
  if(o.egt>950)L.push(['bad',T("<b>Forró kipufogó ({0} °C).</b> Késő gyújtás vagy szegény keverék. Hosszú távon szelep- és katalizátorkárosodás.",fmt(o.egt,0))]);
  $('insights').innerHTML=L.map(([c,t])=>`<li class="${c}">${t}</li>`).join('');}

// ---- canvas helpers
function prep(cv){if(!cv.dataset.h)cv.dataset.h=cv.getAttribute('height');const dpr=window.devicePixelRatio||1,w=Math.max(200,cv.clientWidth),h=+cv.dataset.h;
  cv.style.height=h+'px';if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);}
  const ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);return{ctx,w,h};}
function niceTicks(a,b,n){const span=b-a,step0=span/n,mag=Math.pow(10,Math.floor(Math.log10(step0)));const s=[1,2,2.5,5,10].map(x=>x*mag).find(x=>span/x<=n)||mag*10;
  const o=[];for(let v=Math.ceil(a/s)*s;v<=b+1e-9;v+=s)o.push(+v.toFixed(6));return o;}
function axes(ctx,w,h,pad,x0,x1,y0,y1,xt,yt,xl,yl,y2){
  const X=v=>pad.l+(v-x0)/(x1-x0)*(w-pad.l-pad.r),Y=v=>h-pad.b-(v-y0)/(y1-y0)*(h-pad.t-pad.b);
  ctx.font='11px "IBM Plex Mono",monospace';ctx.lineWidth=1;
  ctx.strokeStyle=C.grid;ctx.fillStyle=C.muted;ctx.textAlign='right';ctx.textBaseline='middle';
  for(const v of yt){ctx.beginPath();ctx.moveTo(pad.l,Y(v));ctx.lineTo(w-pad.r,Y(v));ctx.stroke();ctx.fillText(v,pad.l-6,Y(v));}
  ctx.textAlign='center';ctx.textBaseline='top';
  for(const v of xt){ctx.beginPath();ctx.moveTo(X(v),pad.t);ctx.lineTo(X(v),h-pad.b);ctx.stroke();ctx.fillText(v,X(v),h-pad.b+5);}
  ctx.strokeStyle=C.line;ctx.beginPath();ctx.moveTo(pad.l,pad.t);ctx.lineTo(pad.l,h-pad.b);ctx.lineTo(w-pad.r,h-pad.b);ctx.stroke();
  ctx.fillStyle=C.muted;ctx.font='600 11px "Barlow Condensed",sans-serif';ctx.textAlign='right';ctx.textBaseline='bottom';
  ctx.fillText(xl.toUpperCase(),w-pad.r,h-3);ctx.textAlign='left';ctx.textBaseline='top';ctx.fillText(yl.toUpperCase(),pad.l+4,2);
  if(y2){ctx.textAlign='right';ctx.fillText(y2.toUpperCase(),w-pad.r-2,2);}
  return{X,Y};}
function line(ctx,pts,color,wid,dash){ctx.strokeStyle=color;ctx.lineWidth=wid||2;ctx.setLineDash(dash||[]);ctx.beginPath();
  let started=false;for(const[x,y]of pts){if(!isFinite(y)){started=false;continue;}started?ctx.lineTo(x,y):ctx.moveTo(x,y);started=true;}ctx.stroke();ctx.setLineDash([]);}
function label(ctx,txt,x,y,color,align,base){ctx.font='600 12px "Barlow Condensed",sans-serif';ctx.fillStyle=color;ctx.textAlign=align||'left';ctx.textBaseline=base||'bottom';ctx.fillText(txt,x,y);}

// ---- spark sweep
function drawSweep(o){const cv=$('cSweep'),{ctx,w,h}=prep(cv);const pad={l:44,r:44,t:20,b:26};
  const xs=[],ts=[],es=[];for(let a=-5;a<=50;a+=0.5){const e=evalPt(o.N,o.MAP,a,o.afr,o.ci,o.ce);xs.push(a);ts.push(e.T);es.push(e.egt);}
  let tmin=Math.min(...ts),tmax=Math.max(...ts);const tr=Math.max(10,tmax-tmin);tmin-=tr*0.08;tmax+=tr*0.12;
  const yt=niceTicks(tmin,tmax,5);const{X,Y}=axes(ctx,w,h,pad,-5,50,tmin,tmax,[0,10,20,30,40,50],yt,T("előgyújtás °"),'Nm','EGT °C');
  const e0=Math.min(...es),e1=Math.max(...es);const eY=v=>h-pad.b-(v-(e0-20))/((e1+20)-(e0-20))*(h-pad.t-pad.b);
  // knock zone
  const kx=X(clamp(o.kl,-5,50));ctx.fillStyle=C.bad;ctx.globalAlpha=0.12;ctx.fillRect(kx,pad.t,w-pad.r-kx,h-pad.t-pad.b);ctx.globalAlpha=1;
  if(o.kl<50){line(ctx,[[kx,pad.t],[kx,h-pad.b]],C.bad,1.5);label(ctx,T("kopogási határ {0}°",o.kl.toFixed(1)),Math.min(kx+4,w-pad.r-4),pad.t+14,C.bad,kx>w-140?'right':'left');}
  line(ctx,xs.map((x,i)=>[X(x),eY(es[i])]),C.muted,1.2,[3,3]);
  ctx.fillStyle=C.muted;ctx.font='11px "IBM Plex Mono",monospace';ctx.textAlign='left';ctx.textBaseline='middle';
  for(const v of niceTicks(e0-20,e1+20,4))ctx.fillText(v,w-pad.r+5,eY(v));
  line(ctx,xs.map((x,i)=>[X(x),Y(ts[i])]),C.ign,2.4);
  const mx=X(clamp(o.mbt,-5,50));line(ctx,[[mx,pad.t],[mx,h-pad.b]],C.ink,1,[4,4]);label(ctx,`MBT ${o.mbt.toFixed(1)}°`,mx-4,h-pad.b-6,C.ink,'right');
  const cx=X(clamp(o.adv,-5,50)),cy=Y(o.T);ctx.fillStyle=o.kn>0?C.bad:C.ign;ctx.strokeStyle=C.panel;ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(cx,cy,6,0,7);ctx.fill();ctx.stroke();
  label(ctx,`${o.adv.toFixed(1)}° · ${o.T.toFixed(0)} Nm`,cx+(cx>w/2?-9:9),cy<pad.t+40?cy+22:cy-8,C.ink,cx>w/2?'right':'left');
  $('sweepinfo').textContent=`${o.N} 1/min · ${o.MAP.toFixed(0)} kPa`;}

// ---- cam map
function drawCam(o){const cv=$('cCam'),{ctx,w,h}=prep(cv);const pad={l:44,r:14,t:20,b:28};
  const w_=clamp((o.MAP-75)/20,0,1),useT=w_>=0.5;const vals=[];let best=null,vmin=1e9,vmax=-1e9;
  for(let ce=0;ce<=40;ce+=2.5)for(let ci=0;ci<=50;ci+=2.5){const e=evalPt(o.N,o.MAP,o.adv,o.afr,ci,ce);
    let v=useT?e.T:(e.bsfc&&e.bsfc<2000?-e.bsfc:null);if(e.cov>5&&v!=null)v-=useT?0:0;
    vals.push({ci,ce,v,kn:e.kn>0,cov:e.cov});if(v!=null){vmin=Math.min(vmin,v);vmax=Math.max(vmax,v);if(e.cov<=5&&(!best||v>best.v))best={ci,ce,v};}}
  const{X,Y}=axes(ctx,w,h,pad,-1.25,51.25,-1.25,41.25,[0,10,20,30,40,50],[0,10,20,30,40],T("szívó előre °"),T("kipufogó késve °"));
  const cw=X(2.5)-X(0),ch=Y(0)-Y(2.5);const bl=+C['heat-bad-l'],gl=+C['heat-good-l'];
  for(const c of vals){let col;if(c.v==null)col=C['panel-2'];else{const f=vmax>vmin?(c.v-vmin)/(vmax-vmin):1;const g=Math.pow(f,1.6);col=`hsl(${178-g*8},${40+g*30}%,${bl+(gl-bl)*g}%)`;}
    ctx.fillStyle=col;ctx.fillRect(X(c.ci)-cw/2,Y(c.ce)-ch/2,cw+0.5,ch+0.5);
    if(c.cov>5){ctx.fillStyle=C.warn;ctx.globalAlpha=0.35;ctx.fillRect(X(c.ci)-cw/2,Y(c.ce)-ch/2,cw+0.5,ch+0.5);ctx.globalAlpha=1;}
    if(c.kn){ctx.save();ctx.beginPath();ctx.rect(X(c.ci)-cw/2,Y(c.ce)-ch/2,cw,ch);ctx.clip();ctx.strokeStyle=C.bad;ctx.lineWidth=1.2;
      for(let k=-ch;k<cw;k+=5){ctx.beginPath();ctx.moveTo(X(c.ci)-cw/2+k,Y(c.ce)+ch/2);ctx.lineTo(X(c.ci)-cw/2+k+ch,Y(c.ce)-ch/2);ctx.stroke();}ctx.restore();}}
  if(best){const bx=X(best.ci),by=Y(best.ce);ctx.strokeStyle=C.ink;ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(bx-6,by-6);ctx.lineTo(bx+6,by+6);ctx.moveTo(bx+6,by-6);ctx.lineTo(bx-6,by+6);ctx.stroke();}
  const ux=X(o.ci),uy=Y(o.ce);ctx.strokeStyle=C.panel;ctx.lineWidth=5;ctx.beginPath();ctx.arc(ux,uy,7,0,7);ctx.stroke();ctx.strokeStyle=C.ink;ctx.lineWidth=2.2;ctx.beginPath();ctx.arc(ux,uy,7,0,7);ctx.stroke();
  const cur=useT?`${o.T.toFixed(0)} Nm`:(o.bsfc?`${o.bsfc.toFixed(0)} g/kWh`:'–');const bv=best?(useT?`${best.v.toFixed(0)} Nm`:`${(-best.v).toFixed(0)} g/kWh`):'–';
  $('caminfo').textContent=T("cél: {0} · most {1} · legjobb {2}",useT?T("nyomaték"):T("fogyasztás (BSFC)"),cur,bv);}

// ---- pedal map
function drawPedal(N,p,o){const cv=$('cPedal'),{ctx,w,h}=prep(cv);const pad={l:44,r:14,t:20,b:26};
  const{X,Y}=axes(ctx,w,h,pad,0,100,20,100,[0,20,40,60,80,100],[20,40,60,80,100],T("pedál %"),'MAP kPa');
  const refs=[1500,3500,6500].filter(r=>Math.abs(r-N)>400);
  refs.forEach((r,i)=>{const pts=[];for(let q=0;q<=100;q+=2)pts.push([X(q),Y(solveMap(r,q/100,S.tb))]);line(ctx,pts,C.muted,1.2,[2+i*2,3]);
    const yy=Y(solveMap(r,0.14,S.tb));label(ctx,`${r}`,X(14)+3,yy-3,C.muted);});
  const pts=[];for(let q=0;q<=100;q+=1)pts.push([X(q),Y(solveMap(N,q/100,S.tb))]);line(ctx,pts,C.afr,2.4);
  ctx.fillStyle=C.afr;ctx.strokeStyle=C.panel;ctx.lineWidth=2;ctx.beginPath();ctx.arc(X(p*100),Y(o.MAP),6,0,7);ctx.fill();ctx.stroke();
  label(ctx,`${N} 1/min: ${o.MAP.toFixed(0)} kPa`,X(p*100)+(p>0.6?-10:10),Y(o.MAP)+(o.MAP>85?18:-8),C.ink,p>0.6?'right':'left');
  $('pedalLegend').innerHTML=T("<span><i style=\"background:var(--afr)\"></i>{0} 1/min (most)</span><span><i style=\"background:var(--muted)\"></i>szaggatott: {1} 1/min</span>",N,refs.join(', '));}

// ---- dyno
function drawDyno(N,p0){const p=S.dynoWot?1:p0;const cv=$('cDyno'),{ctx,w,h}=prep(cv);const pad={l:48,r:48,t:22,b:28};
  const pts=[],ipts=[];for(let n=1000;n<=7500;n+=125){pts.push(opAt(n,p,S.tb));ipts.push(opAt(n,p,S.ideal));}
  const tmax=Math.max(60,...pts.map(e=>e.T),...ipts.map(e=>e.T))*1.1,pmax=Math.max(20,...pts.map(e=>e.P),...ipts.map(e=>e.P))*1.1;
  const tmin=Math.min(0,...pts.map(e=>e.T),...ipts.map(e=>e.T));
  const{X,Y}=axes(ctx,w,h,pad,1000,7500,tmin,tmax,[1000,2000,3000,4000,5000,6000,7000],niceTicks(tmin,tmax,5),'1/min','Nm','kW');
  const PY=v=>Y(tmin)+(Y(tmax)-Y(tmin))*v/pmax;
  ctx.fillStyle=C.muted;ctx.font='11px "IBM Plex Mono",monospace';ctx.textAlign='left';ctx.textBaseline='middle';
  for(const v of niceTicks(0,pmax,5))ctx.fillText(v,w-pad.r+5,PY(v));
  line(ctx,ipts.map(e=>[X(e.N),Y(e.T)]),C.ign,1.4,[5,4]);line(ctx,ipts.map(e=>[X(e.N),PY(Math.max(0,e.P))]),C.afr,1.4,[5,4]);
  line(ctx,pts.map(e=>[X(e.N),Y(e.T)]),C.ign,2.6);line(ctx,pts.map(e=>[X(e.N),PY(Math.max(0,e.P))]),C.afr,2.6);
  ctx.fillStyle=C.bad;for(const e of pts)if(e.kn>0){ctx.beginPath();ctx.arc(X(e.N),Y(e.T),3.5,0,7);ctx.fill();}
  const nx=X(N);line(ctx,[[nx,pad.t],[nx,h-pad.b]],C.ink,1,[2,3]);
  const pk=pts.reduce((a,e)=>e.T>a.T?e:a),pp=pts.reduce((a,e)=>e.P>a.P?e:a),ipk=ipts.reduce((a,e)=>e.T>a.T?e:a),ipp=ipts.reduce((a,e)=>e.P>a.P?e:a);
  label(ctx,`${pk.T.toFixed(0)} Nm`,X(pk.N),Y(pk.T)-6,C.ign,'center');label(ctx,`${pp.P.toFixed(0)} kW`,X(pp.N),PY(pp.P)-6,C.afr,'center');
  const kc=pts.filter(e=>e.kn>0).length;
  $('dynoinfo').textContent=T("{0}% pedálon · csúcs {1} Nm / {2} kW ({3} LE) · optimum {4} Nm / {5} kW{6}",Math.round(p*100),pk.T.toFixed(0),pp.P.toFixed(0),(pp.P*1.341).toFixed(0),ipk.T.toFixed(0),ipp.P.toFixed(0),kc?T(" · {0} kopogó pont",kc):'');}

// ---- scores & missions
function renderScores(){const t=S.tb;let s={ign:0,afr:0,cin:0,cex:0},n=0,knockCells=0;
  const camAcc={cin:0,cex:0};
  for(let mi=0;mi<NM;mi++)for(let ri=0;ri<NR;ri++){n++;const N=RPM_AX[ri],M=MAP_AX[mi];const e=cellEval(mi,ri);
    const id=cellIdeal('ign',mi,ri);if(e.kn>0){knockCells++;}else s.ign+=Math.max(0,1-Math.abs(t.ign[mi][ri]-id)/6);
    s.afr+=Math.max(0,1-Math.abs(t.afr[mi][ri]-S.ideal.afr[mi][ri])/1.2);
    const b=S.best[mi][ri];const afr=idealAfr(M);
    // intake scored with ideal exhaust, exhaust with ideal intake → each table judged on its own
    const oi=camObj(N,M,t.cin[mi][ri],b.ce,afr).o,oe=camObj(N,M,b.ci,t.cex[mi][ri],afr).o;const den=Math.max(0.3,Math.abs(b.o));
    camAcc.cin+=clamp(1-(b.o-oi)/den*12,0,1);camAcc.cex+=clamp(1-(b.o-oe)/den*12,0,1);}
  const pc={ign:s.ign/n,afr:s.afr/n,cin:camAcc.cin/n,cex:camAcc.cex/n};const tot=(pc.ign+pc.afr+pc.cin+pc.cex)/4;
  const bar=(lab,v,col,sub)=>`<div class="score"><div class="lab">${lab}</div><div class="num" style="font-size:22px;font-weight:600">${Math.round(v*100)}<small class="muted" style="font-size:12px"> %</small></div><div class="bar2"><span style="width:${v*100}%;background:var(${col})"></span></div>${sub?`<div class="muted" style="font-size:12px;margin-top:3px">${sub}</div>`:''}</div>`;
  $('scores').innerHTML=bar(T("Összesen"),tot,'--ink')+bar(T("Gyújtás"),pc.ign,'--ign',knockCells?T("<span style=\"color:var(--bad)\">{0} cella kopog</span>",knockCells):T("nincs kopogó cella"))+bar(T("Keverék"),pc.afr,'--exh')+bar(T("Szívó VVT"),pc.cin,'--cam')+bar(T("Kipufogó VVT"),pc.cex,'--afr');
  // missions
  const M=[];
  let ok=true;for(let mi=0;mi<NM;mi++)if(MAP_AX[mi]>=90)for(let ri=0;ri<NR;ri++)if(cellEval(mi,ri).kn>0)ok=false;
  M.push([ok,T("Teljes gázon ne kopogjon"),T("90–100 kPa sorok, minden fordulaton a kopogási határ alatt")]);
  ok=true;for(let mi=0;mi<NM;mi++)for(let ri=0;ri<NR;ri++){const N=RPM_AX[ri],P=MAP_AX[mi];if(P<=80&&Math.abs(t.afr[mi][ri]-14.7)>0.25)ok=false;if(P>=95&&(t.afr[mi][ri]<12.5||t.afr[mi][ri]>13.1))ok=false;}
  M.push([ok,T("Keverék célértékre"),T("≤ 80 kPa: 14,7 AFR (±0,2) · ≥ 95 kPa: 12,5–13,1 AFR")]);
  ok=true;for(let mi=0;mi<NM;mi++)if(MAP_AX[mi]>=95)for(let ri=0;ri<NR;ri++){const b=S.best[mi][ri],o=camObj(RPM_AX[ri],MAP_AX[mi],t.cin[mi][ri],t.cex[mi][ri],idealAfr(MAP_AX[mi])).o;if(o<b.o*0.98)ok=false;}
  M.push([ok,T("Vezérlés teljes gázra"),T("95–100 kPa sorokban a nyomaték az elérhető 98%-án belül")]);
  ok=true;for(let mi=0;mi<NM;mi++)for(let ri=0;ri<NR;ri++){const N=RPM_AX[ri],P=MAP_AX[mi];if(N>=2000&&N<=4500&&P>=40&&P<=70){const d=Math.abs(t.ign[mi][ri]-cellIdeal('ign',mi,ri));if(d>2||cellEval(mi,ri).kn>0)ok=false;}}
  M.push([ok,T("Részterhelés gyújtás MBT-n"),T("2000–4500 1/min, 40–70 kPa: ±2°-on belül az optimumtól")]);
  ok=true;let gain=false;for(let mi=0;mi<NM;mi++){const P=MAP_AX[mi];if(P>=25&&P<=40){const e=cellEval(mi,0);if(e.cov>3)ok=false;}if(P>=40&&P<=70)for(let ri=3;ri<=8;ri++)if(t.cin[mi][ri]+t.cex[mi][ri]>=20)gain=true;}
  M.push([ok&&gain,T("Átfedés okosan"),T("Részterhelésen legyen átfedés (≥ 20°), de alapjáraton (800 1/min, 25–40 kPa) maradjon COV < 3%")]);
  if(window.onPadMissions)window.onPadMissions(M.filter(m=>m[0]).length);
  $('missions').innerHTML=M.map(([d,t,s])=>`<li class="${d?'done':''}"><span class="ck">${d?'✓':''}</span><span class="t">${t}<small>${s}</small></span></li>`).join('');}


// ---- road mode
const VEH={m:1250,r:0.31,g:[3.36,1.95,1.36,1.03,0.84,0.70],fd:4.3,eff:0.9,crr:0.012,cda:0.62};
S.mode='bench';S.road={v:0,gear:0,N:900,t:0,a:0,hist:[],brake:false,slip:false,raf:0,last:0,heavy:0};
const ratio=g=>VEH.g[g]*VEH.fd;
const wheelN=(v,g)=>v/(2*Math.PI*VEH.r)*60*ratio(g);
function simStep(dt){const R=S.road,p=+$('pedal').value/100,gr=+$('grade').value/100;const wr=wheelN(R.v,R.gear);
  let N,drive=true;R.slip=false;
  if(wr<1000){if(p<0.02){N=850;drive=false;}else{N=Math.max(wr,1000+1800*p);R.slip=N>wr+50;}}else N=wr;
  N=Math.min(N,7700);
  let T=opAt(N,p,S.tb).T;if(N>=7500)T=Math.min(T,-15);
  const Fd=drive?T*ratio(R.gear)*VEH.eff/VEH.r:0;
  const ang=Math.atan(gr),mg=VEH.m*9.81;
  let Fr=(R.v>0.1?VEH.crr*mg*Math.cos(ang):0)+0.5*1.2*VEH.cda*R.v*R.v+mg*Math.sin(ang);
  if(R.brake&&R.v>0.1)Fr+=6000;
  const me=VEH.m*(1.03+0.0012*Math.pow(ratio(R.gear),2));
  let a=(Fd-Fr)/me;if(R.v<=0.05&&a<0){a=0;R.v=0;}
  R.v=Math.max(0,R.v+a*dt);R.N=N;R.t+=dt;R.a=a;}
function loop(ts){const R=S.road;if(S.mode!=='road')return;
  const dt=R.last?Math.min(0.05,(ts-R.last)/1000):0.016;R.last=ts;
  for(let i=0;i<4;i++)simStep(dt/4);
  $('rpm').value=R.N;
  const heavy=ts-R.heavy>300;if(heavy)R.heavy=ts;
  update(!heavy);
  R.hist.push({t:R.t,N:R.N,v:R.v,p:+$('pedal').value/100,MAP:OP.MAP,kn:OP.kn});
  while(R.hist.length&&R.t-R.hist[0].t>21)R.hist.shift();
  R.raf=requestAnimationFrame(loop);}
function renderGears(){const el=$('gears');el.innerHTML='';VEH.g.forEach((_,i)=>{const b=document.createElement('button');b.className='btn';b.textContent=i+1;
  b.setAttribute('aria-pressed',i===S.road.gear);b.onclick=()=>shift(i);el.appendChild(b);});}
const MSG=$('roadmsg').innerHTML;let msgT=0;
function flash(t){$('roadmsg').innerHTML=`<span style="color:var(--bad)">${t}</span>`;clearTimeout(msgT);msgT=setTimeout(()=>$('roadmsg').innerHTML=MSG,1800);}
function shift(g){const R=S.road;if(g<0||g>=VEH.g.length)return;
  if(wheelN(R.v,g)>7700){flash(T("Erre visszaváltva túlpörögne a motor"));return;}R.gear=g;renderGears();}
function setMode(m){S.mode=m;const road=m==='road',R=S.road;
  $('mBench').setAttribute('aria-pressed',!road);$('mRoad').setAttribute('aria-pressed',road);
  for(const id of['roadGear','roadGrade','roadAct','roadPanel'])$(id).hidden=!road;$('benchOps').hidden=road;
  $('rpm').disabled=road;$('rpmlab').textContent=road?T("Fordulat (a menet adja)"):T("Fordulatszám");
  cancelAnimationFrame(R.raf);
  if(road){const N=+$('rpm').value;R.gear=2;R.v=N>=1100?N/60/ratio(2)*2*Math.PI*VEH.r:0;if(!R.v)R.gear=0;
    R.N=Math.max(850,N);R.t=0;R.hist=[];R.last=0;R.heavy=0;R.brake=false;renderGears();R.raf=requestAnimationFrame(loop);}
  else{$('rpm').value=Math.round(clamp(R.N,800,7500)/50)*50;update();drawTrail();}}
$('mBench').onclick=()=>setMode('bench');$('mRoad').onclick=()=>setMode('road');
$('grade').oninput=()=>{$('gradev').innerHTML=`${$('grade').value} <small>%</small>`;};
const br=$('brake');br.addEventListener('pointerdown',()=>S.road.brake=true);
for(const ev of['pointerup','pointerleave','pointercancel'])br.addEventListener(ev,()=>S.road.brake=false);
$('stop').onclick=()=>{S.road.v=0;S.road.gear=0;$('pedal').value=0;renderGears();};
document.addEventListener('keydown',e=>{if(S.mode!=='road'||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.target.closest&&e.target.closest('input,select,textarea,#tblwrap'))return;const k=e.key.toLowerCase();
  if(k==='w'){$('pedal').value=Math.min(100,+$('pedal').value+10);}
  else if(k==='s'){$('pedal').value=Math.max(0,+$('pedal').value-10);}
  else if(k==='e')shift(S.road.gear+1);else if(k==='q')shift(S.road.gear-1);
  else if(k===' '){S.road.brake=true;e.preventDefault();}});
document.addEventListener('keyup',e=>{if(e.key===' ')S.road.brake=false;});
function centers(){const G=[];for(let i=0;i<NM;i++)G.push([]);
  for(const td of $('map').querySelectorAll('td'))G[+td.dataset.m][+td.dataset.r]=[td.offsetLeft+td.offsetWidth/2,td.offsetTop+td.offsetHeight/2];return G;}
function gpos(G,q){const[r0,r1,fr]=axPos(RPM_AX,q.N),[m0,m1,fm]=axPos(MAP_AX,q.MAP);const a=G[m0][r0],b=G[m1][r1];
  return{x:a[0]+(b[0]-a[0])*fr,y:a[1]+(b[1]-a[1])*fm};}
function drawTrail(){const cv=$('trail'),tbl=$('map');const w=tbl.offsetWidth,h=tbl.offsetHeight,dpr=window.devicePixelRatio||1;
  if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);cv.style.width=w+'px';cv.style.height=h+'px';}
  const ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  if(S.mode!=='road')return;const G=centers(),now=S.road.t,pts=S.road.hist.filter(q=>now-q.t<=8);
  ctx.lineCap='round';ctx.strokeStyle=C.ink;ctx.lineWidth=3;
  for(let i=1;i<pts.length;i++){const a=gpos(G,pts[i-1]),b=gpos(G,pts[i]);ctx.globalAlpha=Math.max(0.06,1-(now-pts[i].t)/8)*0.8;
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
  ctx.globalAlpha=1;ctx.fillStyle=C.bad;for(const q of pts)if(q.kn>0){const a=gpos(G,q);ctx.beginPath();ctx.arc(a.x,a.y,3.5,0,7);ctx.fill();}}
function drawRoad(){const cv=$('cRoad');if(!cv.clientWidth)return;const{ctx,w,h}=prep(cv);const pad={l:48,r:44,t:20,b:26};const R=S.road;
  const H=R.hist.filter(q=>q.t>=R.t-20);const vmax=Math.max(60,...H.map(q=>q.v*3.6))*1.15;
  const{X,Y}=axes(ctx,w,h,pad,-20,0,0,8000,[-20,-15,-10,-5,0],[0,2000,4000,6000,8000],T("idő (s)"),'1/min','km/h');
  const VY=v=>Y(0)+(Y(8000)-Y(0))*v/vmax;
  ctx.fillStyle=C.muted;ctx.font='11px "IBM Plex Mono",monospace';ctx.textAlign='left';ctx.textBaseline='middle';
  for(const t of niceTicks(0,vmax,4))ctx.fillText(t,w-pad.r+5,VY(t));
  if(H.length>1){ctx.fillStyle=C.muted;ctx.globalAlpha=0.16;ctx.beginPath();ctx.moveTo(X(H[0].t-R.t),Y(0));
    for(const q of H)ctx.lineTo(X(q.t-R.t),Y(0)+(Y(8000)-Y(0))*0.3*q.p);ctx.lineTo(X(0),Y(0));ctx.closePath();ctx.fill();ctx.globalAlpha=1;}
  line(ctx,H.map(q=>[X(q.t-R.t),Y(q.N)]),C.ign,2.2);line(ctx,H.map(q=>[X(q.t-R.t),VY(q.v*3.6)]),C.afr,2.2);
  ctx.fillStyle=C.bad;for(const q of H)if(q.kn>0){ctx.beginPath();ctx.arc(X(q.t-R.t),Y(q.N),3,0,7);ctx.fill();}
  $('roadinfo').textContent=T("{0} km/h · {1}. fokozat · {2} 1/min · {3}% emelkedő",(R.v*3.6).toFixed(0),R.gear+1,Math.round(R.N),$('grade').value);}

// ---- boot
const setDyno=w=>{S.dynoWot=w;$('dwot').setAttribute('aria-pressed',w);$('dcur').setAttribute('aria-pressed',!w);update();};
$('dwot').onclick=()=>setDyno(true);$('dcur').onclick=()=>setDyno(false);
window.PAD={enter(){readTokens();renderTable();renderScores();update();},leave(){if(S.mode==='road')setMode('bench');}};
function boot(){load();$('oct').value=String(ENV.oct);$('iat').value=ENV.iat;readTokens();computeIdeal();buildTabs();renderTable();renderScores();update();}
const mq=matchMedia('(prefers-color-scheme: dark)');const retheme=()=>{readTokens();update();};
mq.addEventListener?mq.addEventListener('change',retheme):mq.addListener(retheme);
new MutationObserver(retheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
let rz=0;window.addEventListener('resize',()=>{cancelAnimationFrame(rz);rz=requestAnimationFrame(update);});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>update());
boot();
// ==/APP==


})();
