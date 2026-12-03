// Hardver: injektorok és szívó-/kipufogó-rezonancia / hardware: injectors and intake/exhaust resonance
(function (root) {
  'use strict';

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const RHO = 0.74; // benzin sűrűsége, g/cm³ / fuel density

  /*
   * Injektor / injector: { flow (cm³/min 3 bar-on), dead (holtidő 14 V-on, ms), slope (ms/V, negatív: kisebb feszültségen hosszabb) }
   * Az ECU a saját injektor-adataival számol nyitási időt; a valódi injektor a sajátjaival adagol.
   */
  const deadAt = (inj, V) => inj.dead + inj.slope * (V - 14);
  const gPerMs = inj => inj.flow * RHO / 60000; // g/ms
  // Nyitási idő az ECU adataival / pulse width from the ECU's injector data
  function pulse(massMg, ecuInj, V) { return massMg / 1000 / gPerMs(ecuInj) + deadAt(ecuInj, V); }
  // Valóban befecskendezett tömeg / mass actually delivered by the real injector, mg
  function delivered(pw, realInj, V) {
    const open = pw - deadAt(realInj, V);
    if (open <= 0) return 0;
    // rövid impulzus: a tű még nem nyílt ki teljesen, kevesebbet ad / short pulse: needle not fully open
    const lin = realInj.linear || 0.9;
    const f = open >= lin ? 1 : 0.55 + 0.45 * open / lin;
    return open * gPerMs(realInj) * f * 1000;
  }
  // Keverékhiba egy munkapontban / mixture error at one operating point (a fuel mass per injection)
  function mixError(massMg, ecuInj, realInj, V) {
    const pw = pulse(massMg, ecuInj, V), got = delivered(pw, realInj, V);
    return { pw, got, err: massMg / Math.max(1e-6, got) - 1, short: pw - deadAt(realInj, V) < (realInj.linear || 0.9) }; // err > 0: szegény / lean
  }

  /*
   * Rezonancia / resonance. A szívócső hossza a hangolt fordulatot tolja (rövidebb cső → magasabb fordulat).
   * Az alapmotor VE-görbéje 400 mm-es szívócsővel és 750 mm-es leömlővel készült; a módosítás ehhez képest számol.
   * The base VE curve already contains a 400 mm runner and 750 mm primaries; changes are relative to that.
   */
  const RES = { inL0: 400, inN0: 4800, inA: 0.07, exL0: 750, exN0: 5200, exA: 0.035 };
  const bump = (N, Nt, a) => a * Math.exp(-Math.pow((N - Nt) / (0.32 * Nt), 2)) - 0.4 * a * Math.exp(-Math.pow((N - 0.72 * Nt) / (0.12 * Nt), 2));
  const tunedIn = L => RES.inN0 * RES.inL0 / L;
  const tunedEx = L => RES.exN0 * RES.exL0 / L;
  function resonance(N, inL, exL) {
    return (bump(N, tunedIn(inL), RES.inA) - bump(N, RES.inN0, RES.inA)) + (bump(N, tunedEx(exL), RES.exA) - bump(N, RES.exN0, RES.exA));
  }
  // VE-szorzó egy beállításhoz; vis: változó szívócső { short, long, switchN } / VE multiplier, optional variable intake
  function veMod(o) {
    return N => {
      const L = o.vis ? (N < o.vis.switchN ? o.vis.long : o.vis.short) : o.inL;
      return 1 + resonance(N, L, o.exL);
    };
  }
  // Hol jár a visszavert hullám a szívóütemben (fok a szelepnyitás után) / where the reflected wave arrives, deg after IVO
  const waveArrival = (N, L) => 220 * N / tunedIn(L);

  const API = { pulse, delivered, mixError, deadAt, gPerMs, RHO, resonance, veMod, tunedIn, tunedEx, waveArrival, RES, clamp };
  root.EngineHw = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : globalThis);
