// Motormodell / engine model (shared by chapters 1–10)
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
