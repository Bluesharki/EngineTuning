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
  w.run(600, 0.01);
  ok(w.st.ect > 50 && w.st.ect < 90, `10 perc alapjárat után a hűtővíz ${w.st.ect.toFixed(0)} °C`);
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

console.log(fails ? `\n${fails} hiba` : '\nMinden ellenőrzés rendben.');
process.exit(fails ? 1 : 0);
