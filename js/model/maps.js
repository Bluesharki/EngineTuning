// Hangolópad Pro: motoronkénti tábla-készletek / per-engine table sets for Tuning Bench Pro.
// A kiinduló térkép szándékosan rossz: hibás VE-tábla, kopogó gyújtás alul és teljes gázon, túl szegény teljes gáz,
// alapállású vezérlés; a K20-nál korai VTEC és a kis bütyök táblájának másolata a nagy bütyökhöz.
// The starting map is deliberately bad.
(function (root) {
  'use strict';

  const req = typeof require === 'function' ? require : null;
  const EM = root.EngineModel || req('./engine.js');
  const ECU = root.EngineEcu || req('./ecu.js');
  const GEN = root.LogGen || req('../log/gen.js');
  const clone = t => t.map(r => r.slice());

  const PRO_ENGINES = ['k20', 'nb', 's54', 'ls3', 'nd'];
  const HWm = () => root.EngineHw || req('./hw.js');

  // ---- építés mód: alkatrészek / build mode: parts ----
  const PARTS = {
    cam: ['stock', 'sport', 'race'], intake: ['stock', 'short'], exhaust: ['stock', 'header'],
    cr: ['stock', 'high'], inj: ['stock', 'big'], fuel: ['95', '98', '100'],
  };
  const STOCK = { cam: 'stock', intake: 'stock', exhaust: 'stock', cr: 'stock', inj: 'stock', fuel: '95' };
  const partsKey = p => Object.keys(PARTS).map(k => (p && p[k]) || STOCK[k]).join('-');
  function applyParts(spec0, p) {
    p = Object.assign({}, STOCK, p);
    const s = JSON.parse(JSON.stringify(spec0));
    const L = s.ve.lobes[s.ve.lobes.length - 1];
    if (p.cam !== 'stock') {
      const k = p.cam === 'race' ? 2 : 1;
      s.egr.ov = (s.egr.ov || 0) + 12 * k;           // több átfedés / more overlap
      L.peak += 550 * k; L.amp *= 1 + 0.05 * k; L.base -= 0.035 * k; // a csúcs feljebb, alul gyengébb / peak moves up, weaker low down
    }
    if (p.intake !== 'stock' || p.exhaust !== 'stock') {
      const H = HWm();
      s.veMod = H.veMod({ inL: p.intake === 'short' ? 320 : 400, exL: p.exhaust === 'header' ? 620 : 750 });
    }
    if (p.cr === 'high') { s.cr += 1; s.imepK *= 1.03; s.knock.base -= 3; }
    if (p.inj === 'big') s.injReal = 1.4;
    s.parts = p;
    return s;
  }

  function build(SPECS, id, seed = 1, parts) {
    const stock = SPECS[id], spec = parts ? applyParts(stock, parts) : stock;
    const eng = EM.makeEngine(spec, { oct: +((parts && parts.fuel) || 95) });
    const ideal = EM.idealTables(eng);
    const ve0 = ECU.trueVe(eng, ideal);
    const out = { id, spec, eng, ideal: Object.assign({}, ideal, { ve: ve0 }) };
    if (spec.vtec) {
      const id1 = EM.idealTables(eng, ideal.rax, ideal.max, 1);
      out.ideal.ve1 = ECU.trueVe(eng, ideal, 1);
      out.ideal.ign1 = id1.ign;
      out.ideal.vtec = Object.assign({}, spec.vtec);
    }
    // rossz kiindulás / bad start
    // véletlen hibák + egy biztos hiba a városi tempó gyakori celláiban / random errors plus one sure error where town driving lives
    const f = GEN.veFault(ideal, GEN.randomBumps(seed * 13 + id.length, 4).concat([{ N: 2200, M: 45, sN: 700, sM: 12, a: 0.10 }]));
    const ve = ve0.map((r, mi) => r.map((v, ri) => +(v * f[mi][ri]).toFixed(3)));
    const ign = ideal.ign.map((r, mi) => r.map((v, ri) => {
      const N = ideal.rax[ri], M = ideal.max[mi];
      const knocky = M >= 70 && N <= 3500; // alul, nagy terhelésen túl előre / too advanced low down at high load
      return Math.round((v + (knocky ? 4 : -5)) * 2) / 2;
    }));
    const afr = ideal.afr.map((r, mi) => r.map(() => ideal.max[mi] >= 95 ? 13.8 : 14.7));
    const camZero = (axis, cfg) => ideal[axis].map(r => r.map(() => cfg.min));
    const start = { rax: ideal.rax, max: ideal.max, ve, ign, afr, cin: camZero('cin', spec.cam.in), cex: camZero('cex', spec.cam.ex) };
    if (spec.vtec) {
      start.ve1 = clone(ve); start.ign1 = clone(ign);
      start.vtec = { on: 4500, off: 4300, minMap: spec.vtec.minMap };
    }
    out.start = start;
    // a jó térkép tudja az injektort és a VTEC metszéspontját az aktuális építéshez / ideal map knows the injector and crossover
    if (spec.injReal) out.ideal.injEcu = spec.injReal;
    if (out.ideal.vtec) { const x = crossover(out); if (x) { out.ideal.vtec.on = Math.round(x / 100) * 100; out.ideal.vtec.off = out.ideal.vtec.on - 200; } }
    return out;
  }

  // ---- feladatok / goals ----
  const SIMm = () => root.EngineSim || req('./sim.js');
  const KNm = () => root.EngineKnock || req('./knock.js');
  const ANm = () => root.LogAnalyze || req('../log/analyze.js');
  const I2 = (t, tb, N, M) => EM.interp2(t, tb.rax, tb.max, N, M);

  // Teljes gázos pont a táblákból (VTEC-tel) / full-throttle point from the tables
  function wotPoint(B, tb, N) {
    const M = 99.5, lobe = tb.ve1 && tb.vtec && N >= tb.vtec.on ? 1 : 0;
    const adv = I2(lobe && tb.ign1 ? tb.ign1 : tb.ign, tb, N, M), afr = I2(tb.afr, tb, N, M);
    return B.eng.evalPt(N, M, adv, afr, I2(tb.cin, tb, N, M), I2(tb.cex, tb, N, M), lobe);
  }
  function wotCurve(B, tb) { return tb.rax.filter(N => N >= 1500).map(N => wotPoint(B, tb, N)); }
  const CRUISE = [[2000, 40], [2500, 50], [3000, 60], [3500, 45]];
  function cruiseBsfc(B, tb) {
    return CRUISE.map(([N, M]) => B.eng.evalPt(N, M, I2(tb.ign, tb, N, M), I2(tb.afr, tb, N, M), I2(tb.cin, tb, N, M), I2(tb.cex, tb, N, M)).bsfc || 999);
  }
  // A görbék metszéspontja a jó táblákkal (K20) / crossover of the two lobes with ideal tables
  function crossover(B) {
    if (B.cross != null || !B.ideal.ve1) return B.cross;
    const t = B.ideal, e = B.eng, ideal1 = EM.idealTables(e, t.rax, t.max, 1);
    const tq = (tb, lobe, N) => e.evalPt(N, 99.5, I2(tb.ign, tb, N, 99.5), I2(tb.afr, tb, N, 99.5), I2(tb.cin, tb, N, 99.5), I2(tb.cex, tb, N, 99.5), lobe).T;
    for (let N = 3000; N <= B.spec.revLimit; N += 50) if (tq(ideal1, 1, N) > tq(t, 0, N)) { B.cross = N; break; }
    return B.cross;
  }
  // Egy kör kopogása a jó térképpel, viszonyítási alapnak / reference knock count for one lap with ideal maps
  function lapKnock(B, tb, seed, eng) {
    eng = eng || B.eng;
    const KN = KNm(), kn = KN.makeKnock(eng, { seed: 3 });
    const ecu = KN.withKnock(ECU.sdEcu(eng, tb, { dfco: true, cl: { learn: 0 } }), kn);
    const log = GEN.generate({ eng, ecu, cycle: 'mixed', seed, onStep: st => { if (st.r) kn.update(st, 0.004, st.advBase, st.r.kl); st.knockRet = kn.meanRetard(); } });
    return { log, ...countKnock(log) };
  }
  function countKnock(log) {
    const X = log.idx; let k = 0, prev = 0, maxRet = 0;
    for (const r of log.rows) { const v = r[X.knock_ret]; if (v > prev + 0.2) k++; prev = v; maxRet = Math.max(maxRet, v); }
    return { k, maxRet };
  }
  function refKnock(B) { if (B.refK == null) B.refK = lapKnock(B, B.ideal, 40).k; return B.refK; }

  /*
   * goals(B, tb, lap) → [{ id, ok, val }]
   * lap: { rms, rms1, k, maxRet } az utolsó körből (vagy null) / from the last lap
   */
  function goals(B, tb, lap) {
    const out = [];
    // a nagyon hajlott VE-görbéjű motoroknál a tábla rácsa miatt nem érhető el 2% / grid limits on strongly curved VE
    const mixGoal = { s54: 0.025, ls3: 0.03 }[B.id] || 0.02;
    out.push({ id: 'mix', ok: !!lap && lap.rms < mixGoal && (lap.rms1 == null || lap.rms1 < 0.03), val: lap ? lap.rms : null, val1: lap ? lap.rms1 : null, goal: mixGoal });
    const ref = lap ? refKnock(B) : null;
    out.push({ id: 'knock', ok: !!lap && lap.k <= ref * 1.25 + 3 && lap.maxRet <= 3, val: lap ? lap.k : null, ref, maxRet: lap ? lap.maxRet : null });
    let afrOk = true; tb.max.forEach((M, mi) => { if (M >= 95) tb.afr[mi].forEach(v => { if (v < 12.5 || v > 13.1) afrOk = false; }); });
    out.push({ id: 'afr', ok: afrOk });
    const cur = wotCurve(B, tb), best = wotCurve(B, B.ideal);
    const knocking = cur.filter(r => r.kn > 0).length;
    const ratio = cur.reduce((a, r) => a + r.T, 0) / best.reduce((a, r) => a + r.T, 0);
    out.push({ id: 'wot', ok: ratio >= 0.97 && knocking === 0, val: ratio, knocking });
    const bc = cruiseBsfc(B, tb), bb = cruiseBsfc(B, B.ideal);
    const worst = Math.max(...bc.map((v, i) => v / bb[i]));
    out.push({ id: 'cruise', ok: worst <= 1.02, val: worst });
    if (tb.vtec && B.ideal.ve1) { const x = crossover(B); out.push({ id: 'vtec', ok: Math.abs(tb.vtec.on - x) <= 300, val: tb.vtec.on, ref: x }); }
    return out;
  }

  /*
   * Átadási vizsga / handover exam. Meleg nap (45 °C beszívott levegő) és 2 oktánnal gyengébb benzin:
   * a kopogási tartalék itt derül ki. A teljesítményt, a fogyasztást és a VTEC-et a rejtett legjobb térképhez méri.
   * Hot day and a weaker fuel batch; power, economy and VTEC are scored against the hidden best map.
   * handover(B, tb) → { items: [{ id, pts, max, val, ... }], score, hot: { iat, oct } }
   */
  const lin = (x, good, bad) => clamp01((bad - x) / (bad - good));
  const clamp01 = x => Math.min(1, Math.max(0, x));
  function hotEngine(B) {
    if (!B.hot) { const oct = +((B.spec.parts && B.spec.parts.fuel) || 95) - 2; B.hot = EM.makeEngine(B.spec, { oct, iat: 45 }); }
    return B.hot;
  }
  function handover(B, tb, seed = 77) {
    const hot = hotEngine(B), items = [];
    if (B.refHot == null) { const R = lapKnock(B, B.ideal, seed, hot); B.refHot = R.k; B.refHotRet = R.maxRet; }
    const L = lapKnock(B, tb, seed, hot), X = L.log.idx, two = !!tb.ve1;
    const AN = ANm();
    const res = AN.analyze(L.log, tb, { delay: 0.15, filter: two ? r => r[X.cam_lobe] === 0 : null });
    const res1 = two ? AN.analyze(L.log, tb, { delay: 0.15, filter: r => r[X.cam_lobe] === 1 }) : null;
    const rms = Math.max(res.rms, res1 && res1.used > 30 ? res1.rms - 0.01 : 0);
    const mg = { s54: 0.025, ls3: 0.03 }[B.id] || 0.02;
    items.push({ id: 'mix', max: 20, pts: 20 * lin(rms, mg, mg + 0.04), val: rms });
    const ref = B.refHot, refRet = B.refHotRet, kS = lin(L.k, ref * 1.25 + 3, ref * 3 + 15), rS = lin(L.maxRet, refRet + 0.5, refRet + 3.5);
    items.push({ id: 'knock', max: 25, pts: 25 * Math.min(kS, rS), val: L.k, ref, maxRet: L.maxRet, refRet });
    let afrMax = 0, afrMin = 99; tb.max.forEach((M, mi) => { if (M >= 95) tb.afr[mi].forEach(v => { afrMax = Math.max(afrMax, v); afrMin = Math.min(afrMin, v); }); });
    items.push({ id: 'afr', max: 10, pts: 10 * Math.min(lin(afrMax, 13.1, 13.6), lin(-afrMin, -12.5, -11.8)), afrMin, afrMax });
    const cur = wotCurve(B, tb), best = wotCurve(B, B.ideal);
    const ratio = cur.reduce((a, r) => a + r.T, 0) / best.reduce((a, r) => a + r.T, 0), knocking = cur.filter(r => r.kn > 0).length;
    items.push({ id: 'wot', max: 25, pts: 25 * lin(ratio, 0.98, 0.90) * (knocking ? 0.5 : 1), val: ratio, knocking });
    const bc = cruiseBsfc(B, tb), bb = cruiseBsfc(B, B.ideal), worst = Math.max(...bc.map((v, i) => v / bb[i]));
    items.push({ id: 'cruise', max: 20, pts: 20 * lin(worst, 1.02, 1.10), val: worst });
    if (tb.vtec && B.ideal.ve1) { const x = crossover(B), d = Math.abs(tb.vtec.on - x); items.push({ id: 'vtec', max: 15, pts: 15 * lin(d, 300, 1200), val: tb.vtec.on, ref: x }); }
    const max = items.reduce((a, i) => a + i.max, 0), got = items.reduce((a, i) => a + i.pts, 0);
    return { items, score: Math.round(got / max * 100), hot: { iat: hot.env.iat, oct: hot.env.oct }, lap: L };
  }

  const API = { handover, build, PRO_ENGINES, clone, PARTS, STOCK, partsKey, applyParts, goals, lapKnock, countKnock, refKnock, wotCurve, crossover };
  root.ProMaps = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : globalThis);
