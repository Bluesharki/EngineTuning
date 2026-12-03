// Logelemző / log analyser: a mintákat a tábla celláihoz rendeli, és VE-korrekciót javasol.
// Maps log samples to table cells and suggests VE corrections:
//   korrekció = mért lambda / cél-lambda × (1 + STFT + LTFT)
(function (root) {
  'use strict';

  const req = typeof require === 'function' ? require : null;
  const EM = root.EngineModel || req('../model/engine.js');
  const { axPos } = EM;

  // Lineáris interpoláció egy oszlopban adott időpontra / value of a column at time t
  function at(rows, ti, ci, t) {
    let lo = 0, hi = rows.length - 1;
    if (t <= rows[0][ti]) return rows[0][ci];
    if (t >= rows[hi][ti]) return rows[hi][ci];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rows[m][ti] <= t) lo = m; else hi = m; }
    const a = rows[lo], b = rows[hi], f = (t - a[ti]) / (b[ti] - a[ti]);
    return a[ci] + (b[ci] - a[ci]) * f;
  }

  /*
   * analyze(log, axes, opts)
   *   log: { rows, idx }  (idx: oszlopnév → index; kell: time_s, rpm, map_kpa, lambda, lambda_target; ha van: stft_pct, ltft_pct, fuel_cut, ect_c)
   *   axes: { rax, max }
   *   opts: { delay (s), steady (bool), decel (zárt pedálos lassítás kizárása), settle (s nyugalom a minta előtt), dmap (kPa/s), drpm (1/min/s), ectMin (°C), minW }
   * → { cells[mi][ri] = { w, corr, sd, n }, used, total, rms }
   */
  function analyze(log, axes, o = {}) {
    const opt = Object.assign({ delay: 0.15, steady: true, settle: 0.5, decel: true, dmap: 25, drpm: 600, ectMin: 70, minW: 2 }, o);
    const X = log.idx, rows = log.rows, R = axes.rax, M = axes.max;
    const has = k => X[k] != null;
    const cells = M.map(() => R.map(() => ({ sw: 0, swc: 0, swc2: 0, n: 0 })));
    let used = 0, sumE2 = 0, sumW = 0;
    for (let i = 1; i < rows.length - 1; i++) {
      const r = rows[i], t = r[X.time_s], N = r[X.rpm], MAP = r[X.map_kpa];
      if (opt.filter && !opt.filter(r, X)) continue; // pl. csak a nagy bütyökös sorok / e.g. high-cam rows only
      if (has('fuel_cut') && r[X.fuel_cut]) continue;
      if (has('ect_c') && r[X.ect_c] < opt.ectMin) continue;
      if (N < 600) continue;
      // zárt pedálos lassítás: lekapcsolás, falfilm-kiürülés, nem mérhető / closed-pedal overrun
      const tpsCol = has('tps_pct') ? X.tps_pct : has('pedal_pct') ? X.pedal_pct : null;
      if (opt.decel && tpsCol != null && r[tpsCol] < 1 && N > 1200) continue;
      // állandósult állapot a minta előtt és a kiolvasott lambda idejéig / steady from just before the sample
      // until the moment whose lambda we read (t + delay)
      if (opt.steady) {
        const ta = t - opt.settle, tb = t + opt.delay + 0.05, span = tb - ta;
        let lo = Infinity, hi = -Infinity, nlo = Infinity, nhi = -Infinity, cut = 0;
        for (let k = i; k >= 0 && rows[k][X.time_s] >= ta; k--) { const q = rows[k]; lo = Math.min(lo, q[X.map_kpa]); hi = Math.max(hi, q[X.map_kpa]); nlo = Math.min(nlo, q[X.rpm]); nhi = Math.max(nhi, q[X.rpm]); if (has('fuel_cut')) cut += q[X.fuel_cut]; }
        for (let k = i + 1; k < rows.length && rows[k][X.time_s] <= tb; k++) { const q = rows[k]; lo = Math.min(lo, q[X.map_kpa]); hi = Math.max(hi, q[X.map_kpa]); nlo = Math.min(nlo, q[X.rpm]); nhi = Math.max(nhi, q[X.rpm]); if (has('fuel_cut')) cut += q[X.fuel_cut]; }
        if (cut || hi - lo > opt.dmap * span || nhi - nlo > opt.drpm * span) continue;
      }
      // a szonda késése miatt a lambdát később olvassuk ki / read lambda later to undo sensor delay
      const lam = at(rows, X.time_s, X.lambda, t + opt.delay);
      const lamT = r[X.lambda_target];
      const trim = (has('stft_pct') ? r[X.stft_pct] : 0) / 100 + (has('ltft_pct') ? r[X.ltft_pct] : 0) / 100;
      if (!(lam > 0.5 && lam < (opt.maxLam || 2))) continue; // lekapcsolás körüli sorok / rows around fuel cut
      // ha a cél időközben változott (pl. dúsítás), kihagyjuk / skip when the target changed meanwhile
      if (Math.abs(at(rows, X.time_s, X.lambda_target, t + opt.delay) - lamT) > 0.01) continue;
      const corr = lam / lamT * (1 + trim);
      const [r0, r1, fr] = axPos(R, N), [m0, m1, fm] = axPos(M, MAP);
      for (const [mi, ri, w] of [[m0, r0, (1 - fr) * (1 - fm)], [m0, r1, fr * (1 - fm)], [m1, r0, (1 - fr) * fm], [m1, r1, fr * fm]]) {
        if (w < 1e-6) continue;
        const c = cells[mi][ri]; c.sw += w; c.swc += w * corr; c.swc2 += w * corr * corr; c.n++;
      }
      used++; sumE2 += (corr - 1) * (corr - 1); sumW++;
    }
    const out = cells.map(row => row.map(c => {
      if (c.sw <= 0) return { w: 0, corr: null, sd: null, n: 0 };
      const m = c.swc / c.sw;
      return { w: c.sw, corr: m, sd: Math.sqrt(Math.max(0, c.swc2 / c.sw - m * m)), n: c.n };
    }));
    return { cells: out, used, total: rows.length, rms: sumW ? Math.sqrt(sumE2 / sumW) : null, opt };
  }

  /*
   * VE-tábla MAF-naplóból (MAF → speed density átálláshoz) / VE table from a MAF log
   * VE = mért levegő / (levegősűrűség · lökettérfogat · n/120 · MAP/100). Ugyanazokkal a szűrőkkel, mint az analyze().
   * o: { disp (l), iat (°C) }
   */
  function veFromMaf(log, axes, o) {
    const X = log.idx, rows = log.rows, R = axes.rax, M = axes.max;
    const opt = Object.assign({ settle: 0.5, dmap: 25, drpm: 600, ectMin: 70, iat: 30 }, o);
    const dens = 1.204 * 293 / (opt.iat + 273);
    const cells = M.map(() => R.map(() => ({ sw: 0, sv: 0 })));
    for (let i = 1; i < rows.length - 1; i++) {
      const r = rows[i], t = r[X.time_s], N = r[X.rpm], MAP = r[X.map_kpa];
      if (N < 600 || (X.fuel_cut != null && r[X.fuel_cut]) || (X.ect_c != null && r[X.ect_c] < opt.ectMin)) continue;
      let lo = Infinity, hi = -Infinity;
      for (let k = i; k >= 0 && rows[k][X.time_s] >= t - opt.settle; k--) { lo = Math.min(lo, rows[k][X.map_kpa]); hi = Math.max(hi, rows[k][X.map_kpa]); }
      if (hi - lo > opt.dmap * opt.settle) continue;
      const ve = r[X.maf_gs] / (dens * opt.disp * N / 120 * MAP / 100);
      const [r0, r1, fr] = axPos(R, N), [m0, m1, fm] = axPos(M, MAP);
      for (const [mi, ri, w] of [[m0, r0, (1 - fr) * (1 - fm)], [m0, r1, fr * (1 - fm)], [m1, r0, (1 - fr) * fm], [m1, r1, fr * fm]]) {
        if (w < 1e-6) continue; cells[mi][ri].sw += w; cells[mi][ri].sv += w * ve;
      }
    }
    return cells.map(row => row.map(c => ({ w: c.sw, ve: c.sw > 0 ? c.sv / c.sw : null })));
  }
  // Hiányzó cellák kitöltése a legközelebbi ismert értékekből / fill empty cells from the nearest known ones
  function fillTable(cells, minW, fallback) {
    const H = cells.length, W = cells[0].length;
    const known = []; cells.forEach((row, mi) => row.forEach((c, ri) => { if (c.w >= minW) known.push([mi, ri, c.ve]); }));
    return cells.map((row, mi) => row.map((c, ri) => {
      if (c.w >= minW) return c.ve;
      if (!known.length) return fallback;
      let s = 0, n = 0;
      for (const [a, b, v] of known) { const d2 = (a - mi) ** 2 + (b - ri) ** 2, w = 1 / (d2 * d2); s += w * v; n += w; }
      return s / n;
    }));
  }

  // Korrekciók alkalmazása / apply corrections to a VE table (only cells with enough weight)
  function applyCorrections(ve, res, minW = 2, strength = 1) {
    return ve.map((row, mi) => row.map((v, ri) => {
      const c = res.cells[mi][ri];
      return c.w >= minW && c.corr != null ? v * (1 + (c.corr - 1) * strength) : v;
    }));
  }

  // Simítás: 3×3 súlyozott átlag / 3×3 weighted smoothing
  function smooth(t) {
    return t.map((row, mi) => row.map((v, ri) => {
      let s = 0, n = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const x = mi + a, y = ri + b;
        if (x < 0 || y < 0 || x >= t.length || y >= row.length) continue;
        const w = a || b ? 1 : 4; s += t[x][y] * w; n += w;
      }
      return s / n;
    }));
  }

  // CSV beolvasása / parse CSV (vessző, pontosvessző vagy tab; tizedesvessző is)
  function parseCSV(text) {
    const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim());
    const first = lines[0];
    const sep = [',', ';', '\t'].map(s => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const head = first.split(sep).map(h => h.trim().replace(/^"|"$/g, ''));
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const cells = lines[i].split(sep).map(c => parseFloat(c.trim().replace(/^"|"$/g, '').replace(sep === ',' ? /$^/ : ',', '.')));
      if (cells.length === head.length && cells.some(v => !isNaN(v))) rows.push(cells);
    }
    return { head, rows };
  }

  const API = { analyze, applyCorrections, smooth, parseCSV, at, veFromMaf, fillTable };
  root.LogAnalyze = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : globalThis);
