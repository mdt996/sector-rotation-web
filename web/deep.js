// The older years of the weekly and monthly charts (build 175).
// Matteo, 3 Dec 2026: "I think it would be nice to add to the chart the montly candles", then "every asset should show data back
// from its launch on the market". His word the same morning: the years BEFORE eToro's first candle may come from Yahoo, drawn
// faded behind a line "eToro's prices start here"; live prices, orders and tests stay eToro's; the trendline, level and shape
// finder uses those years too.
// 1. eToro's full weekly history (the newer route /api/v1/data/instruments/{id}/candles, back to Dec 1999 for shares, Jun 2010
//    for the indices) adds the weeks before the 1,000 the app reads. It is not adjusted for every split (NVIDIA's 2021 and 2024
//    splits are raw there) and has stray weeks (a week at a tenth of its price): it is joined to the app's weeks at the ratio of
//    their common weeks, and walked back only while it has no jump the size of a split.
// 2. Yahoo's weekly history (one read, kept on the phone) fills the years before eToro's first candle, joined at the ratio of their
//    common weeks, and only when those weeks agree with eToro's (a wrong ticker or a different listing is left out, and said).
// 3. Months: from the daily candles where they reach (exact), from the weeks before (a week counts in the month of its Thursday).
(function () {
  'use strict';
  const WEEK = 7 * 864e5, YV = 2;   // YV: how Yahoo's weeks were read (2: from a Monday, build 177); a kept read of another way is read again
  // ---- eToro symbol -> Yahoo symbol ----
  const IDX = { SPX500: '^GSPC', NSDQ100: '^NDX', DJ30: '^DJI', RTY: '^RUT', US2000: '^RUT', GER40: '^GDAXI', UK100: '^FTSE', FRA40: '^FCHI', JPN225: '^N225', HKG50: '^HSI',
    EUSTX50: '^STOXX50E', AUS200: '^AXJO', ESP35: '^IBEX', NL25: '^AEX', NETH25: '^AEX', SWI20: '^SSMI', ITA40: 'FTSEMIB.MI', USDOLLAR: 'DX-Y.NYB', VIX: '^VIX',
    GOLD: 'GC=F', SILVER: 'SI=F', OIL: 'CL=F', EUROOIL: 'BZ=F', NATGAS: 'NG=F', PLATINUM: 'PL=F', COPPER: 'HG=F', 'COPPER.FUT': 'HG=F', 'PALLADIUM.FUT': 'PA=F', PALLADIUM: 'PA=F',
    'CORN.FUT': 'ZC=F', 'WHEAT.FUT': 'ZW=F', 'SOYBEANS.FUT': 'ZS=F', 'COFFEE.FUT': 'KC=F', 'SUGAR.FUT': 'SB=F', 'COCOA.FUT': 'CC=F', 'COTTON.FUT': 'CT=F',
    'GASOLINE.FUT': 'RB=F', 'HEATINGOIL.FUT': 'HO=F', 'LEANHOGS.FUT': 'HE=F', 'LIVECATTLE.FUT': 'LE=F', 'OATS.FUT': 'ZO=F', 'OJ.FUT': 'OJ=F', 'RICE.FUT': 'ZR=F', 'SOYMEAL.FUT': 'ZM=F' };
  const SUF = { L: 'L', LN: 'L', DE: 'DE', PA: 'PA', T: 'T', HK: 'HK', OL: 'OL', ASX: 'AX', ST: 'ST', HE: 'HE', NV: 'AS', BR: 'BR', CO: 'CO', MI: 'MI', ZU: 'SW', MC: 'MC', LS: 'LS', LSB: 'LS', AE: 'AE' };
  // tickers the rules below get wrong, found by the check of every asset (sector-rotation-sync, tools/ycheck, branch ycheck), each
  // tested there against eToro's own line: written by tools/ymap.py, do not edit by hand
  const MAP = /*YMAP*/{ "2INV.DE": "2INV.F", "A": "A36462-USD", "ACADE.ST": "ACAD.ST", "ADDTB.ST": "ADDT-B.ST", "AERO": "AERO29270-USD", "ALIFB.ST": "ALIF-B.ST", "ALKB.CO": "ALK-B.CO", "ALMAC.HE": "ALMA.HE", "AMBUB.CO": "AMBU-B.CO", "ANODB.ST": "ANOD-B.ST", "AOJB.CO": "AOJ-B.CO", "APT": "APT21794-USD", "ARB": "ARB11841-USD", "ARJOB.ST": "ARJO-B.ST", "ASMDEE.ST": "ASMDEE-B.ST", "ATHM.CH": "ATHM", "ATRLJB.ST": "ATRLJ-B.ST", "AVANZ.ST": "AZA.ST", "AXL": "AXL17799-USD", "BALDB.ST": "BALD-B.ST", "BEIAB.ST": "BEIA-B.ST", "BEIJB.ST": "BEIJ-B.ST", "BETSB.ST": "BETS-B.ST", "BHA": "BH-A", "BIOAB.ST": "BIOA-B.ST", "BIOGB.ST": "BIOG-B.ST", "CARLB.CO": "CARL-B.CO", "CLASB.ST": "CLAS-B.ST", "CLOEB.ST": "CLA-B.ST", "CMCX": "CMCX.L", "COW": "COW19269-USD", "CPHCAPST.CO": "CPHCAP-ST.CO", "CRZK.DE": "CRZK.F", "CSAN": "CSANY", "DABA.CO": "DAB.CO", "DAXEX.DE": "EXS1.DE", "DJGTEEX.DE": "EXI2.DE", "EKTAB.ST": "EKTA-B.ST", "ELUXB.ST": "ELUX-B.ST", "EMBRACB.ST": "EMBRAC-B.ST", "ENGCONB.ST": "ENGCON-B.ST", "EPIA.ST": "EPI-A.ST", "EPROB.ST": "EPRO-B.ST", "ESSITYB.ST": "ESSITY-B.ST", "FLOKIXM": "FLOKI-USD", "FLUGB.CO": "FLUG-B.CO", "GETIB.ST": "GETI-B.ST", "GRT": "GRT6719-USD", "GYLDB.CO": "GYLD-B.CO", "HARBB.CO": "HARB-B.CO", "HLUNB.CO": "HLUN-B.CO", "HMSN.ST": "HMS.ST", "HOLMB.ST": "HOLM-B.ST", "HPOLB.ST": "HPOL-B.ST", "HUSQB.ST": "HUSQ-B.ST", "INDUEX.DE": "EXI3.DE", "INTEAB.ST": "INTEA-B.ST", "INVEB.ST": "INVE-B.ST", "IOFI.L": "IOF.L", "IPCOR.ST": "IPCO.ST", "KINVB.ST": "KINV-B.ST", "KSC.DE": "KSC.F", "LAGRB.ST": "LAGR-B.ST", "LATOB.ST": "LATO-B.ST", "LIFCOB.ST": "LIFCO-B.ST", "LUXORB.CO": "LUXOR-B.CO", "LYXGRE.DE": "LYMH.DE", "MAERSKB.CO": "MAERSK-B.CO", "MCOVB.ST": "MCOV-B.ST", "MDAXEX.DE": "EXS3.DE", "ME": "ME32197-USD", "MGNS": "MGNS.L", "MIOTA": "IOTA-USD", "MMGRB.ST": "MMGR-B.ST", "MOODENG": "MOODENG33093-USD", "MORPHO": "MORPHO34104-USD", "MTGB.ST": "MTG-B.ST", "NCCB.ST": "NCC-B.ST", "NDA_SE.ST": "NDA-SE.ST", "NEWAB.ST": "NEWA-B.ST", "NIBEB.ST": "NIBE-B.ST", "NOHOP.HE": "NOHO.HE", "NOLAB.ST": "NOLA-B.ST", "OEMB.ST": "OEM-B.ST", "P4N.DE": "P4N.F", "PAALB.CO": "PAAL-B.CO", "PANDXB.ST": "PNDX-B.ST", "PEABB.ST": "PEAB-B.ST", "PENGU": "PENGU34466-USD", "PGN.DE": "PGN.DU", "POPCAT": "POPCAT28782-USD", "PRIME": "PRIME23711-USD", "R1JKEX.DE": "EXHE.DE", "RATOB.ST": "RATO-B.ST", "RAYB.ST": "RAY-B.ST", "ROCKB.CO": "ROCK-B.CO", "ROKOB.ST": "ROKO-B.ST", "S6P.DE": "S6P.F", "SAABB.ST": "SAAB-B.ST", "SAGAB.ST": "SAGA-B.ST", "SBBB.ST": "SBB-B.ST", "SCAB.ST": "SCA-B.ST", "SD3EEX.DE": "EXSG.DE", "SDGPEX.DE": "ISPA.DE", "SECTB.ST": "SECT-B.ST", "SHBB.ST": "SHB-B.ST", "SHIBXM": "SHIB-USD", "SHOTE.ST": "SHOT.ST", "SKISB.ST": "SKIS-B.ST", "SLPB.ST": "SLP-B.ST", "SOLARB.CO": "SOLAR-B.CO", "SSABB.ST": "SSAB-B.ST", "STORB.ST": "STOR-B.ST", "STORYB.ST": "STORY-B.ST", "STX": "STX4847-USD", "SUI": "SUI20947-USD", "SUPER": "SUPER8290-USD", "SWECB.ST": "SWEC-B.ST", "SX5EEX.DE": "EXW1.DE", "SX7PEX.DE": "EXV1.DE", "SXDPEX.DE": "EXV4.DE", "SXEPEX.DE": "EXH1.DE", "SXKPEX.DE": "EXV2.DE", "SXTPEX.DE": "EXV9.DE", "SXXPIEX.DE": "EXSA.DE", "T9Z.DE": "T9Z.F", "TA1.DE": "TA1.F", "TCBI": "TXCP", "TCOM.CH": "TCOM", "TDXPEX.DE": "EXS2.DE", "TEL2B.ST": "TEL2-B.ST", "TRUEB.ST": "TRUE-B.ST", "TRUMP": "TRUMP35336-USD", "UNI": "UNI7083-USD", "VEND": "VEND.OL", "VEZ.DE": "VEZ.MU", "VITB.ST": "VIT-B.ST", "VOE.DE": "VAS.DE", "W": "W-USD", "WALD": "MLKMF", "WALLB.ST": "WALL-B.ST", "XCN": "XCN18679-USD", "ZK": "ZK24091-USD", "ZRO": "ZRO26997-USD", "ZZB.ST": "ZZ-B.ST" }/*/YMAP*/;
  function yahooSym(inst) {
    const s = String((inst && inst.symbol) || '').toUpperCase().trim(), cls = String((inst && (inst.type || inst.cls)) || '');
    if (!s || /\.(RTH|24-7)$/.test(s)) return null;
    if (Object.prototype.hasOwnProperty.call(MAP, s)) return MAP[s];
    if (IDX[s]) return IDX[s];
    if (/crypto/i.test(cls)) return /^[A-Z0-9]{2,10}$/.test(s) ? s + '-USD' : null;
    if (/^[A-Z]{6}$/.test(s) && /forex|currenc/i.test(cls)) return s + '=X';
    const m = s.match(/^([A-Z0-9&-]+)\.([A-Z]+)$/);
    if (m) {
      if (m[2] === 'US') return m[1];
      const y = SUF[m[2]];   // the exchange first: London's .L and Tokyo's .T are one letter too (before build 177 they became XPF-L, 7203-T)
      if (!y) return m[2].length === 1 ? m[1] + '-' + m[2] : null;   // a share class: BRK.B -> BRK-B
      return (y === 'HK' ? m[1].replace(/^0+(?=\d)/, '').padStart(4, '0') : m[1]) + '.' + y;   // Hong Kong: four digits (eToro writes 00384.HK, Yahoo 0384.HK)
    }
    return /^[A-Z][A-Z0-9-]{0,9}$/.test(s) ? s : null;
  }
  // ---- small helpers ----
  const med = (a) => { const b = a.slice().sort((x, y) => x - y), n = b.length; return n ? (n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2) : NaN; };
  const mondayKey = (t) => { const d = new Date(t + 12 * 36e5); const wd = (d.getUTCDay() + 6) % 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - wd); };   // eToro's week opens Sunday evening UTC: +12 h puts it on Monday
  const ok = (r) => r && r.open > 0 && r.high > 0 && r.low > 0 && r.close > 0 && isFinite(r.open + r.high + r.low + r.close);
  const scaled = (r, k, src) => ({ t: r.t, date: r.date, open: r.open * k, high: r.high * k, low: r.low * k, close: r.close * k, volume: r.volume || 0, src });
  // a week off by a factor (a stray week at a tenth or ten times its neighbours, which agree with each other): put back on scale;
  // a week whose open alone is off (NVIDIA, 18 Jul 2021: open 4.46 between closes of 18.15 and 19.54): opened at the last close,
  // and a wick far outside the week's open and close cut to them (it carried the same slip)
  function unglitch(rows) {
    const out = rows.slice();
    for (let i = 1; i < out.length; i++) {
      const pc = out[i - 1].close, r = out[i], fo = r.open / pc, fc = r.close / pc;
      if ((fo > 1.7 || fo < 0.58) && fc < 1.4 && fc > 0.7) out[i] = Object.assign({}, r, { open: pc });
    }
    for (let i = 0; i < out.length; i++) {
      const r = out[i], lo = Math.min(r.open, r.close), hi = Math.max(r.open, r.close);
      if (r.low < 0.55 * lo || r.high > 1.8 * hi) out[i] = Object.assign({}, r, { low: r.low < 0.55 * lo ? lo : r.low, high: r.high > 1.8 * hi ? hi : r.high });
    }
    for (let i = 1; i < out.length - 1; i++) {
      const a = out[i - 1].close, b = out[i], c = out[i + 1].open, near = Math.abs(c / a - 1) < 0.5;
      const f = b.close / Math.sqrt(a * c); if (near && (f > 2.5 || f < 0.4)) { const k = Math.sqrt(a * c) / b.close; out[i] = scaled(b, Math.abs(Math.log(k) - Math.log(Math.round(k))) < 0.1 && Math.round(k) >= 2 ? Math.round(k) : k, b.src); }
    }
    return out;
  }
  // eToro's own weeks can start with figures on another scale (bitcoin's 2012 to May 2013: $1 to $3 when it traded at $5 to $13,
  // then a week from 3.31 to 125.88): only the weeks after the last move of ten times or more within a week or between two weeks
  // are kept (no asset really moves so much in a week; a split of ten is not one either, eToro's history being adjusted)
  function sane(rows) {
    for (let i = rows.length - 1; i > 0; i--) { const g = rows[i].open / rows[i - 1].close, w = rows[i].close / rows[i].open, w0 = rows[i - 1].close / rows[i - 1].open;
      if (g > 10 || g < 0.1) return rows.slice(i);
      if (w0 > 10 || w0 < 0.1) return rows.slice(i); }
    return rows;
  }
  // the common weeks of two weekly histories: the ratio a/b of their closes, steady enough to join them at
  function ratioOf(a, b, need) {
    const byB = new Map(b.map((r) => [mondayKey(r.t), r.close])), P = [];
    for (const r of a) { const v = byB.get(mondayKey(r.t)); if (v > 0 && r.close > 0) P.push([r.close, v]); }
    const R = P.map(([x, y]) => x / y);
    if (R.length < (need || 26)) return { ok: false, why: `only ${R.length} common weeks`, n: R.length };
    const tail = R.slice(-104), k = med(tail), near = tail.filter((x) => Math.abs(x / k - 1) < 0.08).length / tail.length;
    // the weekly moves are compared only between common weeks that both sit within 8% of the ratio: one stray week (Yahoo's London
    // prices given in pounds for a week instead of pence, a hundred times off) decided the correlation alone (check of 4 Dec 2026)
    const ra = [], rb = [], inl = (x) => Math.abs(x / k - 1) < 0.08;
    for (let i = 1; i < P.length; i++) if (inl(R[i]) && inl(R[i - 1])) { ra.push(P[i][0] / P[i - 1][0] - 1); rb.push(P[i][1] / P[i - 1][1] - 1); }
    if (ra.length < 20) return { ok: false, k, near, corr: 0, n: R.length, why: `${Math.round(near * 100)}% of common weeks within 8%, too few moves to compare` };
    const n = ra.length, ma = ra.reduce((s, x) => s + x, 0) / n, mb = rb.reduce((s, x) => s + x, 0) / n;
    let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { sab += (ra[i] - ma) * (rb[i] - mb); saa += (ra[i] - ma) ** 2; sbb += (rb[i] - mb) ** 2; }
    const corr = saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
    const good = near >= 0.9 && corr >= 0.8;
    return { ok: good, k, near, corr, n: R.length, why: good ? '' : `${Math.round(near * 100)}% of common weeks within 8%, moves alike ${corr.toFixed(2)}` };
  }
  // ---- 1. eToro's full weekly history ----
  async function etoroDeep(id, prio) {
    const r = await SRApp.etoroGet(`/api/v1/data/instruments/${id}/candles?interval=1w&from=1970-01-01T00:00:00Z&limit=2000&format=compact`, prio);
    if (r.status !== 200) { const e = new Error('eToro ' + (r.status || 'unreachable')); e.status = r.status; throw e; }
    const j = JSON.parse(r.body), cols = j.columns || ['time', 'open', 'high', 'low', 'close', 'volume'], ix = (n) => cols.indexOf(n);
    return (j.results || []).map((x) => { const t = Date.parse(x[ix('time')]); return { t, date: new Date(t).toISOString().slice(0, 10), open: +x[ix('open')], high: +x[ix('high')], low: +x[ix('low')], close: +x[ix('close')], volume: +x[ix('volume')] || 0 }; }).filter(ok).sort((a, b) => a.t - b.t);   // the splits: extend()
  }
  // the deep weeks before the app's first week, joined at their ratio, walked back only while no jump the size of a split
  function joinDeep(deep, rows) {
    if (!deep.length || !rows.length) return { rows, from: null };
    const first = rows[0].t, overlap = deep.filter((r) => r.t >= first);
    const q = ratioOf(rows.slice(0, 160), overlap, 12); if (!q.ok) return { rows, from: null, why: q.why };
    const before = unglitch(deep.filter((r) => r.t < first - 3 * 864e5)); if (!before.length) return { rows, from: null };
    let cut = 0;   // walk back from the join: stop at the first jump of a split's size
    for (let i = before.length - 1; i >= 0; i--) {
      const f = i ? before[i].open / before[i - 1].close : 1, w = before[i].close / before[i].open;
      if (f > 1.7 || f < 0.58) { cut = i; break; }
      if (w > 3 || w < 1 / 3) { cut = i + 1; break; }   // a week that multiplies itself (bitcoin, 19 May 2013: 3.31 to 125.88, eToro's older figures on another scale): from the week after
    }
    const kept = before.slice(cut).map((r) => scaled(r, q.k, 'e'));   // q.k = the app's close / the deep close on their common weeks
    return { rows: kept.concat(rows), from: kept.length ? kept[0].t : null };
  }
  // ---- 2. Yahoo's weekly history (the relay passes Yahoo's chart answers on the iPhone) ----
  // Yahoo starts its weeks on the weekday of the first day it returns (found 4 Dec 2026: asked from 1900, the Dow's weeks ran
  // Wednesday to Tuesday, from its first day, 1 Jan 1992; iShares' ISF.L Thursday to Wednesday): their closes then fell two to four
  // days off eToro's and the agreement test refused right tickers. So when the weeks do not start on Monday, they are asked again
  // from the first Monday of the history (up to four days less at the very start).
  const yUrl = (sym, p1) => `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?period1=${p1}&period2=${Math.floor(Date.now() / 1000)}&interval=1wk&events=split`;
  function anchorOf(body) {   // the weekday the bars start on, in the exchange's own time (0 Sunday ... 6 Saturday), or -1
    const j = typeof body === 'string' ? JSON.parse(body) : body, res = j && j.chart && j.chart.result && j.chart.result[0];
    const ts = (res && res.timestamp) || [], off = (res && res.meta && res.meta.gmtoffset) || 0, n = {};
    ts.slice(-25, -1).forEach((t) => { const w = new Date((t + off + 6 * 3600) * 1000).getUTCDay(); n[w] = (n[w] || 0) + 1; });   // +6 h: midnight stays on its day whatever the summer hour
    const best = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
    return { day: best == null ? -1 : +best, first: ts.length ? ts[0] + off + 6 * 3600 : null };
  }
  async function yahooWeekly(sym) {
    const H = { 'User-Agent': 'Mozilla/5.0 (GainView chart history)', Accept: 'application/json' };
    const r = await SRApp.webGet(yUrl(sym, -2208988800), H);
    if (r.status !== 200) { const e = new Error('Yahoo ' + (r.status || 'unreachable')); e.status = r.status; throw e; }
    const a = anchorOf(r.body);
    if (a.day >= 0 && a.day !== 1 && a.first != null) {
      const d = new Date(a.first * 1000), mon = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7)) / 1000;
      try { const r2 = await SRApp.webGet(yUrl(sym, mon), H); if (r2.status === 200 && anchorOf(r2.body).day === 1) return parseYahooWeekly(r2.body); } catch (e) { /* the first answer, as it is */ }
    }
    return parseYahooWeekly(r.body);
  }
  function parseYahooWeekly(body) {
    const j = typeof body === 'string' ? JSON.parse(body) : body, res = j && j.chart && j.chart.result && j.chart.result[0];
    if (!res || !res.timestamp) return [];
    const q = res.indicators.quote[0], out = new Map();
    res.timestamp.forEach((ts, i) => {
      const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i]; if (!(o > 0 && h > 0 && l > 0 && c > 0)) return;
      const t = ts * 1000, k = mondayKey(t + 864e5);   // Yahoo's week starts Monday (exchange time): the Monday it belongs to
      out.set(k, { t: k - 2 * 36e5, date: new Date(k).toISOString().slice(0, 10), open: o, high: Math.max(h, o, c), low: Math.min(l, o, c), close: c, volume: q.volume ? q.volume[i] || 0 : 0 });
    });
    return [...out.values()].sort((a, b) => a.t - b.t);
  }
  function joinYahoo(y, rows) {
    if (!y.length || !rows.length) return { rows, from: null, why: '' };
    const first = rows[0].t; if (y[0].t >= first - 4 * WEEK) return { rows, from: null, why: '' };   // Yahoo has nothing older
    const q = ratioOf(rows.slice(0, 260), y.filter((r) => r.t >= first), 26); if (!q.ok) return { rows, from: null, why: q.why };
    const before = unglitch(y.filter((r) => mondayKey(r.t) < mondayKey(first))).map((r) => scaled(r, q.k, 'y'));
    return { rows: before.concat(rows), from: before.length ? before[0].t : null, k: q.k };
  }
  // ---- 3. months ----
  function months(weeks, days) {
    const M = new Map(), key = (t) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };
    const put = (k, r, src) => { const m = M.get(k); if (!m) M.set(k, { t: k, date: new Date(k).toISOString().slice(0, 10), open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume || 0, src, n: 1 });
      else { m.high = Math.max(m.high, r.high); m.low = Math.min(m.low, r.low); m.close = r.close; m.volume += r.volume || 0; m.n++; if (src !== m.src) m.src = 'e'; } };
    const d0 = days && days.length ? key(days[0].t + 12 * 36e5) + 0 : Infinity;
    const dStart = days && days.length ? (new Date(days[0].t + 12 * 36e5).getUTCDate() <= 3 ? d0 : Date.UTC(new Date(d0).getUTCFullYear(), new Date(d0).getUTCMonth() + 1, 1)) : Infinity;   // the first month the days cover from its start
    for (const w of weeks || []) { const k = key(w.t + 3.5 * 864e5); if (k < dStart) put(k, w, w.src || 'e'); }   // a week counts in the month of its Thursday
    for (const d of days || []) { const k = key(d.t + 12 * 36e5); if (k >= dStart) put(k, d, 'e'); }
    return [...M.values()].sort((a, b) => a.t - b.t).map((m) => ({ t: m.t, date: m.date, open: m.open, high: m.high, low: m.low, close: m.close, volume: m.volume, src: m.src }));
  }
  // ---- the whole: the app's weeks, with eToro's older weeks and Yahoo's years before them (kept on the phone) ----
  const memo = new Map();
  async function extend(inst, rows, opts) {
    opts = opts || {};
    const id = inst.id, key = 'deep/' + id, store = opts.store, now = Date.now();
    const packR = (a) => (a || []).map((r) => [r.t, r.open, r.high, r.low, r.close]), unpackR = (a) => (a || []).map((x) => ({ t: x[0], date: new Date(x[0]).toISOString().slice(0, 10), open: x[1], high: x[2], low: x[3], close: x[4], volume: 0 }));
    let k = memo.get(key) || null;
    if (!k && store) { const v = await store.get(key).catch(() => null); if (v && v.v === 1) { k = { at: v.at, ys: v.ys, yv: v.yv || 1, deep: unpackR(v.deep), y: unpackR(v.y), yErr: v.yErr || '' }; memo.set(key, k); } }
    // read again at once, not in a week, what was kept under another Yahoo ticker or by an older read (build 177: London's and Tokyo's
    // tickers mended, Yahoo's weeks taken from a Monday)
    const fresh = k && now - (k.at || 0) < 7 * 864e5 && (k.yv || 1) === YV && (k.ys || null) === yahooSym(inst);
    if (!fresh && !opts.cachedOnly) {
      const ys = yahooSym(inst); let deep = k ? k.deep : null, y = k ? k.y : null, yErr = '', dErr = false;
      try { deep = await etoroDeep(id, opts.prio); } catch (e) { dErr = true; /* the app's weeks alone */ }
      if (ys) try { y = await yahooWeekly(ys); } catch (e) { yErr = `Yahoo did not answer (${e.status || 'no connection'}).`; }
      const missed = dErr || !!yErr;   // a read that failed is tried again in 10 minutes, not in a week
      k = { at: missed ? now - 7 * 864e5 + 600000 : now, ys, yv: YV, deep: deep || [], y: y || [], yErr };
      memo.set(key, k); if (store) Promise.resolve(store.set(key, { v: 1, at: k.at, ys: ys, yv: YV, deep: packR(k.deep), y: packR(k.y), yErr })).catch(() => {});   // kept compact: 5,000 weeks of the S&P 500 are some 200 kB
    }
    if (k && window.SRSplits && k.sv !== SRSplits.rev) { k.sv = SRSplits.rev; k.deep = SRSplits.mend(k.deep || [], SRSplits.of(id), 604800).rows; }   // build 225: eToro's older weeks too
    const n0 = rows.length; rows = sane(unglitch(rows));
    const dropped = n0 > rows.length && rows.length ? `eToro's weeks before ${new Date(rows[0].t).toISOString().slice(0, 7)} left out: on another scale.` : '';
    if (!k) return { rows, etoroFrom: rows.length ? rows[0].t : null, yahooFrom: null, note: dropped };
    const a = joinDeep(k.deep || [], rows), b = joinYahoo(k.y || [], a.rows), etoroFrom = a.rows.length ? a.rows.find((r) => r.src !== 'y').t : null;
    const note = [dropped, b.from ? `Before ${new Date(etoroFrom).toISOString().slice(0, 7)}: Yahoo's prices (${k.ys}), faded; eToro's from the line.` : k.ys ? (b.why ? `Older years left out: Yahoo's ${k.ys} did not match eToro's (${b.why}).` : (k.yErr || '')) : ''].filter(Boolean).join(' ');
    return { rows: b.rows, etoroFrom, yahooFrom: b.from, ys: k.ys, note };
  }
  window.SRDeep = { yahooSym, extend, months, yahooWeekly, anchorOf, parseYahooWeekly, joinYahoo, joinDeep, ratioOf, unglitch, sane, mondayKey, _memo: memo };
})();
