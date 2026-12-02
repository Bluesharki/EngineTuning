// Nyelv és fordítás / language and translation
// A forrásnyelv a magyar: T("magyar szöveg {0}", érték) a window.I18N szótárból fordít, ha az oldal nem magyar.
// Source language is Hungarian: T() looks the string up in window.I18N when the page language is not "hu".
const LANG=(document.documentElement.lang||'hu').slice(0,2);
const DEC=LANG==='hu'?',':'.';
function T(s,...a){const d=window.I18N;let r=(LANG!=='hu'&&d&&Object.prototype.hasOwnProperty.call(d,s))?d[s]:s;
  return a.length?r.replace(/\{(\d+)\}/g,(m,i)=>a[+i]!==undefined?a[+i]:m):r;}
// Nyelvváltó: megtartja a fejezetet (#hash) és megjegyzi a választást
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[data-lang]');if(!a)return;
  try{localStorage.setItem('lang',a.dataset.lang);}catch(err){}
  e.preventDefault();location.href=a.getAttribute('href')+(location.protocol==='file:'?'index.html':'')+location.hash;});
