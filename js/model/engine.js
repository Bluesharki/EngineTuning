// Stacionárius motormodell egy EngineSpec-ből / steady-state engine model built from an EngineSpec.
// makeEngine(spec) ugyanazokat a függvényeket adja, mint a js/engine.js, csak minden szám a spec-ből jön.
(function (root) {
  'use strict';

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const RPM_AX = [800, 1200, 1600, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500];
  const MAP_AX = [25, 30, 40, 50, 60, 70, 80, 90, 95, 100];

  function makeEngine(spec, envInit) {
    const S = spec;
    const env = Object.assign({ oct: 95, iat: 30, baro: 100 }, envInit); // baro: légköri nyomás, kPa
    const torqueK = S.disp * 100 / (4 * Math.PI); // bmep (bar) → nyomaték (Nm)

    function veBase(N, lobe = 0) {
      const L = S.ve.lobes[lobe], n = N / 1000;
      const v = L.base + L.amp * Math.exp(-Math.pow((n - L.peak / 1000) / (L.width / 1000), 2));
      return S.veMod ? v * S.veMod(N) : v; // rezonancia-módosítás (12. fejezet) / resonance tweak
    }
    const optI = N => clamp(S.cam.in.o0 + S.cam.in.o1 * N / 1000, S.cam.in.min, S.cam.in.max);
    const optE = N => clamp(S.cam.ex.o0 + S.cam.ex.o1 * N / 1000, S.cam.ex.min, S.cam.ex.max);

    function egrOf(N, m, ci, ce) {
      const E = S.egr;
      return clamp(E.k0 + E.k * (ci + ce + (E.ov || 0)) * Math.max(0.05, 1.04 - m) * Math.sqrt(2000 / Math.max(N, 600)), 0, E.max);
    }
    function veFresh(N, m, ci, ce, egr, lobe = 0) {
      const dI = ci - optI(N), dE = ce - optE(N);
      const cv = 1 - (S.cam.in.q * dI * dI + S.cam.ex.q * dE * dE) * (0.3 + 0.7 * m);
      return veBase(N, lobe) * cv * (1 - egr);
    }
    function mbtOf(N, m, egr, lam) {
      const B = S.mbt;
      return B.a + B.b * (1 - Math.exp(-N / B.nc)) + B.load * (1 - m) + B.egr * egr
        + B.lean * Math.max(0, lam - 1) + B.rich * Math.max(0, 0.88 - lam);
    }
    function klOf(N, m, egr, lam, ci) {
      const K = S.knock;
      return K.base - K.load * Math.pow(m, 1.5) + K.rpm * N / 1000 + K.oct * (env.oct - 95)
        + K.rich * Math.max(0, 0.97 - lam) - K.iat * (env.iat - 30) - K.cin * (ci - 20) + K.egr * egr;
    }
    function covOf(N, egr, lam, d) {
      const C = S.cov;
      return C.base + C.egr * Math.pow(Math.max(0, egr - 0.1), 1.5) + C.lean * Math.max(0, lam - 1.08)
        + Math.max(0, (C.idleN - N) / 500) + 0.08 * Math.max(0, -d - 10);
    }

    // Egy munkapont fix MAP-nál / one operating point at fixed MAP
    function evalPt(N, MAP, adv, afr, ci, ce, lobe = 0) {
      const m = MAP / 100, n = N / 1000, lam = afr / 14.7;
      const egr = egrOf(N, m, ci, ce), vf = veFresh(N, m, ci, ce, egr, lobe);
      const mbt = mbtOf(N, m, egr, lam), kl = klOf(N, m, egr, lam, ci);
      const d = adv - mbt;
      let sf = d < 0 ? 1 - 0.00045 * d * d : 1 - 0.0007 * d * d;
      const kn = adv - kl;
      if (kn > 3) sf *= 1 - 0.01 * (kn - 3);
      sf = Math.max(0.2, sf);
      const af = Math.max(0.3, 1 - 3.0 * Math.pow(lam - 0.88, 2));
      const etaD = 1 + 0.5 * egr - 1.5 * egr * egr;
      const cov = covOf(N, egr, lam, d);
      const covF = cov > 3 ? Math.max(0.4, 1 - 0.012 * Math.pow(cov - 3, 1.5)) : 1;
      const dens = 293 / (env.iat + 273);
      const imep = S.imepK * vf * m * dens * sf * af * etaD * covF;
      const F = S.fmep;
      const fmep = F.a + F.b * n + F.c * n * n;
      const pmep = (env.baro + 1 - MAP) / 100 * (1 - 1.6 * Math.min(egr, 0.3)) + 0.004 * n * n;
      const bmep = imep - fmep - pmep;
      const T = bmep * torqueK, P = T * N / 9549;
      const air = 1.204 * dens * S.disp * N / 120 * vf * m;
      const fuel = air / (lam * 14.7);
      const bsfc = P > 0.5 ? fuel * 3600 / P : null;
      let egt = 380 + 45 * n + 2.2 * MAP + 13 * Math.max(0, -d) - 6 * Math.max(0, d)
        + (lam < 1.05 ? 500 * (lam - 0.87) : 90 - 300 * (lam - 1.05));
      egt = clamp(egt, 250, 1100);
      return { N, MAP, adv, afr, lam, ci, ce, egr, vf, mbt, kl, kn, cov, imep, fmep, pmep, bmep, T, P, air, fuel, bsfc, egt, ovl: ci + ce };
    }

    function idealAfr(MAP) { const w = clamp((MAP - 80) / 15, 0, 1); return 14.7 * (1 - w) + 12.8 * w; }
    function idealAdv(N, MAP, afr, ci, ce) {
      const m = MAP / 100, lam = afr / 14.7, egr = egrOf(N, m, ci, ce);
      return Math.round(Math.min(mbtOf(N, m, egr, lam), klOf(N, m, egr, lam, ci) - 2) * 2) / 2;
    }
    function camObj(N, MAP, ci, ce, afr, adv, lobe = 0) {
      if (adv == null) adv = idealAdv(N, MAP, afr, ci, ce);
      const r = evalPt(N, MAP, adv, afr, ci, ce, lobe);
      const w = clamp((MAP - 75) / 20, 0, 1);
      const eff = r.bmep / (r.vf * MAP / 100 / r.lam);
      let o = w * r.bmep + (1 - w) * eff * 0.6;
      if (r.cov > 5) o -= 0.5 * (r.cov - 5);
      return { o, r };
    }
    function bestCam(N, MAP, lobe = 0) {
      const afr = idealAfr(MAP), I = S.cam.in, E = S.cam.ex;
      let best = null;
      for (let ci = I.min; ci <= I.max; ci += 2.5)
        for (let ce = E.min; ce <= E.max; ce += 2.5) {
          const { o } = camObj(N, MAP, ci, ce, afr, null, lobe);
          if (!best || o > best.o) best = { o, ci, ce };
        }
      return best;
    }

    // Fojtás és szívócső / throttle and manifold, normalised flow units
    const thrA = p => S.throttle.leak + (1 - Math.cos(clamp(p, 0, 1) * Math.PI / 2));
    const thrFlow = (A, MAP) => S.throttle.K * A * Math.sqrt(Math.max(0, env.baro * env.baro - MAP * MAP));
    const cylFlow = (N, MAP, vf) => N / 1000 * vf * MAP;
    // Stacionárius szívócsőnyomás / steady-state MAP. cams(N, MAP) → [ci, ce]
    function steadyMap(N, p, cams, iters = 10) {
      let MAP = 60;
      for (let k = 0; k < iters; k++) {
        const [ci, ce] = cams ? cams(N, MAP) : [0, 0];
        const m = MAP / 100, egr = egrOf(N, m, ci, ce), vf = veFresh(N, m, ci, ce, egr);
        const r = S.throttle.K * thrA(p) / (N / 1000 * vf), g = r / Math.sqrt(1 + r * r);
        MAP = 0.5 * MAP + 0.5 * clamp(env.baro * g, S.throttle.mapMin, env.baro);
      }
      return MAP;
    }

    // Hengerbe jutó levegő, g/s / cylinder air mass flow
    function airFlow(N, MAP, ci, ce, lobe = 0) {
      const m = MAP / 100, egr = egrOf(N, m, ci, ce), vf = veFresh(N, m, ci, ce, egr, lobe);
      return 1.204 * (293 / (env.iat + 273)) * S.disp * N / 120 * vf * m;
    }
    // normalizált átfolyás → g/s / normalised flow units to g/s
    const flowToGs = () => 1.204 * (293 / (env.iat + 273)) * S.disp * 10 / 120;

    return {
      spec: S, env, RPM_AX, MAP_AX, airFlow, flowToGs,
      veBase, optI, optE, egrOf, veFresh, mbtOf, klOf, covOf, evalPt,
      idealAfr, idealAdv, camObj, bestCam,
      thrA, thrFlow, cylFlow, steadyMap,
    };
  }

  // Táblák / tables: t[mapIndex][rpmIndex]
  function axPos(ax, v) {
    const L = ax.length;
    if (v <= ax[0]) return [0, 0, 0];
    if (v >= ax[L - 1]) return [L - 1, L - 1, 0];
    let i = 0; while (ax[i + 1] < v) i++;
    return [i, i + 1, (v - ax[i]) / (ax[i + 1] - ax[i])];
  }
  function interp2(t, rax, max, N, MAP) {
    const [r0, r1, fr] = axPos(rax, N), [m0, m1, fm] = axPos(max, MAP);
    return t[m0][r0] * (1 - fr) * (1 - fm) + t[m0][r1] * fr * (1 - fm) + t[m1][r0] * (1 - fr) * fm + t[m1][r1] * fr * fm;
  }
  function makeTable(rax, max, f) { return max.map(M => rax.map(N => f(N, M))); }

  // Az optimumhoz közeli táblakészlet (gyújtás, keverék, vezérlés) / near-optimal table set
  function idealTables(eng, rax = eng.spec.rax || RPM_AX, max = MAP_AX, lobe = 0) {
    const cin = [], cex = [];
    max.forEach(M => { const ri = [], re = []; rax.forEach(N => { const b = eng.bestCam(N, M, lobe); ri.push(b.ci); re.push(b.ce); }); cin.push(ri); cex.push(re); });
    const afr = makeTable(rax, max, (N, M) => eng.idealAfr(M));
    const ign = max.map((M, mi) => rax.map((N, ri) => eng.idealAdv(N, M, afr[mi][ri], cin[mi][ri], cex[mi][ri])));
    return { rax, max, ign, afr, cin, cex };
  }

  const API = { makeEngine, axPos, interp2, makeTable, idealTables, clamp, RPM_AX, MAP_AX };
  root.EngineModel = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : globalThis);
