// EngineSpec: egy motor összes modellparamétere / all model parameters of one engine.
// A "base" a tanfolyam 2,0 literes motorja; minden együttható a js/engine.js képleteiből jön, így a két modell
// stacionárius állapotban pontosan ugyanazt adja (tools/check-model.mjs ellenőrzi).
// "base" is the course's 2.0 L engine; coefficients are lifted from js/engine.js so both models agree at steady state.
(function (root) {
  'use strict';

  const base = {
    id: 'base',
    name: '2.0 R4 (alap tanfolyam)',
    // Geometria / geometry
    cyl: 4, bore: 86, stroke: 86, cr: 11.0, firing: [1, 3, 4, 2],
    disp: 2.0,                 // névleges lökettérfogat, liter (a nyomatékképlet ezt használja) / nominal displacement, L
    idle: 850, redline: 7500, revLimit: 7700,
    inertia: 0.15,             // forgó tömegek, kg·m² / rotating inertia
    // Légzés / breathing: VE-görbe bütyökprofilonként (most egy profil) / VE curve per cam lobe (one lobe for now)
    ve: { lobes: [{ base: 0.80, amp: 0.19, peak: 4800, width: 2600 }] },
    // Vezérlés / cam phasing: optimum = o0 + o1 · fordulat/1000, a tartományon belül
    cam: {
      in: { min: 0, max: 50, o0: 44, o1: -6, q: 0.00011 },
      ex: { min: 0, max: 40, o0: 6, o1: 2.2, q: 0.00008 },
      rate: 120,               // beavatkozó sebessége, °/s / actuator slew rate
    },
    egr: { k0: 0.03, k: 0.0042, max: 0.45 },
    // Fojtás / throttle: átfolyás = K · A(p) · sqrt(100² − MAP²), A(p) = leak + 1 − cos(p·π/2)
    throttle: { K: 44, leak: 0.0015, tau: 0.03, mapMin: 20 }, // az alap tanfolyamban 0,0045; alapjáraton ez túl sok levegő / 0.0045 in the basics, too much air at idle
    manifold: { k: 6 },        // töltődési együttható, 1/s; nagyobb = kisebb szívócső / filling gain, larger = smaller plenum
    // Égés / combustion
    mbt: { a: 12, b: 18, nc: 2500, load: 18, egr: 40, lean: 30, rich: 12 },
    knock: { base: 54, load: 52, rpm: 4.0, oct: 1.5, rich: 22, iat: 0.15, cin: 0.08, egr: 30 },
    cov: { base: 1.2, egr: 95, lean: 25, idleN: 1100 },
    imepK: 14.6,
    fmep: { a: 0.75, b: 0.1, c: 0.012, cold: 0.6 },
    // Tranziensek / transients
    film: { X: 0.15, Xmap: 0.2, tau: 0.1, tauN: 0.25, coldX: 0.7, coldTau: 1.5 },
    // Kopogás hengerenként: az ECU-s kopogási határhoz képest (°), ciklusonkénti szórás, szenzorzaj
    // per-cylinder knock: offset from the model's knock limit (°), cycle-to-cycle spread, sensor noise
    knockCyl: { offset: [0.4, -0.5, -0.8, 0.2], sigma: 0.8, noise: 0.35, noiseN: 0.12, gain: 0.7 },
    lambdaSensor: { delay: 0.04, cycles: 2, tau: 0.08 },
    mapSensor: { tau: 0.004 },
    // Hidegen a benzin egy része nem párolog el időben: a hatásos keverék szegényebb / cold: part of the fuel does not vaporise
    coldVap: 0.25,
    // Katalizátor / catalyst: hőkapacitás J/K, begyulladás és teljes hatásfok °C-ban
    cat: { C: 150, light: 250, full: 400 },
    // Hő / thermal
    thermal: { C: 30, toCoolant: 0.3, thermostat: 90, open: 8.0, ambient: 0.05 },
  };

  // ---- IV. rész: valódi motorok / part IV: real engines ----
  // A geometria és a csúcsértékek forrásból (lásd a tervdokumentumot); a görbék alakja és a többi együttható
  // a modellhez kalibrált becslés. Geometry and peak figures are sourced; curve shapes are calibrated estimates.
  const RAX = top => { const a = [800, 1200, 1600, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500]; return a.filter(n => n < top - 100).concat([top]); };
  const derive = (o) => {
    const s = JSON.parse(JSON.stringify(base));
    for (const k of Object.keys(o)) s[k] = (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) && s[k] && typeof s[k] === 'object') ? Object.assign(s[k], o[k]) : o[k];
    return s;
  };
  // Honda K20A2 (Acura RSX Type-S 2002–04): 86 × 86 mm, 11,0:1, 200 hp / 7400, 193 Nm / 6000, piros mező 7900, korlát 8250
  const k20 = derive({
    id: 'k20', name: 'Honda K20A2', cyl: 4, bore: 86, stroke: 86, cr: 11.0, firing: [1, 3, 4, 2], disp: 1.998,
    idle: 800, redline: 7900, revLimit: 8250, rax: RAX(8250),
    // két bütyökprofil: 0 = kicsi (alul), 1 = nagy (VTEC) / two cam lobes
    ve: { lobes: [{ base: 0.76, amp: 0.20, peak: 4800, width: 3500 }, { base: 0.45, amp: 0.545, peak: 6400, width: 3500 }] },
    vtec: { on: 5500, off: 5300, minMap: 70 }, // a két görbe metszéspontja ebben a modellben / crossover in this model
    cam: { in: { min: 0, max: 50, o0: 40, o1: -4.5, q: 0.00011 }, ex: { min: 0, max: 0, o0: 0, o1: 0, q: 0 } },
    imepK: 15.25, fmep: { a: 0.72, b: 0.09, c: 0.008, cold: 0.6 },
    knock: { base: 56, rpm: 3.6 },
  });
  // Mazda MX-5 NB2 (BP-Z3, 2001–05): 83 × 85 mm, 1839 cm³, 10,0:1, 146 hp / 7000, 168 Nm / 5000, szívóoldali S-VT, gyárilag MAF
  const nb = derive({
    id: 'nb', name: 'Mazda BP-Z3', cyl: 4, bore: 83, stroke: 85, cr: 10.0, firing: [1, 3, 4, 2], disp: 1.839,
    idle: 850, redline: 7000, revLimit: 7200, rax: RAX(7200),
    ve: { lobes: [{ base: 0.741, amp: 0.248, peak: 5330, width: 2600 }] },
    cam: { in: { min: 0, max: 40, o0: 36, o1: -5, q: 0.00011 }, ex: { min: 0, max: 0, o0: 0, o1: 0, q: 0 } },
    imepK: 14.22, fmep: { c: 0.010 }, knock: { base: 58 },
    load: 'maf',
  });
  // BMW S54B32 (E46 M3): 87 × 91 mm, 3246 cm³, 11,5:1, 343 LE / 7900, 365 Nm / 4900, 8000-es korlát, dupla VANOS, 6 egyedi pillangó
  const s54 = derive({
    id: 's54', name: 'BMW S54B32', cyl: 6, bore: 87, stroke: 91, cr: 11.5, firing: [1, 5, 3, 6, 2, 4], disp: 3.246,
    idle: 850, redline: 8000, revLimit: 8000, rax: RAX(8000), inertia: 0.22,
    ve: { lobes: [{ base: 0.75, amp: 0.266, peak: 5200, width: 3997 }] },
    cam: { in: { min: 0, max: 60, o0: 50, o1: -6, q: 0.0001 }, ex: { min: 0, max: 45, o0: 6, o1: 2.6, q: 0.00008 } },
    throttle: { K: 120, leak: 0.0008, tau: 0.03, mapMin: 20 }, manifold: { k: 30 }, mapNoise: 6,
    imepK: 16.70, fmep: { c: 0.0144 }, knock: { base: 55 },
    itb: true, load: 'itb',
  });
  // GM LS3 (6,2 l V8): 103,25 × 92 mm, 6162 cm³, 10,7:1, 430 hp / 5900, 575 Nm / 4600, tolórudas, VVT nélkül, MAF + VE
  const ls3 = derive({
    id: 'ls3', name: 'GM LS3', cyl: 8, bore: 103.25, stroke: 92, cr: 10.7, firing: [1, 8, 7, 2, 6, 5, 4, 3], disp: 6.162,
    idle: 650, redline: 6600, revLimit: 6600, rax: RAX(6600), inertia: 0.35,
    ve: { lobes: [{ base: 0.65, amp: 0.365, peak: 4600, width: 2728 }] },
    cam: { in: { min: 0, max: 0, o0: 0, o1: 0, q: 0 }, ex: { min: 0, max: 0, o0: 0, o1: 0, q: 0 } },
    egr: { ov: 12 }, // fix átfedés (gyári bütyök) / fixed overlap, stock cam
    imepK: 15.10, fmep: { a: 0.78, b: 0.13, c: 0.0186, cold: 0.6 },
    knock: { base: 52, rpm: 3.0 },
    throttle: { K: 150, leak: 0.0012, tau: 0.03, mapMin: 20 }, manifold: { k: 4 },
    load: 'maf+ve',
  });
  // Mazda MX-5 ND2 (2,0 Skyactiv-G, 2019–): 83,5 × 91,2 mm, 1998 cm³, 13,0:1, 184 LE / 7000, 205 Nm / 4000, korlát 7500, közvetlen befecskendezés
  const nd = derive({
    id: 'nd', name: 'Mazda Skyactiv-G 2.0', cyl: 4, bore: 83.5, stroke: 91.2, cr: 13.0, firing: [1, 3, 4, 2], disp: 1.998,
    idle: 750, redline: 7500, revLimit: 7500, rax: RAX(7500),
    ve: { lobes: [{ base: 0.65, amp: 0.366, peak: 4300, width: 3500 }] },
    cam: { in: { min: 0, max: 50, o0: 42, o1: -5, q: 0.0001 }, ex: { min: 0, max: 40, o0: 8, o1: 2.2, q: 0.00008 } },
    imepK: 16.72, fmep: { c: 0.012 }, knock: { base: 47, rpm: 4.2 },
    film: { X: 0.02, Xmap: 0.02 }, // közvetlen befecskendezés: alig van falfilm / DI: almost no wall film
    di: true,
  });

  const SPECS = { base, k20, nb, s54, ls3, nd };

  root.SPECS = SPECS;
  if (typeof module !== 'undefined' && module.exports) module.exports = { SPECS };
})(typeof self !== 'undefined' ? self : globalThis);
