// Speed density ECU: VE-táblából becsüli a levegőt, zárt hurokkal korrigál / estimates air from a VE table,
// trims fuel in closed loop. A szimulátor (sim.js) cmd() és fuel() hívásokkal használja.
(function (root) {
  'use strict';

  const EM = root.EngineModel || (typeof require === 'function' ? require('./engine.js') : null);
  const { clamp, interp2, axPos } = EM;

  // A motor valódi töltési foka a táblák vezérlésével / true VE at each cell with the tables' cam settings
  function trueVe(eng, tb, lobe = 0) {
    return tb.max.map((M, mi) => tb.rax.map((N, ri) => {
      const ci = tb.cin[mi][ri], ce = tb.cex[mi][ri], m = M / 100, egr = eng.egrOf(N, m, ci, ce);
      return eng.veFresh(N, m, ci, ce, egr, lobe);
    }));
  }
  const cloneT = t => t.map(r => r.slice());

  // Bilineáris súlyok a négy szomszédos cellára / bilinear weights on the four neighbouring cells
  function cellWeights(rax, max, N, MAP) {
    const [r0, r1, fr] = axPos(rax, N), [m0, m1, fm] = axPos(max, MAP);
    const w = [[m0, r0, (1 - fr) * (1 - fm)], [m0, r1, fr * (1 - fm)], [m1, r0, (1 - fr) * fm], [m1, r1, fr * fm]];
    return w.filter(x => x[2] > 1e-6);
  }

  /*
   * tb: { rax, max, ign, afr, cin, cex, ve }   (ve: az ECU VE-táblája, 0–1)
   * o.cl: zárt hurok / closed loop { on, kp, ki, lim, minEct, learn }
   * o.dfco: gázelvételkor üzemanyag-lekapcsolás / decel fuel cut-off
   */
  function sdEcu(eng, tb, o = {}) {
    const cl = Object.assign({ on: true, kp: 0.1, ki: 0.6, lim: 0.25, minEct: 60, learn: 0.15, ltftLim: 0.25 }, o.cl);
    const S = eng.spec;
    const ltft = o.ltft || tb.max.map(() => tb.rax.map(() => 0));
    let I = 0, lastT = null, cutT = null, cutOn = false;
    // Tranziens kompenzáció / transient fuel: 'none' | 'ae' (gyorsító dúsítás a szelepszög változásából) | 'xtau' (falfilm-modell)
    const tr = Object.assign({ mode: 'none', X: 0.25, tau: 0.2, gain: 1.0, decay: 0.2 }, o.trans);
    let Fe = null, ae = 0, lastThr = null;
    function transient(st, want, dt) {
      if (tr.mode === 'xtau') {
        // az ECU saját falfilm-becslése: annyit fecskendez, hogy a hengerbe pont a kívánt menny. jusson
        // ECU's own film estimate: inject so that the cylinder gets exactly what it wants
        if (Fe == null) Fe = tr.X * want * tr.tau;
        const inj = Math.max(0, (want - Fe / tr.tau) / (1 - tr.X));
        Fe = Math.max(0, Fe + (tr.X * inj - Fe / tr.tau) * dt);
        st.film_est = Fe; return inj;
      }
      if (tr.mode === 'ae') {
        // gyorsító dúsítás és elvételi szegényítés a szelepszög változásából / accel enrichment from throttle change
        if (lastThr == null) lastThr = st.thr;
        ae = ae * Math.exp(-dt / Math.max(0.02, tr.decay)) + tr.gain * (st.thr - lastThr);
        ae = clamp(ae, -0.5, 2); lastThr = st.thr;
        st.ae = ae; return want * (1 + ae);
      }
      Fe = null; ae = 0; lastThr = null;
      return want;
    }
    const ecu = {
      tb, cl, ltft, tr, stft: 0, active: false, lamT: 1,
      // két bütyökprofil (K20): tb.ve1 / tb.ign1 a nagy bütyökhöz, tb.vtec { on, off, minMap } / two cam lobes
      veAt: (N, M, lobe = 0) => interp2(lobe && tb.ve1 ? tb.ve1 : tb.ve, tb.rax, tb.max, N, M),
      lobe: 0,
      ltftAt: (N, M) => interp2(ltft, tb.rax, tb.max, N, M),
      cmd(st) {
        const N = st.N, M = st.mapSens;
        // lekapcsolás késleltetéssel és hiszterézissel / fuel cut with delay and hysteresis
        let cut = false;
        if (o.dfco && st.mode !== 'dyno') {
          if (st.pedal < 0.005 && N > 1400) { cutT = cutT == null ? st.t : cutT; cut = st.t - cutT > 0.3 || cutOn; }
          else cutT = null;
          if (cutOn && (st.pedal > 0.01 || N < 1200)) cut = false;
          cutOn = cut;
        }
        if (tb.ve1 && tb.vtec) {
          const v = tb.vtec;
          ecu.lobe = ecu.lobe ? (N > v.off && M > v.minMap - 5 ? 1 : 0) : (N >= v.on && M >= v.minMap ? 1 : 0);
        }
        return {
          lobe: ecu.lobe,
          adv: interp2(ecu.lobe && tb.ign1 ? tb.ign1 : tb.ign, tb.rax, tb.max, N, M),
          afr: interp2(tb.afr, tb.rax, tb.max, N, M),
          ci: interp2(tb.cin, tb.rax, tb.max, N, M),
          ce: interp2(tb.cex, tb.rax, tb.max, N, M),
          thr: st.pedal, fuelCut: cut,
        };
      },
      fuel(st, c) {
        const dt = lastT == null ? 0 : Math.max(0, st.t - lastT); lastT = st.t;
        const N = st.N, M = st.mapSens;
        // o.iatComp === false: az ECU nem korrigál a szívott levegő hőmérsékletére, 20 °C-ot feltételez
        const dens = 293 / ((o.iatComp === false ? 20 : eng.env.iat) + 273);
        const airEst = 1.204 * dens * S.disp * N / 120 * ecu.veAt(N, M, c.lobe || 0) * M / 100;
        const lamT = c.afr / 14.7; ecu.lamT = lamT;
        const active = cl.on && lamT > 0.985 && st.ect >= cl.minEct && !st.fuelCut && st.t > 1;
        ecu.active = active;
        if (active) {
          const e = st.lamSens - lamT; // szegény → pozitív → több benzin / lean → positive → add fuel
          I = clamp(I + cl.ki * e * dt, -cl.lim, cl.lim);
          ecu.stft = clamp(I + cl.kp * e, -cl.lim, cl.lim);
          // hosszú távú tanulás: az integrátor tartalmát lassan átteszi a cellákba / LTFT learning
          if (cl.learn > 0 && dt > 0) {
            const mv = cl.learn * dt * I;
            for (const [mi, ri, w] of cellWeights(tb.rax, tb.max, N, M))
              ltft[mi][ri] = clamp(ltft[mi][ri] + mv * w, -cl.ltftLim, cl.ltftLim);
            I -= mv;
          }
        } else { I = 0; ecu.stft = 0; }
        const lt = ecu.ltftAt(N, M);
        st.stft = ecu.stft; st.ltft = lt; st.cl = active ? 1 : 0; st.lamT = lamT;
        const want = airEst / c.afr * (1 + ecu.stft + lt); // ennyi benzin kell a hengerbe / fuel wanted in the cylinder
        // injektorcsere: a valódi injektor annyival többet ad, amennyivel nagyobb, mint amit az ECU tud róla
        // injector swap: the real injector delivers more than the ECU assumes
        const inj = (S.injReal || 1) / (tb.injEcu || 1);
        return transient(st, want, dt) * inj;
      },
    };
    return ecu;
  }

  const API = { sdEcu, trueVe, cellWeights, cloneT };
  root.EngineEcu = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : globalThis);
