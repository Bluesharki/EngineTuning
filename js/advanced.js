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
  for (const t of niceTicks(o.t0, o.t1, Math.max(3, Math.round(w / 90)))) ctx.fillText(t.toFixed(o.tdec || 0).replace('.', DEC) + ' s', X(t), h - bot + 6);
}

// ---- fejezetek, haladás / chapters, progress
const CH = [
  { n: 1, t: T("Naplózás és szélessávú lambda"), d: T("Csatornák, mintavétel, és miért mindig a múltról beszél a szonda."), add: T("napló · szondakésés"), ready: true },
  { n: 2, t: T("Zárt hurok"), d: T("Rövid és hosszú távú korrekció, és miért leng a túl erős szabályzó."), add: T("STFT · LTFT"), ready: true },
  { n: 3, t: T("Terhelésmérés háromféleképp"), d: T("Speed density, MAF és alfa-N: hol téved melyik."), add: T("MAP · MAF · alfa-N"), ready: true },
  { n: 4, t: T("VE-tábla hangolása logból"), d: T("Naplóból cellakorrekció, szűrők, iterálás."), add: T("korrekció · szűrők"), ready: true },
  { n: 5, t: T("Szívócső-töltődés és falfilm"), d: T("Gyorsító dúsítás, és miért szegényedik el gázrúgáskor."), add: T("X-tau") },
  { n: 6, t: T("Kopogásszabályozás"), d: T("Hengerenkénti visszavétel és adaptív tanulás."), add: T("kopogásszabályzó") },
  { n: 7, t: T("Nyomatékalapú ECU és e-gáz"), d: T("A pedál nyomatékot kér, az ECU dönt."), add: T("nyomatékmodell") },
  { n: 8, t: T("Alapjárat-szabályozás"), d: T("Levegő és gyújtás együtt, gyújtástartalék."), add: T("alapjárat") },
  { n: 9, t: T("Hidegindítás és bemelegedés"), d: T("Dúsítás, katalizátorfűtés."), add: T("hűtővíz") },
  { n: 10, t: T("Környezeti korrekciók"), d: T("Magasság, szívott levegő, oktántanulás."), add: T("korrekciók") },
  { n: 11, t: T("Injektorok"), d: T("Holtidő, átfolyás, rövid impulzusok."), add: T("injektor") },
  { n: 12, t: T("Szívó- és kipufogó-rezonancia"), d: T("Csőhossz és hangolt nyomatéksáv."), add: T("rezonancia") },
  { n: 13, t: 'Honda K20', d: T("Két bütyökprofil (VTEC) és szívóoldali VTC."), add: 'VTEC · VTC' },
  { n: 14, t: 'Mazda MX-5 (NB)', d: T("MAF-ról speed densityre, standalone ECU."), add: T("standalone ECU") },
  { n: 15, t: 'BMW S54', d: T("Egyedi pillangók, alfa-N, dupla VANOS."), add: T("alfa-N · VANOS") },
  { n: 16, t: 'GM LS3 V8', d: T("Tolórudas motor, bütyökcsere, két hengersor."), add: T("bütyökcsere") },
  { n: 'B', t: T("Bónusz: Mazda MX-5 ND"), d: T("Közvetlen befecskendezés."), add: T("közvetlen befecskendezés") },
  { n: 17, t: T("Hangolópad Pro"), d: T("Minden együtt, bármelyik motorral."), add: T("gyakorlótér") },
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
    { q: T("Egy gázrúgás utáni elszegényedés kb. 200 ms-ig tart. Melyik mintavétel mutatja megbízhatóan?"), o: ['5 Hz', '20 Hz', T("Mindegy")], a: 1, why: T("5 Hz-en 200 ms-onként van egy sor, könnyen átugorja. 20 Hz-en kb. négy pont esik bele.") },
  ],
  2: [
    { q: T("Az STFT +12%. Mit jelent ez?"), o: [T("Az ECU 12%-kal több benzint ad, mint amennyit a tábla mondana, mert a keverék szegény lenne"), T("A keverék 12%-kal dús"), T("A motor 12%-kal több levegőt szív")], a: 0, why: T("A pozitív korrekció benzint ad hozzá. Ott a tábla kevés levegőt becsül, vagyis a VE-érték kicsi.") },
    { q: T("Miért kezd lengeni a lambda túl nagy erősítésnél?"), o: [T("Mert a szabályzó a szonda késése alatt túlkorrigál, és mire ezt látja, már vissza kell húznia"), T("Mert az injektor nem bírja"), T("Mert az LTFT kikapcsol")], a: 0, why: T("A késés a hurokban van. Nagy erősítésnél a késés alatt felgyűlt korrekció túllő, és a hiba előjelet vált.") },
    { q: T("Teljes gázon, λ = 0,87-es célnál mi a helyzet a zárt hurokkal?"), o: [T("Nyitott: csak a tábla és az LTFT számít"), T("Zárt, és 0,87-re szabályoz"), T("Zárt, és 1,00-ra szabályoz")], a: 0, why: T("A hurok csak λ = 1 körül szabályoz. Dúsításnál nyitott, ezért kell jó tábla teljes gázon is.") },
  ],
  3: [
    { q: T("Melyik becslés siet előre gázrúgáskor, mert a szívócső feltöltését is méri?"), o: ['Speed density', 'MAF', T("Egyik sem")], a: 1, why: T("A MAF a fojtószelep előtt méri a beáramló levegőt, és ebből egy rész előbb a szívócsövet tölti fel.") },
    { q: T("2000 méteren melyik becslés téved a legtöbbet korrekció nélkül?"), o: ['Speed density', 'MAF', T("Alfa-N")], a: 2, why: T("Az alfa-N csak a szelepszöget és a fordulatot ismeri, a ritkább levegőt nem látja.") },
    { q: T("Miért használnak alfa-N-t egyedi pillangós motoroknál?"), o: [T("Mert ott a MAP alig változik a terheléssel, a szelepszög viszont jól mutatja"), T("Mert olcsóbb"), T("Mert gyorsabb a MAF-nál")], a: 0, why: T("Hengerenkénti pillangónál nincs közös szívócső-vákuum, amiből jól lehetne olvasni a terhelést.") },
  ],
  4: [
    { q: T("A mért λ = 1,05, a cél 1,00, az STFT +3%. Mennyi a korrekció?"), o: ['+2%', '+5%', '+8%'], a: 2, why: T("1,05 / 1,00 × 1,03 ≈ 1,08. A VE-tábla abban a pontban kb. 8%-kal kevés.") },
    { q: T("Miért kell kiszűrni a gázelvételes sorokat?"), o: [T("Mert lekapcsoláskor nincs égés, utána a falfilm újratöltődik, és a lambda nem a VE-ről szól"), T("Mert túl kevés a minta"), T("Mert ott nincs szonda")], a: 0, why: T("Ezekben a sorokban a keveréket a lekapcsolás és a falfilm határozza meg, nem a VE-tábla.") },
    { q: T("Javítottál a táblán. Ráeresztheted ugyanazt a naplót újra?"), o: [T("Nem: a napló a régi táblával készült, új kör kell"), T("Igen, így gyorsabb"), T("Csak ha a hiba nagy")], a: 0, why: T("A korrekció a naplózáskor érvényes táblához képest mutatja a hibát. A régi naplót az új táblára ráeresztve kétszer javítanál.") },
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
const VIEWS = ['attekintes', 'fejezet-1', 'fejezet-2', 'fejezet-3', 'fejezet-4'];
let cur = null;
const INIT = {}, DRAW = {}, LEAVE = {};
function route() {
  let v = location.hash.replace('#', ''); if (!VIEWS.includes(v)) v = 'attekintes';
  const changed = v !== cur;
  if (changed && cur && LEAVE[cur]) LEAVE[cur]();
  cur = v;
  for (const s of document.querySelectorAll('[data-view]')) s.hidden = s.dataset.view !== v;
  renderNav(v);
  const n = +v.split('-')[1]; if (n && QUIZ[n]) renderQuiz(n);
  if (changed) window.scrollTo(0, 0);
  if (INIT[v]) { INIT[v](); delete INIT[v]; }
  if (DRAW[v]) DRAW[v]();
}
window.addEventListener('hashchange', route);

// Élő szimuláció egy fejezetben / a live simulation loop bound to a view
function liveLoop(view, stepFn) {
  let raf = 0, last = 0;
  const frame = ts => {
    if (cur !== view) { raf = 0; return; }
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016; last = ts;
    stepFn(dt);
    raf = requestAnimationFrame(frame);
  };
  return { start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } } };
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
        tile('Speed density', sgn(a), '%', T("hiba"), cls(a)) + tile('MAF', sgn(b), '%', T("hiba"), cls(b)) + tile(T("Alfa-N"), sgn(c), '%', T("hiba"), cls(c));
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
  DRAW['fejezet-3'] = () => { draw(); loop.start(); };
}

// =========================== 4. FEJEZET: VE-tábla logból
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
    $('l4-tiles').innerHTML = tile(T("Kör"), S.round, '', S.applied && S.round ? T("javítás beírva, vezess újra") : S.round ? T("javaslat kész") : T("még nem vezettél")) +
      tile(T("Lefedett cellák"), res && !S.applied ? covered : '–', T("/ {0}", TB.rax.length * TB.max.length)) +
      tile(T("Keverékhiba a naplóban"), last == null ? '–' : fmt(last * 100, 1), '%', T("a szűrt sorok átlagos eltérése"), last != null && last < 0.02 ? 'state-good' : '') +
      tile(T("Felhasznált sorok"), res ? res.used : '–', res ? T("/ {0}", res.total) : '');
    $('l4-hist').textContent = S.hist.length ? T("Keverékhiba körönként: {0}", S.hist.map((x, i) => T("{0}. kör {1}%", i + 1, fmt(x * 100, 1))).join(' → ')) : T("Vezess egy kört: kb. 4 perc szimulált vezetés, egy pillanat alatt.");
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
      a.download = T("napló-{0}-kör.csv", S.round); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
  };
  DRAW['fejezet-4'] = render;
}
function rgba(hex, a) { const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; }

// ---- indítás / start
readTokens();
const retheme = () => { readTokens(); if (DRAW[cur]) DRAW[cur](); };
const mq = matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener ? mq.addEventListener('change', retheme) : mq.addListener(retheme);
let rz = 0; window.addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => DRAW[cur] && DRAW[cur]()); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => DRAW[cur] && DRAW[cur]());
route();
// ?demo: képernyőképekhez a 4. fejezetben két kört lefuttat / for screenshots: runs two laps in chapter 4
if (/[?&]demo\b/.test(location.search) && cur === 'fejezet-4') { $('l4-drive').click(); $('l4-apply').click(); $('l4-drive').click(); }
})();
