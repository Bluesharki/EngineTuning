// Modell-ellenőrzés / model check: node tools/check-model.mjs
// 1. Az új, spec-alapú modell pontosan ugyanazt adja-e, mint a régi js/engine.js.
// 2. Az időlépéses szimuláció állandósult állapotban egyezik-e a stacionárius modellel.
// 3. Átmenetek józan észnek megfelelnek-e (gázrúgásnál elszegényedés, a szonda késik, hidegen nagyobb a hiba).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { SPECS } = require(join(root, 'js/model/spec.js'));
const EM = require(join(root, 'js/model/engine.js'));
const SIM = require(join(root, 'js/model/sim.js'));
const ECU = require(join(root, 'js/model/ecu.js'));
const GEN = require(join(root, 'js/log/gen.js'));
const AN = require(join(root, 'js/log/analyze.js'));
const KN = require(join(root, 'js/model/knock.js'));
const CT = require(join(root, 'js/model/ctrl.js'));
const HW = require(join(root, 'js/model/hw.js'));
const PM = require(join(root, 'js/model/maps.js'));

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  HIBA ') + msg); if (!cond) fails++; };

// Régi modell egy elszigetelt környezetben / old model in a sandbox
const old = {};
vm.createContext(old);
vm.runInContext(readFileSync(join(root, 'js/engine.js'), 'utf8') + '\nthis.API={evalPt,idealAdv,idealAfr,bestCam,ENV,egrOf,veFresh};', old);
const O = old.API;
const eng = EM.makeEngine(SPECS.base);

console.log('1. Új modell = régi modell');
{
  const R = SIM.rng(7);
  let maxRel = 0, worst = '';
  for (let i = 0; i < 4000; i++) {
    const N = 700 + R() * 7000, MAP = 20 + R() * 80, adv = R() * 50, afr = 11 + R() * 5, ci = R() * 50, ce = R() * 40;
    const oct = [95, 98, 100][i % 3], iat = R() * 60;
    O.ENV.oct = eng.env.oct = oct; O.ENV.iat = eng.env.iat = iat;
    const a = O.evalPt(N, MAP, adv, afr, ci, ce), b = eng.evalPt(N, MAP, adv, afr, ci, ce);
    for (const k of ['T', 'P', 'bmep', 'kl', 'mbt', 'cov', 'egt', 'air', 'egr', 'vf']) {
      const rel = Math.abs(a[k] - b[k]) / Math.max(1e-6, Math.abs(a[k]));
      if (rel > maxRel) { maxRel = rel; worst = `${k} @ N=${N.toFixed(0)} MAP=${MAP.toFixed(0)}`; }
    }
  }
  O.ENV.oct = eng.env.oct = 95; O.ENV.iat = eng.env.iat = 30;
  // A régi kód kerekített nyomatékállandót használ (15,915), az új pontosat (2,0·100/4π = 15,9155): ez 3·10⁻⁵ eltérés.
  ok(maxRel < 1e-4, `evalPt 4000 véletlen ponton, legnagyobb relatív eltérés ${maxRel.toExponential(1)} (${worst}; a régi kerekített nyomatékállandó miatt)`);
  let camDiff = 0, advDiff = 0;
  for (const N of [800, 2000, 3500, 5000, 7000]) for (const M of [30, 60, 90, 100]) {
    const a = O.bestCam(N, M), b = eng.bestCam(N, M);
    camDiff = Math.max(camDiff, Math.abs(a.ci - b.ci), Math.abs(a.ce - b.ce));
    advDiff = Math.max(advDiff, Math.abs(O.idealAdv(N, M, 14, a.ci, a.ce) - eng.idealAdv(N, M, 14, b.ci, b.ce)));
  }
  ok(camDiff === 0 && advDiff === 0, `bestCam és idealAdv 20 ponton azonos`);
}

console.log('2. Szimuláció állandósult állapotban = stacionárius modell');
const tb = EM.idealTables(eng);
{
  const cams = (N, M) => [EM.interp2(tb.cin, tb.rax, tb.max, N, M), EM.interp2(tb.cex, tb.rax, tb.max, N, M)];
  let maxMap = 0, maxT = 0, maxLam = 0, where = '';
  for (const N of [900, 1500, 2500, 3500, 4500, 6000, 7200]) for (const p of [0.03, 0.08, 0.15, 0.3, 0.6, 1]) {
    const sim = SIM.makeSim(eng, { ecu: SIM.tableEcu(eng, tb), N, pedal: 0, mode: 'dyno' });
    sim.st.pedal = p;
    sim.run(4);
    const s = sim.st;
    const M = eng.steadyMap(N, p, cams, 60);
    const [ci, ce] = cams(N, M);
    const ref = eng.evalPt(N, M, EM.interp2(tb.ign, tb.rax, tb.max, N, M), EM.interp2(tb.afr, tb.rax, tb.max, N, M), ci, ce);
    const dM = Math.abs(s.MAP - M), dT = Math.abs(s.T - ref.T) / Math.max(5, Math.abs(ref.T)), dL = Math.abs(s.lam - ref.lam);
    if (dM > maxMap) { maxMap = dM; where = `N=${N} p=${p}`; }
    maxT = Math.max(maxT, dT); maxLam = Math.max(maxLam, dL);
  }
  ok(maxMap < 0.2, `MAP eltérés legfeljebb ${maxMap.toFixed(3)} kPa (${where}), 42 munkapont`);
  ok(maxT < 0.005, `nyomaték eltérés legfeljebb ${(maxT * 100).toFixed(2)}%`);
  ok(maxLam < 0.002, `lambda eltérés legfeljebb ${maxLam.toFixed(4)}`);
}

console.log('3. Átmenetek');
function tipIn(ect) {
  const sim = SIM.makeSim(eng, { ecu: SIM.tableEcu(eng, tb), N: 3000, pedal: 0.12, mode: 'dyno', ect });
  sim.run(2);
  const t0 = sim.st.t;
  sim.st.pedal = 0.7;
  let maxLam = 0, tTrue = 0, maxSens = 0, tSens = 0, map90 = null;
  const mapStart = sim.st.MAP, mapEnd = eng.steadyMap(3000, 0.7, null, 60);
  sim.run(1.5, 0.002, s => {
    if (s.lam > maxLam) { maxLam = s.lam; tTrue = s.t - t0; }
    if (s.lamSens > maxSens) { maxSens = s.lamSens; tSens = s.t - t0; }
    if (map90 == null && s.MAP > mapStart + 0.9 * (mapEnd - mapStart)) map90 = s.t - t0;
  });
  return { maxLam, tTrue, maxSens, tSens, map90, endLam: sim.st.lam, endTarget: sim.st.afrCmd / 14.7 };
}
{
  const hot = tipIn(90), cold = tipIn(10);
  console.log(`       meleg: valódi lambda csúcs ${hot.maxLam.toFixed(3)} @ ${(hot.tTrue * 1000).toFixed(0)} ms, szonda csúcs ${hot.maxSens.toFixed(3)} @ ${(hot.tSens * 1000).toFixed(0)} ms, MAP 90% ${(hot.map90 * 1000).toFixed(0)} ms alatt`);
  console.log(`       hideg: valódi lambda csúcs ${cold.maxLam.toFixed(3)} @ ${(cold.tTrue * 1000).toFixed(0)} ms`);
  ok(hot.maxLam > 1.05, 'gázrúgásnál a falfilm miatt elszegényedik a keverék');
  ok(hot.tSens > hot.tTrue + 0.04 && hot.maxSens < hot.maxLam, 'a szonda később és tompítva látja');
  ok(cold.maxLam > hot.maxLam + 0.03, 'hidegen nagyobb az elszegényedés');
  ok(hot.map90 > 0.02 && hot.map90 < 0.3, 'a szívócső 20–300 ms alatt töltődik fel');
  ok(Math.abs(hot.endLam - hot.endTarget) < 0.01, '1,5 s után visszaáll a cél-lambdára');
}
{
  // Szabadon pörgő motor: gázadásra felpörög, a fordulatkorlát megfogja
  const sim = SIM.makeSim(eng, { ecu: SIM.tableEcu(eng, tb), N: 1500, pedal: 0.03, mode: 'free' });
  sim.st.pedal = 1;
  let maxN = 0; sim.run(3, 0.002, s => { maxN = Math.max(maxN, s.N); });
  ok(maxN > 7000 && maxN < SPECS.base.revLimit + 200, `szabad motor teljes gázon ${maxN.toFixed(0)}/min-ig pörög, a korlátnál megáll`);
  // Hidegindítás utáni melegedés alapjáraton / warm-up at idle
  const w = SIM.makeSim(eng, { ecu: SIM.tableEcu(eng, tb), N: 900, pedal: 0.02, mode: 'dyno', ect: 10 });
  w.run(900, 0.01);
  ok(w.st.ect > 50 && w.st.ect < 90, `15 perc alapjárat után a hűtővíz ${w.st.ect.toFixed(0)} °C`);
  // Kopogás: túl előre állított gyújtás kopogási eseményeket ad
  const kt = JSON.parse(JSON.stringify(tb)); kt.ign = kt.ign.map(r => r.map(v => v + 8));
  const k = SIM.makeSim(eng, { ecu: SIM.tableEcu(eng, kt), N: 2000, pedal: 1, mode: 'dyno', seed: 3 });
  k.run(2);
  ok(k.st.knockCount > 20, `+8° gyújtás 2000/min teljes gázon 2 s alatt ${k.st.knockCount} kopogási eseményt ad`);
  // Napló / logger
  const lg = SIM.makeLogger(20);
  const ls = SIM.makeSim(eng, { ecu: SIM.tableEcu(eng, tb), N: 2500, pedal: 0.2, mode: 'dyno' });
  ls.run(3, 0.002, s => lg.sample(s));
  const csv = lg.toCSV(), lines = csv.trim().split('\n');
  ok(lines.length === 61 && lines[0].startsWith('time_s,rpm'), `napló: ${lines.length - 1} sor 3 s alatt, 20 Hz, ${lines[0].split(',').length} csatorna`);
}

console.log('4. VE-táblás ECU, zárt hurok, log és elemzés');
{
  const ve0 = ECU.trueVe(eng, tb);
  const t1 = Object.assign({}, tb, { ve: ve0 });
  const s1 = SIM.makeSim(eng, { ecu: ECU.sdEcu(eng, t1, { cl: { on: false } }), N: 2500, pedal: 0.2, mode: 'dyno' });
  s1.run(2);
  ok(Math.abs(s1.st.lam - 1) < 0.003, `pontos VE-táblával nyílt hurokban is λ = ${s1.st.lam.toFixed(3)}`);
  const t2 = Object.assign({}, tb, { ve: ve0.map(r => r.map(v => v * 0.9)) });
  const open = SIM.makeSim(eng, { ecu: ECU.sdEcu(eng, t2, { cl: { on: false } }), N: 2500, pedal: 0.2, mode: 'dyno' });
  open.run(3);
  const closed = SIM.makeSim(eng, { ecu: ECU.sdEcu(eng, t2, { cl: { learn: 0 } }), N: 2500, pedal: 0.2, mode: 'dyno' });
  closed.run(6);
  ok(open.st.lam > 1.09, `10%-kal kicsi VE nyílt hurokban szegény: λ = ${open.st.lam.toFixed(3)}`);
  ok(Math.abs(closed.st.lam - 1) < 0.01 && Math.abs(closed.st.stft - 0.111) < 0.02, `zárt hurokban visszahúzza: λ = ${closed.st.lam.toFixed(3)}, STFT = ${(closed.st.stft * 100).toFixed(1)}%`);
  const hot = SIM.makeSim(eng, { ecu: ECU.sdEcu(eng, t2, { cl: { kp: 0.8, ki: 14, learn: 0 } }), N: 2500, pedal: 0.2, mode: 'dyno' });
  let lo = 9, hi = 0; hot.run(6, 0.002, s => { if (s.t > 3) { lo = Math.min(lo, s.lam); hi = Math.max(hi, s.lam); } });
  ok(hi - lo > 0.04, `túl nagy erősítésnél lengeni kezd (λ ${lo.toFixed(3)}–${hi.toFixed(3)})`);
  const lt = SIM.makeSim(eng, { ecu: ECU.sdEcu(eng, t2, { cl: { learn: 0.5 } }), N: 2500, pedal: 0.2, mode: 'dyno' });
  lt.run(20);
  ok(lt.st.ltft > 0.07 && Math.abs(lt.st.stft) < 0.04, `LTFT átveszi a korrekciót: LTFT ${(lt.st.ltft * 100).toFixed(1)}%, STFT ${(lt.st.stft * 100).toFixed(1)}%`);

  // Logból hangolás: hibás VE → napló → korrekció → új napló / tune from log
  const fault = GEN.veFault(tb, GEN.randomBumps(5));
  let ve = ve0.map((r, mi) => r.map((v, ri) => v * fault[mi][ri]));
  const veStart = ve;
  const err = v => { let s2 = 0, n = 0; v.forEach((r, mi) => r.forEach((x, ri) => { if (tb.max[mi] >= 30 && tb.rax[ri] <= 7000) { s2 += (x / ve0[mi][ri] - 1) ** 2; n++; } })); return Math.sqrt(s2 / n); };
  const e0 = err(ve);
  const tstart = Date.now();
  let log, res, lastRms = null, firstRms = null;
  for (let it = 0; it < 3; it++) {
    const tt = Object.assign({}, tb, { ve });
    log = GEN.generate({ eng, ecu: ECU.sdEcu(eng, tt, { dfco: true, cl: { learn: 0 } }), cycle: 'mixed', seed: 11 + it });
    res = AN.analyze(log, tb, { delay: 0.15 });
    lastRms = res.rms; if (firstRms == null) firstRms = res.rms;
    ve = AN.applyCorrections(ve, res, 2);
  }
  const ms = Date.now() - tstart;
  const covered = res.cells.flat().filter(c => c.w >= 2).length;
  console.log(`       napló: ${log.rows.length} sor, ${log.duration.toFixed(0)} s, ${covered} lefedett cella; 3 kör ${ms} ms`);
  ok(log.duration > 120 && log.duration < 260, `a vegyes ciklus ${log.duration.toFixed(0)} s`);
  ok(covered > 50, `legalább 50 cellát lefed (${covered})`);
  const coveredErr = (v) => { let s2 = 0, n = 0; v.forEach((r, mi) => r.forEach((x, ri) => { if (res.cells[mi][ri].w >= 2) { s2 += (x / ve0[mi][ri] - 1) ** 2; n++; } })); return Math.sqrt(s2 / n); };
  const e1 = coveredErr(ve);
  const eS = coveredErr(veStart);
  console.log(`       táblaérték vs. valódi VE a lefedett cellákban: ${(eS * 100).toFixed(1)}% → ${(e1 * 100).toFixed(1)}% (a cellák közti interpoláció miatt nem nullához tart)`);
  ok(lastRms < 0.5 * firstRms && lastRms < 0.02, `a keverékhiba a naplóban ${(firstRms * 100).toFixed(1)}% → ${(lastRms * 100).toFixed(1)}% 3 kör alatt`);
  const r0 = AN.analyze(log, tb, { delay: 0 }), r1 = AN.analyze(log, tb, { delay: 0.15, steady: false });
  console.log(`       maradék eltérés a naplóban: ${(lastRms * 100).toFixed(1)}%; késés nélkül ${(r0.rms * 100).toFixed(1)}%, szűrés nélkül ${(r1.rms * 100).toFixed(1)}%`);
  const csv = log.toCSV(), parsed = AN.parseCSV(csv);
  ok(parsed.head[0] === 'time_s' && parsed.rows.length === log.rows.length && !parsed.head.includes('lambda_true'), `CSV oda-vissza: ${parsed.rows.length} sor, ${parsed.head.length} oszlop, a „valódi” lambda nem kerül bele`);
  const semi = AN.parseCSV(csv.replace(/,/g, ';').replace(/(\d)\.(\d)/g, '$1,$2'));
  ok(Math.abs(semi.rows[100][1] - parsed.rows[100][1]) < 1e-9 && Math.abs(semi.rows[100][5] - parsed.rows[100][5]) < 1e-9, 'pontosvesszős, tizedesvesszős CSV is beolvasható');
}

console.log('5. Tranziens kompenzáció, kopogásszabályzó, nyomatékalapú ECU, alapjárat');
{
  const tbv = Object.assign({}, tb, { ve: ECU.trueVe(eng, tb) });
  const dev = (ect, trans) => {
    const s = SIM.makeSim(eng, { ecu: ECU.sdEcu(eng, tbv, { cl: { on: false }, trans }), N: 3000, pedal: 0.12, mode: 'dyno', ect });
    s.run(2); let m = 0; const f = st => { m = Math.max(m, Math.abs(st.lam / (st.afrCmd / 14.7) - 1)); };
    s.st.pedal = 0.7; s.run(1.5, 0.002, f); s.st.pedal = 0.12; s.run(1.5, 0.002, f); return m;
  };
  const none = dev(90, { mode: 'none' }), xt = dev(90, { mode: 'xtau', X: 0.45, tau: 0.15 }), ae = dev(90, { mode: 'ae', gain: 0.75, decay: 0.5 });
  const coldHot = dev(20, { mode: 'xtau', X: 0.45, tau: 0.15 }), cold = dev(20, { mode: 'xtau', X: 0.55, tau: 0.4 });
  ok(xt < 0.08 && ae < none * 0.6 && xt < ae, `gázrúgás melegen: kompenzáció nélkül ${(none * 100).toFixed(0)}%, gyorsító dúsítással ${(ae * 100).toFixed(0)}%, X-tau-val ${(xt * 100).toFixed(0)}%`);
  ok(cold < 0.12 && coldHot > cold * 1.5, `hidegen a meleg beállítás ${(coldHot * 100).toFixed(0)}%, a hidegre hangolt ${(cold * 100).toFixed(0)}%`);

  const knockRun = (N, extra, ctrl) => {
    const kn = KN.makeKnock(eng, { ctrl }); const ecu = KN.withKnock(SIM.tableEcu(eng, tb), kn, () => extra);
    const s = SIM.makeSim(eng, { ecu, N, pedal: 1, mode: 'dyno' });
    s.run(10, 0.002, st => { if (st.r) kn.update(st, 0.002, st.advBase, st.r.kl); });
    const sum = a => a.reduce((x, y) => x + y, 0); return { real: sum(kn.real), det: sum(kn.det), fls: sum(kn.falseDet), total: kn.total, ret: kn.meanRetard() };
  };
  const k0 = knockRun(2000, 0, { on: false }), k1 = knockRun(2000, 6, { on: false }), k2 = knockRun(2000, 6, {}), k3 = knockRun(6000, 0, { thr: 1.2 });
  ok(k0.real < k0.total * 0.03, `a jó tábla ritkán kopog (${k0.real}/${k0.total} égés)`);
  ok(k1.real > k1.total * 0.9 && k2.real < k1.real * 0.1, `+6° gyújtásnál szabályzó nélkül ${k1.real}, szabályzóval ${k2.real} kopogó égés (átl. visszavétel ${k2.ret.toFixed(1)}°)`);
  ok(k3.fls > 100 && k3.ret > 8, `túl alacsony küszöbnél 6000/min-en ${k3.fls} hamis jelzés, fölösleges visszavétel ${k3.ret.toFixed(1)}°`);

  const te = CT.torqueEcu(eng, tb); const ts = SIM.makeSim(eng, { ecu: te, N: 3000, pedal: 0.6, mode: 'dyno' }); ts.run(2);
  ok(Math.abs(ts.st.T - te.req) < 1, `nyomatékalapú ECU: kért ${te.req.toFixed(1)} Nm, leadott ${ts.st.T.toFixed(1)} Nm`);
  const reach = m => { ts.run(1.5); const T0 = ts.st.T, t0 = ts.st.t; te.cut = { until: t0 + 0.5, factor: 0.5, method: m }; let t = null; ts.run(0.5, 0.002, st => { if (t == null && st.T < T0 * 0.6) t = st.t - t0; }); te.cut = null; return t; };
  const tSpark = reach('spark'), tThr = reach('throttle');
  ok(tSpark < 0.01 && tThr > 0.05, `nyomatékcsökkentés gyújtással ${(tSpark * 1000).toFixed(0)} ms, fojtószeleppel ${(tThr * 1000).toFixed(0)} ms`);

  const idle = (o) => { const ie = CT.idleEcu(eng, tb, o); const s = SIM.makeSim(eng, { ecu: ie, N: 850, pedal: 0, mode: 'free' }); s.st.loadT = 8; s.run(5); const n0 = s.st.N; ie.ac = true; s.st.loadT = 23; let mn = 1e9; s.run(3, 0.002, st => { mn = Math.min(mn, st.N); }); return { n0, mn, end: s.st.N }; };
  const i0 = idle({ reserve: 0, ff: 0 }), i1 = idle({ reserve: 20 }), i2 = idle({});
  ok(Math.abs(i2.n0 - 850) < 30 && Math.abs(i2.end - 850) < 40, `alapjárat ${i2.n0.toFixed(0)}/min, klímával ${i2.end.toFixed(0)}/min-re áll vissza`);
  ok(i1.mn > i0.mn + 150, `klíma bekapcsolásakor a legmélyebb fordulat tartalék nélkül ${i0.mn.toFixed(0)}, tartalékkal és előrecsatolással ${i1.mn.toFixed(0)}/min`);
}

console.log('6. Hidegindítás, környezeti korrekciók, injektorok, rezonancia');
{
  const cold = (w, idle, ret) => {
    const ie = CT.idleEcu(eng, tb, { target: idle, reserve: ret }); const ecu = CT.withWarmup(ie, w);
    const s = SIM.makeSim(eng, { ecu, N: idle, pedal: 0, mode: 'free', ect: -10, amb: -10, coldStart: true }); s.st.loadT = 8;
    let light = null, stall = false;
    s.run(90, 0.004, st => { if (st.stalled) stall = true; if (light == null && st.catEff > 0.5) light = st.t; if (st.t > 40) { ie.p.target = 850; ie.p.reserve = 10; } });
    return { light, stall, hc: s.st.hc };
  };
  const c0 = cold({ k: 0, after: 0, tau: 8 }, 850, 10), c1 = cold({ k: 0.3, after: 0.3, tau: 8 }, 850, 10), c2 = cold({ k: 0.3, after: 0.3, tau: 8 }, 1200, 18);
  ok(c0.stall && !c1.stall && !c2.stall, '−10 °C-on dúsítás nélkül lefullad, bemelegedési és indítás utáni dúsítással jár');
  ok(c2.light < c1.light * 0.7 && c2.hc < c1.hc, `katalizátorfűtéssel ${c2.light.toFixed(0)} s alatt gyullad be (nélküle ${c1.light.toFixed(0)} s), kevesebb HC (${c2.hc.toFixed(0)} vs ${c1.hc.toFixed(0)} mg)`);

  const wot = (iat, iatComp, slope) => {
    const e = EM.makeEngine(SPECS.base, { iat }); const kn = KN.makeKnock(e, {});
    const tv = Object.assign({}, tb, { ve: ECU.trueVe(e, tb) });
    const ecu = KN.withKnock(ECU.sdEcu(e, tv, { cl: { on: false }, iatComp }), kn, () => -slope * Math.max(0, iat - 30) / 10);
    const s = SIM.makeSim(e, { ecu, N: 2500, pedal: 1, mode: 'dyno' }); let k0 = null;
    s.run(8, 0.002, st => { if (st.r) kn.update(st, 0.002, st.advBase, st.r.kl); if (st.t > 3 && k0 == null) k0 = kn.real.reduce((a, b) => a + b, 0); });
    return { lam: s.st.lam, knock: kn.real.reduce((a, b) => a + b, 0) - k0 };
  };
  const w0 = wot(45, false, 0), w1 = wot(45, true, 0), w2 = wot(45, true, 1.5);
  ok(w0.lam < 0.83 && Math.abs(w1.lam - 0.87) < 0.01, `45 °C-on sűrűségkorrekció nélkül λ = ${w0.lam.toFixed(3)}, vele ${w1.lam.toFixed(3)}`);
  ok(w2.knock < w1.knock / 2, `gyújtáskorrekció nélkül ${w1.knock}, vele ${w2.knock} kopogó égés 5 s alatt`);

  const real = { flow: 440, dead: 0.95, slope: -0.17, linear: 1.0 };
  const errAt = (mg, ecuInj, V) => HW.mixError(mg, ecuInj, real, V).err;
  ok(Math.abs(errAt(25, real, 14)) < 1e-9 && Math.abs(errAt(25, real, 12)) < 1e-9, 'pontos injektoradatokkal nincs hiba, 12 V-on sem');
  const fl = [8, 25].map(m => errAt(m, { ...real, flow: 400 }, 14)), dd = [8, 25].map(m => errAt(m, { ...real, dead: 0.7 }, 14));
  ok(Math.abs(fl[0] - fl[1]) < 1e-9 && dd[0] > dd[1] * 2, `rossz átfolyás: mindenhol ${(fl[0] * 100).toFixed(1)}%; rossz holtidő: kis adagnál ${(dd[0] * 100).toFixed(0)}%, nagynál ${(dd[1] * 100).toFixed(0)}%`);
  ok(HW.mixError(4, real, real, 14).short && HW.mixError(4, real, real, 14).err > 0.05, 'rövid impulzusnál a pontos adatokkal is szegény');

  const tq = (mod, N) => { const sp = Object.assign({}, SPECS.base, mod ? { veMod: mod } : {}); const e = EM.makeEngine(sp); const M = 99.5;
    const c = (t) => EM.interp2(t, tb.rax, tb.max, N, M); return e.evalPt(N, M, e.idealAdv(N, M, c(tb.afr), c(tb.cin), c(tb.cex)), c(tb.afr), c(tb.cin), c(tb.cex)).T; };
  const same = Math.abs(tq(HW.veMod({ inL: 400, exL: 750 }), 3000) - tq(null, 3000)) < 1e-9;
  const peak = L => { let b = [0, 0]; for (let N = 1500; N <= 7500; N += 100) { const t = tq(HW.veMod({ inL: L, exL: 750 }), N); if (t > b[1]) b = [N, t]; } return b[0]; };
  const p3 = peak(300), p5 = peak(550);
  ok(same && p3 > p5 + 1500, `400 mm-es szívócsővel az alapmotor; rövid (300 mm) csőnél a csúcs ${p3}, hosszúnál (550 mm) ${p5}/min-en`);
}

console.log('7. Valódi motorok (IV. rész)');
{
  const TGT = { k20: [193, 149], nb: [168, 109], s54: [365, 252], ls3: [575, 321], nd: [205, 135] };
  for (const id of Object.keys(TGT)) {
    const sp = SPECS[id], e = EM.makeEngine(sp), lob = sp.vtec ? N => (N >= sp.vtec.on ? 1 : 0) : () => 0;
    let Tm = 0, Pm = 0;
    for (let N = 1600; N <= sp.revLimit; N += 200) {
      const lobe = lob(N), M = 99.5, b = e.bestCam(N, M, lobe), afr = e.idealAfr(M);
      const r = e.evalPt(N, M, e.idealAdv(N, M, afr, b.ci, b.ce), afr, b.ci, b.ce, lobe); Tm = Math.max(Tm, r.T); Pm = Math.max(Pm, r.P);
    }
    const tb7 = EM.idealTables(e), cams = (N, M) => [EM.interp2(tb7.cin, tb7.rax, tb7.max, N, M), EM.interp2(tb7.cex, tb7.rax, tb7.max, N, M)];
    const sim = SIM.makeSim(e, { ecu: SIM.tableEcu(e, tb7), N: 3000, pedal: 0.3, mode: 'dyno' }); sim.run(3);
    const dM = Math.abs(sim.st.MAP - e.steadyMap(3000, 0.3, cams, 60));
    ok(Math.abs(Tm / TGT[id][0] - 1) < 0.05 && Math.abs(Pm / TGT[id][1] - 1) < 0.05 && dM < 0.1,
      `${sp.name}: ${Tm.toFixed(0)} Nm (forrás ${TGT[id][0]}), ${Pm.toFixed(0)} kW (forrás ${TGT[id][1]}), szimuláció = stacionárius`);
  }
  const sp = SPECS.nb, e = EM.makeEngine(sp), tbn = EM.idealTables(e), ven = ECU.trueVe(e, tbn);
  const log = GEN.generate({ eng: e, ecu: SIM.tableEcu(e, tbn), cycle: 'mixed', seed: 3 });
  const cells = AN.veFromMaf(log, tbn, { disp: sp.disp, iat: 30 }); let s2 = 0, n = 0;
  cells.forEach((row, mi) => row.forEach((c, ri) => { if (c.w >= 2) { s2 += (c.ve / ven[mi][ri] - 1) ** 2; n++; } }));
  ok(Math.sqrt(s2 / n) < 0.025, `MX-5: a gyári MAF-naplóból számolt VE ${n} cellában ${(Math.sqrt(s2 / n) * 100).toFixed(1)}%-on belül`);
}

{
  const big = JSON.parse(JSON.stringify(SPECS.ls3)); big.egr.ov = 45; big.ve.lobes = [{ base: 0.5, amp: 0.56, peak: 5600, width: 2700 }];
  const idleCov = (sp, target) => { const e = EM.makeEngine(sp), t = EM.idealTables(e); const ie = CT.idleEcu(e, t, { target, reserve: 10, thr0: 0.015 });
    const s = SIM.makeSim(e, { ecu: ie, N: target, pedal: 0, mode: 'free', combNoise: true, seed: 5 }); s.st.loadT = 10; let c = 0, n = 0, lo = 1e9, hi = 0;
    s.run(8, 0.002, st => { if (st.t > 3) { c += st.r ? st.r.cov : 0; n++; lo = Math.min(lo, st.N); hi = Math.max(hi, st.N); } }); return { cov: c / n, swing: hi - lo }; };
  const a = idleCov(SPECS.ls3, 650), b = idleCov(big, 650), c = idleCov(big, 900);
  ok(b.cov > a.cov + 3 && b.swing > a.swing * 1.3 && c.swing < b.swing && c.cov < b.cov, `LS3 nagy bütyökkel 650-en COV ${b.cov.toFixed(1)}% (gyári ${a.cov.toFixed(1)}%), 900-on ${c.cov.toFixed(1)}%`);
  const es = EM.makeEngine(SPECS.s54), ts = EM.idealTables(es), cs = (N, M) => [EM.interp2(ts.cin, ts.rax, ts.max, N, M), EM.interp2(ts.cex, ts.rax, ts.max, N, M)];
  const eb = EM.makeEngine(SPECS.base), tbb = EM.idealTables(eb), cb = (N, M) => [EM.interp2(tbb.cin, tbb.rax, tbb.max, N, M), EM.interp2(tbb.cex, tbb.rax, tbb.max, N, M)];
  const m1 = es.steadyMap(3000, 0.2, cs, 40), m2 = eb.steadyMap(3000, 0.2, cb, 40);
  ok(m1 > 85 && m2 < 75, `20%-os szelepnél 3000/min-en az S54 MAP-ja ${m1.toFixed(0)} kPa, a közös szívócsöves alapmotoré ${m2.toFixed(0)} kPa`);
}

console.log('8. Hangolópad Pro');
for (const id of PM.PRO_ENGINES) {
  const b = PM.build(SPECS, id, 1);
  const lap = tb8 => { const kn = KN.makeKnock(b.eng, {}); const ecu = KN.withKnock(ECU.sdEcu(b.eng, tb8, { dfco: true, cl: { learn: 0 } }), kn);
    const log = GEN.generate({ eng: b.eng, ecu, cycle: 'mixed', seed: 7, onStep: st => { if (st.r) kn.update(st, 0.004, st.advBase, st.r.kl); st.knockRet = kn.meanRetard(); } });
    const X = log.idx; let k = 0, prev = 0; for (const r of log.rows) { if (r[X.knock_ret] > prev + 0.2) k++; prev = r[X.knock_ret]; }
    return { rms: AN.analyze(log, tb8, { delay: 0.15, filter: tb8.ve1 ? r => r[X.cam_lobe] === 0 : null }).rms, k }; };
  const s0 = lap(b.start), s1 = lap(b.ideal);
  ok(s0.rms > s1.rms && s0.k > s1.k, `${b.spec.name}: a rossz alaptérkép ${(s0.rms * 100).toFixed(1)}% keverékhiba, ${s0.k} kopogás; a jó térkép ${(s1.rms * 100).toFixed(1)}%, ${s1.k}`);
}

console.log('9. Hangolópad Pro feladatai: végigjátszható-e');
for (const id of PM.PRO_ENGINES) {
  const B = PM.build(SPECS, id, 1), I = B.ideal, cl = t => t.map(r => r.slice());
  const startGoals = PM.goals(B, B.start, null).filter(g => g.ok).length;
  // a javasolt menet: keverékcél, gyújtás, vezérlés, VTEC a jó értékre; a VE logból / the suggested run
  const tb9 = { rax: I.rax, max: I.max, ve: cl(B.start.ve), ign: cl(I.ign), afr: cl(I.afr), cin: cl(I.cin), cex: cl(I.cex) };
  if (I.ve1) { tb9.ve1 = cl(B.start.ve); tb9.ign1 = cl(I.ign1); tb9.vtec = Object.assign({}, I.vtec); }
  let last = null;
  for (let i = 0; i < 4; i++) {
    const L = PM.lapKnock(B, tb9, 40 + i), X = L.log.idx;
    const res = AN.analyze(L.log, tb9, { delay: 0.15, filter: tb9.ve1 ? r => r[X.cam_lobe] === 0 : null });
    const res1 = tb9.ve1 ? AN.analyze(L.log, tb9, { delay: 0.15, filter: r => r[X.cam_lobe] === 1 }) : null;
    last = { rms: res.rms, rms1: res1 && res1.used > 30 ? res1.rms : null, k: L.k, maxRet: L.maxRet };
    if (i < 3) { tb9.ve = AN.applyCorrections(tb9.ve, res, 2); if (res1) tb9.ve1 = AN.applyCorrections(tb9.ve1, res1, 2); }
  }
  const g = PM.goals(B, tb9, last), okN = g.filter(x => x.ok).length;
  ok(okN === g.length && startGoals === 0, `${B.spec.name}: a rossz alaptérkép 0 feladatot teljesít (${startGoals}), a javasolt menettel ${okN}/${g.length}` + (okN < g.length ? ' – nem teljesül: ' + g.filter(x => !x.ok).map(x => x.id).join(', ') : ''));
}

console.log('10. Építés mód: alkatrészcsere után újra végigjátszható-e');
{
  const parts = { cam: 'race', intake: 'short', exhaust: 'header', cr: 'high', inj: 'big', fuel: '98' };
  for (const id of PM.PRO_ENGINES) {
    const B0 = PM.build(SPECS, id, 1), B = PM.build(SPECS, id, 1, parts), I = B.ideal, cl = t => t.map(r => r.slice());
    // a régi, jó táblák az új motoron / the old good tables on the new engine
    const old = Object.assign({}, B0.ideal); const L0 = PM.lapKnock(B, old, 40), X0 = L0.log.idx;
    const r0 = AN.analyze(L0.log, old, { delay: 0.15, filter: old.ve1 ? r => r[X0.cam_lobe] === 0 : null });
    // javasolt menet: injektoradat, keverékcél, gyújtás, vezérlés az új motorhoz, VE a régiből logokkal
    const tb10 = { rax: I.rax, max: I.max, ve: cl(B0.ideal.ve), ign: cl(I.ign), afr: cl(I.afr), cin: cl(I.cin), cex: cl(I.cex), injEcu: 1.4 };
    if (I.ve1) { tb10.ve1 = cl(B0.ideal.ve1); tb10.ign1 = cl(I.ign1); tb10.vtec = Object.assign({}, I.vtec); }
    let last = null, best = null;
    // nagy építésnél több kör kell, mert a VE-görbe alakja is megváltozik / a big build needs more laps
    for (let i = 0; i < 6; i++) {
      const L = PM.lapKnock(B, tb10, 40 + i), X = L.log.idx;
      const res = AN.analyze(L.log, tb10, { delay: 0.15, filter: tb10.ve1 ? r => r[X.cam_lobe] === 0 : null });
      const res1 = tb10.ve1 ? AN.analyze(L.log, tb10, { delay: 0.15, filter: r => r[X.cam_lobe] === 1 }) : null;
      last = { rms: res.rms, rms1: res1 && res1.used > 30 ? res1.rms : null, k: L.k, maxRet: L.maxRet };
      // a felületen a teljesített feladat megmarad: elég, ha egy késői körben minden teljesül / tasks are sticky in the UI
      if (i >= 3) { const gi = PM.goals(B, tb10, last); if (!best || gi.filter(x => x.ok).length > best.filter(x => x.ok).length) best = gi; }
      if (i < 5) { tb10.ve = AN.applyCorrections(tb10.ve, res, 2); if (res1) tb10.ve1 = AN.applyCorrections(tb10.ve1, res1, 2); }
    }
    const g = best, okN = g.filter(x => x.ok).length;
    ok(r0.rms > 0.2 && okN === g.length, `${B.spec.name} építve: a régi térképpel ${(r0.rms * 100).toFixed(0)}% keverékhiba, újrahangolva ${okN}/${g.length} feladat` + (okN < g.length ? ' – nem teljesül: ' + g.filter(x => !x.ok).map(x => x.id).join(', ') : ''));
  }
}

console.log('11. Fékpados mérések: futás, gyújtássöprés, mérési zaj');
{
  const DY = require(join(root, 'js/model/dyno.js'));
  for (const id of ['k20', 'ls3']) {
    const B = PM.build(SPECS, id, 1), rx = B.ideal.rax.filter(N => N >= 1500), wc = PM.wotCurve(B, B.ideal);
    const run = DY.run(B, B.ideal, { noisy: false });
    const errs = rx.map((N, i) => { const p = run.find(q => q.N === N); return p ? Math.abs(p.T / wc[i].T - 1) : null; }).filter(x => x != null);
    ok(Math.max(...errs) < 0.04, `${B.spec.name}: a futás a stacionárius görbét adja (legnagyobb eltérés ${(Math.max(...errs) * 100).toFixed(1)}%)`);
    const peaks = [1, 2, 3, 4, 5].map(sd => { const r = DY.run(B, B.ideal, { noisy: true, seed: sd }); return Math.max(...r.map(p => p.T)); });
    const m = peaks.reduce((a, b) => a + b) / peaks.length, sdv = Math.sqrt(peaks.reduce((a, b) => a + (b - m) ** 2, 0) / peaks.length) / m;
    ok(sdv > 0.002 && sdv < 0.02, `${B.spec.name}: zajos fékpadon a csúcsnyomaték futásonként ${(sdv * 100).toFixed(1)}%-ot szór`);
    // söprés: kopogáskorlátos pontban a kopogásnál áll meg, máshol a csúcs az MBT közelében / knock-limited stops near kl, otherwise peak near MBT
    let freeDone = false, limDone = false;
    for (const [N, pedal] of [[3000, 0.6], [2500, 1], [4500, 0.25], [5500, 0.3], [6000, 0.2]]) {
      const sw = DY.sweep(B, B.ideal, { N, pedal, from: -4, to: 14, noisy: false }), L = sw[sw.length - 1];
      if (L.knock && !limDone) { limDone = true; ok(Math.abs(L.adv - L.kl) < 3, `${B.spec.name} ${N}/min: a söprés a kopogási határnál áll meg (${L.adv.toFixed(1)}° vs ${L.kl.toFixed(1)}°)`); }
      if (!L.knock && L.kl > L.mbt + 2 && !freeDone) {
        freeDone = true; const pk = sw.reduce((a, p) => p.T > a.T ? p : a);
        const flat = sw.filter(p => p.T > pk.T * 0.997);
        ok(flat.some(p => Math.abs(p.adv - L.mbt) < 2.5), `${B.spec.name} ${N}/min: a nyomatékcsúcs az MBT-nél (${pk.adv.toFixed(1)}° vs ${L.mbt.toFixed(1)}°)`);
      }
    }
    ok(limDone, `${B.spec.name}: volt kopogáskorlátos söprés`);
  }
}

console.log('12. Kopogáshallgató: téves jelzés szelepzajból csak magas fordulaton');
{
  const B = PM.build(SPECS, 'k20', 1);
  const count = (N, vn) => {
    const kn = KN.makeKnock(B.eng, { valveNoise: vn });
    const sim = SIM.makeSim(B.eng, { ecu: KN.withKnock(ECU.sdEcu(B.eng, B.ideal, { cl: { learn: 0 } }), kn), N, pedal: 1, mode: 'dyno', dynoRate: 2500 });
    const st = sim.st; for (let t = 0; t < 6; t += 0.002) { sim.step(0.002); if (st.r) kn.update(st, 0.002, st.advBase, st.r.kl); }
    const ev = kn.events.filter(e => e[0] > st.t - 5);
    return { real: ev.filter(e => e[3]).length, fals: ev.filter(e => e[4] && !e[3]).length };
  };
  const hi = count(7500, true), lo = count(3500, true), off = count(7500, false);
  ok(hi.fals >= 3 && hi.real === 0, `7500/min: ${hi.fals} téves jelzés, ${hi.real} valódi kopogás 5 s alatt`);
  ok(lo.fals === 0 && off.fals === 0, `3500/min-en és szelepzaj nélkül nincs téves jelzés (${lo.fals}, ${off.fals})`);
}

console.log('13. Átadási vizsga: meleg nap, gyengébb benzin');
for (const id of PM.PRO_ENGINES) {
  const B = PM.build(SPECS, id, 1);
  const plus = (tb, d) => Object.assign({}, tb, { ign: tb.ign.map(r => r.map(v => v + d)), ign1: tb.ign1 && tb.ign1.map(r => r.map(v => v + d)) });
  const hi = PM.handover(B, B.ideal), edge = PM.handover(B, plus(B.ideal, 2)), lo = PM.handover(B, B.start);
  const kp = h => h.items.find(i => i.id === 'knock').pts;
  ok(hi.score >= 95 && edge.score < hi.score - 10 && kp(edge) < kp(hi) && lo.score < 60,
    `${B.spec.name}: jó térkép ${hi.score}, kopogási határra hangolt ${edge.score}, alaptérkép ${lo.score} pont`);
}

console.log(fails ? `\n${fails} hiba` : '\nMinden ellenőrzés rendben.');
process.exit(fails ? 1 : 0);
