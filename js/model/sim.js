// Időlépéses motorszimuláció / time-stepped engine simulation.
// Állandósult állapotban ugyanazt adja, mint a stacionárius modell (evalPt + steadyMap); a különbség csak az
// átmenetekben jelenik meg: szívócső-töltődés, beavatkozók, falfilm, szondakésés, melegedés, kopogási események.
// At steady state it matches the steady model; differences appear only in transients.
(function (root) {
  'use strict';

  const EM = root.EngineModel || (typeof require === 'function' ? require('./engine.js') : null);
  const { clamp, interp2 } = EM;

  // Determinisztikus véletlen / deterministic RNG (mulberry32)
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ECU táblákból / table-driven ECU. A fejezetek ezt cserélik saját logikára (zárt hurok, kopogásszabályzó…).
  // The default fuel calculation knows the true air mass at the current MAP (a perfect VE table);
  // later chapters swap in a VE table and sensor-based estimates.
  function tableEcu(eng, tb) {
    return {
      cmd(st) {
        const N = st.N, M = st.mapSens;
        return {
          adv: interp2(tb.ign, tb.rax, tb.max, N, M),
          afr: interp2(tb.afr, tb.rax, tb.max, N, M),
          ci: interp2(tb.cin, tb.rax, tb.max, N, M),
          ce: interp2(tb.cex, tb.rax, tb.max, N, M),
          thr: st.pedal,
        };
      },
      fuel(st, c) { return st.airTrue / c.afr; },
    };
  }

  // Jármű / vehicle (same numbers as the course's Road mode)
  const VEH = { m: 1250, r: 0.31, g: [3.36, 1.95, 1.36, 1.03, 0.84, 0.70], fd: 4.3, eff: 0.9, crr: 0.012, cda: 0.62 };

  function makeSim(eng, opts = {}) {
    const S = eng.spec;
    const ecu = opts.ecu;
    const veh = opts.vehicle || VEH;
    const rand = rng(opts.seed == null ? 1 : opts.seed);
    const airAt = eng.airFlow;
    const N0 = opts.N || S.idle;
    const ect0 = opts.ect == null ? S.thermal.thermostat : opts.ect;

    const st = {
      t: 0, mode: opts.mode || 'dyno', // 'dyno' | 'free' | 'vehicle'
      pedal: opts.pedal || 0, Ntarget: N0, dynoRate: opts.dynoRate || 1e9,
      N: N0, thr: opts.pedal || 0, MAP: 0, mapSens: 0,
      ci: 0, ce: 0, adv: 0, afrCmd: 14.7,
      film: 0, fuelInj: 0, fuelCyl: 0, airTrue: 0, catT: 0, hc: 0, hcRaw: 0, catEff: 0,
      lam: 1, lamSens: 1, lamBuf: [],
      ect: ect0, amb: opts.amb == null ? 20 : opts.amb,
      knockCount: 0, knockLevel: 0, kn: -10,
      T: 0, P: 0, r: null,
      v: opts.v || 0, gear: opts.gear || 0, grade: 0, brake: false, slip: false,
      fuelCut: false,
    };

    // Kiinduló állapot: stacionárius egyensúly / start from steady equilibrium
    {
      const c0 = ecu.cmd(Object.assign({}, st, { mapSens: 60 }));
      st.ci = c0.ci; st.ce = c0.ce;
      st.MAP = eng.steadyMap(st.N, st.thr, () => [st.ci, st.ce], 30);
      st.mapSens = st.MAP;
      const c = ecu.cmd(st);
      st.ci = c.ci; st.ce = c.ce; st.adv = c.adv; st.afrCmd = c.afr;
      st.MAP = eng.steadyMap(st.N, st.thr, () => [st.ci, st.ce], 30);
      st.mapSens = st.MAP;
      st.airTrue = airAt(st.N, st.MAP, st.ci, st.ce);
      st.fuelInj = ecu.fuel(st, c);
      const { X, tau } = filmParams();
      st.film = opts.coldStart ? 0 : st.fuelInj * X * tau; // egyensúlyi falfilm; hidegindításnál üres / equilibrium film; empty on a cold start
      st.catT = opts.catT != null ? opts.catT : (st.ect >= 80 ? 550 : st.amb);
      st.lam = st.airTrue / (st.fuelInj * 14.7);
      st.lamSens = st.lam;
    }

    function coldness() { return clamp((80 - st.ect) / 80, 0, 1.5); }
    function filmParams() {
      const F = S.film, c = coldness(), m = st.MAP / 100;
      const X = clamp((F.X + F.Xmap * m) * (1 + F.coldX * c), 0, 0.9);
      const tau = (F.tau + F.tauN * 1000 / Math.max(st.N, 500)) * (1 + F.coldTau * c);
      return { X, tau };
    }
    const vehRatio = g => veh.g[g] * veh.fd;
    const wheelN = (v, g) => v / (2 * Math.PI * veh.r) * 60 * vehRatio(g);

    function step(dt) {
      st.t += dt;

      // 1. ECU parancsok / ECU commands
      const c = ecu.cmd(st);
      st.adv = c.adv; st.afrCmd = c.afr;

      // 2. Beavatkozók / actuators: fojtószelep elsőrendű késéssel, vezérlés sebességkorláttal
      st.thr += (clamp(c.thr, 0, 1) - st.thr) * Math.min(1, dt / S.throttle.tau);
      const slew = S.cam.rate * dt;
      st.ci += clamp(clamp(c.ci, S.cam.in.min, S.cam.in.max) - st.ci, -slew, slew);
      st.ce += clamp(clamp(c.ce, S.cam.ex.min, S.cam.ex.max) - st.ce, -slew, slew);

      // 3. Szívócső / manifold: dMAP/dt = k · (befolyás − hengerek elszívása)
      st.lobe = c.lobe || 0; // bütyökprofil (VTEC) / cam lobe
      const m = st.MAP / 100, egr = eng.egrOf(st.N, m, st.ci, st.ce), vf = eng.veFresh(st.N, m, st.ci, st.ce, egr, st.lobe);
      const qIn = eng.thrFlow(eng.thrA(st.thr), st.MAP), qOut = eng.cylFlow(st.N, st.MAP, vf);
      // implicit lépés a merev esetekre (nagy fordulat, kis szívócső) / semi-implicit for stiffness
      const B = eng.env.baro;
      const dq = eng.cylFlow(st.N, 1, vf) + S.throttle.K * eng.thrA(st.thr) * st.MAP / Math.max(1, Math.sqrt(Math.max(1, B * B - st.MAP * st.MAP)));
      st.qIn = qIn; st.qOut = qOut;
      st.MAP += S.manifold.k * (qIn - qOut) * dt / (1 + S.manifold.k * dq * dt);
      st.MAP = clamp(st.MAP, S.throttle.mapMin, B);
      st.mapSens += (st.MAP - st.mapSens) * Math.min(1, dt / S.mapSensor.tau);

      // 4. Levegő és üzemanyag / air and fuel (g/s), X-tau falfilm
      st.airTrue = airAt(st.N, st.MAP, st.ci, st.ce, st.lobe);
      st.fuelCut = !!c.fuelCut || (st.N >= S.revLimit);
      st.fuelInj = st.fuelCut ? 0 : Math.max(0, ecu.fuel(st, c));
      const { X, tau } = filmParams();
      const evap = st.film / tau;
      st.film = Math.max(0, st.film + (X * st.fuelInj - evap) * dt);
      st.fuelCyl = (1 - X) * st.fuelInj + evap;
      st.lam = st.fuelCyl > 1e-6 ? clamp(st.airTrue / (st.fuelCyl * 14.7), 0.5, 3) : 3;

      // 5. Lambdaszonda: szállítási késés + elsőrendű tag / lambda sensor: transport delay + lag
      const L = S.lambdaSensor;
      st.lamBuf.push([st.t, st.lam]);
      const delay = L.delay + L.cycles * 120 / Math.max(st.N, 500);
      while (st.lamBuf.length > 2 && st.lamBuf[1][0] <= st.t - delay) st.lamBuf.shift();
      st.lamSens += (st.lamBuf[0][1] - st.lamSens) * Math.min(1, dt / L.tau);

      // 6. Égés és nyomaték / combustion and torque (steady model at the instantaneous state)
      let T;
      if (st.fuelCut) {
        const n = st.N / 1000, F = S.fmep;
        const fmep = (F.a + F.b * n + F.c * n * n) * (1 + F.cold * coldness());
        const pmep = (eng.env.baro + 1 - st.MAP) / 100 + 0.004 * n * n;
        T = -(fmep + pmep) * S.disp * 100 / (4 * Math.PI);
        st.r = null; st.kn = -10;
      } else {
        // hidegen a hatásos keverék szegényebb, mint amit a szonda lát / effective mixture is leaner when cold
        st.lamEff = st.lam * (1 + (S.coldVap || 0) * coldness());
        const r = eng.evalPt(st.N, st.MAP, st.adv, st.lamEff * 14.7, st.ci, st.ce, st.lobe);
        st.r = r; st.kn = r.kn;
        T = r.T - r.fmep * S.fmep.cold * coldness() * S.disp * 100 / (4 * Math.PI);
      }
      // égésenkénti szórás (kapcsolható): rossz égésnél a nyomaték ingadozik / optional cycle-to-cycle torque scatter
      if (opts.combNoise && st.r) {
        // égésenként új érték, az égés idejére tartva / a new value per combustion event, held for that event
        st.noiseT = (st.noiseT || 0) - dt;
        if (st.noiseT <= 0) {
          st.noiseT += 120 / Math.max(st.N, 300) / S.cyl;
          let u = 0, v = 0; while (!u) u = rand(); v = rand();
          st.noiseZ = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        }
        // a szórás az indikált (égésből jövő) nyomatékra vonatkozik / scatter applies to indicated torque
        T += st.r.imep * S.disp * 100 / (4 * Math.PI) * st.r.cov / 100 * st.noiseZ;
      }
      st.T = T; st.P = T * st.N / 9549;

      // 7. Kopogási események / knock events: égésenként valószínűség a kopogási határ túllépéséből
      st.knockLevel = 0;
      if (st.kn > -1) {
        const events = st.N / 120 * S.cyl * dt;
        const p = clamp(0.1 + 0.25 * st.kn, 0, 1);
        const exp = events * p;
        let k = Math.floor(exp); if (rand() < exp - k) k++;
        if (k > 0) { st.knockCount += k; st.knockLevel = Math.max(0, st.kn) + 1; }
      }

      // 7b. Katalizátor és HC-kibocsátás / catalyst temperature and HC
      if (S.cat) {
        const egt = st.r ? st.r.egt : 200;
        const q = 0.5 * st.airTrue * 1.1 * (egt - st.catT) - 0.3 * (st.catT - st.amb); // W
        st.catT += q / S.cat.C * dt;
        const eff = clamp((st.catT - S.cat.light) / (S.cat.full - S.cat.light), 0, 0.97);
        const le = st.lamEff || st.lam;
        // nyers HC: hidegen, dúsan és égéskimaradáskor több / raw HC: more when cold, rich or misfiring
        const cov = st.r ? st.r.cov : 0;
        const raw = st.fuelCyl * 1000 * (0.015 + 0.04 * coldness() + 0.12 * Math.max(0, 0.95 - le) + 0.02 * Math.max(0, cov - 5));
        st.hcRaw = raw; st.catEff = eff;
        st.hc += raw * (1 - eff) * dt; // mg
      }

      // 8. Hő / coolant temperature
      const H = S.thermal;
      const heat = st.fuelCyl * 44 * H.toCoolant; // kW
      const cool = (st.ect > H.thermostat ? H.open * (st.ect - H.thermostat) : 0) + H.ambient * (st.ect - st.amb);
      st.ect += (heat - cool) / H.C * dt;

      // 9. Fordulat / engine speed
      if (st.mode === 'dyno') {
        const dN = clamp(st.Ntarget - st.N, -st.dynoRate * dt, st.dynoRate * dt);
        st.N += dN;
      } else if (st.mode === 'free') {
        // terhelőnyomaték: generátor, klíma, szervó / load torque from accessories
        st.N += (T - (st.loadT || 0)) / S.inertia * dt * 60 / (2 * Math.PI);
        if (st.N < 380) st.stalled = true; // lefulladt / stalled
        st.N = Math.max(st.N, 300);
      } else {
        vehicleStep(dt, T);
      }
      return st;
    }

    function vehicleStep(dt, T) {
      const wr = wheelN(st.v, st.gear);
      let drive = true; st.slip = false;
      let N;
      if (wr < 1000) {
        // indulás csúszó kuplunggal / launch with slipping clutch
        if (st.pedal < 0.02) { N = st.N + (S.idle - st.N) * Math.min(1, dt * 3); drive = false; }
        else { N = Math.max(wr, 1000 + 1800 * st.pedal); st.slip = N > wr + 50; }
      } else N = wr;
      st.N = Math.min(N, S.revLimit + 50);
      const Fd = drive ? T * vehRatio(st.gear) * veh.eff / veh.r : 0;
      const ang = Math.atan(st.grade), mg = veh.m * 9.81;
      let Fr = (st.v > 0.1 ? veh.crr * mg * Math.cos(ang) : 0) + 0.5 * 1.2 * veh.cda * st.v * st.v + mg * Math.sin(ang);
      if (st.brake && st.v > 0.1) Fr += 6000;
      const me = veh.m * (1.03 + 0.0012 * Math.pow(vehRatio(st.gear), 2));
      let a = (Fd - Fr) / me;
      if (st.v <= 0.05 && a < 0) { a = 0; st.v = 0; }
      st.v = Math.max(0, st.v + a * dt);
    }

    // Több lépés fix dt-vel / run for a duration with a fixed internal step
    function run(duration, dt = 0.002, onStep) {
      const n = Math.round(duration / dt);
      for (let i = 0; i < n; i++) { step(dt); if (onStep) onStep(st); }
      return st;
    }

    return { st, step, run, eng, ecu };
  }

  // Napló / logger: fix mintavétel, CSV-export / fixed-rate recorder with CSV export
  const LOG_CHANNELS = [
    ['time_s', s => s.t, 3], ['rpm', s => s.N, 0], ['pedal_pct', s => s.pedal * 100, 1], ['tps_pct', s => s.thr * 100, 1],
    ['map_kpa', s => s.mapSens, 1], ['maf_gs', s => s.airTrue, 2], ['lambda', s => s.lamSens, 3],
    ['lambda_true', s => s.lam, 3], ['afr_target', s => s.afrCmd, 2], ['ign_deg', s => s.adv, 1],
    ['cam_in_deg', s => s.ci, 1], ['cam_ex_deg', s => s.ce, 1], ['ect_c', s => s.ect, 1],
    ['knock_count', s => s.knockCount, 0], ['torque_nm', s => s.T, 1], ['power_kw', s => s.P, 1],
    ['speed_kmh', s => s.v * 3.6, 1], ['gear', s => s.gear + 1, 0],
  ];
  function makeLogger(hz = 20, channels = LOG_CHANNELS) {
    const rows = [];
    let next = 0;
    return {
      rows, channels,
      sample(st) {
        if (st.t + 1e-9 < next) return;
        next = st.t + 1 / hz;
        rows.push(channels.map(c => c[1](st)));
      },
      toCSV() {
        const head = channels.map(c => c[0]).join(',');
        return head + '\n' + rows.map(r => r.map((v, i) => v.toFixed(channels[i][2])).join(',')).join('\n') + '\n';
      },
    };
  }

  const API = { makeSim, tableEcu, makeLogger, rng, VEH, LOG_CHANNELS };
  root.EngineSim = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : globalThis);
