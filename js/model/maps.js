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

  function build(SPECS, id, seed = 1) {
    const spec = SPECS[id], eng = EM.makeEngine(spec);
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
      return Math.round((v + (knocky ? 4 : -3)) * 2) / 2;
    }));
    const afr = ideal.afr.map((r, mi) => r.map(() => ideal.max[mi] >= 95 ? 13.8 : 14.7));
    const camZero = (axis, cfg) => ideal[axis].map(r => r.map(() => cfg.min));
    const start = { rax: ideal.rax, max: ideal.max, ve, ign, afr, cin: camZero('cin', spec.cam.in), cex: camZero('cex', spec.cam.ex) };
    if (spec.vtec) {
      start.ve1 = clone(ve); start.ign1 = clone(ign);
      start.vtec = { on: 4500, off: 4300, minMap: spec.vtec.minMap };
    }
    out.start = start;
    return out;
  }

  const API = { build, PRO_ENGINES, clone };
  root.ProMaps = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : globalThis);
