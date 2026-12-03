// Haladó tanfolyam: navigáció, kvízek, 1–4. fejezet / advanced course: navigation, quizzes, chapters 1–4
(function () {
'use strict';
const $ = id => document.getElementById(id);
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const fmt = (v, d = 0) => v == null || !isFinite(v) ? '–' : v.toFixed(d).replace('.', DEC);
const sgn = (v, d = 1) => { if (v == null || !isFinite(v)) return '–'; const r = +v.toFixed(d); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toFixed(d).replace('.', DEC); };
const tile = (lab, v, unit, sub, cls) => `<div class="tile${cls ? ' ' + cls : ''}"><div class="lab">${lab}</div><div class="v">${v}${unit ? ` <small>${unit}</small>` : ''}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
const press = (el, on) => el.setAttribute('aria-pressed', on ? 'true' : 'false');

// ---- modell / model
const eng = EngineModel.makeEngine(SPECS.base);
const TB = EngineModel.idealTables(eng);
const VE0 = EngineEcu.trueVe(eng, TB);
const withVe = ve => Object.assign({}, TB, { ve });

// ---- rajzolás / drawing
let C = {};
function readTokens() { const cs = getComputedStyle(document.documentElement); for (const k of ['bg', 'panel', 'panel-2', 'ink', 'muted', 'line', 'ign', 'cam', 'afr', 'exh', 'bad', 'warn', 'good', 'grid']) C[k] = cs.getPropertyValue('--' + k).trim(); }
function prep(cv) {
  if (!cv.dataset.h) cv.dataset.h = cv.getAttribute('height');
  const dpr = window.devicePixelRatio || 1, w = Math.max(240, cv.clientWidth), h = +cv.dataset.h;
  cv.style.height = h + 'px';
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h); return { ctx, w, h };
}
function niceTicks(a, b, n) {
  const span = b - a; if (!(span > 0)) return [a];
  const mag = Math.pow(10, Math.floor(Math.log10(span / n)));
  const s = [1, 2, 2.5, 5, 10].map(x => x * mag).find(x => span / x <= n) || mag * 10;
  const o = []; for (let v = Math.ceil(a / s) * s; v <= b + 1e-9; v += s) o.push(+v.toFixed(6)); return o;
}
/*
 * Idődiagram sávokkal / time chart with stacked lanes.
 * o = { t0, t1, lanes: [{ h, y0, y1, ticks?, dec?, label, series: [{ pts, color, w, dash, step }], refs: [{ v, color, dash }], dots: [{t, v, color}] }] }
 */
function tchart(cv, o) {
  const { ctx, w, h } = prep(cv);
  const L = 44, R = 12, top = 8, bot = 22, gap = 14;
  const totalH = h - top - bot - gap * (o.lanes.length - 1);
  const sumH = o.lanes.reduce((s, l) => s + l.h, 0);
  const X = t => L + (t - o.t0) / (o.t1 - o.t0) * (w - L - R);
  let y = top;
  ctx.font = '11px "IBM Plex Mono",monospace';
  for (const lane of o.lanes) {
    const lh = totalH * lane.h / sumH, y0 = y, y1 = y + lh;
    const Y = v => y1 - (v - lane.y0) / (lane.y1 - lane.y0) * lh;
    ctx.strokeStyle = C.grid; ctx.fillStyle = C.muted; ctx.lineWidth = 1; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of lane.ticks || niceTicks(lane.y0, lane.y1, Math.max(2, Math.round(lh / 38)))) {
      ctx.beginPath(); ctx.moveTo(L, Y(v)); ctx.lineTo(w - R, Y(v)); ctx.stroke();
      ctx.fillText(v.toFixed(lane.dec || 0).replace('.', DEC), L - 6, Y(v));
    }
    ctx.strokeStyle = C.line; ctx.strokeRect(L, y0, w - L - R, lh);
    ctx.font = '600 11px "Barlow Condensed",sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = C.muted;
    ctx.fillText((lane.label || '').toUpperCase(), L + 6, y0 + 4);
    ctx.font = '11px "IBM Plex Mono",monospace';
    ctx.save(); ctx.beginPath(); ctx.rect(L, y0, w - L - R, lh); ctx.clip();
    for (const r of lane.refs || []) { ctx.strokeStyle = r.color; ctx.lineWidth = 1.5; ctx.setLineDash(r.dash || [4, 4]); ctx.beginPath(); ctx.moveTo(L, Y(r.v)); ctx.lineTo(w - R, Y(r.v)); ctx.stroke(); ctx.setLineDash([]); }
    for (const s of lane.series) {
      if (!s.pts.length) continue;
      ctx.strokeStyle = s.color; ctx.lineWidth = s.w || 2; ctx.setLineDash(s.dash || []); ctx.globalAlpha = s.alpha || 1; ctx.beginPath();
      s.pts.forEach(([t, v], i) => {
        const px = X(t), py = Y(v);
        if (!i) ctx.moveTo(px, py); else if (s.step) { ctx.lineTo(px, Y(s.pts[i - 1][1])); ctx.lineTo(px, py); } else ctx.lineTo(px, py);
      });
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      if (s.marks) { ctx.fillStyle = s.color; for (const [t, v] of s.pts) { ctx.beginPath(); ctx.arc(X(t), Y(v), 2.4, 0, 7); ctx.fill(); } }
    }
    for (const d of lane.dots || []) { ctx.fillStyle = d.color; ctx.beginPath(); ctx.arc(X(d.t), Y(d.v), 3.5, 0, 7); ctx.fill(); }
    ctx.restore();
    y = y1 + gap;
  }
  ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (const t of niceTicks(o.t0, o.t1, Math.max(3, Math.round(w / 90)))) { const x = X(t); ctx.textAlign = x > w - R - 18 ? 'right' : 'center'; ctx.fillText(t.toFixed(o.tdec || 0).replace('.', DEC) + (o.xunit != null ? o.xunit : ' s'), Math.min(x, w - 2), h - bot + 6); }
}

// ---- fejezetek, haladás / chapters, progress
const CH = [
  { n: 1, t: T("Naplózás és szélessávú lambda"), d: T("Csatornák, mintavétel, és miért mindig a múltról beszél a szonda."), add: T("napló · szondakésés"), ready: true },
  { n: 2, t: T("Zárt hurok"), d: T("Rövid és hosszú távú korrekció, és miért leng a túl erős szabályzó."), add: T("STFT · LTFT"), ready: true },
  { n: 3, t: T("Terhelésmérés háromféleképp"), d: T("Nyomásalapú, MAF-os és szelepszög-alapú: hol téved melyik."), add: T("MAP · MAF · szelepszög"), ready: true },
  { n: 4, t: T("VE-tábla hangolása naplóból"), d: T("Naplóból cellakorrekció, szűrők, iterálás."), add: T("korrekció · szűrők"), ready: true },
  { n: 5, t: T("Szívócső-töltődés és falfilm"), d: T("Gyorsító dúsítás, és miért szegényedik el hirtelen gázadáskor."), add: T("X-tau"), ready: true },
  { n: 6, t: T("Kopogásszabályozás"), d: T("Hengerenkénti visszavétel és adaptív tanulás."), add: T("kopogásszabályzó"), ready: true },
  { n: 7, t: T("Nyomatékalapú ECU és e-gáz"), d: T("A pedál nyomatékot kér, az ECU dönt."), add: T("nyomatékmodell"), ready: true },
  { n: 8, t: T("Alapjárat-szabályozás"), d: T("Levegő és gyújtás együtt, gyújtástartalék."), add: T("alapjárat"), ready: true },
  { n: 9, t: T("Hidegindítás és bemelegedés"), d: T("Dúsítás, katalizátorfűtés."), add: T("hűtővíz"), ready: true },
  { n: 10, t: T("Környezeti korrekciók"), d: T("Magasság, szívott levegő, oktántanulás."), add: T("korrekciók"), ready: true },
  { n: 11, t: T("Injektorok"), d: T("Holtidő, átfolyás, rövid impulzusok."), add: T("injektor"), ready: true },
  { n: 12, t: T("Szívó- és kipufogó-rezonancia"), d: T("Csőhossz és hangolt nyomatéksáv."), add: T("rezonancia"), ready: true },
  { n: 13, t: 'Honda K20', d: T("Két bütyökprofil (VTEC) és szívóoldali VTC."), add: 'VTEC · VTC', ready: true },
  { n: 14, t: 'Mazda MX-5 (NB)', d: T("MAF-ról nyomásalapú számításra, utólagos vezérlő."), add: T("utólagos vezérlő"), ready: true },
  { n: 15, t: 'BMW S54', d: T("Egyedi pillangók, szelepszög és légtömegmérő, dupla VANOS."), add: T("egyedi pillangók · VANOS"), ready: true },
  { n: 16, t: 'GM LS3 V8', d: T("Tolórudas motor, vezérműtengely-csere, két hengersor."), add: T("vezérműtengely-csere"), ready: true },
  { n: 'B', t: T("Bónusz: Mazda MX-5 ND"), d: T("Közvetlen befecskendezés."), add: T("közvetlen befecskendezés"), ready: true },
  { n: 17, t: T("Hangolópad Pro"), d: T("Minden együtt, bármelyik motorral."), add: T("gyakorlótér"), ready: true },
];
const LS = 'motor-halado-v1';
let P = { done: {}, ans: {} };
try { const j = JSON.parse(localStorage.getItem(LS) || 'null'); if (j && j.done) P = { done: j.done || {}, ans: j.ans || {} }; } catch (e) { }
const saveP = () => { try { localStorage.setItem(LS, JSON.stringify(P)); } catch (e) { } };
const nReady = CH.filter(c => c.ready).length;
function renderNav(view) {
  let h = `<li><a href="#attekintes" ${view === 'attekintes' ? 'aria-current="page"' : ''}><span class="n">·</span><span class="t">${T("Áttekintés")}</span><span></span></a></li>`;
  for (const c of CH) {
    const id = 'fejezet-' + c.n, ok = P.done[c.n] ? '<span class="ok">✓</span>' : '<span></span>';
    h += c.ready ? `<li><a href="#${id}" ${view === id ? 'aria-current="page"' : ''}><span class="n">${c.n}.</span><span class="t">${c.t}</span>${ok}</a></li>`
      : `<li><span><span class="n">${c.n}.</span><span class="t">${c.t}</span><span></span></span></li>`;
  }
  $('toc').innerHTML = h;
  const done = Object.keys(P.done).length;
  $('prog').style.width = (done / nReady * 100) + '%';
  $('progtxt').textContent = T("{0} / {1} elérhető fejezet kész", done, nReady);
  $('road').innerHTML = CH.map(c => {
    const tag = P.done[c.n] ? `<span class="tag ok">${T("Kész")}</span>` : c.ready ? `<span class="tag go">${T("Elérhető")}</span>` : `<span class="tag">${T("Hamarosan")}</span>`;
    const lab = typeof c.n === 'number' ? T("{0}. fejezet", c.n) : T("Bónusz");
    const inner = `<div class="top"><span class="n">${lab}</span>${tag}</div><div class="t">${c.t}</div><div class="d">${c.d}</div><div class="add">+ ${c.add}</div>`;
    return c.ready ? `<a href="#fejezet-${c.n}">${inner}</a>` : `<div class="soon">${inner}</div>`;
  }).join('');
}

// ---- kvíz / quiz
const QUIZ = {
  1: [
    { q: T("Mire jó a késéskompenzáció a naplóban?"), o: [T("A lambdát ahhoz a pillanathoz rendeli, amikor az a keverék a hengerben volt"), T("Gyorsabbá teszi a szondát"), T("Csökkenti a napló méretét")], a: 0, why: T("A szonda késve látja a keveréket. Időben visszatolva a lambda ahhoz a fordulathoz és MAP-hez kerül, amelyiknél a keverék keletkezett.") },
    { q: T("Miért nem elég a gyári keskenysávú szonda teljes gázos hangoláshoz?"), o: [T("Mert csak a λ = 1 körül ad használható jelet, 0,87-nél szinte semmit nem mond"), T("Mert túl lassú"), T("Mert csak alapjáraton működik")], a: 0, why: T("A keskenysávú szonda jele λ = 1 körül ugrik, attól távolabb alig változik. Dúsításnál nem tudod meg belőle, mennyire dús a keverék.") },
    { q: T("Egy hirtelen gázadás utáni elszegényedés kb. 200 ms-ig tart. Melyik mintavétel mutatja megbízhatóan?"), o: ['5 Hz', '20 Hz', T("Mindegy")], a: 1, why: T("5 Hz-en 200 ms-onként van egy sor, könnyen átugorja. 20 Hz-en kb. négy pont esik bele.") },
  ],
  2: [
    { q: T("Az STFT +12%. Mit jelent ez?"), o: [T("Az ECU 12%-kal több benzint ad, mint amennyit a tábla mondana, mert a keverék szegény lenne"), T("A keverék 12%-kal dús"), T("A motor 12%-kal több levegőt szív")], a: 0, why: T("A pozitív korrekció benzint ad hozzá. Ott a tábla kevés levegőt becsül, vagyis a VE-érték kicsi.") },
    { q: T("Miért kezd lengeni a lambda túl nagy erősítésnél?"), o: [T("Mert a szabályzó a szonda késése alatt túlkorrigál, és mire ezt látja, már vissza kell húznia"), T("Mert az injektor nem bírja"), T("Mert az LTFT kikapcsol")], a: 0, why: T("A késés a hurokban van. Nagy erősítésnél a késés alatt felgyűlt korrekció túllő, és a hiba előjelet vált.") },
    { q: T("Teljes gázon, λ = 0,87-es célnál mi a helyzet a zárt hurokkal?"), o: [T("Nyitott: csak a tábla és az LTFT számít"), T("Zárt, és 0,87-re szabályoz"), T("Zárt, és 1,00-ra szabályoz")], a: 0, why: T("A hurok csak λ = 1 körül szabályoz. Dúsításnál nyitott, ezért kell jó tábla teljes gázon is.") },
  ],
  3: [
    { q: T("Melyik becslés siet előre hirtelen gázadáskor, mert a szívócső feltöltését is méri?"), o: [T("Nyomásalapú"), 'MAF', T("Egyik sem")], a: 1, why: T("A MAF a fojtószelep előtt méri a beáramló levegőt, és ebből egy rész előbb a szívócsövet tölti fel.") },
    { q: T("2000 méteren melyik becslés téved a legtöbbet korrekció nélkül?"), o: [T("Nyomásalapú"), 'MAF', T("Szelepszög-alapú")], a: 2, why: T("A szelepszög-alapú számítás csak a szelepszöget és a fordulatot ismeri, a ritkább levegőt nem látja.") },
    { q: T("Miért használnak szelepszög-alapú számítást egyedi pillangós motoroknál?"), o: [T("Mert ott a MAP alig változik a terheléssel, a szelepszög viszont jól mutatja"), T("Mert olcsóbb"), T("Mert gyorsabb a MAF-nál")], a: 0, why: T("Hengerenkénti pillangónál nincs közös szívócső-vákuum, amiből jól lehetne olvasni a terhelést.") },
  ],
  4: [
    { q: T("A mért λ = 1,05, a cél 1,00, az STFT +3%. Mennyi a korrekció?"), o: ['+2%', '+5%', '+8%'], a: 2, why: T("1,05 / 1,00 × 1,03 ≈ 1,08. A VE-tábla abban a pontban kb. 8%-kal kevés.") },
    { q: T("Miért kell kiszűrni a gázelvételes sorokat?"), o: [T("Mert lekapcsoláskor nincs égés, utána a falfilm újratöltődik, és a lambda nem a VE-ről szól"), T("Mert túl kevés a minta"), T("Mert ott nincs szonda")], a: 0, why: T("Ezekben a sorokban a keveréket a lekapcsolás és a falfilm határozza meg, nem a VE-tábla.") },
    { q: T("Javítottál a táblán. Ráeresztheted ugyanazt a naplót újra?"), o: [T("Nem: a napló a régi táblával készült, új mérőút kell"), T("Igen, így gyorsabb"), T("Csak ha a hiba nagy")], a: 0, why: T("A korrekció a naplózáskor érvényes táblához képest mutatja a hibát. A régi naplót az új táblára ráeresztve kétszer javítanál.") },
  ],
  5: [
    { q: T("Miért szegényedik el a keverék hirtelen gázadáskor, ha az ECU pontosan tudja, mennyi levegő megy be?"), o: [T("Mert a befecskendezett többlet egy része a szívócső falára tapad, és csak később párolog el"), T("Mert a benzinszivattyú lassú"), T("Mert a lambdaszonda késik")], a: 0, why: T("A falfilm elnyeli a többlet egy részét. A szonda késése csak a mérést tolja el, a keveréket nem.") },
    { q: T("Hideg motornál hogyan változik az X és a τ?"), o: [T("Mindkettő nő: több tapad le, és lassabban párolog"), T("Mindkettő csökken"), T("Nem változnak")], a: 0, why: T("Hideg falon a benzin rosszul párolog. Ezért kell hidegen nagyobb kompenzáció.") },
    { q: T("Mi a különbség a gyorsító dúsítás és az X-tau kompenzáció között?"), o: [T("A gyorsító dúsítás a szelepszög változására ad plusz benzint, az X-tau a falon lévő benzinmennyiséget modellezi"), T("Ugyanaz a kettő"), T("Az X-tau csak hidegen működik")], a: 0, why: T("A szelepszög-alapú dúsítás közelítés. Az X-tau számon tartja a falfilmet, ezért pontosabb.") },
  ],
  6: [
    { q: T("Miért hengerenként szabályoz a kopogásszabályzó?"), o: [T("Mert a hengerek kopogási határa különbözik, a melegebbek előbb kopognak"), T("Mert így olcsóbb"), T("Mert csak egy érzékelő van")], a: 0, why: T("A középső hengerek általában melegebbek. Ha mindet visszavenné, a többi henger fölöslegesen veszítene nyomatékot.") },
    { q: T("Mi történik, ha túl alacsony a kopogási küszöb?"), o: [T("A motor saját zaját is kopogásnak veszi, és fölöslegesen visszaveszi a gyújtást"), T("Gyorsabban gyorsul az autó"), T("Semmi")], a: 0, why: T("A hamis jelzések miatt a gyújtás ok nélkül hátrébb kerül, a motor gyengébb lesz.") },
    { q: T("A naplóban egy cellában állandóan 4° a visszavétel. Mi a teendő?"), o: [T("Vedd vissza a gyújtást a táblában abban a tartományban"), T("Emeld a küszöböt"), T("Kapcsold ki a szabályzót")], a: 0, why: T("A szabályzó védőháló. Az állandó visszavétel azt jelenti, hogy a tábla túl előre áll.") },
  ],
  7: [
    { q: T("E-gázas autóban mit kér a pedál?"), o: [T("Nyomatékot, amit az ECU szelepállássá és gyújtássá alakít"), T("Közvetlenül a szelepállást"), T("Fordulatszámot")], a: 0, why: T("A pedáltérkép a pedálállásból kért nyomatékot csinál, a többit az ECU számolja ki.") },
    { q: T("Melyik út csökkenti gyorsabban a nyomatékot?"), o: [T("A gyújtás-visszavétel, néhány ezredmásodperc alatt"), T("A fojtószelep zárása"), T("Egyforma gyors")], a: 0, why: T("A szelep zárása után a szívócsőben lévő levegő még bemegy. A gyújtás a következő égésnél hat.") },
    { q: T("Miért nem csak gyújtással veszi el a nyomatékot az ECU?"), o: [T("Mert pazarló: a benzin elég, de a hő a kipufogóba megy, nő a kipufogógáz-hőmérséklet"), T("Mert a gyújtás lassú"), T("Mert a gyújtás nem hat a nyomatékra")], a: 0, why: T("Rövid beavatkozásra jó, tartósan a levegőt kell csökkenteni.") },
  ],
  8: [
    { q: T("Mi a gyújtástartalék?"), o: [T("Az MBT-nél szándékosan hátrébb állított alapjárati gyújtás, hogy előre állítva azonnal nyomatékot lehessen adni"), T("A kopogásszabályzó visszavétele"), T("A pótgyújtógyertya")], a: 0, why: T("Az MBT-n álló gyújtásból nem lehet több nyomatékot kihozni, a hátrébb állítottból igen.") },
    { q: T("Mit csinál az előrecsatolás a klíma bekapcsolásakor?"), o: [T("Már a kompresszor rákapcsolása előtt több levegőt ad, nem várja meg a fordulatesést"), T("Kikapcsolja a klímát"), T("Megemeli a cél-fordulatot 2000-re")], a: 0, why: T("Amiről az ECU előre tud, arra előre fel tud készülni.") },
    { q: T("Mibe kerül a nagyobb gyújtástartalék?"), o: [T("Több benzinbe, mert a hátrébb állított gyújtás rosszabb hatásfokú"), T("Semmibe"), T("Kopogásba")], a: 0, why: T("Ugyanahhoz az alapjárathoz több levegő és benzin kell, ha a gyújtás nem az optimumon áll.") },
  ],
  9: [
    { q: T("Miért kell hidegen több benzin?"), o: [T("Mert a benzin egy része nem párolog el időben, a hatásos keverék szegényebb"), T("Mert hidegen sűrűbb a benzin"), T("Mert a szonda hidegen rosszul mér")], a: 0, why: T("A hideg falon és levegőben cseppként maradó benzin nem ég el rendesen. Ezt pótolja a bemelegedési dúsítás.") },
    { q: T("Mire jó az indítás utáni dúsítás?"), o: [T("A száraz szívócsőfal az első másodpercekben elnyeli a benzint, ezt pótolja"), T("A katalizátort fűti"), T("A szondát melegíti")], a: 0, why: T("Indításkor még nincs falfilm, az első adagok egy része a falon marad. Néhány másodperc alatt ez feltöltődik.") },
    { q: T("Miért állítják hátrébb a gyújtást hidegindítás után?"), o: [T("Hogy a hő a kipufogóba menjen, és a katalizátor hamar beinduljon"), T("Hogy ne kopogjon"), T("Hogy kevesebbet fogyasszon")], a: 0, why: T("A késői égés forróbb kipufogógázt ad. Ez benzinbe kerül, de a katalizátor feleannyi idő alatt dolgozni kezd.") },
  ],
  10: [
    { q: T("Mi történik melegben, ha az ECU nem korrigál a szívott levegő hőmérsékletére?"), o: [T("Dúsan jár, mert sűrűbb levegőt feltételez, mint amilyen valójában van"), T("Szegényen jár"), T("Semmi")], a: 0, why: T("A meleg levegő ritkább. Ha az ECU hidegebbet feltételez, több levegővel számol, és több benzint ad.") },
    { q: T("Mire jó a levegő-hőmérséklet szerinti gyújtáskorrekció?"), o: [T("Meleg levegőnél előre visszaveszi a gyújtást, mielőtt kopogna"), T("Hidegben dúsít"), T("A szondát kalibrálja")], a: 0, why: T("Meleg töltetnél lejjebb jön a kopogási határ. A korrekció ezt a szabályzó előtt kezeli.") },
    { q: T("Honnan tudja az ECU, hogy jobb benzint tankoltál?"), o: [T("Sokáig nem kopog, ezért óvatosan előrébb tanulja a gyújtást"), T("Az üzemanyagszint-jeladóból"), T("Sehonnan")], a: 0, why: T("Az oktántanulás a kopogásszabályzó viselkedéséből következtet, és lassan igazít.") },
  ],
  11: [
    { q: T("Minden cellában ugyanannyi, −9%-os a keverékhiba. Mi a legvalószínűbb ok?"), o: [T("Az ECU rosszul tudja az injektor átfolyását"), T("A holtidő rossz"), T("A VE-tábla rossz")], a: 0, why: T("Az átfolyás hibája az összes adagot ugyanannyi százalékkal tolja el.") },
    { q: T("Alapjáraton +15%, teljes gázon +3% a szegénység. Mi a gyanús?"), o: [T("A holtidő: rövid nyitásnál nagy része az egész időnek"), T("Az átfolyás"), T("A gyújtás")], a: 0, why: T("A holtidő hibája fix időeltérés, ami a rövid nyitásnál arányában sokkal többet számít.") },
    { q: T("Miért nem jó a feleslegesen nagy injektor?"), o: [T("Alapjáraton olyan rövid ideig nyit, hogy a nem lineáris tartományba kerül"), T("Mert túl sok benzint ad teljes gázon"), T("Mert lassabb a motor")], a: 0, why: T("A rövid impulzusoknál a tű nem nyílik ki teljesen, és az adag pontatlan lesz.") },
  ],
  12: [
    { q: T("Hosszabb szívócső melyik fordulaton ad ráadás-töltést?"), o: [T("Alacsonyabbon"), T("Magasabbon"), T("Nem számít a hossz")], a: 0, why: T("A hullámnak hosszabb az útja. Akkor ér vissza jókor, ha a ciklus is lassabb.") },
    { q: T("Mikor segít a visszavert nyomáshullám?"), o: [T("Ha a szívószelep zárása előtt ér vissza a szelephez"), T("Ha a szelep zárása után ér vissza"), T("Mindig")], a: 0, why: T("Zárás előtt még plusz levegőt nyom a hengerbe. Zárás után már a zárt szelepnek ütközik.") },
    { q: T("Hol érdemes átkapcsolni a változó szívócsövet?"), o: [T("Ahol a hosszú és a rövid cső nyomatékgörbéje keresztezi egymást"), T("Mindig 3000/min-en"), T("A fordulatkorlátnál")], a: 0, why: T("Ott mindkét cső ugyanannyit ad, így az átkapcsolás nem okoz nyomatékbeesést.") },
  ],
  13: [
    { q: T("Miért van a K20-as ECU-ban két VE-tábla?"), o: [T("Mert a két bütyökprofillal a motor másképp tölt, ezért mindkettőhöz külön tábla kell"), T("Mert két hengersora van"), T("Biztonsági másolatnak")], a: 0, why: T("A VTEC-profil felül több, alul kevesebb levegőt enged be. Egy közös tábla legalább az egyik profilnál téved.") },
    { q: T("Hol a legjobb a VTEC-átkapcsolás?"), o: [T("Ahol az alapprofil és a VTEC-profil nyomatékgörbéje metszi egymást"), T("A lehető legkorábban"), T("Mindig 5800/min-en")], a: 0, why: T("Ott mindkét profil ugyanannyit ad, így a váltás nem okoz nyomatékbeesést, és nem rándul a motor.") },
    { q: T("A VTEC-profil VE-táblája az alapprofilé másolata. Mi történik teljes gázon a váltás fölött?"), o: [T("Elszegényedik, mert a VTEC-profil több levegőt enged be, mint amennyivel az ECU számol"), T("Semmi"), T("Bedúsul a váltás alatt")], a: 0, why: T("A váltás fölött a nagy profil a jobb, több levegővel. Az alapprofil táblájával számolva ehhez kevés a benzin.") },
  ],
  14: [
    { q: T("Miért kell VE-tábla az utólagos vezérlőhöz, ha a gyári ECU-ban nem volt?"), o: [T("Mert a gyári ECU MAF-fal mérte a levegőt, az utólagos vezérlő nyomásalapú számítással becsüli"), T("Mert az utólagos vezérlő gyorsabb"), T("Nem kell")], a: 0, why: T("Nyomásalapú számításnál a VE-tábla mondja meg, mennyi levegő megy be egy adott MAP-nál és fordulaton.") },
    { q: T("Mit lehet kiszámolni a gyári ECU-val felvett MAF-os naplóból?"), o: [T("Cellánként a VE-t, a mért levegőből, a MAP-ból és a fordulatból"), T("Az injektor holtidejét"), T("A gyújtástáblát")], a: 0, why: T("VE = mért levegő / (sűrűség · lökettérfogat · n/120 · MAP/100). Ez jó kiinduló tábla.") },
    { q: T("Miért kell a MAF-os naplóból számolt tábla után még lambdával finomítani?"), o: [T("Mert vannak le nem fedett cellák, és a MAF saját hibái (például pulzáláskor) is bekerültek"), T("Nem kell"), T("Mert a lambda pontosabb a MAF-nál mindenhol")], a: 0, why: T("A kitöltött cellák csak becslések, és a MAF túlmérése is a táblába került. Egy-két lambdás mérőút ezt rendbe teszi.") },
  ],
  15: [
    { q: T("Miért gyenge terhelésjel a MAP egyedi pillangós motoron?"), o: [T("Mert erősen pulzál, és kis szelepállásnál már majdnem légköri"), T("Mert nincs MAP-szenzor"), T("Mert túl lassú")], a: 0, why: T("A pillangó mögötti kis térfogatban a nyomás minden szívóütemmel leng, fölötte alig változik a terheléssel.") },
    { q: T("Mit használ terhelésjelnek a gyári S54 (E46 M3)?"), o: [T("A szelepszöget és egy hőfilmes légtömegmérőt együtt"), T("Csak a MAP-ot"), T("Csak a fordulatot")], a: 0, why: T("A szelepszög gyors és sima, a légtömegmérő hosszú távon pontos. A kettő együtt jól kiegészíti egymást.") },
    { q: T("Mi a gond a tiszta szelepszög-alapú számítással magasan?"), o: [T("A ritkább levegőt nem látja, légköri korrekció nélkül dúsan jár"), T("Semmi"), T("Szegényen jár")], a: 0, why: T("A szelepszög-alapú számítás a szelepszögből tengerszinti levegővel számol. Fent kevesebb levegő megy be, a benzin pedig ugyanannyi marad.") },
  ],
  16: [
    { q: T("Miért bizonytalan éles vezérműtengellyel az alapjárat?"), o: [T("A nagy átfedés alatt sok égett gáz áramlik vissza, a töltet hígul, az égés szór"), T("Mert kevés a benzin"), T("Mert a gyújtás túl korai")], a: 0, why: T("Alapjáraton nagy a vákuum, ezért a nagy átfedés sok belső EGR-t ad. Ettől nő az égésszórás.") },
    { q: T("Mit kell tenni éles vezérműtengely után az alapjárattal?"), o: [T("Magasabb cél-fordulat, több alapjárati levegő és több tartalék"), T("Semmit"), T("Lejjebb venni a fordulatot")], a: 0, why: T("Magasabb fordulaton kevesebb idő jut a visszaáramlásra, és több levegő stabilabb égést ad.") },
    { q: T("Miért teszik át sok LS-motoron a MAF helyett nyomásalapú számításra az éles vezérműtengely után?"), o: [T("Mert a nagy átfedés miatt a levegő visszalökődik a MAF-on, a jele ugrál"), T("Mert a MAF drága"), T("Mert a nyomásalapú számítás erősebb")], a: 0, why: T("A pulzáló, visszaáramló levegőt a MAF rosszul méri. A VE-táblás működés ilyenkor kiszámíthatóbb.") },
  ],
  B: [
    { q: T("Miért bírja az ND motorja a 13:1-es kompressziót?"), o: [T("Mert a szívóütemben befecskendezett benzin párolgása hűti a töltetet, és feljebb tolja a kopogási határt"), T("Mert turbós"), T("Mert csak 98-as benzinnel megy")], a: 0, why: T("A hűvösebb töltet később gyullad magától, így nagyobb kompresszió fér bele.") },
    { q: T("Mi történik, ha a befecskendezés túl korán, a szívóütem elején indul?"), o: [T("A sugár a dugattyú tetejére csapódik, korom keletkezik"), T("Erősebb lesz a motor"), T("Semmi")], a: 0, why: T("A felső holtpont közelében a dugattyú még közel van a befecskendezőhöz. A rácsapódó benzin elégetlenül marad.") },
    { q: T("Miért nincs közvetlen befecskendezésnél falfilm-probléma?"), o: [T("Mert a benzin nem a szívócsőbe, hanem egyenesen a hengerbe kerül"), T("Mert melegebb a motor"), T("Mert kevesebb a benzin")], a: 0, why: T("A szívócső falára nem kerül benzin, ezért nincs mit „elnyelnie” hirtelen gázadáskor.") },
  ],
  17: [
    { q: T("Milyen sorrendben érdemes egy új motort hangolni?"), o: [T("Keverékcél és VE-tábla, aztán vezérlés, gyújtás, végül ellenőrzés vezetés közben"), T("Gyújtás, aztán minden más"), T("Mindegy")], a: 0, why: T("Amíg a benzinmennyiség nem pontos, a gyújtás és a vezérlés hatását sem lehet tisztán mérni. A gyújtás jön utoljára, mert minden más elmozdítja az MBT-t és a kopogási határt. Ha az injektor is új, annak adatai mindennél előbb jönnek (11. fejezet).") },
    { q: T("A naplóban egy cellában rendszeresen kopogás-visszavétel van. Mit javítasz?"), o: [T("A gyújtástáblát abban a cellában"), T("A VE-táblát"), T("A kopogásszabályzó küszöbét")], a: 0, why: T("A visszavétel azt mutatja, hogy a tábla gyújtása ott a kopogási határ fölött van (6. fejezet).") },
    { q: T("Saját naplót töltesz be. Mire figyelj az oszlopoknál?"), o: [T("A lambda lehet AFR-ben is, és a cél-lambda nélkül 1,00-val számol az elemzés"), T("Semmire"), T("Csak a fordulat számít")], a: 0, why: T("Más ECU-k más egységekben naplóznak. Ha a cél nincs a naplóban, a dúsított cellák javaslata félrevisz.") },
  ],
};
function renderQuiz(n) {
  const el = document.querySelector(`[data-quiz="${n}"]`), qs = QUIZ[n], ans = P.ans[n] || {};
  const nOk = qs.filter((q, i) => ans[i] === q.a).length;
  el.classList.toggle('done', nOk === qs.length);
  let h = `<div class="quiz-h"><h2>${T("Ellenőrizd magad")}</h2><span class="quiz-count">${T("{0} / {1} helyes", nOk, qs.length)}</span></div><p class="note">${T("Ha mindhárom kérdésre helyesen válaszolsz, a fejezet készre vált.")}</p>`;
  qs.forEach((q, i) => {
    const a = ans[i];
    h += `<div class="q"><div class="qt">${i + 1}. ${q.q}</div><div class="opts">` +
      q.o.map((o, j) => `<button class="opt ${a === j ? (j === q.a ? 'right' : 'wrong') : ''}" data-q="${i}" data-o="${j}">${o}</button>`).join('') + `</div>` +
      (a != null ? `<div class="fb ${a === q.a ? 'right' : 'wrong'}">${a === q.a ? `<b>${T("Helyes.")}</b> ` + q.why : `<b>${T("Nem egészen.")}</b> ${T("Próbáld újra.")}`}</div>` : '') + `</div>`;
  });
  el.innerHTML = h;
  el.querySelectorAll('button.opt').forEach(b => b.onclick = () => {
    P.ans[n] = P.ans[n] || {}; P.ans[n][+b.dataset.q] = +b.dataset.o;
    if (qs.every((q, i) => P.ans[n][i] === q.a)) P.done[n] = true;
    saveP(); renderQuiz(n); renderNav(cur);
  });
}

// ---- útválasztó / router
const VIEWS = ['attekintes', 'fejezet-1', 'fejezet-2', 'fejezet-3', 'fejezet-4', 'fejezet-5', 'fejezet-6', 'fejezet-7', 'fejezet-8', 'fejezet-9', 'fejezet-10', 'fejezet-11', 'fejezet-12', 'fejezet-13', 'fejezet-14', 'fejezet-15', 'fejezet-16', 'fejezet-B', 'fejezet-17'];
let cur = null;
const INIT = {}, DRAW = {}, LEAVE = {};
function route() {
  let v = location.hash.replace('#', ''); if (!VIEWS.includes(v)) v = 'attekintes';
  const changed = v !== cur;
  if (changed && cur && LEAVE[cur]) LEAVE[cur]();
  cur = v;
  for (const s of document.querySelectorAll('[data-view]')) s.hidden = s.dataset.view !== v;
  renderNav(v);
  const n = v.split('-')[1]; if (n && QUIZ[n]) renderQuiz(n);
  if (changed) window.scrollTo(0, 0);
  if (INIT[v]) { INIT[v](); delete INIT[v]; }
  if (DRAW[v]) DRAW[v]();
}
window.addEventListener('hashchange', route);

const DEMO = /[?&]demo\b/.test(location.search), DEMO_ACT = {};
// Élő szimuláció egy fejezetben / a live simulation loop bound to a view
function liveLoop(view, stepFn) {
  let raf = 0, last = 0;
  const frame = ts => {
    if (cur !== view) { raf = 0; return; }
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016; last = ts;
    stepFn(dt);
    raf = requestAnimationFrame(frame);
  };
  return {
    start() {
      // ?demo: képernyőképekhez előre lefuttat 6 s-ot, közben elsüti a fejezet eseményét / for screenshots
      if (DEMO && !this.demoed) { this.demoed = true; for (let i = 0; i < 180; i++) { if (i === 90 && DEMO_ACT[view]) DEMO_ACT[view](); stepFn(1 / 30); } }
      if (!raf) { last = 0; raf = requestAnimationFrame(frame); }
    },
  };
}

// =========================== 1. FEJEZET: naplónéző
{
  const S = { hz: 20, delay: 0, win: 4, showTrue: true, full: null };
  const WIN = 12;
  function generate() {
    // enyhén hibás VE-tábla, hogy legyen mit látni / a slightly wrong VE table
    const fault = LogGen.veFault(TB, [{ N: 2200, M: 45, sN: 900, sM: 15, a: 0.05 }]);
    const ecu = EngineEcu.sdEcu(eng, withVe(VE0.map((r, mi) => r.map((v, ri) => v * fault[mi][ri]))), { dfco: true, cl: { learn: 0 } });
    S.full = LogGen.generate({ eng, ecu, cycle: 'short', seed: 4, hz: 100 });
    $('l1-win').max = Math.max(0, Math.floor(S.full.duration - WIN));
  }
  function logged() { const k = Math.round(100 / S.hz); return S.full.rows.filter((r, i) => i % k === 0); }
  function fit() {
    // a kompenzált naplózott lambda eltérése a valóditól / RMS of shifted logged lambda vs true
    const X = S.full.idx, rows = logged(), full = S.full.rows; let s2 = 0, n = 0;
    if (!S.cutT) S.cutT = full.filter(r => r[X.fuel_cut]).map(r => r[X.time_s]);
    for (const r of rows) {
      const t = r[X.time_s] - S.delay / 1000; if (t < 0) continue;
      // lekapcsolás körül a lambda 3-ig szökik, ezt kihagyjuk / skip around fuel cut
      if (S.cutT.some(c => Math.abs(c - r[X.time_s]) < 0.6)) continue;
      const tr = LogAnalyze.at(full, X.time_s, X.lambda_true, t);
      if (tr > 1.6 || r[X.lambda] > 1.6) continue;
      s2 += (r[X.lambda] - tr) ** 2; n++;
    }
    return Math.sqrt(s2 / Math.max(1, n));
  }
  function draw() {
    if (!S.full) return;
    const X = S.full.idx, t0 = S.win, t1 = S.win + WIN, d = S.delay / 1000;
    const inWin = (rows, sh = 0) => rows.filter(r => r[X.time_s] - sh >= t0 - 0.5 && r[X.time_s] - sh <= t1 + 0.5);
    const rows = inWin(logged(), d), full = inWin(S.full.rows);
    const clip = v => Math.min(v, 1.6);
    tchart($('l1-cv'), {
      t0, t1, lanes: [
        { h: 1, y0: 20, y1: 100, label: T("Szívócsőnyomás, kPa"), series: [{ pts: full.map(r => [r[X.time_s], r[X.map_kpa]]), color: C.afr }] },
        {
          h: 1.6, y0: 0.7, y1: 1.6, dec: 1, ticks: [0.8, 1, 1.2, 1.4], label: T("Lambda"),
          series: [
            ...(S.showTrue ? [{ pts: full.map(r => [r[X.time_s], clip(r[X.lambda_true])]), color: C.muted, w: 1.5, dash: [5, 4] }] : []),
            { pts: full.map(r => [r[X.time_s], r[X.lambda_target]]), color: C.good, w: 1.2 },
            { pts: rows.map(r => [r[X.time_s] - d, clip(r[X.lambda])]), color: C.ign, marks: S.hz <= 20 },
          ],
        },
      ],
    });
    const f = fit();
    $('l1-tiles').innerHTML = tile(T("Mintavétel"), S.hz, 'Hz', T("{0} ms sorközzel", Math.round(1000 / S.hz))) +
      tile(T("Napló hossza"), logged().length, T("sor"), T("{0} s alatt", fmt(S.full.duration, 0))) +
      tile(T("Kompenzáció"), S.delay, 'ms') +
      tile(T("Eltérés a valóditól"), fmt(f, 3), 'λ', f < 0.02 ? T("jól ráfekszik") : f < 0.04 ? T("közel jársz") : T("még messze van"), f < 0.02 ? 'state-good' : '');
    $('l1-winv').innerHTML = `${fmt(S.win, 1)} <small>s</small>`;
    $('l1-delv').innerHTML = `${S.delay} <small>ms</small>`;
  }
  INIT['fejezet-1'] = () => {
    generate();
    for (const hz of [5, 20, 100]) $('l1-hz' + hz).onclick = () => { S.hz = hz; for (const x of [5, 20, 100]) press($('l1-hz' + x), x === hz); draw(); };
    $('l1-true').onclick = () => { S.showTrue = !S.showTrue; press($('l1-true'), S.showTrue); draw(); };
    $('l1-win').oninput = e => { S.win = +e.target.value; draw(); };
    $('l1-del').oninput = e => { S.delay = +e.target.value; draw(); };
  };
  DRAW['fejezet-1'] = draw;
}

// =========================== 2. FEJEZET: zárt hurok
{
  const S = { err: -10, sim: null, ecu: null, tb: null, hist: [], wotUntil: 0 };
  const WIN = 10;
  function build() {
    S.tb = withVe(VE0.map(r => r.map(v => v * (1 + S.err / 100))));
    S.ecu = EngineEcu.sdEcu(eng, S.tb, { cl: { kp: +$('l2-kp').value, ki: +$('l2-ki').value, learn: 0.3 } });
    S.sim = EngineSim.makeSim(eng, { ecu: S.ecu, N: 2500, pedal: +$('l2-ped').value / 100, mode: 'dyno' });
    S.hist = [];
  }
  function setErr(v) { S.err = v; S.tb.ve = VE0.map(r => r.map(x => x * (1 + v / 100))); }
  function step(dt) {
    const st = S.sim.st, n = Math.max(1, Math.round(dt / 0.002));
    st.pedal = st.t < S.wotUntil ? 1 : +$('l2-ped').value / 100;
    for (let i = 0; i < n; i++) S.sim.step(0.002);
    S.hist.push({ t: st.t, l: st.lamSens, lt: st.lam, tg: S.ecu.lamT, s: S.ecu.stft * 100, L: S.ecu.ltftAt(st.N, st.mapSens) * 100, cl: S.ecu.active });
    while (S.hist.length && S.hist[0].t < st.t - WIN) S.hist.shift();
    draw();
  }
  function draw() {
    if (!S.sim) return;
    const st = S.sim.st, t1 = Math.max(WIN, st.t), t0 = t1 - WIN, H = S.hist;
    const trimMax = Math.max(15, ...H.map(p => Math.abs(p.s)), ...H.map(p => Math.abs(p.L)));
    const tm = Math.ceil(trimMax / 5) * 5;
    tchart($('l2-cv'), {
      t0, t1, lanes: [
        { h: 1.4, y0: 0.8, y1: 1.25, dec: 2, ticks: [0.85, 0.9, 1, 1.1, 1.2], label: T("Lambda"), series: [
          { pts: H.map(p => [p.t, clamp(p.lt, 0.8, 1.25)]), color: C.muted, w: 1.3, dash: [5, 4] },
          { pts: H.map(p => [p.t, p.tg]), color: C.good, w: 1.2 },
          { pts: H.map(p => [p.t, clamp(p.l, 0.8, 1.25)]), color: C.ign }] },
        { h: 1, y0: -tm, y1: tm, label: T("Korrekció, %"), refs: [{ v: 0, color: C.line, dash: [] }], series: [
          { pts: H.map(p => [p.t, p.L]), color: C.cam },
          { pts: H.map(p => [p.t, p.s]), color: C.afr }] },
      ],
    });
    const e = S.ecu, why = e.active ? T("a szonda alapján szabályoz") : e.lamT < 0.985 ? T("dúsítás: a cél nem 1,00") : !e.cl.on ? T("kikapcsolva") : T("vár");
    $('l2-tiles').innerHTML = tile(T("Mért lambda"), fmt(st.lamSens, 3), '', T("cél {0}", fmt(e.lamT, 2))) +
      tile('STFT', sgn(e.stft * 100), '%') + tile('LTFT', sgn(e.ltftAt(st.N, st.mapSens) * 100), '%', T("ebben a cellában")) +
      tile(T("Hurok"), e.active ? T("Zárt") : T("Nyitott"), '', why, e.active ? 'state-good' : '');
    $('l2-errv').innerHTML = `${sgn(S.err, 0)} <small>%</small>`;
    $('l2-kpv').innerHTML = fmt(+$('l2-kp').value, 2);
    $('l2-kiv').innerHTML = fmt(+$('l2-ki').value, 1);
    $('l2-pedv').innerHTML = `${$('l2-ped').value} <small>%</small>`;
  }
  const loop = liveLoop('fejezet-2', step);
  INIT['fejezet-2'] = () => {
    build();
    $('l2-err').oninput = e => { setErr(+e.target.value); draw(); };
    $('l2-kp').oninput = e => { S.ecu.cl.kp = +e.target.value; draw(); };
    $('l2-ki').oninput = e => { S.ecu.cl.ki = +e.target.value; draw(); };
    $('l2-cl').onclick = () => { S.ecu.cl.on = !S.ecu.cl.on; press($('l2-cl'), S.ecu.cl.on); $('l2-cl').textContent = S.ecu.cl.on ? T("Zárt hurok: be") : T("Zárt hurok: ki"); };
    $('l2-learn').onclick = () => { const on = S.ecu.cl.learn === 0; S.ecu.cl.learn = on ? 0.3 : 0; press($('l2-learn'), on); $('l2-learn').textContent = on ? T("LTFT-tanulás: be") : T("LTFT-tanulás: ki"); };
    $('l2-wot').onclick = () => { S.wotUntil = S.sim.st.t + 3; };
    $('l2-reset').onclick = () => { for (const r of S.ecu.ltft) r.fill(0); };
  };
  DEMO_ACT['fejezet-2'] = () => { S.ecu.cl.ki = 10; S.ecu.cl.kp = 0.6; };
  DRAW['fejezet-2'] = () => { draw(); loop.start(); };
}

// =========================== 3. FEJEZET: terhelésmérés
{
  const S = { h: 0, sim: null, e: null, hist: [], maf: 0, tip: 0 };
  const WIN = 6, ALT = [0, 1000, 2000];
  const cams = (N, M) => [EngineModel.interp2(TB.cin, TB.rax, TB.max, N, M), EngineModel.interp2(TB.cex, TB.rax, TB.max, N, M)];
  // alfa-N: tengerszinten kalibrált levegő a szelepszög és a fordulat függvényében / sea-level calibrated
  function alphaN(N, thr) { const M = eng.steadyMap(N, thr, cams, 14); const [ci, ce] = cams(N, M); return eng.airFlow(N, M, ci, ce); }
  function build() {
    S.e = EngineModel.makeEngine(SPECS.base, { baro: 100 * Math.exp(-ALT[S.h] / 8400) });
    S.sim = EngineSim.makeSim(S.e, { ecu: EngineSim.tableEcu(S.e, TB), N: +$('l3-rpm').value, pedal: +$('l3-ped').value / 100, mode: 'dyno', dynoRate: 2500 });
    S.maf = S.sim.st.airTrue; S.hist = [];
  }
  function step(dt) {
    const st = S.sim.st, n = Math.max(1, Math.round(dt / 0.002));
    if (S.tip && st.t > S.tip) { $('l3-ped').value = 75; S.tip = 0; draw(); }
    st.pedal = +$('l3-ped').value / 100; st.Ntarget = +$('l3-rpm').value;
    const k = S.e.flowToGs();
    for (let i = 0; i < n; i++) {
      S.sim.step(0.002);
      // MAF: a beáramló levegő, kis késéssel, pulzációs túlméréssel / inflow with lag and pulsation over-read
      const puls = 0.12 * clamp((st.MAP / S.e.env.baro - 0.9) / 0.1, 0, 1) * clamp((3000 - st.N) / 2000, 0, 1);
      S.maf += (st.qIn * k * (1 + puls) - S.maf) * Math.min(1, 0.002 / 0.015);
    }
    const tru = st.airTrue, sd = S.e.airFlow(st.N, st.mapSens, st.ci, st.ce), an = alphaN(st.N, st.thr);
    S.hist.push({ t: st.t, tru, sd, maf: S.maf, an });
    while (S.hist.length && S.hist[0].t < st.t - WIN) S.hist.shift();
    draw();
  }
  function draw() {
    if (!S.sim) return;
    const st = S.sim.st, t1 = Math.max(WIN, st.t), t0 = t1 - WIN, H = S.hist;
    const ymax = Math.max(10, ...H.map(p => Math.max(p.tru, p.sd, p.maf, p.an))) * 1.1;
    const pe = (a, b) => (a / b - 1) * 100;
    tchart($('l3-cv'), {
      t0, t1, lanes: [
        { h: 1.5, y0: 0, y1: ymax, label: T("Levegő, g/s"), series: [
          { pts: H.map(p => [p.t, p.an]), color: C.exh },
          { pts: H.map(p => [p.t, p.maf]), color: C.cam },
          { pts: H.map(p => [p.t, p.sd]), color: C.afr },
          { pts: H.map(p => [p.t, p.tru]), color: C.ink, w: 1.5, dash: [5, 4] }] },
        { h: 1, y0: -30, y1: 40, ticks: [-20, 0, 20, 40], label: T("Hiba, %"), refs: [{ v: 0, color: C.line, dash: [] }], series: [
          { pts: H.map(p => [p.t, clamp(pe(p.an, p.tru), -30, 40)]), color: C.exh },
          { pts: H.map(p => [p.t, clamp(pe(p.maf, p.tru), -30, 40)]), color: C.cam },
          { pts: H.map(p => [p.t, clamp(pe(p.sd, p.tru), -30, 40)]), color: C.afr }] },
      ],
    });
    const p = H[H.length - 1];
    if (p) {
      const cls = v => Math.abs(v) < 3 ? 'state-good' : Math.abs(v) > 8 ? 'state-bad' : '';
      const a = pe(p.sd, p.tru), b = pe(p.maf, p.tru), c = pe(p.an, p.tru);
      $('l3-tiles').innerHTML = tile(T("Valódi levegő"), fmt(p.tru, 1), 'g/s', T("MAP {0} kPa, légkör {1} kPa", fmt(st.MAP, 0), fmt(S.e.env.baro, 0))) +
        tile(T("Nyomásalapú"), sgn(a), '%', T("hiba"), cls(a)) + tile('MAF', sgn(b), '%', T("hiba"), cls(b)) + tile(T("Szelepszög-alapú"), sgn(c), '%', T("hiba"), cls(c));
    }
    $('l3-pedv').innerHTML = `${$('l3-ped').value} <small>%</small>`;
    $('l3-rpmv').innerHTML = `${$('l3-rpm').value} <small>1/min</small>`;
  }
  const loop = liveLoop('fejezet-3', step);
  INIT['fejezet-3'] = () => {
    build();
    ALT.forEach((h, i) => $('l3-h' + i).onclick = () => { S.h = i; ALT.forEach((x, j) => press($('l3-h' + j), j === i)); build(); });
    $('l3-tip').onclick = () => { $('l3-ped').value = 12; S.tip = S.sim.st.t + 0.8; draw(); };
  };
  DEMO_ACT['fejezet-3'] = () => { $('l3-ped').value = 75; };
  DRAW['fejezet-3'] = () => { draw(); loop.start(); };
}

// =========================== 4. FEJEZET: VE-tábla naplóból
{
  const S = { seed: 5, ve: null, log: null, res: null, round: 0, hist: [], truth: false, applied: true };
  function newCar() {
    S.seed = (S.seed * 7 + 3) % 97;
    const f = LogGen.veFault(TB, LogGen.randomBumps(S.seed));
    S.ve = VE0.map((r, mi) => r.map((v, ri) => v * f[mi][ri]));
    S.log = null; S.res = null; S.round = 0; S.hist = []; S.applied = true;
  }
  const opts = () => ({ delay: +$('l4-del').value / 1000, steady: $('l4-steady').getAttribute('aria-pressed') === 'true', decel: $('l4-decel').getAttribute('aria-pressed') === 'true' });
  function analyze() { if (S.log) S.res = LogAnalyze.analyze(S.log, TB, opts()); render(); }
  function drive() {
    const ecu = EngineEcu.sdEcu(eng, withVe(S.ve), { dfco: true, cl: { learn: 0 } });
    S.log = LogGen.generate({ eng, ecu, cycle: 'mixed', seed: 20 + S.round });
    S.round++; S.applied = false;
    S.res = LogAnalyze.analyze(S.log, TB, opts());
    S.hist.push(S.res.rms);
    render();
  }
  function render() {
    const minW = +$('l4-minw').value, res = S.res;
    const rows = TB.max.map((M, mi) => ({ M, mi })).reverse();
    let h = `<thead><tr><th class="ax">kPa</th>${TB.rax.map(N => `<th>${N}</th>`).join('')}</tr></thead><tbody>`;
    let covered = 0;
    for (const { M, mi } of rows) {
      h += `<tr><th class="ax">${M}</th>`;
      TB.rax.forEach((N, ri) => {
        let v = null, w = 0;
        if (S.truth) { v = (VE0[mi][ri] / S.ve[mi][ri] - 1) * 100; w = 99; }
        else if (res && !S.applied) { const c = res.cells[mi][ri]; w = c.w; if (c.corr != null && c.w >= minW) { v = (c.corr - 1) * 100; covered++; } }
        if (v == null) { h += `<td class="empty" title="${T("kevés minta")}">${res && !S.applied && w > 0 ? '·' : ''}</td>`; return; }
        const a = Math.min(1, Math.abs(v) / 12), col = v > 0 ? C.ign : C.afr;
        h += `<td style="background:${rgba(col, 0.12 + 0.55 * a)}" title="${N}/min, ${M} kPa">${sgn(v, Math.abs(v) < 10 ? 1 : 0)}</td>`;
      });
      h += '</tr>';
    }
    $('l4-grid').innerHTML = h + '</tbody>';
    $('l4-legend').innerHTML = S.truth
      ? T("<span>A valódi hiba: ennyivel kellene módosítani a VE-t, hogy pontos legyen. A valóságban ezt nem látod, csak a napló mutatja.</span>")
      : T("<span><i style=\"background:var(--ign)\"></i>a tábla kevés: több VE kell (szegény volt)</span><span><i style=\"background:var(--afr)\"></i>a tábla sok: kevesebb VE kell (dús volt)</span><span>· van minta, de a súlya kicsi</span>");
    const last = S.hist.length ? S.hist[S.hist.length - 1] : null;
    $('l4-tiles').innerHTML = tile(T("Mérőút"), S.round, '', S.applied && S.round ? T("javítás alkalmazva, tegyél újabb mérőutat") : S.round ? T("javaslat kész") : T("még nem vezettél")) +
      tile(T("Lefedett cellák"), res && !S.applied ? covered : '–', T("/ {0}", TB.rax.length * TB.max.length)) +
      tile(T("Keverékhiba a naplóban"), last == null ? '–' : fmt(last * 100, 1), '%', T("a szűrt sorok átlagos eltérése"), last != null && last < 0.02 ? 'state-good' : '') +
      tile(T("Felhasznált sorok"), res ? res.used : '–', res ? T("/ {0}", res.total) : '');
    $('l4-hist').textContent = S.hist.length ? T("Keverékhiba mérőútonként: {0}", S.hist.map((x, i) => T("{0}. mérőút {1}%", i + 1, fmt(x * 100, 1))).join(' → ')) : T("Tegyél egy mérőutat: kb. 4 perc szimulált vezetés, egy pillanat alatt.");
    $('l4-apply').disabled = !res || S.applied;
    $('l4-csv').disabled = !S.log;
    $('l4-delv').innerHTML = `${$('l4-del').value} <small>ms</small>`;
    $('l4-minwv').innerHTML = fmt(minW, 1);
  }
  INIT['fejezet-4'] = () => {
    newCar();
    $('l4-drive').onclick = drive;
    $('l4-apply').onclick = () => { if (!S.res) return; S.ve = LogAnalyze.applyCorrections(S.ve, S.res, +$('l4-minw').value); S.applied = true; render(); };
    $('l4-smooth').onclick = () => { S.ve = LogAnalyze.smooth(S.ve); S.applied = true; render(); };
    $('l4-new').onclick = () => { newCar(); render(); };
    $('l4-truth').onclick = () => { S.truth = !S.truth; press($('l4-truth'), S.truth); render(); };
    for (const id of ['l4-steady', 'l4-decel']) $(id).onclick = () => { press($(id), $(id).getAttribute('aria-pressed') !== 'true'); analyze(); };
    $('l4-del').oninput = analyze; $('l4-minw').oninput = render;
    $('l4-csv').onclick = () => {
      if (!S.log) return;
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([S.log.toCSV()], { type: 'text/csv' }));
      a.download = T("naplo-{0}-merout.csv", S.round); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
  };
  DRAW['fejezet-4'] = render;
}
// =========================== 5. FEJEZET: falfilm
{
  const S = { mode: 'none', ect: 90, sim: null, ecu: null, hist: [], cyc: 0, curMax: 0, lastMax: null, best: { 90: null, 20: null } };
  const WIN = 8, PERIOD = 4, TB5 = withVe(VE0);
  function build() {
    S.ecu = EngineEcu.sdEcu(eng, TB5, { cl: { on: false }, trans: { mode: S.mode, X: +$('l5-x').value, tau: +$('l5-tau').value, gain: +$('l5-gain').value, decay: +$('l5-dec').value } });
    S.sim = EngineSim.makeSim(eng, { ecu: S.ecu, N: 3000, pedal: 0.12, mode: 'dyno', ect: S.ect });
    S.hist = []; S.cyc = 0; S.curMax = 0; S.lastMax = null;
  }
  function step(dt) {
    const st = S.sim.st, n = Math.max(1, Math.round(dt / 0.002));
    for (let i = 0; i < n; i++) {
      const ph = st.t % PERIOD;
      st.pedal = ph >= PERIOD / 2 ? 0.7 : 0.12;
      st.ect = S.ect; // a hőmérsékletet rögzítjük / hold temperature
      S.sim.step(0.002);
      const cyc = Math.floor(st.t / PERIOD);
      if (cyc !== S.cyc) {
        if (S.cyc >= 1) { S.lastMax = S.curMax; const b = S.best[S.ect]; if (S.mode !== 'none' && (b == null || S.curMax < b)) S.best[S.ect] = S.curMax; }
        S.cyc = cyc; S.curMax = 0;
      }
      if (st.t > PERIOD) S.curMax = Math.max(S.curMax, Math.abs(st.lam / (st.afrCmd / 14.7) - 1));
    }
    S.hist.push({ t: st.t, l: st.lam, tg: st.afrCmd / 14.7, m: st.MAP, f: st.film * 1000, fe: st.film_est == null ? null : st.film_est * 1000 });
    while (S.hist.length && S.hist[0].t < st.t - WIN) S.hist.shift();
    draw();
  }
  function draw() {
    if (!S.sim) return;
    const st = S.sim.st, t1 = Math.max(WIN, st.t), t0 = t1 - WIN, H = S.hist;
    const fmax = Math.max(20, ...H.map(p => Math.max(p.f, p.fe || 0))) * 1.15;
    tchart($('l5-cv'), {
      t0, t1, lanes: [
        { h: 1.6, y0: 0.6, y1: 1.6, dec: 1, ticks: [0.8, 1, 1.2, 1.4], label: T("Lambda"), series: [
          { pts: H.map(p => [p.t, p.tg]), color: C.good, w: 1.2 },
          { pts: H.map(p => [p.t, clamp(p.l, 0.6, 1.6)]), color: C.ign }] },
        { h: 0.8, y0: 20, y1: 100, label: T("Szívócsőnyomás, kPa"), series: [{ pts: H.map(p => [p.t, p.m]), color: C.afr }] },
        { h: 0.8, y0: 0, y1: fmax, label: T("Falfilm, mg"), series: [
          { pts: H.filter(p => p.fe != null).map(p => [p.t, p.fe]), color: C.muted, w: 1.5, dash: [5, 4] },
          { pts: H.map(p => [p.t, p.f]), color: C.cam }] },
      ],
    });
    const goal = S.ect === 90 ? 0.08 : 0.12, lm = S.lastMax, b = S.best[S.ect];
    $('l5-tiles').innerHTML =
      tile(T("Legnagyobb eltérés"), lm == null ? '–' : fmt(lm * 100, 1), '%', T("az utolsó gázadás és gázelvétel alatt"), lm != null && lm < goal ? 'state-good' : '') +
      tile(T("Cél"), '±' + fmt(goal * 100, 0), '%', S.ect === 90 ? T("meleg motor") : T("hideg motor")) +
      tile(T("Legjobb melegen"), S.best[90] == null ? '–' : fmt(S.best[90] * 100, 1), '%', S.best[90] != null && S.best[90] < 0.08 ? T("teljesítve") : '', S.best[90] != null && S.best[90] < 0.08 ? 'state-good' : '') +
      tile(T("Legjobb hidegen"), S.best[20] == null ? '–' : fmt(S.best[20] * 100, 1), '%', S.best[20] != null && S.best[20] < 0.12 ? T("teljesítve") : '', S.best[20] != null && S.best[20] < 0.12 ? 'state-good' : '');
    $('l5-gainv').innerHTML = fmt(+$('l5-gain').value, 2); $('l5-decv').innerHTML = `${fmt(+$('l5-dec').value, 2)} <small>s</small>`;
    $('l5-xv').innerHTML = fmt(+$('l5-x').value, 2); $('l5-tauv').innerHTML = `${fmt(+$('l5-tau').value, 2)} <small>s</small>`;
  }
  function setMode(m) {
    S.mode = m; S.ecu.tr.mode = m;
    for (const x of ['none', 'ae', 'xtau']) press($('l5-m-' + x), x === m);
    document.querySelectorAll('[data-l5]').forEach(el => { el.hidden = el.dataset.l5 !== m; });
  }
  const loop = liveLoop('fejezet-5', step);
  INIT['fejezet-5'] = () => {
    build(); setMode('none');
    for (const m of ['none', 'ae', 'xtau']) $('l5-m-' + m).onclick = () => setMode(m);
    $('l5-hot').onclick = () => { S.ect = 90; press($('l5-hot'), true); press($('l5-cold'), false); S.lastMax = null; };
    $('l5-cold').onclick = () => { S.ect = 20; press($('l5-hot'), false); press($('l5-cold'), true); S.lastMax = null; };
    const upd = () => { const tr = S.ecu.tr; tr.X = +$('l5-x').value; tr.tau = +$('l5-tau').value; tr.gain = +$('l5-gain').value; tr.decay = +$('l5-dec').value; draw(); };
    for (const id of ['l5-x', 'l5-tau', 'l5-gain', 'l5-dec']) $(id).oninput = upd;
  };
  DEMO_ACT['fejezet-5'] = () => { $('l5-x').value = 0.45; $('l5-tau').value = 0.15; $('l5-x').oninput(); $('l5-m-xtau').onclick(); };
  DRAW['fejezet-5'] = () => { draw(); loop.start(); };
}

// =========================== 6. FEJEZET: kopogásszabályozás
{
  const S = { sim: null, kn: null, env: null, hist: [], win: [] };
  const WIN = 10;
  function build() {
    S.e = EngineModel.makeEngine(SPECS.base, { oct: S.oct || 95 });
    S.kn = EngineKnock.makeKnock(S.e, { ctrl: { step: +$('l6-step').value, recover: +$('l6-rec').value, thr: +$('l6-thr').value, on: $('l6-on').getAttribute('aria-pressed') === 'true' } });
    const ecu = EngineKnock.withKnock(EngineSim.tableEcu(S.e, TB), S.kn, () => +$('l6-adv').value);
    S.sim = EngineSim.makeSim(S.e, { ecu, N: +$('l6-rpm').value, pedal: 1, mode: 'dyno', dynoRate: 1500 });
    S.hist = []; S.win = [];
  }
  function step(dt) {
    const st = S.sim.st, n = Math.max(1, Math.round(dt / 0.002));
    st.Ntarget = +$('l6-rpm').value;
    for (let i = 0; i < n; i++) { S.sim.step(0.002); if (st.r) S.kn.update(st, 0.002, st.advBase, st.r.kl); }
    const k = S.kn;
    S.hist.push({ t: st.t, r: k.retard.slice(), T: st.T });
    S.win.push({ t: st.t, real: k.real.reduce((a, b) => a + b, 0), det: k.det.reduce((a, b) => a + b, 0), fls: k.falseDet.reduce((a, b) => a + b, 0), tot: k.total });
    while (S.hist.length && S.hist[0].t < st.t - WIN) S.hist.shift();
    while (S.win.length > 1 && S.win[0].t < st.t - 5) S.win.shift();
    draw();
  }
  function draw() {
    if (!S.sim) return;
    const st = S.sim.st, t1 = Math.max(WIN, st.t), t0 = t1 - WIN, H = S.hist, k = S.kn;
    const cols = [C.ign, C.afr, C.cam, C.exh];
    const Tmin = Math.min(...H.map(p => p.T), 120), Tmax = Math.max(...H.map(p => p.T), 150);
    tchart($('l6-cv'), {
      t0, t1, lanes: [
        { h: 1, y0: 0, y1: 12, ticks: [0, 4, 8, 12], label: T("Visszavétel hengerenként, °"), series: [0, 1, 2, 3].map(c => ({ pts: H.map(p => [p.t, p.r[c]]), color: cols[c], w: 1.8 })) },
        { h: 1, y0: 0, y1: 6, ticks: [0, 2, 4, 6], label: T("Kopogásjel / zaj"), refs: [{ v: k.ctrl.thr, color: C.muted }], series: [],
          dots: k.events.filter(e => e[0] >= t0).map(e => ({ t: e[0], v: Math.min(5.9, e[2]), color: e[3] ? C.bad : C.warn })) },
        { h: 0.8, y0: Math.floor(Tmin / 10) * 10, y1: Math.ceil(Tmax / 10) * 10, label: T("Nyomaték, Nm"), series: [{ pts: H.map(p => [p.t, p.T]), color: C.good }] },
      ],
    });
    const z = { t: st.t, real: 0, det: 0, fls: 0, tot: 0 }, a = S.win[0] || z, b = S.win[S.win.length - 1] || z, span = Math.max(0.5, b.t - a.t);
    const perMin = x => (x / span * 60);
    const real = perMin(b.real - a.real), fls = perMin(b.fls - a.fls);
    $('l6-tiles').innerHTML = tile(T("Nyomaték"), fmt(st.T, 1), 'Nm') +
      tile(T("Kopogó égés"), fmt(real, 0), T("/perc"), T("az égések {0}%-a", fmt((b.real - a.real) / Math.max(1, b.tot - a.tot) * 100, 1)), real > 60 ? 'state-bad' : real < 10 ? 'state-good' : '') +
      tile(T("Hamis jelzés"), fmt(fls, 0), T("/perc"), T("zajra vett vissza"), fls > 30 ? 'state-bad' : '') +
      tile(T("Átlagos visszavétel"), fmt(k.meanRetard(), 1), '°', T("hengerenként: {0}", k.retard.map(r => fmt(r, 1)).join(' · ')));
    $('l6-advv').innerHTML = `${sgn(+$('l6-adv').value, 1)} <small>°</small>`;
    $('l6-rpmv').innerHTML = `${$('l6-rpm').value} <small>1/min</small>`;
    $('l6-thrv').innerHTML = `${fmt(+$('l6-thr').value, 1)} <small>×</small>`;
    $('l6-stepv').innerHTML = `${fmt(+$('l6-step').value, 1)} <small>°</small>`;
    $('l6-recv').innerHTML = `${fmt(+$('l6-rec').value, 1)} <small>°/s</small>`;
  }
  const loop = liveLoop('fejezet-6', step);
  INIT['fejezet-6'] = () => {
    build();
    $('l6-on').onclick = () => { const on = !S.kn.ctrl.on; S.kn.ctrl.on = on; press($('l6-on'), on); $('l6-on').textContent = on ? T("Szabályzó: be") : T("Szabályzó: ki"); if (!on) S.kn.retard.fill(0); };
    for (const o of [95, 98]) $('l6-o' + o).onclick = () => { S.oct = o; S.e.env.oct = o; press($('l6-o95'), o === 95); press($('l6-o98'), o === 98); };
    $('l6-step').oninput = e => { S.kn.ctrl.step = +e.target.value; draw(); };
    $('l6-rec').oninput = e => { S.kn.ctrl.recover = +e.target.value; draw(); };
    $('l6-thr').oninput = e => { S.kn.ctrl.thr = +e.target.value; draw(); };
    $('l6-adv').oninput = draw; $('l6-rpm').oninput = draw;
  };
  DRAW['fejezet-6'] = () => { draw(); loop.start(); };
}

// =========================== 7. FEJEZET: nyomatékalapú ECU
{
  const S = { sim: null, ecu: null, hist: [] };
  const WIN = 5;
  function build() {
    S.ecu = EngineCtrl.torqueEcu(eng, TB, { map: 'linear' });
    S.sim = EngineSim.makeSim(eng, { ecu: S.ecu, N: +$('l7-rpm').value, pedal: +$('l7-ped').value / 100, mode: 'dyno', dynoRate: 1500 });
    S.hist = [];
  }
  function step(dt) {
    const st = S.sim.st, n = Math.max(1, Math.round(dt / 0.002));
    st.pedal = +$('l7-ped').value / 100; st.Ntarget = +$('l7-rpm').value;
    for (let i = 0; i < n; i++) S.sim.step(0.002);
    S.hist.push({ t: st.t, req: S.ecu.target, T: st.T, thr: st.thr * 100, sr: S.ecu.sparkRet });
    while (S.hist.length && S.hist[0].t < st.t - WIN) S.hist.shift();
    draw();
  }
  function drawMap() {
    const { ctx, w, h } = prep($('l7-map'));
    const pad = { l: 40, r: 12, t: 22, b: 30 }, X = v => pad.l + v * (w - pad.l - pad.r), Y = v => h - pad.b - v * (h - pad.t - pad.b);
    ctx.font = '11px "IBM Plex Mono",monospace'; ctx.strokeStyle = C.grid; ctx.fillStyle = C.muted; ctx.lineWidth = 1;
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      ctx.beginPath(); ctx.moveTo(X(0), Y(v)); ctx.lineTo(X(1), Y(v)); ctx.stroke(); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(Math.round(v * 100), X(0) - 6, Y(v));
      ctx.beginPath(); ctx.moveTo(X(v), Y(0)); ctx.lineTo(X(v), Y(1)); ctx.stroke(); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(Math.round(v * 100), X(v), Y(0) + 5);
    }
    ctx.font = '600 11px "Barlow Condensed",sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(T("KÉRT NYOMATÉK, % A LEHETSÉGESBŐL"), pad.l, 4);
    ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText(T("PEDÁL, %"), X(1), Y(0) - 4);
    const names = { eco: T("eco"), linear: T("lineáris"), sport: T("sport") };
    for (const [k, f] of Object.entries(EngineCtrl.PEDAL_MAPS)) {
      const on = S.ecu && S.ecu.map === k;
      ctx.strokeStyle = on ? C.afr : C.muted; ctx.lineWidth = on ? 2.5 : 1.2; ctx.beginPath();
      for (let i = 0; i <= 40; i++) { const p = i / 40; i ? ctx.lineTo(X(p), Y(f(p))) : ctx.moveTo(X(p), Y(f(p))); } ctx.stroke();
      ctx.fillStyle = on ? C.afr : C.muted; ctx.font = '600 12px "Barlow Condensed",sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(names[k], X(0.62) + 4, Y(f(0.62)) + (k === 'sport' ? -10 : k === 'eco' ? 10 : 0));
    }
    if (S.ecu) { const p = +$('l7-ped').value / 100, v = EngineCtrl.PEDAL_MAPS[S.ecu.map](p); ctx.fillStyle = C.afr; ctx.strokeStyle = C.panel; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(p), Y(v), 5, 0, 7); ctx.fill(); ctx.stroke(); }
  }
  function draw() {
    if (!S.sim) return;
    const st = S.sim.st, t1 = Math.max(WIN, st.t), t0 = t1 - WIN, H = S.hist;
    const Tm = Math.max(60, ...H.map(p => Math.max(p.req, p.T))) * 1.1;
    tchart($('l7-cv'), {
      t0, t1, lanes: [
        { h: 1.4, y0: Math.min(0, ...H.map(p => p.T)), y1: Tm, label: T("Nyomaték, Nm"), series: [
          { pts: H.map(p => [p.t, p.req]), color: C.muted, w: 1.5, dash: [5, 4], step: true },
          { pts: H.map(p => [p.t, p.T]), color: C.good }] },
        { h: 0.8, y0: 0, y1: 100, label: T("Fojtószelep, %"), series: [{ pts: H.map(p => [p.t, p.thr]), color: C.afr }] },
        { h: 0.7, y0: 0, y1: 40, ticks: [0, 20, 40], label: T("Gyújtás-visszavétel, °"), series: [{ pts: H.map(p => [p.t, p.sr]), color: C.ign }] },
      ],
    });
    drawMap();
    const r = st.r;
    $('l7-tiles').innerHTML = tile(T("Kért nyomaték"), fmt(S.ecu.target, 0), 'Nm', T("{0} Nm lehetséges", fmt(S.ecu.maxTorque(st.N), 0))) +
      tile(T("Leadott"), fmt(st.T, 0), 'Nm') + tile(T("Fojtószelep"), fmt(st.thr * 100, 1), '%', T("MAP {0} kPa", fmt(st.MAP, 0))) +
      tile(T("Kipufogógáz"), r ? fmt(r.egt, 0) : '–', '°C', S.ecu.sparkRet > 1 ? T("a késői gyújtás miatt forróbb") : '', S.ecu.sparkRet > 10 ? 'state-bad' : '');
    $('l7-pedv').innerHTML = `${$('l7-ped').value} <small>%</small>`;
    $('l7-rpmv').innerHTML = `${$('l7-rpm').value} <small>1/min</small>`;
  }
  const loop = liveLoop('fejezet-7', step);
  INIT['fejezet-7'] = () => {
    build();
    for (const m of ['eco', 'linear', 'sport']) $('l7-' + m).onclick = () => { S.ecu.map = m; for (const x of ['eco', 'linear', 'sport']) press($('l7-' + x), x === m); draw(); };
    const cut = m => { S.ecu.cut = { until: S.sim.st.t + 0.6, factor: 0.5, method: m }; };
    $('l7-c-spark').onclick = () => cut('spark'); $('l7-c-thr').onclick = () => cut('throttle'); $('l7-c-both').onclick = () => cut('both');
    $('l7-ped').oninput = draw;
  };
  DEMO_ACT['fejezet-7'] = () => { $('l7-c-both').onclick(); };
  DRAW['fejezet-7'] = () => { draw(); loop.start(); };
}

// =========================== 8. FEJEZET: alapjárat
{
  const S = { sim: null, ecu: null, hist: [], ac: false, psUntil: 0, minN: null, minSince: 0, fuel: [] };
  const WIN = 10, BASE_LOAD = 8, AC_LOAD = 15, PS_LOAD = 24;
  function build() {
    S.ecu = EngineCtrl.idleEcu(eng, TB, { reserve: +$('l8-res').value, ff: $('l8-ff').getAttribute('aria-pressed') === 'true' ? 0.012 : 0 });
    S.ecu.ac = S.ac;
    S.sim = EngineSim.makeSim(eng, { ecu: S.ecu, N: 850, pedal: 0, mode: 'free' });
    S.sim.st.loadT = BASE_LOAD; S.hist = []; S.minN = null; S.fuel = [];
    $('l8-restart').hidden = true;
  }
  function step(dt) {
    const st = S.sim.st;
    if (st.stalled) { draw(); return; }
    const n = Math.max(1, Math.round(dt / 0.002));
    for (let i = 0; i < n; i++) {
      st.loadT = BASE_LOAD + (S.ac ? AC_LOAD : 0) + (st.t < S.psUntil ? PS_LOAD : 0);
      S.sim.step(0.002);
      if (st.stalled) { $('l8-restart').hidden = false; break; }
    }
    if (S.minN != null && st.t - S.minSince < 4) S.minN = Math.min(S.minN, st.N);
    S.fuel.push([st.t, st.fuelCyl]); while (S.fuel.length && S.fuel[0][0] < st.t - 2) S.fuel.shift();
    S.hist.push({ t: st.t, N: st.N, thr: st.thr * 100, adv: S.ecu.advCmd, mbt: S.ecu.mbt });
    while (S.hist.length && S.hist[0].t < st.t - WIN) S.hist.shift();
    draw();
  }
  function event() { S.minN = S.sim.st.N; S.minSince = S.sim.st.t; }
  function draw() {
    if (!S.sim) return;
    const st = S.sim.st, t1 = Math.max(WIN, st.t), t0 = t1 - WIN, H = S.hist;
    tchart($('l8-cv'), {
      t0, t1, lanes: [
        { h: 1.4, y0: 300, y1: 1100, ticks: [400, 600, 800, 1000], label: T("Fordulat, 1/min"), refs: [{ v: 850, color: C.good, dash: [] }], series: [{ pts: H.map(p => [p.t, p.N]), color: C.ink }] },
        { h: 0.7, y0: 0, y1: 8, ticks: [0, 4, 8], label: T("Alapjárati levegő, %"), series: [{ pts: H.map(p => [p.t, p.thr]), color: C.afr }] },
        { h: 0.9, y0: 0, y1: 45, ticks: [0, 15, 30, 45], label: T("Gyújtás, °"), series: [
          { pts: H.map(p => [p.t, p.mbt]), color: C.muted, w: 1.3, dash: [5, 4] },
          { pts: H.map(p => [p.t, p.adv]), color: C.ign }] },
      ],
    });
    const fuel = S.fuel.length ? S.fuel.reduce((a, b) => a + b[1], 0) / S.fuel.length * 1000 : 0;
    $('l8-tiles').innerHTML = (st.stalled ? tile(T("Fordulat"), T("Lefulladt"), '', T("indítsd újra"), 'state-bad') : tile(T("Fordulat"), fmt(st.N, 0), '1/min', T("terhelés {0} Nm", fmt(st.loadT, 0)))) +
      tile(T("Legmélyebb esés"), S.minN == null ? '–' : fmt(S.minN, 0), '1/min', T("az utolsó bekapcsolás után"), S.minN != null && S.minN < 650 ? 'state-bad' : S.minN != null && S.minN > 760 ? 'state-good' : '') +
      tile(T("Fogyasztás"), fmt(fuel, 0), 'mg/s') +
      tile(T("Gyújtás"), fmt(S.ecu.advCmd, 1), '°', T("MBT {0}°, tartalék {1}°", fmt(S.ecu.mbt, 0), fmt(S.ecu.mbt - S.ecu.advCmd, 0)));
    $('l8-resv').innerHTML = `${$('l8-res').value} <small>°</small>`;
  }
  const loop = liveLoop('fejezet-8', step);
  INIT['fejezet-8'] = () => {
    build();
    $('l8-ac').onclick = () => { S.ac = !S.ac; S.ecu.ac = S.ac; press($('l8-ac'), S.ac); event(); };
    $('l8-ps').onclick = () => { S.psUntil = S.sim.st.t + 2; event(); };
    $('l8-ff').onclick = () => { const on = S.ecu.p.ff === 0; S.ecu.p.ff = on ? 0.012 : 0; press($('l8-ff'), on); $('l8-ff').textContent = on ? T("Előrecsatolás: be") : T("Előrecsatolás: ki"); };
    $('l8-res').oninput = e => { S.ecu.p.reserve = +e.target.value; draw(); };
    $('l8-restart').onclick = build;
  };
  DEMO_ACT['fejezet-8'] = () => { $('l8-ac').onclick(); };
  DRAW['fejezet-8'] = () => { draw(); loop.start(); };
}
// =========================== 9. FEJEZET: hidegindítás
{
  const S = { amb: 20, sim: null, ie: null, hist: [], light: null, mis: 0, n: 0, fuel: 0, done: false, running: false };
  const DUR = 120, HEAT = 40, SPEED = 4;
  function build() {
    S.ie = EngineCtrl.idleEcu(eng, TB, { target: +$('l9-idle').value, reserve: +$('l9-ret').value });
    const ecu = EngineCtrl.withWarmup(S.ie, { k: +$('l9-k').value, after: +$('l9-after').value, tau: 8 });
    S.sim = EngineSim.makeSim(eng, { ecu, N: +$('l9-idle').value, pedal: 0, mode: 'free', ect: S.amb, amb: S.amb, coldStart: true });
    S.sim.st.loadT = 8;
    S.hist = []; S.light = null; S.mis = 0; S.n = 0; S.fuel = 0; S.done = false; S.running = true;
  }
  function step(dt) {
    if (!S.running) return;
    const st = S.sim.st, n = Math.max(1, Math.round(dt * SPEED / 0.004));
    for (let i = 0; i < n && !S.done; i++) {
      if (st.t > HEAT) { S.ie.p.target = 850; S.ie.p.reserve = 10; }
      S.sim.step(0.004);
      S.n++; if (st.r && st.r.cov > 10) S.mis++; S.fuel += st.fuelCyl * 0.004;
      if (S.light == null && st.catEff > 0.5) S.light = st.t;
      if (st.stalled || st.t >= DUR) S.done = true;
    }
    S.hist.push({ t: st.t, N: st.stalled ? 0 : st.N, l: st.lamEff, cat: st.catT, ect: st.ect, hc: st.hc });
    if (S.done) S.running = false;
    draw();
  }
  function draw() {
    if (!S.sim) return;
    const st = S.sim.st, H = S.hist;
    const hcMax = Math.max(400, ...H.map(p => p.hc)) * 1.1;
    tchart($('l9-cv'), {
      t0: 0, t1: DUR, lanes: [
        { h: 1, y0: 0, y1: 1600, ticks: [0, 400, 800, 1200], label: T("Fordulat, 1/min"), series: [{ pts: H.map(p => [p.t, p.N]), color: C.ink }] },
        { h: 1, y0: 0.6, y1: 1.6, dec: 1, ticks: [0.8, 1, 1.2, 1.4], label: T("Hatásos lambda"), refs: [{ v: 1.2, color: C.bad }], series: [{ pts: H.map(p => [p.t, clamp(p.l, 0.6, 1.6)]), color: C.ign }] },
        { h: 1, y0: -20, y1: 700, ticks: [0, 250, 500], label: T("Hőmérséklet, °C"), refs: [{ v: 250, color: C.afr }], series: [
          { pts: H.map(p => [p.t, p.ect]), color: C.cam }, { pts: H.map(p => [p.t, p.cat]), color: C.afr }] },
        { h: 0.8, y0: 0, y1: hcMax, label: T("HC a kipufogóból, mg"), series: [{ pts: H.map(p => [p.t, p.hc]), color: C.bad }] },
      ],
    });
    const mis = S.n ? S.mis / S.n * 100 : 0, stalled = st.stalled;
    const okLight = S.light != null && S.light <= 40;
    $('l9-tiles').innerHTML =
      tile(T("Állapot"), stalled ? T("Lefulladt") : S.done ? T("Kész") : S.running ? T("Jár") : T("Áll"), '', stalled ? T("{0} s-nál", fmt(st.t, 0)) : T("{0} s / {1} s", fmt(st.t, 0), DUR), stalled ? 'state-bad' : S.done ? 'state-good' : '') +
      tile(T("Katalizátor be"), S.light == null ? '–' : fmt(S.light, 0), 's', T("cél: 40 s alatt"), S.light == null ? '' : okLight ? 'state-good' : 'state-bad') +
      tile(T("Égéskimaradás"), fmt(mis, 1), '%', T("az idő arányában"), mis > 1 ? 'state-bad' : S.n ? 'state-good' : '') +
      tile(T("HC összesen"), fmt(st.hc, 0), 'mg', T("benzin: {0} g", fmt(S.fuel, 0)));
    $('l9-kv').innerHTML = `+${fmt(+$('l9-k').value * 100, 0)} <small>%</small>`;
    $('l9-afterv').innerHTML = `+${fmt(+$('l9-after').value * 100, 0)} <small>%</small>`;
    $('l9-idlev').innerHTML = `${$('l9-idle').value} <small>1/min</small>`;
    $('l9-retv').innerHTML = `${$('l9-ret').value} <small>°</small>`;
  }
  const loop = liveLoop('fejezet-9', step);
  INIT['fejezet-9'] = () => {
    build(); S.running = false;
    const amb = [[20, 'l9-a20'], [5, 'l9-a5'], [-10, 'l9-am10']];
    amb.forEach(([a, id]) => $(id).onclick = () => { S.amb = a; amb.forEach(([, j]) => press($(j), j === id)); build(); S.running = false; draw(); });
    $('l9-start').onclick = () => build();
    for (const id of ['l9-k', 'l9-after', 'l9-idle', 'l9-ret']) $(id).oninput = draw;
  };
  DEMO_ACT['fejezet-9'] = () => { $('l9-k').value = 0.3; $('l9-after').value = 0.3; $('l9-idle').value = 1200; $('l9-ret').value = 18; build(); };
  DRAW['fejezet-9'] = () => { draw(); loop.start(); };
}

// =========================== 10. FEJEZET: környezeti korrekciók
{
  const S = { sim: null, e: null, kn: null, hist: [], learn: false, L: 0, quiet: 0, win: [] };
  const WIN = 12;
  function build() {
    S.e = EngineModel.makeEngine(SPECS.base, { iat: +$('l10-iat').value, oct: S.oct || 95 });
    S.kn = EngineKnock.makeKnock(S.e, {});
    S.ecu = EngineEcu.sdEcu(S.e, withVe(VE0), { cl: { on: false }, iatComp: S.dens !== false });
    const extra = () => -(+$('l10-slope').value) * Math.max(0, S.e.env.iat - 30) / 10 + (S.learn ? S.L : 0);
    S.sim = EngineSim.makeSim(S.e, { ecu: EngineKnock.withKnock(S.ecu, S.kn, extra), N: +$('l10-rpm').value, pedal: 1, mode: 'dyno', dynoRate: 1500 });
    S.hist = []; S.win = [];
  }
  function step(dt) {
    const st = S.sim.st, n = Math.max(1, Math.round(dt / 0.002));
    st.Ntarget = +$('l10-rpm').value; S.e.env.iat = +$('l10-iat').value;
    for (let i = 0; i < n; i++) {
      S.sim.step(0.002);
      if (st.r) S.kn.update(st, 0.002, st.advBase, st.r.kl);
      // oktántanulás: kopogásnál hátra, csendben lassan előre, legfeljebb az MBT-ig / octane learning
      if (S.learn) {
        const ret = S.kn.meanRetard();
        if (ret > 0.3) { S.L -= 0.6 * ret * 0.002; S.quiet = 0; }
        else if ((S.quiet += 0.002) > 2 && st.r && st.advBase + 0.3 < st.r.mbt) S.L += 0.4 * 0.002;
        S.L = clamp(S.L, -6, 6);
      }
    }
    const k = S.kn;
    S.hist.push({ t: st.t, l: st.lam, tg: st.afrCmd / 14.7, r: k.meanRetard(), L: S.learn ? S.L : 0, c: -(+$('l10-slope').value) * Math.max(0, S.e.env.iat - 30) / 10, T: st.T });
    S.win.push({ t: st.t, real: k.real.reduce((a, b) => a + b, 0) });
    while (S.hist.length && S.hist[0].t < st.t - WIN) S.hist.shift();
    while (S.win.length > 1 && S.win[0].t < st.t - 5) S.win.shift();
    draw();
  }
  function draw() {
    if (!S.sim) return;
    const st = S.sim.st, t1 = Math.max(WIN, st.t), t0 = t1 - WIN, H = S.hist;
    const Tmin = Math.min(...H.map(p => p.T), 140), Tmax = Math.max(...H.map(p => p.T), 170);
    tchart($('l10-cv'), {
      t0, t1, lanes: [
        { h: 0.9, y0: 0.75, y1: 1.0, dec: 2, ticks: [0.8, 0.87, 0.95], label: T("Lambda"), series: [
          { pts: H.map(p => [p.t, p.tg]), color: C.good, w: 1.2 }, { pts: H.map(p => [p.t, clamp(p.l, 0.75, 1)]), color: C.ign }] },
        { h: 1, y0: -8, y1: 6, ticks: [-6, -3, 0, 3, 6], label: T("Gyújtás-eltolás, °"), refs: [{ v: 0, color: C.line, dash: [] }], series: [
          { pts: H.map(p => [p.t, -p.r]), color: C.bad }, { pts: H.map(p => [p.t, p.L]), color: C.cam }, { pts: H.map(p => [p.t, p.c]), color: C.exh }] },
        { h: 0.8, y0: Math.floor(Tmin / 5) * 5, y1: Math.ceil(Tmax / 5) * 5, label: T("Nyomaték, Nm"), series: [{ pts: H.map(p => [p.t, p.T]), color: C.good }] },
      ],
    });
    const a = S.win[0] || { t: st.t, real: 0 }, b = S.win[S.win.length - 1] || a, span = Math.max(0.5, b.t - a.t);
    const kpm = (b.real - a.real) / span * 60, lamErr = st.lam / (st.afrCmd / 14.7) - 1;
    $('l10-tiles').innerHTML =
      tile(T("Lambda"), fmt(st.lam, 3), '', T("cél {0}", fmt(st.afrCmd / 14.7, 2)), Math.abs(lamErr) > 0.03 ? 'state-bad' : 'state-good') +
      tile(T("Kopogó égés"), fmt(kpm, 0), T("/perc"), T("visszavétel {0}°", fmt(S.kn.meanRetard(), 1)), kpm > 60 ? 'state-bad' : kpm < 10 ? 'state-good' : '') +
      tile(T("Tanult eltolás"), S.learn ? sgn(S.L, 1) : '–', '°', S.learn ? (S.L > 0.5 ? T("jobb benzint érzékel") : S.L < -0.5 ? T("gyengébb benzint érzékel") : T("tanul")) : T("kikapcsolva")) +
      tile(T("Nyomaték"), fmt(st.T, 1), 'Nm');
    $('l10-iatv').innerHTML = `${$('l10-iat').value} <small>°C</small>`;
    $('l10-slopev').innerHTML = `${fmt(+$('l10-slope').value, 2)} <small>°/10 °C</small>`;
    $('l10-rpmv').innerHTML = `${$('l10-rpm').value} <small>1/min</small>`;
  }
  const loop = liveLoop('fejezet-10', step);
  INIT['fejezet-10'] = () => {
    build();
    for (const o of [95, 98]) $('l10-o' + o).onclick = () => { S.oct = o; S.e.env.oct = o; press($('l10-o95'), o === 95); press($('l10-o98'), o === 98); };
    $('l10-dens').onclick = () => { S.dens = S.dens === false; press($('l10-dens'), S.dens); $('l10-dens').textContent = S.dens ? T("Sűrűségkorrekció: be") : T("Sűrűségkorrekció: ki"); build(); };
    $('l10-learn').onclick = () => { S.learn = !S.learn; press($('l10-learn'), S.learn); $('l10-learn').textContent = S.learn ? T("Oktántanulás: be") : T("Oktántanulás: ki"); if (!S.learn) S.L = 0; };
    $('l10-slope').oninput = draw; $('l10-iat').oninput = draw;
  };
  DEMO_ACT['fejezet-10'] = () => { $('l10-iat').value = 45; };
  DRAW['fejezet-10'] = () => { draw(); loop.start(); };
}

// =========================== 11. FEJEZET: injektorok
{
  const INJ = {
    240: { flow: 240, dead: 0.70, slope: -0.15, linear: 0.6 },
    440: { flow: 440, dead: 0.95, slope: -0.17, linear: 1.0 },
    750: { flow: 750, dead: 1.08, slope: -0.21, linear: 1.3 },
  };
  const S = { real: INJ[440] };
  // hengerenkénti benzinadag cellánként, mg / fuel per injection per cell
  let MASS = null;
  const massAt = (N, M) => { const c = t => EngineModel.interp2(t, TB.rax, TB.max, N, M); return eng.airFlow(N, M, c(TB.cin), c(TB.cex)) / (N / 120) / SPECS.base.cyl / c(TB.afr) * 1000; };
  function ecuInj() { return { flow: +$('l11-flow').value, dead: +$('l11-dead').value, slope: +$('l11-slope').value }; }
  function render() {
    if (!MASS) MASS = TB.max.map(M => TB.rax.map(N => massAt(N, M)));
    const ei = ecuInj(), V = +$('l11-v').value;
    let h = `<thead><tr><th class="ax">kPa</th>${TB.rax.map(N => `<th>${N}</th>`).join('')}</tr></thead><tbody>`;
    let maxE = 0, maxAll = 0, shortN = 0, idlePw = null;
    const worst = { 12: 0, 14: 0 };
    for (let mi = TB.max.length - 1; mi >= 0; mi--) {
      h += `<tr><th class="ax">${TB.max[mi]}</th>`;
      TB.rax.forEach((N, ri) => {
        const r = EngineHw.mixError(MASS[mi][ri], ei, S.real, V), e = r.err * 100;
        if (r.short) shortN++; else maxE = Math.max(maxE, Math.abs(e));
        for (const v of [12, 14]) { const q = EngineHw.mixError(MASS[mi][ri], ei, S.real, v); if (!q.short) worst[v] = Math.max(worst[v], Math.abs(q.err * 100)); }
        if (mi === 1 && ri === 0) idlePw = r.pw;
        const a = Math.min(1, Math.abs(e) / 15), col = e > 0 ? C.ign : C.afr;
        h += `<td style="background:${rgba(col, 0.1 + 0.6 * a)}" title="${N}/min, ${TB.max[mi]} kPa · ${fmt(r.pw, 2)} ms">${sgn(e, Math.abs(e) < 10 ? 1 : 0)}${r.short ? '*' : ''}</td>`;
      });
      h += '</tr>';
    }
    $('l11-grid').innerHTML = h + '</tbody>';
    const ok = worst[12] < 2 && worst[14] < 2;
    $('l11-tiles').innerHTML =
      tile(T("Legnagyobb hiba"), fmt(maxE, 1), '%', T("a rövid impulzusos cellák nélkül"), maxE < 2 ? 'state-good' : maxE > 10 ? 'state-bad' : '') +
      tile(T("12 V és 14 V"), fmt(worst[12], 1) + ' / ' + fmt(worst[14], 1), '%', ok ? T("mindkettőn rendben") : T("cél: mindkettőn 2% alatt"), ok ? 'state-good' : '') +
      tile(T("Rövid impulzus"), shortN, T("cella"), T("itt az adatokkal nem javítható")) +
      tile(T("Nyitási idő alapjáraton"), fmt(idlePw, 2), 'ms', T("800/min, 30 kPa"));
    $('l11-flowv').innerHTML = `${$('l11-flow').value} <small>cm³/min</small>`;
    $('l11-deadv').innerHTML = `${fmt(+$('l11-dead').value, 2)} <small>ms</small>`;
    $('l11-slopev').innerHTML = `${fmt(+$('l11-slope').value, 2)} <small>ms/V</small>`;
    $('l11-vv').innerHTML = `${fmt(+$('l11-v').value, 1)} <small>V</small>`;
  }
  INIT['fejezet-11'] = () => {
    for (const k of [240, 440, 750]) $('l11-i' + k).onclick = () => { S.real = INJ[k]; for (const x of [240, 440, 750]) press($('l11-i' + x), x === k); render(); };
    for (const id of ['l11-flow', 'l11-dead', 'l11-slope', 'l11-v']) $(id).oninput = render;
  };
  DRAW['fejezet-11'] = render;
}

// =========================== 12. FEJEZET: rezonancia
{
  const S = { vis: false, phase: 0, curve: null, base: null, key: '' };
  const RPMS = []; for (let N = 1200; N <= 7500; N += 100) RPMS.push(N);
  const M = 99.5;
  function torqueCurve(mod) {
    const e = EngineModel.makeEngine(mod ? Object.assign({}, SPECS.base, { veMod: mod }) : SPECS.base);
    return RPMS.map(N => { const c = t => EngineModel.interp2(t, TB.rax, TB.max, N, M); const afr = c(TB.afr), ci = c(TB.cin), ce = c(TB.cex);
      return e.evalPt(N, M, e.idealAdv(N, M, afr, ci, ce), afr, ci, ce).T; });
  }
  const opts = () => ({ inL: +$('l12-in').value, exL: +$('l12-ex').value, vis: S.vis ? { long: +$('l12-in').value, short: Math.round(+$('l12-in').value * 0.6), switchN: +$('l12-sw').value } : null });
  function recompute() {
    const o = opts(), key = JSON.stringify(o);
    if (key === S.key) return; S.key = key;
    if (!S.base) S.base = torqueCurve(null);
    S.curve = torqueCurve(EngineHw.veMod(o));
  }
  function drawTq() {
    const { ctx, w, h } = prep($('l12-tq'));
    const pad = { l: 44, r: 12, t: 22, b: 28 }, X = N => pad.l + (N - 1000) / 6600 * (w - pad.l - pad.r);
    const all = S.curve.concat(S.base), lo = Math.floor(Math.min(...all) / 20) * 20 - 10, hi = Math.ceil(Math.max(...all) / 20) * 20 + 5;
    const Y = v => h - pad.b - (v - lo) / (hi - lo) * (h - pad.t - pad.b);
    ctx.font = '11px "IBM Plex Mono",monospace'; ctx.lineWidth = 1;
    for (const v of niceTicks(lo, hi, 5)) { ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(pad.l, Y(v)); ctx.lineTo(w - pad.r, Y(v)); ctx.stroke(); ctx.fillStyle = C.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(v, pad.l - 6, Y(v)); }
    for (const N of [2000, 3000, 4000, 5000, 6000, 7000]) { ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(N, X(N), h - pad.b + 6); }
    ctx.font = '600 11px "Barlow Condensed",sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(T("NYOMATÉK TELJES GÁZON, NM"), pad.l, 4);
    const ln = (arr, col, wd, dash) => { ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.setLineDash(dash || []); ctx.beginPath(); arr.forEach((v, i) => i ? ctx.lineTo(X(RPMS[i]), Y(v)) : ctx.moveTo(X(RPMS[i]), Y(v))); ctx.stroke(); ctx.setLineDash([]); };
    ln(S.base, C.muted, 1.5, [5, 4]); ln(S.curve, C.good, 2.5);
    if (S.vis) { const sw = +$('l12-sw').value; ctx.strokeStyle = C.afr; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(X(sw), pad.t); ctx.lineTo(X(sw), h - pad.b); ctx.stroke(); ctx.setLineDash([]); }
    const N = +$('l12-rpm').value; ctx.strokeStyle = C.afr; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(N), pad.t); ctx.lineTo(X(N), h - pad.b); ctx.stroke();
  }
  function drawAnim() {
    const { ctx, w, h } = prep($('l12-anim'));
    const N = +$('l12-rpm').value, o = opts();
    const L = o.vis ? (N < o.vis.switchN ? o.vis.long : o.vis.short) : o.inL;
    const arr = EngineHw.waveArrival(N, L), IVC = 244;
    // cső / runner
    const x0 = 30, x1 = w - 70, yc = h * 0.38, tube = 26 * Math.min(1.4, Math.max(0.7, 1));
    const len = (x1 - x0) * Math.min(1, L / 650);
    const xs = x1 - len;
    ctx.fillStyle = rgba(C.muted, 0.18); ctx.fillRect(x0, yc - 46, xs - x0, 92);
    ctx.font = '600 11px "Barlow Condensed",sans-serif'; ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(T("SZÍVÓTÉR"), (x0 + xs) / 2, yc + 50);
    ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.strokeRect(xs, yc - tube / 2, len, tube);
    ctx.fillText(T("{0} MM", L), (xs + x1) / 2, yc + tube / 2 + 6);
    const open = S.phase < IVC;
    ctx.fillStyle = open ? C.afr : C.muted; ctx.fillRect(x1, yc - 18, 8, open ? 12 : 36);
    ctx.fillText(open ? T("SZELEP NYITVA") : T("SZELEP ZÁRVA"), x1 + 4, yc + 26);
    // hullám: a szeleptől indul, a cső végén visszaverődik, arr foknál ér vissza / wave travels to the plenum and back
    const ph = S.phase;
    if (ph < arr * 1.6) {
      const f = ph / arr, pos = f <= 0.5 ? x1 - (f / 0.5) * len : f <= 1 ? xs + ((f - 0.5) / 0.5) * len : x1 - ((f - 1) / 0.5) * len;
      const back = f > 0.5 && f <= 1, col = back ? C.good : C.bad;
      const g = ctx.createRadialGradient(pos, yc, 1, pos, yc, 22); g.addColorStop(0, rgba(col, 0.85)); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g; ctx.fillRect(pos - 24, yc - tube / 2 + 1, 48, tube - 2);
    }
    // idővonal / timeline of the intake stroke
    const tx0 = 30, tx1 = w - 30, ty = h - 70, A = d => tx0 + d / 360 * (tx1 - tx0);
    ctx.fillStyle = rgba(C.afr, 0.25); ctx.fillRect(A(0), ty - 8, A(IVC) - A(0), 16);
    ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.strokeRect(A(0), ty - 8, A(360) - A(0), 16);
    const good = arr > 170 && arr <= IVC;
    ctx.fillStyle = good ? C.good : C.bad; ctx.beginPath(); ctx.arc(A(Math.min(arr, 359)), ty, 6, 0, 7); ctx.fill();
    ctx.strokeStyle = C.ink; ctx.beginPath(); ctx.moveTo(A(ph % 360), ty - 14); ctx.lineTo(A(ph % 360), ty + 14); ctx.stroke();
    ctx.font = '11px "IBM Plex Mono",monospace'; ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(T("szelepnyitás"), A(0) + 30, ty + 14); ctx.fillText(T("zárás {0}°", IVC), A(IVC), ty + 14);
    ctx.fillStyle = good ? C.good : C.bad; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText(T("visszaérkezés: {0}°", fmt(arr, 0)), tx0, ty - 30);
    ctx.fillText(arr > IVC ? T("a szelep már zárva: elkésett") : arr > 170 ? T("épp zárás előtt: plusz töltés") : T("túl korán: nem segít"), tx0, ty - 15);
  }
  function draw() {
    recompute(); drawTq(); drawAnim();
    const peak = arr => { let b = 0; arr.forEach((v, i) => { if (v > arr[b]) b = i; }); return [RPMS[b], arr[b]]; };
    const [pn, pt] = peak(S.curve), [bn, bt] = peak(S.base);
    const area = (S.curve.reduce((a, b) => a + b, 0) / S.base.reduce((a, b) => a + b, 0) - 1) * 100;
    const i = RPMS.indexOf(Math.round(+$('l12-rpm').value / 100) * 100);
    $('l12-tiles').innerHTML = tile(T("Nyomatékcsúcs"), fmt(pt, 0), 'Nm', T("{0}/min-en (alapmotor: {1} Nm, {2}/min)", pn, fmt(bt, 0), bn)) +
      tile(T("Átlag a sávban"), sgn(area, 1), '%', T("1200–7500/min, az alapmotorhoz képest"), area > 0.5 ? 'state-good' : area < -0.5 ? 'state-bad' : '') +
      tile(T("A kijelölt fordulaton"), i >= 0 ? fmt(S.curve[i], 0) : '–', 'Nm', i >= 0 ? T("alapmotor: {0} Nm", fmt(S.base[i], 0)) : '');
    $('l12-inv').innerHTML = `${$('l12-in').value} <small>mm</small>`; $('l12-exv').innerHTML = `${$('l12-ex').value} <small>mm</small>`;
    $('l12-swv').innerHTML = `${$('l12-sw').value} <small>1/min</small>`; $('l12-rpmv').innerHTML = `${$('l12-rpm').value} <small>1/min</small>`;
  }
  const loop = liveLoop('fejezet-12', dt => { S.phase = (S.phase + dt * 140) % 400; drawAnim(); });
  INIT['fejezet-12'] = () => {
    $('l12-vis').onclick = () => { S.vis = !S.vis; press($('l12-vis'), S.vis); $('l12-vis').textContent = S.vis ? T("Változó szívócső: be") : T("Változó szívócső: ki"); $('l12-swc').hidden = !S.vis; draw(); };
    for (const id of ['l12-in', 'l12-ex', 'l12-sw', 'l12-rpm']) $(id).oninput = draw;
  };
  DRAW['fejezet-12'] = () => { draw(); if (!RM) loop.start(); };
}
// =========================== 13. FEJEZET: Honda K20, VTEC
{
  const S = { copy: true, d: null };
  const sp = SPECS.k20;
  function data() {
    if (S.d) return S.d;
    const e = EngineModel.makeEngine(sp);
    const t0 = EngineModel.idealTables(e, sp.rax, EngineModel.MAP_AX, 0), t1 = EngineModel.idealTables(e, sp.rax, EngineModel.MAP_AX, 1);
    const ve0 = EngineEcu.trueVe(e, t0), ve1 = sp.rax.map((N, ri) => { const M = 99.5, c = t => EngineModel.interp2(t, t1.rax, t1.max, N, M); const ci = c(t1.cin), ce = c(t1.cex), egr = e.egrOf(N, M / 100, ci, ce); return e.veFresh(N, M / 100, ci, ce, egr, 1); });
    const veLo = sp.rax.map((N, ri) => EngineModel.interp2(ve0, t0.rax, t0.max, N, 99.5));
    const N = []; for (let n = 2000; n <= sp.revLimit; n += 50) N.push(n);
    const tq = (tb, lobe, n) => { const M = 99.5, c = t => EngineModel.interp2(t, tb.rax, tb.max, n, M); return e.evalPt(n, M, c(tb.ign), c(tb.afr), c(tb.cin), c(tb.cex), lobe).T; };
    const veAt = (arr, n) => { const [a, b, f] = EngineModel.axPos(sp.rax, n); return arr[a] * (1 - f) + arr[b] * f; };
    S.d = { N, lo: N.map(n => tq(t0, 0, n)), hi: N.map(n => tq(t1, 1, n)), vlo: N.map(n => veAt(veLo, n)), vhi: N.map(n => veAt(ve1, n)), afr: N.map(n => EngineModel.interp2(t0.afr, t0.rax, t0.max, n, 99.5)) };
    let x = null; S.d.N.forEach((n, i) => { if (x == null && S.d.hi[i] > S.d.lo[i]) x = n; }); S.d.cross = x;
    return S.d;
  }
  function draw() {
    const d = data(), sw = +$('l13-sw').value;
    const act = d.N.map((n, i) => n >= sw ? d.hi[i] : d.lo[i]);
    // lambda: a nagy bütyöknél az ECU a kis bütyök VE-jével számol, ha másolt / with a copied table the ECU uses low-cam VE
    const lam = d.N.map((n, i) => { const tg = d.afr[i] / 14.7; if (n < sw) return tg; return S.copy ? tg * d.vhi[i] / d.vlo[i] : tg; });
    const { ctx, w, h } = prep($('l13-cv'));
    const pad = { l: 44, r: 44, t: 22, b: 28 }, X = n => pad.l + (n - 2000) / (sp.revLimit - 2000) * (w - pad.l - pad.r);
    const hTop = (h - pad.t - pad.b) * 0.64, yT0 = pad.t, yT1 = pad.t + hTop, yL0 = yT1 + 26, yL1 = h - pad.b;
    const tlo = 100, thi = 210, YT = v => yT1 - (v - tlo) / (thi - tlo) * (yT1 - yT0), YL = v => yL1 - (v - 0.7) / 0.35 * (yL1 - yL0);
    ctx.font = '11px "IBM Plex Mono",monospace'; ctx.lineWidth = 1;
    for (const v of [120, 140, 160, 180, 200]) { ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(pad.l, YT(v)); ctx.lineTo(w - pad.r, YT(v)); ctx.stroke(); ctx.fillStyle = C.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(v, pad.l - 6, YT(v)); }
    for (const v of [0.8, 0.9, 1.0]) { ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(pad.l, YL(v)); ctx.lineTo(w - pad.r, YL(v)); ctx.stroke(); ctx.fillStyle = C.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(v.toFixed(1).replace('.', DEC), pad.l - 6, YL(v)); }
    for (let n = 2000; n <= 8000; n += 1000) { ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(n, X(n), h - pad.b + 6); }
    ctx.font = '600 11px "Barlow Condensed",sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(T("NYOMATÉK TELJES GÁZON, NM"), pad.l, 4); ctx.fillText(T("LAMBDA"), pad.l, yL0 - 16);
    const ln = (arr, Y, col, wd, dash) => { ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.setLineDash(dash || []); ctx.beginPath(); arr.forEach((v, i) => i ? ctx.lineTo(X(d.N[i]), Y(v)) : ctx.moveTo(X(d.N[i]), Y(v))); ctx.stroke(); ctx.setLineDash([]); };
    ln(d.lo, YT, C.afr, 1.5, [5, 4]); ln(d.hi, YT, C.exh, 1.5, [5, 4]); ln(act, YT, C.good, 2.5);
    ln(d.afr.map(a => a / 14.7), YL, C.good, 1.2); ln(lam.map(v => clamp(v, 0.7, 1.05)), YL, C.ign, 2);
    ctx.strokeStyle = C.exh; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(X(sw), yT0); ctx.lineTo(X(sw), yL1); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = C.exh; ctx.font = '600 12px "Barlow Condensed",sans-serif'; ctx.textAlign = 'left'; ctx.fillText('VTEC', X(sw) + 4, yT0 + 2);
    // mérőszámok / metrics
    let sum = 0, best = 0, n3 = 0, gap = 0, lamMax = 0;
    d.N.forEach((n, i) => { if (n >= 3000) { sum += act[i]; best += Math.max(d.lo[i], d.hi[i]); n3++; } gap = Math.max(gap, Math.max(d.lo[i], d.hi[i]) - act[i]); lamMax = Math.max(lamMax, Math.abs(lam[i] / (d.afr[i] / 14.7) - 1)); });
    const loss = (1 - sum / best) * 100;
    $('l13-tiles').innerHTML = tile(T("Elvesztett nyomaték"), fmt(loss, 1), '%', T("3000/min fölött, a két görbe felső burkolójához képest"), loss < 0.3 ? 'state-good' : loss > 2 ? 'state-bad' : '') +
      tile(T("Legnagyobb nyomatékbeesés"), fmt(gap, 0), 'Nm', T("a jobbik profilhoz képest")) +
      tile(T("Keverékhiba a váltás fölött"), fmt(lamMax * 100, 1), '%', S.copy ? T("a VTEC-profil táblája másolt") : T("a VTEC-profil táblája hangolt"), lamMax < 0.02 ? 'state-good' : 'state-bad') +
      tile(T("A görbék metszéspontja"), d.cross, '1/min');
    $('l13-swv').innerHTML = `${sw} <small>1/min</small>`;
  }
  INIT['fejezet-13'] = () => {
    $('l13-sw').oninput = draw;
    $('l13-copy').onclick = () => { S.copy = !S.copy; press($('l13-copy'), S.copy); $('l13-copy').textContent = S.copy ? T("VTEC-profil VE-táblája: az alapprofilé másolata") : T("VTEC-profil VE-táblája: külön hangolt"); draw(); };
  };
  DRAW['fejezet-13'] = draw;
}

// =========================== 14. FEJEZET: MX-5 NB, MAF → speed density
{
  const sp = SPECS.nb;
  let E = null, TBN = null, VEN = null;
  const S = { ve: null, step: 0, from: null, res: null, cover: null, hist: [], applied: true, round: 0 };
  function init() { if (E) return; E = EngineModel.makeEngine(sp); TBN = EngineModel.idealTables(E); VEN = EngineEcu.trueVe(E, TBN); }
  function fromMaf() {
    init();
    // a gyári MAF pulzáláskor túlmér (3. fejezet); ez a naplóba és a táblába is bekerül / MAF over-reads with pulsation
    const onStep = st => { st.mafSens = st.airTrue * (1 + 0.12 * clamp((st.MAP / E.env.baro - 0.9) / 0.1, 0, 1) * clamp((3000 - st.N) / 2000, 0, 1)); };
    const log = LogGen.generate({ eng: E, ecu: EngineSim.tableEcu(E, TBN), cycle: 'mixed', seed: 3, onStep });
    const cells = LogAnalyze.veFromMaf(log, TBN, { disp: sp.disp, iat: E.env.iat });
    S.cover = cells.map(r => r.map(c => c.w >= 2)); S.ve = LogAnalyze.fillTable(cells, 2, 0.8);
    S.step = 1; S.from = 'maf'; S.res = null; S.hist = []; S.round = 0; S.applied = true; render();
  }
  function flat() { init(); S.ve = TBN.max.map(() => TBN.rax.map(() => 0.8)); S.cover = null; S.step = 1; S.from = 'flat'; S.res = null; S.hist = []; S.round = 0; S.applied = true; render(); }
  function drive() {
    if (!S.ve) return;
    const ecu = EngineEcu.sdEcu(E, Object.assign({}, TBN, { ve: S.ve }), { dfco: true, cl: { learn: 0 } });
    const log = LogGen.generate({ eng: E, ecu, cycle: 'mixed', seed: 30 + S.round });
    S.res = LogAnalyze.analyze(log, TBN, { delay: 0.15 }); S.hist.push(S.res.rms); S.round++; S.step = 2; S.applied = false; render();
  }
  function render() {
    init();
    const res = S.res && !S.applied ? S.res : null;
    let h = `<thead><tr><th class="ax">kPa</th>${TBN.rax.map(N => `<th>${N}</th>`).join('')}</tr></thead><tbody>`;
    let err2 = 0, n = 0;
    for (let mi = TBN.max.length - 1; mi >= 0; mi--) {
      h += `<tr><th class="ax">${TBN.max[mi]}</th>`;
      TBN.rax.forEach((N, ri) => {
        if (!S.ve) { h += '<td class="empty"></td>'; return; }
        const v = S.ve[mi][ri], e = (VEN[mi][ri] / v - 1) * 100; err2 += e * e; n++;
        let bg = '', txt = fmt(v * 100, 0);
        if (res) { const c = res.cells[mi][ri]; if (c.corr != null && c.w >= 2) { const k = (c.corr - 1) * 100, a = Math.min(1, Math.abs(k) / 12); bg = `background:${rgba(k > 0 ? C.ign : C.afr, 0.12 + 0.55 * a)}`; txt = sgn(k, Math.abs(k) < 10 ? 1 : 0); } }
        else if (S.cover && S.cover[mi][ri]) bg = `background:${rgba(C.cam, 0.28)}`;
        h += `<td style="${bg}" title="${N}/min, ${TBN.max[mi]} kPa">${txt}</td>`;
      });
      h += '</tr>';
    }
    $('l14-grid').innerHTML = h + '</tbody>';
    $('l14-legend').innerHTML = res ? T("<span><i style=\"background:var(--ign)\"></i>javaslat: több VE kell</span><span><i style=\"background:var(--afr)\"></i>kevesebb VE kell</span><span>a cellában a javasolt változás %-ban</span>")
      : S.cover ? T("<span><i style=\"background:var(--cam)\"></i>a gyári naplóból számolt cella</span><span>a többi a szomszédokból kitöltve; a cellában a VE %-ban</span>")
      : T("<span>a cellában a VE %-ban</span>");
    const tErr = n ? Math.sqrt(err2 / n) : null, last = S.hist.length ? S.hist[S.hist.length - 1] : null;
    $('l14-tiles').innerHTML =
      tile(T("Kiindulás"), S.from === 'maf' ? T("gyári napló") : S.from === 'flat' ? T("becsült tábla") : '–', '', S.from === 'maf' ? T("{0} cella mérve", S.cover.flat().filter(Boolean).length) : '') +
      tile(T("Mérőutak az utólagos vezérlővel"), S.round, '') +
      tile(T("Keverékhiba a naplóban"), last == null ? '–' : fmt(last * 100, 1), '%', T("az utolsó mérőúton"), last != null && last < 0.02 ? 'state-good' : last != null && last > 0.06 ? 'state-bad' : '') +
      tile(T("Valódi VE-hiba"), tErr == null ? '–' : fmt(tErr, 1), '%', T("csak a szimulátor tudja, a teljes táblára"));
    $('l14-hist').textContent = S.hist.length ? T("Keverékhiba mérőútonként: {0}", S.hist.map((x, i) => T("{0}. mérőút {1}%", i + 1, fmt(x * 100, 1))).join(' → ')) : T("Kezdd a gyári napló felvételével, vagy próbáld ki, milyen becsült táblával indulni.");
    $('l14-drive').disabled = !S.ve; $('l14-apply').disabled = !res;
  }
  INIT['fejezet-14'] = () => {
    $('l14-maf').onclick = fromMaf; $('l14-flat').onclick = flat; $('l14-drive').onclick = drive;
    $('l14-apply').onclick = () => { if (!S.res) return; S.ve = LogAnalyze.applyCorrections(S.ve, S.res, 2); S.applied = true; S.cover = null; render(); };
    $('l14-reset').onclick = () => { S.ve = null; S.cover = null; S.from = null; S.res = null; S.hist = []; S.round = 0; S.applied = true; render(); };
  };
  DEMO_ACT['fejezet-14'] = () => {};
  DRAW['fejezet-14'] = render;
}
// =========================== 15. FEJEZET: BMW S54
{
  const sp = SPECS.s54;
  let E0 = null, TBS = null;
  const S = { h: 0, sim: null, e: null, hist: [], maf: 0, corr: 1, tip: 0, ph: 0, rand: EngineSim.rng(11) };
  const WIN = 6, ALT = [0, 2000];
  const cams = (N, M) => [EngineModel.interp2(TBS.cin, TBS.rax, TBS.max, N, M), EngineModel.interp2(TBS.cex, TBS.rax, TBS.max, N, M)];
  function alphaN(N, thr) { const M = E0.steadyMap(N, thr, cams, 14); const [ci, ce] = cams(N, M); return E0.airFlow(N, M, ci, ce); }
  function build() {
    if (!E0) { E0 = EngineModel.makeEngine(sp); TBS = EngineModel.idealTables(E0); }
    S.e = EngineModel.makeEngine(sp, { baro: 100 * Math.exp(-ALT[S.h] / 8400) });
    S.sim = EngineSim.makeSim(S.e, { ecu: EngineSim.tableEcu(S.e, TBS), N: +$('l15-rpm').value, pedal: +$('l15-ped').value / 100, mode: 'dyno', dynoRate: 2500 });
    S.maf = S.sim.st.airTrue; S.corr = 1; S.hist = [];
  }
  function step(dt) {
    const st = S.sim.st, n = Math.max(1, Math.round(dt / 0.002)), k = S.e.flowToGs();
    if (S.tip && st.t > S.tip) { $('l15-ped').value = 60; S.tip = 0; }
    st.pedal = +$('l15-ped').value / 100; st.Ntarget = +$('l15-rpm').value;
    for (let i = 0; i < n; i++) { S.sim.step(0.002); S.maf += (st.qIn * k - S.maf) * Math.min(1, 0.002 / 0.02); }
    // pulzáló MAP: hengerenként szívóütemmel leng, kis terhelésen jobban / pulsating MAP, stronger at light load
    S.ph += dt * st.N / 120 * sp.cyl * 2 * Math.PI;
    const m = st.MAP / S.e.env.baro;
    const mapRead = clamp(st.mapSens + sp.mapNoise * (0.3 + 0.9 * (1 - m)) * (0.7 * Math.sin(S.ph) + 0.6 * (S.rand() - 0.5)), 10, S.e.env.baro + 2);
    const tru = st.airTrue, sd = S.e.airFlow(st.N, mapRead, st.ci, st.ce), an = alphaN(st.N, st.thr);
    // DME-szerű keverék: szelepszög, a légtömegmérő lassan korrigálja / throttle angle, slowly corrected by the air-mass meter
    S.corr += (S.maf / Math.max(0.1, an) - S.corr) * Math.min(1, dt / 1.5);
    S.hist.push({ t: st.t, tru, sd, an, bl: an * S.corr });
    while (S.hist.length && S.hist[0].t < st.t - WIN) S.hist.shift();
    draw();
  }
  function drawVanos() {
    if (S.vanos) return; S.vanos = true;
    const { ctx, w, h } = prep($('l15-vanos'));
    const N = []; for (let n = 1000; n <= sp.revLimit; n += 250) N.push(n);
    const wot = N.map(n => E0.bestCam(n, 99.5)), part = N.map(n => E0.bestCam(n, 40));
    const pad = { l: 40, r: 12, t: 22, b: 26 }, X = n => pad.l + (n - 1000) / (sp.revLimit - 1000) * (w - pad.l - pad.r), Y = v => h - pad.b - v / 60 * (h - pad.t - pad.b);
    ctx.font = '11px "IBM Plex Mono",monospace';
    for (const v of [0, 20, 40, 60]) { ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(pad.l, Y(v)); ctx.lineTo(w - pad.r, Y(v)); ctx.stroke(); ctx.fillStyle = C.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(v + '°', pad.l - 6, Y(v)); }
    for (let n = 2000; n <= 8000; n += 1000) { ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(n, X(n), h - pad.b + 6); }
    ctx.font = '600 11px "Barlow Condensed",sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(T("A LEGJOBB VEZÉRLÉSSZÖG A MODELL SZERINT"), pad.l, 4);
    const ln = (arr, col, dash) => { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash(dash || []); ctx.beginPath(); arr.forEach((v, i) => i ? ctx.lineTo(X(N[i]), Y(v)) : ctx.moveTo(X(N[i]), Y(v))); ctx.stroke(); ctx.setLineDash([]); };
    ln(wot.map(b => b.ci), C.afr); ln(wot.map(b => b.ce), C.exh); ln(part.map(b => b.ci), C.afr, [5, 4]); ln(part.map(b => b.ce), C.exh, [5, 4]);
  }
  function draw() {
    if (!S.sim) return;
    const st = S.sim.st, t1 = Math.max(WIN, st.t), t0 = t1 - WIN, H = S.hist;
    const ymax = Math.max(10, ...H.map(p => Math.max(p.tru, p.sd, p.an))) * 1.1, pe = (a, b) => (a / b - 1) * 100;
    tchart($('l15-cv'), {
      t0, t1, lanes: [
        { h: 1.5, y0: 0, y1: ymax, label: T("Levegő, g/s"), series: [
          { pts: H.map(p => [p.t, p.sd]), color: C.afr, w: 1.2 }, { pts: H.map(p => [p.t, p.an]), color: C.exh },
          { pts: H.map(p => [p.t, p.bl]), color: C.good }, { pts: H.map(p => [p.t, p.tru]), color: C.ink, w: 1.5, dash: [5, 4] }] },
        { h: 1, y0: -30, y1: 40, ticks: [-20, 0, 20, 40], label: T("Hiba, %"), refs: [{ v: 0, color: C.line, dash: [] }], series: [
          { pts: H.map(p => [p.t, clamp(pe(p.sd, p.tru), -30, 40)]), color: C.afr, w: 1.2 },
          { pts: H.map(p => [p.t, clamp(pe(p.an, p.tru), -30, 40)]), color: C.exh },
          { pts: H.map(p => [p.t, clamp(pe(p.bl, p.tru), -30, 40)]), color: C.good }] },
      ],
    });
    // szórás az utolsó 2 s-ban / spread over the last 2 s
    const R = H.filter(p => p.t > st.t - 2), sdev = f => { if (R.length < 3) return null; const e = R.map(p => pe(f(p), p.tru)); const m = e.reduce((a, b) => a + b, 0) / e.length; return Math.sqrt(e.reduce((a, b) => a + (b - m) ** 2, 0) / e.length); };
    const mean = f => R.length ? R.reduce((a, p) => a + pe(f(p), p.tru), 0) / R.length : null;
    const cls = (m, s) => m == null ? '' : Math.abs(m) < 3 && s < 3 ? 'state-good' : Math.abs(m) > 8 || s > 8 ? 'state-bad' : '';
    const sdM = mean(p => p.sd), sdS = sdev(p => p.sd), anM = mean(p => p.an), anS = sdev(p => p.an), blM = mean(p => p.bl), blS = sdev(p => p.bl);
    $('l15-tiles').innerHTML = tile(T("MAP"), fmt(st.MAP, 0), 'kPa', T("szelep {0}%", fmt(st.thr * 100, 0))) +
      tile(T("Nyomásalapú"), sgn(sdM, 1), '%', T("ingadozás ±{0}%", fmt(sdS, 1)), cls(sdM, sdS)) +
      tile(T("Csak szelepszög"), sgn(anM, 1), '%', T("ingadozás ±{0}%", fmt(anS, 1)), cls(anM, anS)) +
      tile(T("Szelepszög + légtömeg"), sgn(blM, 1), '%', T("ingadozás ±{0}%", fmt(blS, 1)), cls(blM, blS));
    $('l15-pedv').innerHTML = `${$('l15-ped').value} <small>%</small>`; $('l15-rpmv').innerHTML = `${$('l15-rpm').value} <small>1/min</small>`;
    drawVanos();
  }
  const loop = liveLoop('fejezet-15', step);
  INIT['fejezet-15'] = () => {
    build();
    ALT.forEach((h, i) => $('l15-h' + (i ? 2 : 0)).onclick = () => { S.h = i; press($('l15-h0'), i === 0); press($('l15-h2'), i === 1); build(); });
    $('l15-tip').onclick = () => { $('l15-ped').value = 10; S.tip = S.sim.st.t + 0.8; };
  };
  DEMO_ACT['fejezet-15'] = () => { $('l15-ped').value = 25; };
  DRAW['fejezet-15'] = () => { S.vanos = false; draw(); loop.start(); };
}

// =========================== 16. FEJEZET: GM LS3, bütyökcsere
{
  const BIG = (() => { const s = JSON.parse(JSON.stringify(SPECS.ls3)); s.id = 'ls3big'; s.egr.ov = 45; s.ve.lobes = [{ base: 0.5, amp: 0.56, peak: 5600, width: 2700 }]; return s; })();
  const CAMS = { stock: SPECS.ls3, big: BIG };
  const S = { cam: 'stock', e: {}, tb: {}, curves: {}, sim: null, ie: null, hist: [] };
  const WIN = 8;
  function prepCam(k) {
    if (S.e[k]) return;
    const e = EngineModel.makeEngine(CAMS[k]), tb = EngineModel.idealTables(e); S.e[k] = e; S.tb[k] = tb;
    const N = []; for (let n = 1500; n <= CAMS[k].revLimit; n += 100) N.push(n);
    S.curves[k] = { N, T: N.map(n => { const M = 99.5, c = t => EngineModel.interp2(t, tb.rax, tb.max, n, M); return e.evalPt(n, M, c(tb.ign), c(tb.afr), c(tb.cin), c(tb.cex)).T; }) };
  }
  function build() {
    prepCam('stock'); prepCam(S.cam);
    const e = S.e[S.cam];
    S.ie = EngineCtrl.idleEcu(e, S.tb[S.cam], { target: +$('l16-idle').value, reserve: +$('l16-res').value, thr0: 0.015 });
    S.sim = EngineSim.makeSim(e, { ecu: S.ie, N: +$('l16-idle').value, pedal: 0, mode: 'free', combNoise: true, seed: 5 });
    S.sim.st.loadT = 10; S.hist = []; $('l16-restart').hidden = true;
  }
  function step(dt) {
    const st = S.sim.st; if (st.stalled) { draw(); return; }
    const n = Math.max(1, Math.round(dt / 0.002));
    for (let i = 0; i < n; i++) { S.sim.step(0.002); if (st.stalled) { $('l16-restart').hidden = false; break; } }
    S.hist.push({ t: st.t, N: st.N, M: st.MAP, cov: st.r ? st.r.cov : 0 });
    while (S.hist.length && S.hist[0].t < st.t - WIN) S.hist.shift();
    draw();
  }
  function drawTq() {
    const { ctx, w, h } = prep($('l16-tq'));
    const a = S.curves.stock, b = S.curves[S.cam];
    const pad = { l: 44, r: 12, t: 22, b: 26 }, X = n => pad.l + (n - 1500) / (6600 - 1500) * (w - pad.l - pad.r);
    const lo = 280, hi = 640, Y = v => h - pad.b - (v - lo) / (hi - lo) * (h - pad.t - pad.b);
    ctx.font = '11px "IBM Plex Mono",monospace';
    for (const v of [300, 400, 500, 600]) { ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(pad.l, Y(v)); ctx.lineTo(w - pad.r, Y(v)); ctx.stroke(); ctx.fillStyle = C.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(v, pad.l - 6, Y(v)); }
    for (let n = 2000; n <= 6000; n += 1000) { ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(n, X(n), h - pad.b + 6); }
    ctx.font = '600 11px "Barlow Condensed",sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(T("NYOMATÉK TELJES GÁZON, NM"), pad.l, 4);
    const ln = (c, col, wd, dash) => { ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.setLineDash(dash || []); ctx.beginPath(); c.T.forEach((v, i) => i ? ctx.lineTo(X(c.N[i]), Y(v)) : ctx.moveTo(X(c.N[i]), Y(v))); ctx.stroke(); ctx.setLineDash([]); };
    ln(a, C.muted, 1.5, [5, 4]); ln(b, C.good, 2.5);
  }
  function draw() {
    if (!S.sim) return;
    drawTq();
    const st = S.sim.st, t1 = Math.max(WIN, st.t), t0 = t1 - WIN, H = S.hist;
    tchart($('l16-idlecv'), {
      t0, t1, lanes: [
        { h: 1.3, y0: 400, y1: 1200, ticks: [500, 700, 900, 1100], label: T("Fordulat, 1/min"), refs: [{ v: +$('l16-idle').value, color: C.good, dash: [] }], series: [{ pts: H.map(p => [p.t, p.N]), color: C.ink }] },
        { h: 1, y0: 10, y1: 60, ticks: [20, 40, 60], label: T("MAP, kPa"), series: [{ pts: H.map(p => [p.t, p.M]), color: C.afr }] },
      ],
    });
    const R = H.filter(p => p.t > st.t - 3);
    const nMin = R.length ? Math.min(...R.map(p => p.N)) : null, nMax = R.length ? Math.max(...R.map(p => p.N)) : null;
    const cov = R.length ? R.reduce((a, p) => a + p.cov, 0) / R.length : null;
    const c = S.curves[S.cam], pk = c.T.reduce((a, v, i) => v > a[0] ? [v, c.N[i]] : a, [0, 0]);
    $('l16-tiles').innerHTML = tile(T("Csúcsnyomaték"), fmt(pk[0], 0), 'Nm', T("{0}/min-en", pk[1])) +
      (st.stalled ? tile(T("Alapjárat"), T("Lefulladt"), '', T("indítsd újra"), 'state-bad') : tile(T("Alapjárat"), nMin == null ? '–' : fmt(nMin, 0) + '–' + fmt(nMax, 0), '1/min', T("az utolsó 3 s-ban"), nMax - nMin > 60 ? 'state-bad' : 'state-good')) +
      tile(T("Égésszórás (COV)"), fmt(cov, 1), '%', T("6% fölött rázós"), cov > 6 ? 'state-bad' : 'state-good') +
      tile(T("MAP alapjáraton"), fmt(st.MAP, 0), 'kPa');
    $('l16-idlev').innerHTML = `${$('l16-idle').value} <small>1/min</small>`; $('l16-resv').innerHTML = `${$('l16-res').value} <small>°</small>`;
  }
  const loop = liveLoop('fejezet-16', step);
  INIT['fejezet-16'] = () => {
    build();
    for (const k of ['stock', 'big']) $('l16-' + k).onclick = () => { S.cam = k; press($('l16-stock'), k === 'stock'); press($('l16-big'), k === 'big'); build(); };
    $('l16-idle').oninput = e => { S.ie.p.target = +e.target.value; draw(); };
    $('l16-res').oninput = e => { S.ie.p.reserve = +e.target.value; draw(); };
    $('l16-restart').onclick = build;
  };
  DEMO_ACT['fejezet-16'] = () => { $('l16-big').onclick(); };
  DRAW['fejezet-16'] = () => { draw(); loop.start(); };
}

// =========================== BÓNUSZ: MX-5 ND, közvetlen befecskendezés
{
  const sp = SPECS.nd;
  let E = null, TBD = null;
  // a befecskendezés időpontjának hatása (fok a felső holtpont előtt) / effect of start of injection, deg BTDC
  const cool = s => 3 * clamp((s - 170) / 50, 0, 1) * clamp((390 - s) / 50, 0, 1);       // töltethűtés → kopogási határ +°
  const covAdd = s => 1.6 * Math.pow(Math.max(0, (150 - s) / 30), 1.6);                    // rossz keveredés → égésszórás
  const pm = s => 1 + 6 * Math.pow(Math.max(0, (s - 320) / 40), 2) + 4 * Math.pow(Math.max(0, (170 - s) / 45), 2); // korom
  function torque(N, s) {
    const M = 99.5, c = t => EngineModel.interp2(t, TBD.rax, TBD.max, N, M), afr = c(TBD.afr), ci = c(TBD.cin), ce = c(TBD.cex);
    const lam = afr / 14.7, egr = E.egrOf(N, M / 100, ci, ce), mbt = E.mbtOf(N, M / 100, egr, lam), kl = E.klOf(N, M / 100, egr, lam, ci) + cool(s);
    const adv = Math.min(mbt, kl - 2), r = E.evalPt(N, M, adv, afr, ci, ce);
    const cv = r.cov + covAdd(s), f = cv > 3 ? Math.max(0.4, 1 - 0.012 * Math.pow(cv - 3, 1.5)) : 1, f0 = r.cov > 3 ? Math.max(0.4, 1 - 0.012 * Math.pow(r.cov - 3, 1.5)) : 1;
    return { T: r.T * f / f0, adv, mbt, kl, cov: cv, knockLim: kl - 2 < mbt };
  }
  function draw() {
    if (!E) { E = EngineModel.makeEngine(sp); TBD = EngineModel.idealTables(E); }
    const N = +$('lB-rpm').value, s0 = +$('lB-soi').value;
    const S = []; for (let s = 40; s <= 400; s += 5) S.push(s);
    const Tq = S.map(s => torque(N, s).T), P = S.map(pm);
    const { ctx, w, h } = prep($('lB-cv'));
    const pad = { l: 44, r: 44, t: 22, b: 30 }, X = s => w - pad.r - (s - 40) / 360 * (w - pad.l - pad.r); // balra a korábbi / earlier to the left
    const tmin = Math.floor(Math.min(...Tq) / 10) * 10 - 5, tmax = Math.ceil(Math.max(...Tq) / 10) * 10 + 5;
    const Y = v => h - pad.b - (v - tmin) / (tmax - tmin) * (h - pad.t - pad.b), YP = v => h - pad.b - Math.min(v, 12) / 12 * (h - pad.t - pad.b);
    // ütemek / strokes
    const bands = [[400, 360, T("KIPUFOGÁS"), C.exh], [360, 180, T("SZÍVÁS"), C.afr], [180, 40, T("SŰRÍTÉS"), C.cam]];
    for (const [a, b, lab, col] of bands) { ctx.fillStyle = rgba(col, 0.08); ctx.fillRect(X(a), pad.t, X(b) - X(a), h - pad.t - pad.b); ctx.fillStyle = col; ctx.font = '600 11px "Barlow Condensed",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(lab, (X(a) + X(b)) / 2, pad.t + 4); }
    ctx.font = '11px "IBM Plex Mono",monospace'; ctx.fillStyle = C.muted;
    for (const v of niceTicks(tmin, tmax, 4)) { ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(pad.l, Y(v)); ctx.lineTo(w - pad.r, Y(v)); ctx.stroke(); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(v, pad.l - 6, Y(v)); }
    for (const v of [0, 4, 8, 12]) { ctx.textAlign = 'left'; ctx.fillText(v, w - pad.r + 6, YP(v)); }
    for (const s of [360, 300, 240, 180, 120, 60]) { ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(s + '°', X(s), h - pad.b + 6); }
    const ln = (arr, Yf, col) => { ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath(); arr.forEach((v, i) => i ? ctx.lineTo(X(S[i]), Yf(v)) : ctx.moveTo(X(S[i]), Yf(v))); ctx.stroke(); };
    ln(Tq, Y, C.good); ln(P, YP, C.bad);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(s0), pad.t); ctx.lineTo(X(s0), h - pad.b); ctx.stroke();
    const r = torque(N, s0), best = Math.max(...Tq);
    $('lB-tiles').innerHTML = tile(T("Nyomaték"), fmt(r.T, 0), 'Nm', T("a legjobbhoz képest {0}%", sgn((r.T / best - 1) * 100, 1)), r.T > best * 0.99 ? 'state-good' : '') +
      tile(T("Kopogási határ"), sgn(cool(s0), 1), '°', T("a töltethűtésből")) +
      tile(T("Gyújtás"), fmt(r.adv, 1), '°', r.knockLim ? T("kopogáskorlátos (MBT {0}°)", fmt(r.mbt, 0)) : T("az MBT-n")) +
      tile(T("Korom"), fmt(pm(s0), 1), '', T("égésszórás {0}%", fmt(r.cov, 1)), pm(s0) > 3 ? 'state-bad' : 'state-good');
    $('lB-soiv').innerHTML = `${s0} <small>${T("° FHP előtt")}</small>`; $('lB-rpmv').innerHTML = `${N} <small>1/min</small>`;
  }
  INIT['fejezet-B'] = () => { $('lB-soi').oninput = draw; $('lB-rpm').oninput = draw; };
  DRAW['fejezet-B'] = draw;
}
function rgba(hex, a) { const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; }

// ---- bővítmények (pl. Hangolópad Pro) / extensions such as Tuning Bench Pro
const markDone = n => { if (!P.done[n]) { P.done[n] = true; saveP(); renderNav(cur); } };
(window.ADV_EXT || []).forEach(f => f({ $, fmt, sgn, tile, press, rgba, C, tchart, prep, niceTicks, INIT, DRAW, DEMO_ACT, liveLoop, clamp, markDone }));

// ---- indítás / start
readTokens();
const retheme = () => { readTokens(); if (DRAW[cur]) DRAW[cur](); };
const mq = matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener ? mq.addEventListener('change', retheme) : mq.addListener(retheme);
let rz = 0; window.addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => DRAW[cur] && DRAW[cur]()); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => DRAW[cur] && DRAW[cur]());
route();
// ?demo: képernyőképekhez a 4. fejezetben két kört lefuttat / for screenshots: runs two laps in chapter 4
if (DEMO && cur === 'fejezet-14') { $('l14-maf').click(); $('l14-drive').click(); }
if (DEMO && cur === 'fejezet-4') { $('l4-drive').click(); $('l4-apply').click(); $('l4-drive').click(); }
})();
