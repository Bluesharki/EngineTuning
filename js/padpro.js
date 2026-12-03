// Hangolópad Pro (17. fejezet): motorválasztó, táblaszerkesztő, élő fékpad, vezetési kör, naplóelemző, saját CSV.
// Tuning Bench Pro (chapter 17). Registers itself with advanced.js through window.ADV_EXT.
(window.ADV_EXT = window.ADV_EXT || []).push(function (A) {
  'use strict';
  const { $, fmt, sgn, tile, press, rgba, C, tchart, INIT, DRAW, DEMO_ACT, liveLoop, clamp, markDone } = A;
  const LS = 'motor-padpro-v1';
  const NAMES = { k20: 'Honda K20', nb: 'Mazda MX-5 NB', s54: 'BMW S54', ls3: 'GM LS3', nd: 'Mazda MX-5 ND' };

  const S = {
    id: 'k20', B: {}, tb: null, tab: 've', sel: { a: [0, 0], b: [0, 0] }, undo: [],
    sim: null, kn: null, ecu: null, lap: null, csv: null, overlay: true, laps: [], won: {}, lastLap: {}, parts: {},
    shop: false, meter: null, runs: [], sw: null, mseed: 1, exam: {}, buf: [],
  };
  // motorpéldányok: gyári (az alaptérképhez) és a választott alkatrészekkel / stock build for the base map, current build with parts
  function stockB(id) { const k = id + '|stock'; return S.B[k] || (S.B[k] = ProMaps.build(SPECS, id, 1)); }
  function curB() { const p = S.parts[S.id] || ProMaps.STOCK, k = S.id + '|' + ProMaps.partsKey(p); return S.B[k] || (S.B[k] = ProMaps.partsKey(p) === ProMaps.partsKey(ProMaps.STOCK) ? stockB(S.id) : ProMaps.build(SPECS, S.id, 1, p)); }

  // ---- táblák / tables
  function meta(k) {
    const sp = curB().spec;
    return {
      ve: { lab: T("VE"), unit: '%', step: 0.01, dec: 0, scale: 100, lo: 0.4, hi: 1.1 },
      ve1: { lab: T("VE (VTEC-profil)"), unit: '%', step: 0.01, dec: 0, scale: 100, lo: 0.4, hi: 1.1 },
      ign: { lab: T("Gyújtás"), unit: '°', step: 0.5, dec: 1, scale: 1, lo: 0, hi: 50 },
      ign1: { lab: T("Gyújtás (VTEC-profil)"), unit: '°', step: 0.5, dec: 1, scale: 1, lo: 0, hi: 50 },
      afr: { lab: T("Keverék"), unit: 'AFR', step: 0.1, dec: 1, scale: 1, lo: 11.5, hi: 15.5 },
      cin: { lab: T("Szívó vezérlés"), unit: '°', step: 2.5, dec: 1, scale: 1, lo: sp.cam.in.min, hi: sp.cam.in.max },
      cex: { lab: T("Kipufogó vezérlés"), unit: '°', step: 2.5, dec: 1, scale: 1, lo: sp.cam.ex.min, hi: sp.cam.ex.max },
    }[k];
  }
  function tabs() {
    const sp = curB().spec, t = ['ve'];
    if (sp.vtec) t.push('ve1');
    t.push('ign'); if (sp.vtec) t.push('ign1');
    t.push('afr');
    if (sp.cam.in.max > sp.cam.in.min) t.push('cin');
    if (sp.cam.ex.max > sp.cam.ex.min) t.push('cex');
    return t;
  }
  const cloneT = t => t.map(r => r.slice());
  function loadSaved() { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } }
  function save() {
    try { const all = loadSaved(); const t = S.tb; all[S.id] = { exam: S.exam[S.id] != null ? S.exam[S.id] : (all[S.id] || {}).exam, won: S.won[S.id] || {}, parts: S.parts[S.id], injEcu: S.tb.injEcu, ve: t.ve, ign: t.ign, afr: t.afr, cin: t.cin, cex: t.cex, ve1: t.ve1, ign1: t.ign1, vtecOn: t.vtec ? t.vtec.on : null }; localStorage.setItem(LS, JSON.stringify(all)); } catch (e) { }
  }
  function useEngine(id, fresh) {
    S.id = id;
    const st = stockB(id).start, saved = fresh ? null : loadSaved()[id];
    if (!fresh || !S.parts[id]) S.parts[id] = (saved && saved.parts) || Object.assign({}, ProMaps.STOCK);
    S.tb = { rax: st.rax, max: st.max, ve: cloneT(st.ve), ign: cloneT(st.ign), afr: cloneT(st.afr), cin: cloneT(st.cin), cex: cloneT(st.cex) };
    if (st.ve1) { S.tb.ve1 = cloneT(st.ve1); S.tb.ign1 = cloneT(st.ign1); S.tb.vtec = Object.assign({}, st.vtec); }
    if (saved) for (const k of ['ve', 'ign', 'afr', 'cin', 'cex', 've1', 'ign1']) if (saved[k] && S.tb[k] && saved[k].length === S.tb[k].length) S.tb[k] = saved[k];
    if (saved && saved.vtecOn && S.tb.vtec) { S.tb.vtec.on = saved.vtecOn; S.tb.vtec.off = saved.vtecOn - 200; }
    S.won[id] = (fresh ? S.won[id] : saved && saved.won) || S.won[id] || {};
    if (!tabs().includes(S.tab)) S.tab = 've';
    S.undo = []; S.lap = null; S.csv = null; S.laps = []; S.runs = []; S.sw = null;
    S.tb.injEcu = (saved && saved.injEcu) || 1;
    const sp = curB().spec;
    $('pp-rpm').max = sp.revLimit; if (+$('pp-rpm').value > sp.revLimit) $('pp-rpm').value = 3000;
    $('pp-vtecc').hidden = !sp.vtec;
    if (sp.vtec) $('pp-vtec').value = S.tb.vtec.on;
    for (const e of ProMaps.PRO_ENGINES) press($('pp-e-' + e), e === id);
    buildSim(); renderTabs(); renderGrid(); renderLap(); renderCsvMap(); renderGoals(); renderParts(); renderRuns(); renderSweep();
    $('pp-examr').innerHTML = '';
  }

  // ---- élő fékpad / live dyno
  function buildSim() {
    const B = curB();
    S.kn = EngineKnock.makeKnock(B.eng, { valveNoise: true });
    S.ecu = EngineEcu.sdEcu(B.eng, S.tb, { cl: { learn: 0 } });
    S.sim = EngineSim.makeSim(B.eng, { ecu: EngineKnock.withKnock(S.ecu, S.kn), N: +$('pp-rpm').value, pedal: +$('pp-ped').value / 100, mode: 'dyno', dynoRate: 2500 });
    S.meter = EngineDyno.makeMeter(S.mseed++, S.shop);
  }

  // ---- kopogáshallgató / det cans
  // A valódi kopogás az égéstér rezonanciáján cseng: f ≈ 1,84·c / (π·furat), c ≈ 950 m/s a forró gázban.
  // A szenzor téves jelzései (szelepzaj) nem szólnak: amit hallasz, az a valódi kopogás.
  // Real knock rings at the chamber's first mode; false detections are silent.
  const EAR = { flash: 0, ctx: null, on: false, hum: null, humG: null, noiseG: null, bp: null, lastEv: -1, lastStep: 0, heard: [], flagged: [] };
  const knockHz = () => 1.841 * 950 / (Math.PI * curB().spec.bore / 1000);
  function earOn(on) {
    EAR.on = on; press($('pp-ear'), on);
    $('pp-earn').hidden = !on;
    if (on && !EAR.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { EAR.on = false; return; }
      const ctx = EAR.ctx = new AC(), out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination); EAR.out = out;
      // motorzúgás: fűrészfog a gyújtási frekvencián, aluláteresztővel / engine hum at firing frequency
      EAR.hum = ctx.createOscillator(); EAR.hum.type = 'sawtooth';
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
      EAR.humG = ctx.createGain(); EAR.humG.gain.value = 0;
      EAR.hum.connect(lp); lp.connect(EAR.humG); EAR.humG.connect(out); EAR.hum.start();
      // mechanikus zaj: szűrt fehér zaj / mechanical noise: band-passed white noise
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      EAR.bp = ctx.createBiquadFilter(); EAR.bp.type = 'bandpass'; EAR.bp.frequency.value = 2500; EAR.bp.Q.value = 0.7;
      EAR.noiseG = ctx.createGain(); EAR.noiseG.gain.value = 0;
      src.connect(EAR.bp); EAR.bp.connect(EAR.noiseG); EAR.noiseG.connect(out); src.start();
      setInterval(() => { if (EAR.ctx && performance.now() - EAR.lastStep > 300) mute(); }, 250);
    }
    if (EAR.ctx) { if (on) EAR.ctx.resume(); else mute(); }
    EAR.lastEv = S.sim ? S.sim.st.t : -1; EAR.heard = []; EAR.flagged = [];
  }
  function mute() { if (!EAR.ctx) return; const t = EAR.ctx.currentTime; EAR.humG.gain.setTargetAtTime(0, t, 0.05); EAR.noiseG.gain.setTargetAtTime(0, t, 0.05); }
  function ping(amp, delay) {
    const ctx = EAR.ctx, t = ctx.currentTime + delay, f = knockHz() * (0.97 + 0.06 * Math.random());
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.0015); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.035);
    o.connect(g); g.connect(EAR.out); o.start(t); o.stop(t + 0.04);
  }
  function ear() {
    const st = S.sim.st;
    EAR.lastStep = performance.now();
    // számlálók az utolsó 5 s-ra / counters for the last 5 s
    for (const e of S.kn.events) if (e[0] > EAR.lastEv) {
      if (e[3]) EAR.heard.push(e[0]);
      if (e[4]) EAR.flagged.push(e[0]);
      if (EAR.on && e[3]) EAR.flash = performance.now();
      if (EAR.on && EAR.ctx && e[3] && e[0] - EAR.lastEv < 0.2) ping(Math.min(0.5, 0.08 + 0.06 * e[2]), Math.random() * 0.03);
    }
    EAR.lastEv = st.t;
    EAR.heard = EAR.heard.filter(t => t > st.t - 5); EAR.flagged = EAR.flagged.filter(t => t > st.t - 5);
    if (!EAR.on || !EAR.ctx) return;
    const t = EAR.ctx.currentTime, load = clamp(st.mapSens / 100, 0.15, 1), fire = st.N / 120 * curB().spec.cyl;
    EAR.hum.frequency.setTargetAtTime(Math.max(20, fire), t, 0.05);
    EAR.humG.gain.setTargetAtTime(0.06 + 0.12 * load, t, 0.08);
    EAR.noiseG.gain.setTargetAtTime(0.015 + 0.05 * st.N / 8000, t, 0.08);
    EAR.bp.frequency.setTargetAtTime(1500 + st.N / 3, t, 0.1);
  }
  function renderEar() {
    if (!EAR.on) return;
    $('pp-earn').innerHTML = S.shop
      ? `<span class="earl${performance.now() - EAR.flash < 160 ? ' on' : ''}"></span>` + T("Kopogáshallgató ({0} kHz) · ECU-jelzés az utolsó 5 s-ban: {1}", fmt(knockHz() / 1000, 1), EAR.flagged.length)
      : T("Kopogáshallgató ({0} kHz) · utolsó 5 s: hallható kopogás {1}, ECU-jelzés {2}", fmt(knockHz() / 1000, 1), EAR.heard.length, EAR.flagged.length);
  }

  // ---- fékpados mérések / dyno measurements
  const RUN_COL = () => [C.ign, C.afr, C.cam, C.exh, C.warn];
  function dynoRun() {
    const B = curB(), pts = EngineDyno.run(B, S.tb, { noisy: S.shop, seed: S.mseed++ });
    S.runs.push({ pts, n: (S.runs.length ? S.runs[S.runs.length - 1].n : 0) + 1, parts: ProMaps.partsKey(S.parts[S.id]) });
    if (S.runs.length > 5) S.runs.shift();
    renderRuns();
  }
  // Műhely mód: kézi söprés. A hangoló a kurzor cellájában lépteti a gyújtást, megvárja, amíg a nyomaték beáll, és rögzíti a pontot.
  // Workshop mode: manual sweep. Step the spark in the cursor cell, let torque settle, record the point.
  function recordPoint() {
    const st = S.sim.st, b = S.buf; if (b.length < 5) return;
    const T0 = b.reduce((a, r) => a + r[1], 0) / b.length, adv = b.reduce((a, r) => a + r[2], 0) / b.length;
    const det = S.kn.events.filter(e => e[4] && e[0] > st.t - 1).length;
    const N = st.N, M = st.mapSens, w = S.sw;
    if (!w || !w.manual || Math.abs(w.N - N) > 150 || Math.abs(w.map - M) > 4) S.sw = { manual: true, N: Math.round(N / 50) * 50, map: M, pedal: st.pedal, pts: [] };
    const ret = S.kn.meanRetard();
    S.sw.pts.push({ adv, T: T0, det, ret, knock: det >= 2 || ret > 0.5 });
    S.sw.pts.sort((a, b) => a.adv - b.adv);
    renderSweep();
  }
  function sparkSweep() {
    if (S.shop) return recordPoint();
    const B = curB(), N = +$('pp-rpm').value, pedal = +$('pp-ped').value / 100;
    const pts = EngineDyno.sweep(B, S.tb, { N, pedal, from: -4, to: 12, noisy: S.shop, seed: S.mseed++ });
    S.sw = { N, pedal, pts, map: pts[0].map };
    renderSweep();
  }
  function renderRuns() {
    const cv = $('pp-runcv'); if (!cv || !S.tb) return;
    const B = curB(), cols = RUN_COL();
    const from = Math.max(1500, B.spec.idle + 700), to = B.spec.revLimit - 100;
    const tq = [], pw = [];
    S.runs.forEach((r, i) => {
      const last = i === S.runs.length - 1, c = cols[(r.n - 1) % cols.length];
      tq.push({ pts: r.pts.map(p => [p.N, p.T]), color: c, w: last ? 2.4 : 1.4, alpha: last ? 1 : 0.7 });
      pw.push({ pts: r.pts.map(p => [p.N, p.P]), color: c, w: last ? 2.4 : 1.4, alpha: last ? 1 : 0.7 });
    });
    let ideal = null;
    if (!S.shop) {
      const wc = ProMaps.wotCurve(B, B.ideal);
      ideal = B.ideal.rax.filter(N => N >= 1500).map((N, i) => [N, wc[i].T]).filter(([N]) => N >= from - 100 && N <= to + 100);
      tq.unshift({ pts: ideal, color: C.muted, dash: [5, 4], w: 1.5 });
      pw.unshift({ pts: ideal.map(([N, T]) => [N, T * N / 9549]), color: C.muted, dash: [5, 4], w: 1.5 });
    }
    const all = S.runs.flatMap(r => r.pts).concat(ideal ? ideal.map(([N, T]) => ({ N, T, P: T * N / 9549 })) : []);
    const tMin = all.length ? Math.min(...all.map(p => p.T)) : 100;
    const tMax = all.length ? Math.max(...all.map(p => p.T)) : 200, pMax = all.length ? Math.max(...all.map(p => p.P)) : 100;
    const lr = S.runs[S.runs.length - 1];
    const dots = lr ? lr.pts.filter(p => p.knock).map(p => ({ t: p.N, v: p.T, color: C.bad })) : [];
    tchart(cv, {
      t0: from, t1: to, xunit: '',
      lanes: [
        { label: T("Nyomaték, Nm"), h: 3, y0: Math.floor(tMin * 0.9 / 10) * 10, y1: Math.ceil(tMax * 1.06 / 10) * 10, series: tq, dots },
        { label: T("Teljesítmény, kW"), h: 2, y0: 0, y1: Math.ceil(pMax * 1.1 / 10) * 10, series: pw },
      ],
    });
    $('pp-runleg').innerHTML = (S.runs.length ? S.runs.map(r => {
      const pk = r.pts.reduce((a, p) => p.T > a.T ? p : a, r.pts[0]), pp = r.pts.reduce((a, p) => p.P > a.P ? p : a, r.pts[0]);
      return `<span><i style="background:${cols[(r.n - 1) % cols.length]}"></i>${T("{0}. futás: {1} Nm @ {2}, {3} kW @ {4}", r.n, fmt(pk.T, 0), pk.N, fmt(pp.P, 0), pp.N)}</span>`;
    }).join('') : `<span>${T("Még nincs futás. A futás teljes gázon, másodpercenként 500/min-es gyorsítással méri végig a fordulattartományt.")}</span>`) +
      (ideal ? `<span><i style="background:${C.muted}"></i>${T("súgó: elérhető nyomaték")}</span>` : '') +
      (dots.length ? `<span style="color:var(--bad)">● ${T("kopogásjelzés a legutóbbi futásban")}</span>` : '');
  }
  function renderSweep() {
    const cv = $('pp-swcv'), w = S.sw;
    $('pp-swwrap').hidden = !w; if (!w) return;
    if (w.manual) return renderManual();
    const ts = w.pts.map(p => p.T), a0 = w.pts[0].adv, a1 = w.pts[w.pts.length - 1].adv;
    const kn = w.pts.filter(p => p.knock);
    tchart(cv, {
      t0: Math.floor(a0) - 0.5, t1: Math.ceil(a1) + 0.5, xunit: '°',
      lanes: [{ label: T("Nyomaték, Nm · gyújtás, fok"), h: 1, y0: Math.floor(Math.min(...ts) * 0.98), y1: Math.ceil(Math.max(...ts) * 1.01), series: [{ pts: w.pts.map(p => [p.adv, p.T]), color: C.ign, marks: true }], dots: kn.map(p => ({ t: p.adv, v: p.T, color: C.bad })) }],
    });
    const last = w.pts[w.pts.length - 1];
    let txt = T("{0}/min, {1}% pedál, {2} kPa: {3} lépés, 1°-onként.", w.N, Math.round(w.pedal * 100), fmt(w.map, 0), w.pts.length) + ' ' +
      (kn.length ? T("{0}°-nál kopogás jött, ott a söprés megállt. Ettől az értéktől vegyél vissza 2–3°-ot.", fmt(last.adv, 1)) : T("Kopogás nem jött. Ahol a görbe ellaposodik, ott az MBT; onnan feljebb már nem nő a nyomaték.")) + ' ' +
      T("A táblában a kurzor cellája a mért pont.");
    if (!S.shop && last.mbt != null) txt += ' ' + T("Súgó: MBT {0}°, kopogási határ {1}°.", fmt(last.mbt, 1), fmt(last.kl, 1));
    $('pp-swnote').textContent = txt;
  }
  function renderManual() {
    const w = S.sw, ts = w.pts.map(p => p.T), kn = w.pts.filter(p => p.knock);
    const a0 = Math.min(...w.pts.map(p => p.adv)), a1 = Math.max(...w.pts.map(p => p.adv));
    tchart($('pp-swcv'), {
      t0: Math.floor(Math.min(a0, (a0 + a1) / 2 - 3)) - 1, t1: Math.ceil(Math.max(a1, (a0 + a1) / 2 + 3)) + 1, xunit: '°',
      lanes: [{ label: T("Nyomaték, Nm · gyújtás, fok"), h: 1, y0: Math.floor(Math.min(...ts) * 0.98), y1: Math.ceil(Math.max(...ts) * 1.01) + 1, series: [{ pts: w.pts.map(p => [p.adv, p.T]), color: C.ign, marks: true }], dots: kn.map(p => ({ t: p.adv, v: p.T, color: C.bad })) }],
    });
    $('pp-swnote').textContent = T("{0}/min, {1} kPa: {2} rögzített pont. Emeld a kurzor cellájában a gyújtást egy lépéssel, várj 2–3 másodpercet, amíg a nyomaték beáll, és rögzíts új pontot. Ahol a nyomaték már nem nő, ott az MBT; ha kopogásjelzés jön, attól vegyél vissza 2–3°-ot. A fékpad zajos: egy-két Nm még nem különbség.", w.N, fmt(w.map, 0), w.pts.length) +
      (kn.length ? ' ' + T("Kopogásjelzés vagy visszavétel itt: {0}. A pont a tényleges, visszavett gyújtásnál van.", kn.map(p => fmt(p.adv, 1) + '°').join(' · ')) : '');
  }
  function step(dt) {
    if (!S.sim) return;
    const st = S.sim.st, n = Math.max(1, Math.round(dt / 0.002));
    st.pedal = +$('pp-ped').value / 100; st.Ntarget = +$('pp-rpm').value;
    for (let i = 0; i < n; i++) { S.sim.step(0.002); if (st.r) S.kn.update(st, 0.002, st.advBase, st.r.kl); }
    S.meter.step(st, n * 0.002);
    // a tényleges gyújtás, ahogy az ECU naplózza / actual spark as logged
    S.buf.push([st.t, S.meter.T, st.adv]); while (S.buf.length && S.buf[0][0] < st.t - 1) S.buf.shift();
    ear();
    renderLive();
  }
  // ---- műhely mód: mérési bizonytalanság / workshop mode: measurement uncertainty
  function setShop(on) {
    S.shop = !!on; press($('pp-shop'), S.shop);
    $('pp-shopn').textContent = S.shop ? T("Műhely mód: csak azt látod, amit egy valódi hangolószoftver és fékpad mutat.") : T("Tanuló mód: a szimulátor súg (MBT, kopogási határ, elérhető nyomaték).");
    try { const all = loadSaved(); all._shop = S.shop; localStorage.setItem(LS, JSON.stringify(all)); } catch (e) { }
    S.meter = EngineDyno.makeMeter(S.mseed++, S.shop);
    $('pp-sweep').textContent = S.shop ? T("Söprési pont rögzítése") : T("Automatikus gyújtássöprés");
    $('pp-sweepn').textContent = S.shop ? T("Kézi gyújtássöprés, ahogy a műhelyben: a fékpad tartja a fordulatot, te a kurzor cellájában lépteted a gyújtást, és pontonként rögzíted a nyomatékot.") : T("Automatikus söprés, ahogy a gyári kalibrációs motorfékpadokon. A hangolóműhelyekben ezt kézzel csinálják: kapcsold be a műhely módot.");
    S.sw = null; renderSweep();
    liveT = 0; renderLive(); renderGoals(); renderRuns();
  }
  let liveT = 0;
  function renderLive() {
    const st = S.sim.st, r = st.r;
    const now = performance.now(); if (now - liveT < 120) { markCursor(); return; } liveT = now;
    renderEar();
    if (S.shop) {
      const d = S.meter, lamT = S.ecu.lamT;
      $('pp-tiles').innerHTML =
        tile(T("Fékpad: nyomaték"), fmt(d.T, 0), 'Nm', T("{0} kW", fmt(d.T * st.N / 9549, 0))) +
        tile('MAP', fmt(st.mapSens, 0), 'kPa', st.lobe ? 'VTEC' : '') +
        tile(T("Lambda (szonda)"), fmt(d.lam, 3), '', T("cél {0} · STFT {1}%", fmt(lamT, 2), sgn(S.ecu.stft * 100, 1)), Math.abs(d.lam / lamT - 1) > 0.05 ? 'state-bad' : '') +
        tile(T("Gyújtás"), fmt(st.adv, 1), '°', T("táblából {0}°", fmt(st.advBase != null ? st.advBase : st.adv, 1))) +
        tile(T("Kopogás-visszavétel"), fmt(S.kn.meanRetard(), 1), '°', '', S.kn.meanRetard() > 0.5 ? 'state-bad' : '') +
        tile(T("Hűtőfolyadék"), fmt(st.ect, 0), '°C');
    } else $('pp-tiles').innerHTML =
      tile(T("Nyomaték"), fmt(st.T, 0), 'Nm', T("{0} kW", fmt(st.P, 0))) +
      tile('MAP', fmt(st.MAP, 0), 'kPa', st.lobe ? 'VTEC' : '') +
      tile(T("Lambda"), fmt(st.lam, 3), '', T("cél {0} · STFT {1}%", fmt(S.ecu.lamT, 2), sgn(S.ecu.stft * 100, 1)), Math.abs(st.lam / S.ecu.lamT - 1) > 0.05 ? 'state-bad' : '') +
      tile(T("Gyújtás"), fmt(st.adv, 1), '°', r ? T("MBT {0}° · határ {1}°", fmt(r.mbt, 0), fmt(r.kl, 0)) : '') +
      tile(T("Kopogás-visszavétel"), fmt(S.kn.meanRetard(), 1), '°', '', S.kn.meanRetard() > 0.5 ? 'state-bad' : 'state-good') +
      tile(T("Kipufogógáz"), r ? fmt(r.egt, 0) : '–', '°C', r && r.egt > 950 ? T("túl forró") : '', r && r.egt > 950 ? 'state-bad' : '');
    $('pp-rpmv').innerHTML = `${$('pp-rpm').value} <small>1/min</small>`;
    $('pp-pedv').innerHTML = `${$('pp-ped').value} <small>%</small>`;
    markCursor();
  }
  function markCursor() {
    const st = S.sim.st, tb = S.tb;
    let ri = 0, mi = 0;
    tb.rax.forEach((N, i) => { if (Math.abs(N - st.N) < Math.abs(tb.rax[ri] - st.N)) ri = i; });
    tb.max.forEach((M, i) => { if (Math.abs(M - st.mapSens) < Math.abs(tb.max[mi] - st.mapSens)) mi = i; });
    const key = mi + ',' + ri; if (key === S.cur) return; S.cur = key;
    document.querySelectorAll('#pp-grid td.cur').forEach(td => td.classList.remove('cur'));
    const td = document.querySelector(`#pp-grid td[data-m="${mi}"][data-r="${ri}"]`); if (td) td.classList.add('cur');
  }

  // ---- táblaszerkesztő / table editor
  function renderTabs() {
    $('pp-tabs').innerHTML = tabs().map(k => `<button class="btn" data-tab="${k}" aria-pressed="${k === S.tab}">${meta(k).lab}</button>`).join('');
    $('pp-tabs').querySelectorAll('button').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; renderTabs(); renderGrid(); });
  }
  const inSel = (mi, ri) => { const { a, b } = S.sel; return mi >= Math.min(a[0], b[0]) && mi <= Math.max(a[0], b[0]) && ri >= Math.min(a[1], b[1]) && ri <= Math.max(a[1], b[1]); };
  function overlayFor(k) {
    // a naplóelemzés javaslatai a VE-fülön, kopogás a gyújtás-fülön / suggestions on VE tabs, knock on spark tabs
    const src = S.csv && S.csv.res ? { res: S.csv.res } : S.lap;
    if (!S.overlay || !src) return null;
    if (k === 've') return { kind: 'corr', res: src.res };
    if (k === 've1' && src.res1) return { kind: 'corr', res: src.res1 };
    if ((k === 'ign' || k === 'ign1') && S.lap && S.lap.knock) return { kind: 'knock', k: S.lap.knock };
    return null;
  }
  function renderGrid() {
    const k = S.tab, m = meta(k), t = S.tb[k], tb = S.tb, ov = overlayFor(k);
    let h = `<thead><tr><th class="ax">kPa</th>${tb.rax.map(N => `<th>${N}</th>`).join('')}</tr></thead><tbody>`;
    for (let mi = tb.max.length - 1; mi >= 0; mi--) {
      h += `<tr><th class="ax">${tb.max[mi]}</th>`;
      tb.rax.forEach((N, ri) => {
        const v = t[mi][ri], f = clamp((v - m.lo) / Math.max(1e-6, m.hi - m.lo), 0, 1);
        let bg = rgba(C.afr, 0.08 + 0.3 * f), txt = fmt(v * m.scale, m.dec), title = `${N}/min, ${tb.max[mi]} kPa`;
        if (ov && ov.kind === 'corr') {
          const c = ov.res.cells[mi][ri];
          if (c.corr != null && c.w >= 2) { const x = (c.corr - 1) * 100; bg = rgba(x > 0 ? C.ign : C.afr, 0.12 + 0.55 * Math.min(1, Math.abs(x) / 12)); txt = sgn(x, Math.abs(x) < 10 ? 1 : 0); title += ' · ' + T("javaslat {0}%", sgn(x, 1)); }
        }
        let cls = inSel(mi, ri) ? 'sel' : '';
        if (ov && ov.kind === 'knock' && ov.k[mi][ri] > 0) { cls += ' knock'; title += ' · ' + T("kopogás a naplóban"); }
        h += `<td class="${cls}" data-m="${mi}" data-r="${ri}" style="background:${bg}" title="${title}">${txt}</td>`;
      });
      h += '</tr>';
    }
    $('pp-grid').innerHTML = h + '</tbody>'; S.cur = null;
    const sel = selCells(), v0 = S.tb[k][sel[0][0]][sel[0][1]];
    $('pp-step').textContent = T("lépés {0} {1} · {2} cella kijelölve", fmt(m.step * m.scale, m.dec || (m.step < 1 ? 1 : 0)), m.unit, sel.length);
    $('pp-legend').innerHTML = ov && ov.kind === 'corr'
      ? T("<span><i style=\"background:var(--ign)\"></i>javaslat: több VE kell</span><span><i style=\"background:var(--afr)\"></i>kevesebb VE kell</span><span>a cellában a javasolt változás %-ban; a „Javaslat alkalmazása” gomb írja be</span>")
      : ov && ov.kind === 'knock' ? T("<span style=\"color:var(--bad)\">piros keret: a naplóban kopogás-visszavétel volt ebben a cellában</span>")
        : T("<span>Kattints vagy húzz a kijelöléshez · +/− lépés · szám és Beállít · a kurzor az élő fékpad munkapontja</span>");
    if (document.activeElement !== $('pp-val')) $('pp-val').placeholder = fmt(v0 * m.scale, m.dec);
  }
  function selCells() { const { a, b } = S.sel, o = []; for (let mi = Math.min(a[0], b[0]); mi <= Math.max(a[0], b[0]); mi++) for (let ri = Math.min(a[1], b[1]); ri <= Math.max(a[1], b[1]); ri++) o.push([mi, ri]); return o; }
  function edit(fn) {
    const k = S.tab, m = meta(k), t = S.tb[k];
    S.undo.push({ k, t: cloneT(t) }); if (S.undo.length > 60) S.undo.shift();
    const snap = cloneT(t);
    for (const [mi, ri] of selCells()) t[mi][ri] = clamp(fn(t[mi][ri], mi, ri, snap), m.lo, m.hi);
    save(); renderGrid(); renderGoalsSoon();
  }
  const bump = dir => { const m = meta(S.tab); edit(v => +(v + dir * m.step).toFixed(4)); };
  function smooth() {
    edit((v, mi, ri, s) => { let sum = 0, n = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const x = mi + a, y = ri + b; if (s[x] && s[x][y] != null) { const w = a || b ? 1 : 2; sum += s[x][y] * w; n += w; } } return sum / n; });
  }
  function bindGrid() {
    let drag = false;
    $('pp-grid').addEventListener('mousedown', e => { const td = e.target.closest('td[data-m]'); if (!td) return; const c = [+td.dataset.m, +td.dataset.r]; S.sel = e.shiftKey ? { a: S.sel.a, b: c } : { a: c, b: c }; drag = true; renderGrid(); e.preventDefault(); $('pp-gridwrap').focus({ preventScroll: true }); });
    $('pp-grid').addEventListener('mouseover', e => { if (!drag) return; const td = e.target.closest('td[data-m]'); if (!td) return; S.sel.b = [+td.dataset.m, +td.dataset.r]; renderGrid(); });
    window.addEventListener('mouseup', () => { drag = false; });
    $('pp-grid').addEventListener('touchstart', e => { const td = e.target.closest('td[data-m]'); if (!td) return; const c = [+td.dataset.m, +td.dataset.r]; S.sel = { a: c, b: c }; renderGrid(); }, { passive: true });
    $('pp-gridwrap').addEventListener('keydown', e => {
      if (e.key === '+' || e.key === '=') { bump(e.shiftKey ? 5 : 1); e.preventDefault(); }
      else if (e.key === '-' || e.key === '_') { bump(e.shiftKey ? -5 : -1); e.preventDefault(); }
      else if ((e.metaKey || e.ctrlKey) && e.key === 'z') { undo(); e.preventDefault(); }
      else if (e.key.startsWith('Arrow')) {
        const d = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
        const c = [clamp(S.sel.b[0] + d[0], 0, S.tb.max.length - 1), clamp(S.sel.b[1] + d[1], 0, S.tb.rax.length - 1)];
        S.sel = e.shiftKey ? { a: S.sel.a, b: c } : { a: c, b: c }; renderGrid(); e.preventDefault();
      }
    });
  }
  function undo() { const u = S.undo.pop(); if (!u) return; S.tb[u.k] = u.t; if (u.k !== S.tab) { S.tab = u.k; renderTabs(); } save(); renderGrid(); }
  function setVal() {
    const m = meta(S.tab), v = parseFloat(String($('pp-val').value).replace(',', '.'));
    if (isNaN(v)) return; edit(() => v / m.scale); $('pp-val').value = '';
  }

  // ---- vezetési kör és naplóelemzés / drive lap and log analysis
  function driveLap() {
    const B = curB(), kn = EngineKnock.makeKnock(B.eng, { seed: 3 + S.laps.length });
    const ecu = EngineKnock.withKnock(EngineEcu.sdEcu(B.eng, S.tb, { dfco: true, cl: { learn: 0 } }), kn);
    const log = LogGen.generate({
      eng: B.eng, ecu, cycle: 'mixed', seed: 40 + S.laps.length,
      onStep: st => { if (st.r) kn.update(st, 0.004, st.advBase, st.r.kl); st.knockRet = kn.meanRetard(); },
    });
    const X = log.idx, two = !!S.tb.ve1;
    const res = LogAnalyze.analyze(log, S.tb, { delay: 0.15, filter: two ? r => r[X.cam_lobe] === 0 : null });
    const res1 = two ? LogAnalyze.analyze(log, S.tb, { delay: 0.15, filter: r => r[X.cam_lobe] === 1 }) : null;
    // kopogástérkép: hány sorban nőtt a visszavétel az adott cellában / knock map: rows where retard grew
    const knock = S.tb.max.map(() => S.tb.rax.map(() => 0));
    let prev = 0, kRows = 0, maxRet = 0;
    for (const r of log.rows) {
      const ret = r[X.knock_ret]; maxRet = Math.max(maxRet, ret);
      if (ret > prev + 0.2) {
        kRows++;
        let ri = 0, mi = 0;
        S.tb.rax.forEach((N, i) => { if (Math.abs(N - r[X.rpm]) < Math.abs(S.tb.rax[ri] - r[X.rpm])) ri = i; });
        S.tb.max.forEach((M, i) => { if (Math.abs(M - r[X.map_kpa]) < Math.abs(S.tb.max[mi] - r[X.map_kpa])) mi = i; });
        knock[mi][ri]++;
      }
      prev = ret;
    }
    // teljesítmény: a teljes gázos gyorsítás legnagyobb gyorsulása helyett a kör ideje / lap time as an overall measure
    S.lap = { log, res, res1, knock, kRows, maxRet, dur: log.duration };
    const kc = ProMaps.countKnock(log);
    S.lastLap[S.id] = { rms: res.rms, rms1: res1 && res1.used > 30 ? res1.rms : null, k: kc.k, maxRet: kc.maxRet };
    S.laps.push({ rms: res.rms, rms1: res1 ? res1.rms : null, k: kRows });
    S.csv = null; S.overlay = true; press($('pp-ov'), true);
    renderLap(); renderGrid(); renderGoals();
  }
  function applyLap() {
    const src = S.csv && S.csv.res ? { res: S.csv.res } : S.lap;
    if (!src) return;
    S.undo.push({ k: 've', t: cloneT(S.tb.ve) });
    S.tb.ve = LogAnalyze.applyCorrections(S.tb.ve, src.res, 2);
    if (src.res1 && S.tb.ve1) S.tb.ve1 = LogAnalyze.applyCorrections(S.tb.ve1, src.res1, 2);
    S.lap = null; S.csv = null; save(); renderLap(); renderGrid(); renderGoalsSoon();
  }
  function renderLap() {
    const C2 = S.csv && S.csv.res ? S.csv : null;
    if (C2) {
      $('pp-ltiles').innerHTML = tile(T("Saját napló"), C2.rows.length, T("sor"), C2.name) +
        tile(T("Keverékhiba"), fmt(C2.res.rms * 100, 1), '%', T("a szűrt sorokon"), C2.res.rms < 0.02 ? 'state-good' : C2.res.rms > 0.05 ? 'state-bad' : '') +
        tile(T("Felhasznált sorok"), C2.res.used, '') + tile(T("Javaslatok"), C2.res.cells.flat().filter(c => c.w >= 2).length, T("cella"), T("a VE-fülön látszanak"));
      $('pp-apply').disabled = false; $('pp-dl').disabled = true; return;
    }
    const L = S.lap, last = S.laps[S.laps.length - 1];
    const kCells = L ? L.knock.flat().filter(x => x > 0).length : null;
    $('pp-ltiles').innerHTML =
      tile(T("Mérőutak"), S.laps.length, '', L ? T("{0} s, {1} sor", fmt(L.dur, 0), L.log.rows.length) : T("még nem vezettél")) +
      tile(T("Keverékhiba"), L ? fmt(L.res.rms * 100, 1) : '–', '%', L && L.res1 ? T("VTEC-profil: {0}%", fmt(L.res1.rms * 100, 1)) : T("a szűrt sorokon"), L ? (L.res.rms < 0.02 ? 'state-good' : L.res.rms > 0.05 ? 'state-bad' : '') : '') +
      tile(T("Kopogás"), L ? L.kRows : '–', T("esemény"), L ? T("{0} cellában, legnagyobb visszavétel {1}°", kCells, fmt(L.maxRet, 1)) : '', L ? (L.kRows < 20 ? 'state-good' : L.kRows > 80 ? 'state-bad' : '') : '') +
      tile(T("Javaslatok"), L ? L.res.cells.flat().filter(c => c.w >= 2).length : '–', T("cella"), T("a VE-fülön látszanak"));
    $('pp-hist').textContent = S.laps.length ? T("Mérőútonként: {0}", S.laps.map((l, i) => T("{0}. mérőút: {1}% keverékhiba, {2} kopogás", i + 1, fmt(l.rms * 100, 1), l.k)).join(' → ')) : T("Egy mérőút kb. 4 perc szimulált vezetés: városi forgalom, országút, emelkedők, egy teljes gázos gyorsítás.");
    $('pp-apply').disabled = !(S.lap || (S.csv && S.csv.res));
    $('pp-dl').disabled = !S.lap;
  }

  // ---- építés / build mode
  const PART_TXT = {
    cam: [T("Vezérműtengely"), { stock: T("gyári"), sport: T("sport"), race: T("verseny") }],
    intake: [T("Szívócső"), { stock: T("gyári"), short: T("rövid") }],
    exhaust: [T("Kipufogó-leömlő"), { stock: T("gyári"), header: T("sport") }],
    cr: [T("Kompresszió"), { stock: T("gyári"), high: T("+1 pont") }],
    inj: [T("Injektor"), { stock: T("gyári"), big: T("40%-kal nagyobb") }],
    fuel: [T("Benzin"), { 95: '95', 98: '98', 100: '100' }],
  };
  function renderParts() {
    const p = S.parts[S.id];
    $('pp-parts').innerHTML = Object.keys(ProMaps.PARTS).map(k => `<div class="ctl"><label class="lab" for="pp-p-${k}">${PART_TXT[k][0]}</label><select id="pp-p-${k}">${ProMaps.PARTS[k].map(v => `<option value="${v}" ${p[k] === v ? 'selected' : ''}>${PART_TXT[k][1][v]}</option>`).join('')}</select></div>`).join('');
    for (const k of Object.keys(ProMaps.PARTS)) $('pp-p-' + k).onchange = e => { S.parts[S.id][k] = e.target.value; rebuild(); };
    $('pp-inj').value = Math.round(S.tb.injEcu * 100); $('pp-injv').innerHTML = `${Math.round(S.tb.injEcu * 100)} <small>%</small>`;
    const changed = Object.keys(ProMaps.STOCK).filter(k => p[k] !== ProMaps.STOCK[k]);
    $('pp-bnote').textContent = changed.length ? T("Módosítva: {0}. A táblák nem változtak, a motor igen: tegyél egy mérőutat, és nézd meg, mi romlott el.", changed.map(k => PART_TXT[k][0].toLowerCase()).join(', ')) : T("Gyári motor.");
  }
  function rebuild() {
    S.lap = null; S.lastLap[S.id] = null; buildSim(); save(); renderGrid(); renderLap(); renderParts(); renderGoalsSoon();
  }

  // ---- feladatok / goals
  const GOAL_TXT = {
    mix: g => T("Keverék: egy mérőút keverékhibája {0}% alatt", fmt(g.goal * 100, 1)) + (S.tb.ve1 ? T(", a VTEC-profilra 3% alatt") : ''),
    knock: g => T("Kopogás: egy mérőúton legfeljebb {0} kopogási esemény és 3° visszavétel", g.ref != null ? Math.round(g.ref * 1.25 + 3) : '…'),
    afr: () => T("Teljes gázos keverék: 95–100 kPa-on 12,5–13,1 AFR"),
    wot: () => T("Teljes gáz: a nyomaték a lehetséges 97%-a fölött, kopogó pont nélkül"),
    cruise: () => T("Utazás: a fogyasztás négy utazó munkapontban legfeljebb 2%-kal rosszabb a legjobbnál"),
    vtec: () => T("VTEC: az átkapcsolás a két görbe metszéspontjától ±300/min-en belül"),
  };
  const GOAL_NOW = {
    mix: g => g.val == null ? T("tegyél egy mérőutat") : T("most: {0}%", fmt(g.val * 100, 1)) + (g.val1 != null ? T(", VTEC-profil {0}%", fmt(g.val1 * 100, 1)) : ''),
    knock: g => g.val == null ? T("tegyél egy mérőutat") : T("most: {0} esemény, legnagyobb visszavétel {1}°", g.val, fmt(g.maxRet, 1)),
    afr: g => g.ok ? T("rendben") : T("nézd meg a 95 és 100 kPa-os sorokat"),
    wot: g => T("most: {0}%", fmt(g.val * 100, 1)) + (g.knocking ? T(", {0} kopogó pont", g.knocking) : ''),
    cruise: g => T("most: {0}%", sgn((g.val - 1) * 100, 1)),
    vtec: g => T("most: {0}/min", g.val),
  };
  const SHOP_HIDDEN = ['knock', 'wot', 'cruise', 'vtec'];
  let goalT = 0;
  function renderGoalsSoon() { clearTimeout(goalT); goalT = setTimeout(renderGoals, 250); }
  function renderGoals() {
    const B = curB(); if (!B) return;
    const gs = ProMaps.goals(B, S.tb, S.lastLap[S.id] || null);
    const won = S.won[S.id] = S.won[S.id] || {};
    // műhely módban a rejtett igazsághoz mért feladatok nem súgnak / in workshop mode the oracle goals stay silent
    const blind = g => S.shop && SHOP_HIDDEN.includes(g.id) && !won[g.id];
    for (const g of gs) if (g.ok && !blind(g)) won[g.id] = true;
    $('pp-goals').innerHTML = gs.map(g => blind(g)
      ? `<li class="blind"><span class="ck">?</span><span class="t">${GOAL_TXT[g.id](g)}<small>${T("műhely mód: itt nincs mihez mérni, az átadáskor derül ki")}</small></span></li>` : `<li class="${won[g.id] ? 'done' : ''}"><span class="ck">${won[g.id] ? '✓' : ''}</span><span class="t">${GOAL_TXT[g.id](g)}<small>${GOAL_NOW[g.id](g)}${won[g.id] && !g.ok ? ' · ' + T("korábban teljesítve") : ''}</small></span></li>`).join('');
    const n = Object.keys(won).length, all = gs.length;
    const per = ProMaps.PRO_ENGINES.map(e => `${NAMES[e]} ${Object.keys(S.won[e] || (loadSaved()[e] || {}).won || {}).length}`).join(' · ');
    $('pp-gsum').textContent = T("{0} / {1} feladat ennél a motornál. Motoronként: {2}", n, all, per);
    save();
    if (n >= 3) markDone(17);
  }

  // ---- átadási vizsga / handover exam
  const EXAM_TXT = {
    mix: i => T("Keverék meleg napon: {0}% hiba a mérőúton", fmt(i.val * 100, 1)),
    knock: i => T("Kopogás meleg napon, gyengébb benzinnel: {0} esemény, legnagyobb visszavétel {1}° (egy profi térképpel: {2} esemény, {3}°)", i.val, fmt(i.maxRet, 1), i.ref, fmt(i.refRet, 1)),
    afr: i => i.afrMin === i.afrMax ? T("Teljes gázos keverék: {0} AFR", fmt(i.afrMin, 1)) : T("Teljes gázos keverék: {0}–{1} AFR", fmt(i.afrMin, 1), fmt(i.afrMax, 1)),
    wot: i => T("Teljes gázos nyomaték: a lehetséges {0}%-a", fmt(i.val * 100, 1)) + (i.knocking ? T(", {0} fordulatponton kopog", i.knocking) : ''),
    cruise: i => T("Utazó fogyasztás: a legrosszabb pont {0}% a legjobbhoz képest", sgn((i.val - 1) * 100, 1)),
    vtec: i => T("VTEC: {0}/min, a görbék metszéspontja {1}/min", i.val, i.ref),
  };
  const grade = sc => sc >= 90 ? T("Kiváló: az ügyfél boldog, a motor biztonságban.") : sc >= 75 ? T("Kiadható, de van még benne javítanivaló.") : sc >= 50 ? T("Visszajön: az ügyfél panaszkodni fog.") : T("Nem adható ki.");
  function exam() {
    $('pp-exam').disabled = true; $('pp-examr').innerHTML = `<p class="note">${T("Az ügyfél vezeti az autót…")}</p>`;
    setTimeout(() => {
      const B = curB(), h = ProMaps.handover(B, S.tb);
      const all = loadSaved(), sv = all[S.id] || {};
      const best = Math.max(h.score, (S.exam[S.id] != null ? S.exam[S.id] : sv.exam) || 0); S.exam[S.id] = best;
      // a vizsga felfedi a rejtett feladatokat is / the exam also reveals the hidden tasks
      const won = S.won[S.id] = S.won[S.id] || {};
      for (const g of ProMaps.goals(B, S.tb, null)) if (g.ok && SHOP_HIDDEN.includes(g.id)) won[g.id] = true;
      const ki = h.items.find(i => i.id === 'knock'); if (ki && ki.pts >= 0.95 * ki.max) won.knock = true;
      const cls = h.score >= 75 ? 'state-good' : h.score < 50 ? 'state-bad' : '';
      $('pp-examr').innerHTML = `<div class="tiles">${tile(T("Pontszám"), h.score, T("/ 100"), grade(h.score), cls)}${tile(T("Legjobb"), best, T("/ 100"), NAMES[S.id])}${tile(T("Vizsganap"), fmt(h.hot.iat, 0), '°C', T("{0} oktános benzin", h.hot.oct))}</div>
        <ul class="goals" style="margin-top:14px">${h.items.map(i => { const f = i.pts / i.max; return `<li class="${f >= 0.95 ? 'done' : ''}"><span class="ck">${f >= 0.95 ? '✓' : ''}</span><span class="t">${EXAM_TXT[i.id](i)}<small>${T("{0} / {1} pont", Math.round(i.pts), i.max)}</small></span></li>`; }).join('')}</ul>`;
      $('pp-exam').disabled = false;
      save(); renderGoals();
    }, 30);
  }

  // ---- saját CSV / own CSV
  const GUESS = {
    time_s: /^(time|t|sec|seconds|time_s|timestamp|ido)\b/i, rpm: /rpm|engine.?speed|n_?mot|fordulat/i, map_kpa: /map|manifold|kpa|szivo/i,
    lambda: /^(lambda|afr|o2|wb|wideband|lam)/i, lambda_target: /target|cmd|desired|cel/i, stft: /stft|short/i, ltft: /ltft|long/i, tps: /tps|throttle|pedal|szelep/i,
  };
  const FIELDS = [['time_s', T("Idő")], ['rpm', T("Fordulat")], ['map_kpa', T("MAP (kPa)")], ['lambda', T("Lambda vagy AFR")], ['lambda_target', T("Cél-lambda vagy cél-AFR (ha nincs: 1,00)")], ['stft', T("STFT % (nem kötelező)")], ['ltft', T("LTFT % (nem kötelező)")], ['tps', T("Fojtószelep vagy pedál % (nem kötelező)")]];
  function renderCsvMap() {
    const c = S.csv;
    if (!c) { $('pp-map').innerHTML = ''; return; }
    const opts = sel => `<option value="-1">${T("— nincs —")}</option>` + c.head.map((h, i) => `<option value="${i}" ${sel === i ? 'selected' : ''}>${h}</option>`).join('');
    $('pp-map').innerHTML = `<div class="ctls">${FIELDS.map(([k, lab]) => `<div class="ctl"><label class="lab" for="pp-m-${k}">${lab}</label><select id="pp-m-${k}">${opts(c.map[k])}</select></div>`).join('')}</div>
      <div class="bar"><button class="btn primary" id="pp-csvgo">${T("Elemzés a(z) {0} tábláival", NAMES[S.id])}</button><span class="note">${T("{0} sor, {1} oszlop. A fájl nem hagyja el a böngésződet.", c.rows.length, c.head.length)}</span></div>`;
    for (const [k] of FIELDS) $('pp-m-' + k).onchange = e => { c.map[k] = +e.target.value; };
    $('pp-csvgo').onclick = analyzeCsv;
  }
  function loadCsv(file) {
    const rd = new FileReader();
    rd.onload = () => {
      const p = LogAnalyze.parseCSV(String(rd.result));
      const map = {}; for (const [k] of FIELDS) { const i = p.head.findIndex(h => GUESS[k].test(h.trim())); map[k] = i; }
      if (map.lambda_target === map.lambda) map.lambda_target = -1;
      S.csv = { name: file.name, head: p.head, rows: p.rows, map, res: null };
      renderCsvMap(); renderLap();
    };
    rd.readAsText(file);
  }
  function analyzeCsv() {
    const c = S.csv, m = c.map, med = col => { const v = c.rows.map(r => r[col]).filter(x => isFinite(x)).sort((a, b) => a - b); return v[v.length >> 1]; };
    if (m.time_s < 0 || m.rpm < 0 || m.map_kpa < 0 || m.lambda < 0) { $('pp-csvmsg').textContent = T("Az idő, a fordulat, a MAP és a lambda oszlop kötelező."); return; }
    const afr = med(m.lambda) > 5, dts = c.rows.slice(1, 50).map((r, i) => r[m.time_s] - c.rows[i][m.time_s]).sort((a, b) => a - b), ms = dts[dts.length >> 1] > 2;
    const rows = c.rows.map(r => {
      const lam = afr ? r[m.lambda] / 14.7 : r[m.lambda];
      const tg = m.lambda_target >= 0 ? (med(m.lambda_target) > 5 ? r[m.lambda_target] / 14.7 : r[m.lambda_target]) : 1;
      return [ms ? r[m.time_s] / 1000 : r[m.time_s], r[m.rpm], r[m.map_kpa], lam, tg, m.stft >= 0 ? r[m.stft] : 0, m.ltft >= 0 ? r[m.ltft] : 0, m.tps >= 0 ? r[m.tps] : 50];
    }).filter(r => r.every(x => isFinite(x)));
    const log = { rows, idx: { time_s: 0, rpm: 1, map_kpa: 2, lambda: 3, lambda_target: 4, stft_pct: 5, ltft_pct: 6, tps_pct: 7 } };
    // fojtószelep-oszlop nélkül a gázelvételt csak a nagyon szegény lambdáról ismerjük fel / without a throttle column, overrun is recognised by very lean lambda
    c.res = LogAnalyze.analyze(log, S.tb, { delay: 0.15, ectMin: -99, decel: m.tps >= 0, maxLam: 1.3 });
    $('pp-csvmsg').textContent = T("{0} sorból {1} használható. {2}{3}A javaslatok a VE-fülön látszanak.", rows.length, c.res.used, afr ? T("A lambda oszlop AFR-nek tűnt, átszámoltam. ") : '', ms ? T("Az idő ezredmásodpercnek tűnt. ") : '');
    S.lap = null; S.overlay = true; press($('pp-ov'), true); S.tab = 've'; renderTabs(); renderGrid(); renderLap();
  }

  const loop = liveLoop('fejezet-17', step);
  INIT['fejezet-17'] = () => {
    for (const e of ProMaps.PRO_ENGINES) $('pp-e-' + e).onclick = () => useEngine(e);
    $('pp-reset').onclick = () => { useEngine(S.id, true); save(); };
    $('pp-minus').onclick = () => bump(-1); $('pp-plus').onclick = () => bump(1);
    $('pp-set').onclick = setVal; $('pp-val').onkeydown = e => { if (e.key === 'Enter') setVal(); };
    $('pp-smooth').onclick = smooth; $('pp-undo').onclick = undo;
    $('pp-vtec').oninput = e => { S.tb.vtec.on = +e.target.value; S.tb.vtec.off = S.tb.vtec.on - 200; $('pp-vtecv').innerHTML = `${S.tb.vtec.on} <small>1/min</small>`; save(); renderGoalsSoon(); };
    $('pp-shop').onclick = () => setShop(!S.shop);
    $('pp-ear').onclick = () => earOn(!EAR.on);
    $('pp-exam').onclick = exam;
    $('pp-run').onclick = dynoRun; $('pp-sweep').onclick = sparkSweep; $('pp-runclr').onclick = () => { S.runs = []; S.sw = null; renderRuns(); renderSweep(); };
    $('pp-drive').onclick = driveLap; $('pp-apply').onclick = applyLap;
    $('pp-inj').oninput = e => { S.tb.injEcu = +e.target.value / 100; $('pp-injv').innerHTML = `${e.target.value} <small>%</small>`; save(); };
    $('pp-ov').onclick = () => { S.overlay = !S.overlay; press($('pp-ov'), S.overlay); renderGrid(); };
    $('pp-dl').onclick = () => { if (!S.lap) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([S.lap.log.toCSV(S.shop ? ['lambda_true', 'knock_count', 'maf_gs'] : undefined)], { type: 'text/csv' })); a.download = T("hangolopad-{0}-{1}-merout.csv", S.id, S.laps.length); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    $('pp-file').onchange = e => { const f = e.target.files[0]; if (f) loadCsv(f); };
    $('pp-rpm').oninput = () => renderLive(); $('pp-ped').oninput = () => renderLive();
    bindGrid();
    useEngine('k20');
    setShop(!!loadSaved()._shop);
    $('pp-vtecv').innerHTML = `${S.tb.vtec ? S.tb.vtec.on : ''} <small>1/min</small>`;
  };
  DEMO_ACT['fejezet-17'] = () => {
    $('pp-ped').value = 100; $('pp-rpm').value = 2500;
    if (/demo=[^&]*shop/.test(location.search)) setShop(true);
    if (/demo=[^&]*ear/.test(location.search)) { EAR.on = true; press($('pp-ear'), true); $('pp-earn').hidden = false; }
    if (/demo=build/.test(location.search)) { S.parts[S.id] = { cam: 'race', intake: 'short', exhaust: 'header', cr: 'high', inj: 'big', fuel: '98' }; rebuild(); }
    driveLap();
    if (/demo=[^&]*exam/.test(location.search)) exam();
    if (/demo=[^&]*msweep/.test(location.search)) {
      $('pp-ped').value = 100; $('pp-rpm').value = 3000; S.tab = 'ign'; renderTabs();
      for (let i = 0; i < 60; i++) step(1 / 30);
      markCursor(); const [mi, ri] = S.cur.split(',').map(Number); S.sel = { a: [mi - 1, ri], b: [mi, ri] }; edit(() => 12);
      for (let k = 0; k < 7; k++) { for (let i = 0; i < 80; i++) step(1 / 30); recordPoint(); bump(2); }
    }
    if (/demo=[^&]*dyno/.test(location.search)) { dynoRun(); S.tb.ign = S.tb.ign.map(r => r.map(v => v - 3)); dynoRun(); $('pp-ped').value = 60; $('pp-rpm').value = 3000; sparkSweep(); }
    // ?demo=csv: a kör naplóját a CSV-betöltőn át visszatölti és elemzi / round-trips the lap log through the CSV loader
    if (/demo=csv/.test(location.search)) { const csv = S.lap.log.toCSV().replace(/,/g, ';'); loadCsv(new File([csv], 'proba.csv')); setTimeout(analyzeCsv, 300); }
  };
  DRAW['fejezet-17'] = () => { if (S.tb) { renderGrid(); renderLap(); renderRuns(); renderSweep(); } loop.start(); };
});
