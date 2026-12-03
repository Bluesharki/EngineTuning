// Szabályzók: nyomatékalapú ECU (e-gáz) és alapjárat-szabályzó / controllers: torque-based ECU and idle control
(function (root) {
  'use strict';

  const req = typeof require === 'function' ? require : null;
  const EM = root.EngineModel || req('./engine.js');
  const SIM = root.EngineSim || req('./sim.js');
  const { clamp, interp2 } = EM;

  const lookup = (tb, N, M) => ({
    adv: interp2(tb.ign, tb.rax, tb.max, N, M), afr: interp2(tb.afr, tb.rax, tb.max, N, M),
    ci: interp2(tb.cin, tb.rax, tb.max, N, M), ce: interp2(tb.cex, tb.rax, tb.max, N, M),
  });
  // Nyomaték egy MAP-nál a táblák szerint / torque at a MAP using the tables
  function torqueAt(eng, tb, N, M) { const c = lookup(tb, N, M); return eng.evalPt(N, M, c.adv, c.afr, c.ci, c.ce).T; }
  // Melyik MAP adja a kért nyomatékot? / which MAP gives the requested torque
  function mapForTorque(eng, tb, N, T) {
    let a = eng.spec.throttle.mapMin, b = eng.env.baro;
    if (torqueAt(eng, tb, N, b) <= T) return b;
    for (let k = 0; k < 18; k++) { const m = (a + b) / 2; if (torqueAt(eng, tb, N, m) < T) a = m; else b = m; }
    return (a + b) / 2;
  }
  // Melyik szelepállás adja ezt a MAP-ot? / which throttle gives this MAP
  function thrForMap(eng, tb, N, M) {
    const cams = (n, m) => { const c = lookup(tb, n, m); return [c.ci, c.ce]; };
    let a = 0, b = 1;
    for (let k = 0; k < 16; k++) { const p = (a + b) / 2; if (eng.steadyMap(N, p, cams, 10) < M) a = p; else b = p; }
    return (a + b) / 2;
  }

  // Pedáltérképek: a pedál a rendelkezésre álló nyomaték mekkora részét kéri / pedal maps: share of available torque
  const PEDAL_MAPS = {
    linear: p => p,
    eco: p => Math.pow(p, 1.8),
    sport: p => 1 - Math.pow(1 - p, 2.2),
  };

  /*
   * Nyomatékalapú ECU / torque-based ECU
   * o.map: pedáltérkép neve; st.pedal → kért nyomaték → MAP → szelepállás (lassú út)
   * Gyors beavatkozás (pl. kipörgésgátló): ecu.cut = { until, factor, method: 'spark' | 'throttle' | 'both' }
   */
  function torqueEcu(eng, tb, o = {}) {
    const base = SIM.tableEcu(eng, tb);
    const cache = new Map();
    let tmaxN = null, tmax = 0, idleT = 0;
    const ecu = {
      map: o.map || 'linear', cut: null, req: 0, target: 0, thrCmd: 0, sparkRet: 0,
      maxTorque(N) {
        const k = Math.round(N / 50);
        if (k !== tmaxN) { tmaxN = k; tmax = torqueAt(eng, tb, N, eng.env.baro); idleT = torqueAt(eng, tb, N, eng.spec.throttle.mapMin + 2); }
        return tmax;
      },
      cmd(st) {
        const N = st.N, Tmax = ecu.maxTorque(N);
        // kért nyomaték: a zárt pedálos (motorfék) és a teljes nyomaték között / request between closed-pedal and full torque
        ecu.req = idleT + (Tmax - idleT) * PEDAL_MAPS[ecu.map](clamp(st.pedal, 0, 1));
        const cut = ecu.cut && st.t < ecu.cut.until ? ecu.cut : null;
        ecu.target = cut ? ecu.req * cut.factor : ecu.req;
        // lassú út: levegő / slow path: air
        const airT = cut && cut.method === 'spark' ? ecu.req : ecu.target;
        const key = Math.round(N / 50) + ':' + Math.round(airT * 2);
        let thr = cache.get(key);
        if (thr == null) { thr = thrForMap(eng, tb, N, mapForTorque(eng, tb, N, airT)); if (cache.size > 4000) cache.clear(); cache.set(key, thr); }
        ecu.thrCmd = thr;
        const c = base.cmd(st); c.thr = thr;
        // gyors út: gyújtás-visszavétel / fast path: spark retard
        ecu.sparkRet = 0;
        if (cut && cut.method !== 'throttle') {
          const now = eng.evalPt(N, st.MAP, c.adv, c.afr, st.ci, st.ce).T;
          if (now > ecu.target) {
            let a = 0, b = 40;
            for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (eng.evalPt(N, st.MAP, c.adv - m, c.afr, st.ci, st.ce).T > ecu.target) a = m; else b = m; }
            ecu.sparkRet = (a + b) / 2;
          }
          c.adv -= ecu.sparkRet;
        }
        return c;
      },
      fuel: base.fuel,
    };
    return ecu;
  }

  /*
   * Alapjárat-szabályzó / idle controller (szabadon pörgő motor, pedál 0)
   * Levegő: PI a fordulathibára (lassú, a szívócsövön át hat). Gyújtás: arányos tag a tartalékon belül (azonnal hat).
   * o: { target, reserve (°), kp, ki, ks (°/(1/min)), ff (előrecsatolás a klímára, szelepállás) }
   */
  function idleEcu(eng, tb, o = {}) {
    const base = SIM.tableEcu(eng, tb);
    const p = Object.assign({ target: 850, reserve: 10, kp: 0.00002, ki: 0.00003, ks: 0.1, ff: 0.012, thr0: 0.033 }, o);
    let I = 0, lastT = null;
    // a levegő-erősítések az alapmotor fojtószelepére méretezettek; nagyobb szelephez arányosan kisebbek
    // air gains are sized for the base throttle; scale down for bigger throttles
    const gs = 44 / eng.spec.throttle.K;
    const ecu = {
      p, ac: false, thrCmd: p.thr0, advCmd: 0, mbt: 0,
      cmd(st) {
        const dt = lastT == null ? 0 : st.t - lastT; lastT = st.t;
        const e = p.target - st.N; // alacsony fordulat → pozitív / low rpm → positive
        I = clamp(I + p.ki * gs * e * dt, -0.03, 0.06);
        ecu.thrCmd = clamp(p.thr0 + I + p.kp * gs * e + (ecu.ac ? p.ff * gs : 0), 0, 0.2);
        const c = base.cmd(st); c.thr = ecu.thrCmd;
        // a tábla gyújtása itt az MBT közelében van; a tartalékkal hátrébb állunk, és a hibából előre tudunk lépni
        ecu.mbt = c.adv;
        ecu.advCmd = clamp(c.adv - p.reserve + p.ks * e, c.adv - p.reserve - 10, c.adv);
        c.adv = ecu.advCmd;
        return c;
      },
      fuel: base.fuel,
      reset() { I = 0; lastT = null; },
    };
    return ecu;
  }

  /*
   * Bemelegedési és indítás utáni dúsítás / warm-up and after-start enrichment, wrapping any ECU.
   * w: { k (dúsítás a hidegség arányában), after (indítás utáni többlet), tau (lecsengés, s) }
   * hidegség = (80 − hűtővíz) / 80, ugyanaz a skála, mint a modellben / same coldness scale as the model
   */
  function withWarmup(ecu, w) {
    const out = Object.assign({}, ecu);
    out.w = w;
    out.fuel = (st, c) => {
      const cold = clamp((80 - st.ect) / 80, 0, 1.5);
      const f = 1 + w.k * cold + w.after * Math.exp(-st.t / Math.max(0.5, w.tau));
      st.enrich = f;
      return ecu.fuel(st, c) * f;
    };
    return out;
  }

  const API = { torqueEcu, idleEcu, withWarmup, PEDAL_MAPS, mapForTorque, thrForMap, torqueAt };
  root.EngineCtrl = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : globalThis);
