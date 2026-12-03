// Fékpados mérések: mérőműszer zajjal, teljes gázos futás, gyújtássöprés.
// Dyno measurements: a noisy meter, a full-throttle run and a spark sweep.
(function (root) {
  'use strict';

  const req = typeof require === 'function' ? require : null;
  const SIM = root.EngineSim || req('./sim.js');
  const ECU = root.EngineEcu || req('./ecu.js');
  const KN = root.EngineKnock || req('./knock.js');

  /*
   * Mérőműszer / meter. noisy: false → pontos érték (tanuló mód).
   * A fékpad cellája zajos (±1,5%, 0,3 s-os simítással), és lassan vándorol (±0,8%, kb. 20 s alatt).
   * The load cell is noisy (±1.5%, smoothed over 0.3 s) and drifts slowly (±0.8%, about 20 s).
   */
  function makeMeter(seed = 1, noisy = true) {
    let s = (seed * 7919) % 2147483646 + 1;
    const gauss = () => { let x = 0; for (let i = 0; i < 4; i++) { s = (s * 16807) % 2147483647; x += s / 2147483647; } return (x - 2) * 1.73; };
    const m = {
      T: null, bias: noisy ? 0.008 * gauss() : 0, lam: 1, noisy,
      step(st, dt) {
        if (!noisy) { m.T = st.T; m.lam = st.lamSens; return; }
        m.bias += -m.bias * dt / 20 + 0.008 * Math.sqrt(2 * dt / 20) * gauss();
        const raw = st.T * (1 + m.bias + 0.015 * gauss());
        m.T = m.T == null ? raw : m.T + (raw - m.T) * Math.min(1, dt / 0.3);
        m.lam += (st.lamSens * (1 + 0.004 * gauss()) - m.lam) * Math.min(1, dt / 0.05);
      },
    };
    return m;
  }

  function rig(B, tb, o) {
    const kn = KN.makeKnock(B.eng, { seed: o.seed || 5, valveNoise: true });
    const rig = { off: 0, kn };
    const ecu = KN.withKnock(ECU.sdEcu(B.eng, tb, { cl: { learn: 0 } }), kn, () => rig.off);
    rig.sim = SIM.makeSim(B.eng, { ecu, N: o.N, pedal: o.pedal, mode: 'dyno', dynoRate: o.rate || 2500 });
    rig.meter = makeMeter(o.seed || 5, o.noisy !== false);
    const dt = 0.002;
    rig.run = (sec, each) => {
      const st = rig.sim.st;
      for (let t = 0; t < sec; t += dt) {
        rig.sim.step(dt);
        if (st.r) kn.update(st, dt, st.advBase, st.r.kl);
        rig.meter.step(st, dt);
        if (each) each(st);
      }
    };
    rig.dets = () => kn.det.reduce((a, b) => a + b, 0);
    return rig;
  }

  /*
   * Gyújtássöprés egy állandósult pontban / spark sweep at a steady point.
   * sweep(B, tb, { N, pedal, from: -4, to: 10, step: 1, noisy, seed })
   * → [{ off, adv, T, det, knock }]; kopogásnál (≥2 jelzés egy lépésben) megáll / stops on knock.
   */
  function sweep(B, tb, o) {
    const R = rig(B, tb, o), st = R.sim.st, out = [];
    R.run(2.0);
    for (let off = o.from == null ? -4 : o.from; off <= (o.to == null ? 10 : o.to) + 1e-9; off += o.step || 1) {
      R.off = off;
      R.run(0.6);
      const d0 = R.dets(); let sT = 0, n = 0, sA = 0;
      R.run(1.0, s => { sT += R.meter.T; sA += s.advBase; n++; });
      const det = R.dets() - d0;
      const knock = det >= 2;
      out.push({ off, adv: sA / n, T: sT / n, det, knock, map: st.mapSens, mbt: st.r ? st.r.mbt : null, kl: st.r ? st.r.kl : null });
      if (knock) break;
    }
    return out;
  }

  /*
   * Teljes gázos futás 500/min/s-os gyorsítással / full-throttle run, ramping 500 rpm/s.
   * run(B, tb, { from, to, noisy, seed, bin: 100 }) → [{ N, T, P, knock }]
   */
  function run(B, tb, o) {
    const from = o.from || Math.max(1500, B.spec.idle + 700), to = o.to || B.spec.revLimit - 100, bin = o.bin || 100;
    const R = rig(B, tb, Object.assign({}, o, { N: from, pedal: 1, rate: 500 })), st = R.sim.st;
    R.run(1.2);
    st.Ntarget = to;
    const bins = new Map();
    R.run((to - from) / 500 + 0.3, s => {
      const k = Math.round(s.N / bin) * bin;
      if (k < from || k > to) return;
      const b = bins.get(k) || { s: 0, n: 0, d0: R.dets(), d1: 0 };
      b.s += R.meter.T; b.n++; b.d1 = R.dets(); bins.set(k, b);
    });
    return [...bins.entries()].sort((a, b) => a[0] - b[0]).map(([N, b]) => {
      const T = b.s / b.n;
      return { N, T, P: T * N / 9549, knock: b.d1 - b.d0 >= 1 };
    });
  }

  const API = { makeMeter, sweep, run };
  root.EngineDyno = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : globalThis);
