// Hengerenkénti kopogás és kopogásszabályzó / per-cylinder knock and knock control.
// Minden égésnél: a henger kopogási határa = modellhatár + hengereltolás + ciklusonkénti szórás.
// A szenzor zajt is lát (fordulattal nő); a szabályzó a küszöb fölötti jelre visszaveszi azt az egy hengert.
// Every combustion event: the cylinder's limit = model limit + cylinder offset + cycle-to-cycle scatter.
(function (root) {
  'use strict';

  const req = typeof require === 'function' ? require : null;
  const SIM = root.EngineSim || req('./sim.js');
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  const clamp01 = x => Math.min(1, Math.max(0, x));
  function makeKnock(eng, o = {}) {
    const S = eng.spec, K = S.knockCyl, n = S.cyl;
    const rand = SIM.rng(o.seed == null ? 7 : o.seed);
    const gauss = () => { let u = 0, v = 0; while (!u) u = rand(); v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    // thr: küszöb a háttérzaj szorzójaként (a valódi ECU-k is fordulatfüggő zajszinthez mérnek) / threshold as a multiple of background noise
    const ctrl = Object.assign({ on: true, step: 2, recover: 1, delay: 0.6, thr: 1.7, maxRet: 12 }, o.ctrl);
    const kn = {
      ctrl, cyl: n,
      retard: new Array(n).fill(0), lastT: new Array(n).fill(-9),
      real: new Array(n).fill(0), det: new Array(n).fill(0), falseDet: new Array(n).fill(0),
      events: [], // [t, henger, jel, valódi?] az utolsó néhány másodpercből / recent events for plotting
      acc: 0, idx: 0, total: 0,
      meanRetard() { return kn.retard.reduce((a, b) => a + b, 0) / n; },
      // dt alatti égések lefuttatása; advBase: a tábla gyújtása, kl: a modell kopogási határa ennél a munkapontnál
      update(st, dt, advBase, kl) {
        kn.acc += st.N / 120 * n * dt;
        const noiseLvl = K.noise + K.noiseN * st.N / 1000;
        while (kn.acc >= 1) {
          kn.acc -= 1;
          const c = S.firing[kn.idx++ % n] - 1;
          const adv = advBase - kn.retard[c];
          const klc = kl + K.offset[c] + K.sigma * gauss();
          const inten = Math.max(0, adv - klc);
          const signal = noiseLvl * (0.5 + rand()) + K.gain * inten * (0.7 + 0.6 * rand());
          // szelepzaj: magas fordulaton néha a küszöb fölé ugrik, és az ECU kopogásnak veszi (o.valveNoise)
          // valve noise: at high rpm it sometimes crosses the threshold and the ECU takes it for knock
          const vn = o.valveNoise ? clamp01((st.N / S.revLimit - 0.7) / 0.3) * 0.006 : 0;
          const valve = vn && rand() < vn ? noiseLvl * (1.2 + 0.8 * rand()) : 0;
          const sig = signal + valve;
          const real = inten > 0.4, det = sig / noiseLvl > ctrl.thr;
          kn.lastSig = sig / noiseLvl;
          kn.total++;
          if (real) kn.real[c]++;
          if (det) { kn.det[c]++; if (!real) kn.falseDet[c]++; }
          if (det && ctrl.on) { kn.retard[c] = Math.min(ctrl.maxRet, kn.retard[c] + ctrl.step); kn.lastT[c] = st.t; }
          if (real || det) kn.events.push([st.t, c, sig / noiseLvl, real, det]);
        }
        for (let c = 0; c < n; c++) if (st.t - kn.lastT[c] > ctrl.delay) kn.retard[c] = Math.max(0, kn.retard[c] - ctrl.recover * dt);
        while (kn.events.length && kn.events[0][0] < st.t - 12) kn.events.shift();
      },
      reset() { kn.retard.fill(0); kn.lastT.fill(-9); kn.real.fill(0); kn.det.fill(0); kn.falseDet.fill(0); kn.events.length = 0; kn.total = 0; },
    };
    return kn;
  }

  // ECU-burkoló: a táblás ECU gyújtásából levonja a kopogás-visszavételt / ECU wrapper applying the mean retard
  function withKnock(ecu, kn, extra) {
    return Object.assign({}, ecu, {
      cmd(st) { const c = ecu.cmd(st); c.advBase = c.adv + (extra ? extra() : 0); st.advBase = c.advBase; c.adv = c.advBase - kn.meanRetard(); return c; },
      fuel: ecu.fuel,
    });
  }

  const API = { makeKnock, withKnock };
  root.EngineKnock = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : globalThis);
