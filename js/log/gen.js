// Mintalog-generátor / sample log generator.
// Egy szkriptelt sofőr vezetési ciklust megy a szimulált autóval; a napló olyan oszlopokat kap, mint egy valódi
// ECU-napló. Ugyanaz a seed mindig ugyanazt a naplót adja.
// A scripted driver runs a drive cycle in the simulated car; same seed, same log.
(function (root) {
  'use strict';

  const req = typeof require === 'function' ? require : null;
  const EM = root.EngineModel || req('../model/engine.js');
  const SIM = root.EngineSim || req('../model/sim.js');
  const { clamp } = EM;

  // Csatornák / channels: [név, kiolvasó, tizedesjegyek]
  const CHANNELS = [
    ['time_s', s => s.t, 3], ['rpm', s => s.N, 0], ['pedal_pct', s => s.pedal * 100, 1], ['tps_pct', s => s.thr * 100, 1],
    ['map_kpa', s => s.mapSens, 1], ['maf_gs', s => s.mafSens == null ? s.airTrue : s.mafSens, 2], ['lambda', s => s.lamSens, 3], ['lambda_target', s => s.lamT == null ? s.afrCmd / 14.7 : s.lamT, 3],
    ['stft_pct', s => (s.stft || 0) * 100, 1], ['ltft_pct', s => (s.ltft || 0) * 100, 1], ['closed_loop', s => s.cl || 0, 0],
    ['fuel_cut', s => s.fuelCut ? 1 : 0, 0], ['ign_deg', s => s.adv, 1], ['cam_in_deg', s => s.ci, 1], ['cam_ex_deg', s => s.ce, 1],
    ['ect_c', s => s.ect, 1], ['knock_count', s => s.knockCount, 0], ['speed_kmh', s => s.v * 3.6, 1], ['gear', s => s.gear + 1, 0],
    ['cam_lobe', s => s.lobe || 0, 0], ['knock_ret', s => s.knockRet || 0, 1],
    ['lambda_true', s => s.lam, 3],
  ];

  // Vezetési ciklusok / drive cycles. Fázisok: idle, cruise (v km/h, grade %), accel (pedál, cél km/h), coast, pull (WOT)
  const CYCLES = {
    // ~150 s, sokféle cellát bejár / covers many cells
    mixed: R => {
      const j = (a, b) => a + R() * (b - a);
      return [
        { k: 'idle', dur: 4 },
        { k: 'accel', pedal: j(0.3, 0.4), to: 50 },
        { k: 'cruise', v: 50, grade: 0, dur: 8 },
        { k: 'accel', pedal: j(0.45, 0.6), to: 80 },
        { k: 'cruise', v: 80, grade: j(2, 4), dur: 8 },
        { k: 'cruise', v: 80, grade: j(6, 8), dur: 7 },
        { k: 'coast', to: 60 },
        { k: 'cruise', v: 60, grade: 0, dur: 6 },
        { k: 'pull', gear: 2, from: 1800, to: 6800 },
        { k: 'coast', to: 70 },
        { k: 'accel', pedal: j(0.7, 0.85), to: 110 },
        { k: 'cruise', v: 110, grade: j(0, 2), dur: 8 },
        { k: 'cruise', v: 110, grade: j(4, 6), dur: 7 },
        { k: 'coast', to: 90 },
        { k: 'cruise', v: 90, grade: j(-3, -1), dur: 6 },
        { k: 'accel', pedal: j(0.22, 0.3), to: 120 },
        { k: 'cruise', v: 130, grade: 0, dur: 6 },
        { k: 'coast', to: 40 },
        { k: 'accel', pedal: 1, to: 95 },
        { k: 'coast', to: 30 },
        { k: 'cruise', v: 30, grade: j(6, 9), dur: 6 },
        { k: 'coast', to: 0 },
        { k: 'idle', dur: 4 },
      ];
    },
    // ~40 s, rövid városi kör gázrúgásokkal / short urban loop with tip-ins
    short: R => [
      { k: 'idle', dur: 3 },
      { k: 'accel', pedal: 0.35, to: 45 },
      { k: 'cruise', v: 45, grade: 0, dur: 5 },
      { k: 'accel', pedal: 0.8, to: 75 },
      { k: 'cruise', v: 75, grade: 3, dur: 6 },
      { k: 'coast', to: 50 },
      { k: 'accel', pedal: 0.6, to: 70 },
      { k: 'coast', to: 0 },
      { k: 'idle', dur: 3 },
    ],
  };

  // Sebességváltás: a legmagasabb fokozat, amelyben a fordulat a sávban marad / pick the highest gear in band
  function pickGear(sim, v, minN, maxN) {
    const veh = SIM.VEH;
    const wn = g => v / (2 * Math.PI * veh.r) * 60 * veh.g[g] * veh.fd;
    let g = 0;
    for (let i = veh.g.length - 1; i >= 0; i--) if (wn(i) >= minN) { g = i; break; }
    while (g > 0 && wn(g) < minN) g--;
    while (g < veh.g.length - 1 && wn(g) > maxN) g++;
    return g;
  }

  /*
   * generate({ eng, ecu, cycle: 'mixed'|'short', seed, hz, ect, onStep })
   * → { rows, channels, toCSV(), duration }
   */
  function generate(o) {
    const R = SIM.rng(o.seed == null ? 1 : o.seed);
    const phases = (typeof o.cycle === 'function' ? o.cycle : CYCLES[o.cycle || 'mixed'])(R);
    const sim = SIM.makeSim(o.eng, { ecu: o.ecu, mode: 'vehicle', N: o.eng.spec.idle, pedal: 0, ect: o.ect, seed: o.seed });
    const st = sim.st, dt = 0.004, hz = o.hz || 20;
    const chans = o.channels || CHANNELS;
    const rows = [];
    let next = 0;
    const sample = () => { if (st.t + 1e-9 >= next) { next += 1 / hz; rows.push(chans.map(c => c[1](st))); } };
    let iErr = 0;
    const tick = () => { sim.step(dt); if (o.onStep) o.onStep(st); sample(); };
    const holdSpeed = (vT, grade) => {
      // egyszerű PI-sebességtartó / simple PI cruise control
      const e = vT / 3.6 - st.v;
      iErr = clamp(iErr + e * dt, -20, 40);
      st.pedal = clamp(0.08 + 0.12 * e + 0.02 * iErr + grade * 0.025, 0, 1);
    };
    for (const ph of phases) {
      const t0 = st.t;
      if (ph.k === 'idle') {
        st.pedal = 0; st.grade = 0;
        while (st.t - t0 < ph.dur) tick();
      } else if (ph.k === 'cruise') {
        st.grade = ph.grade / 100; iErr = 0;
        while (st.t - t0 < ph.dur + 3) { st.gear = pickGear(sim, st.v, 1300, 3000); holdSpeed(ph.v, ph.grade); tick(); }
      } else if (ph.k === 'accel') {
        st.grade = 0; const shiftN = Math.min(o.eng.spec.revLimit - 300, 2400 + ph.pedal * 3800);
        while (st.v * 3.6 < ph.to && st.t - t0 < 40) {
          if (st.N > shiftN && st.gear < SIM.VEH.g.length - 1) st.gear++;
          if (st.v < 1) st.gear = 0;
          st.pedal = ph.pedal; tick();
        }
      } else if (ph.k === 'coast') {
        st.pedal = 0; st.grade = 0;
        while (st.v * 3.6 > ph.to + 0.5 && st.t - t0 < 40) {
          st.brake = st.v * 3.6 > ph.to + 15 || ph.to === 0;
          if (st.N < 1300 && st.gear > 0) st.gear--;
          tick();
        }
        st.brake = false;
      } else if (ph.k === 'pull') {
        st.gear = ph.gear; st.grade = 0;
        const veh = SIM.VEH, vFrom = ph.from / 60 / (veh.g[ph.gear] * veh.fd) * 2 * Math.PI * veh.r;
        while (st.v < vFrom && st.t - t0 < 30) { holdSpeed(vFrom * 3.6, 0); tick(); }
        st.pedal = 1;
        while (st.N < ph.to && st.t - t0 < 40) tick();
        st.pedal = 0;
      }
    }
    const idx = Object.fromEntries(chans.map((c, i) => [c[0], i]));
    return {
      rows, channels: chans, idx, duration: st.t,
      toCSV(drop = ['lambda_true']) {
        const keep = chans.map((c, i) => drop.includes(c[0]) ? -1 : i).filter(i => i >= 0);
        return keep.map(i => chans[i][0]).join(',') + '\n' +
          rows.map(r => keep.map(i => r[i].toFixed(chans[i][2])).join(',')).join('\n') + '\n';
      },
    };
  }

  // Sima, beépített VE-hiba / smooth injected VE error: bumps = [{N, M, sN, sM, a}]
  function veFault(tb, bumps) {
    return tb.max.map(M => tb.rax.map(N => {
      let f = 1;
      for (const b of bumps) f += b.a * Math.exp(-Math.pow((N - b.N) / b.sN, 2) - Math.pow((M - b.M) / b.sM, 2));
      return f;
    }));
  }
  function randomBumps(seed, n = 4) {
    const R = SIM.rng(seed);
    const out = [];
    for (let i = 0; i < n; i++) {
      const s = R() < 0.5 ? -1 : 1;
      out.push({ N: 1500 + R() * 5000, M: 35 + R() * 60, sN: 700 + R() * 900, sM: 10 + R() * 14, a: s * (0.06 + R() * 0.08) });
    }
    return out;
  }

  const API = { generate, CHANNELS, CYCLES, veFault, randomBumps };
  root.LogGen = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : globalThis);
