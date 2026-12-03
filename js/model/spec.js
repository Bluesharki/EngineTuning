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

  const SPECS = { base };

  root.SPECS = SPECS;
  if (typeof module !== 'undefined' && module.exports) module.exports = { SPECS };
})(typeof self !== 'undefined' ? self : globalThis);
