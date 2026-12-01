// NRCC Energy — Energy map tab.
// Builds two drill-down trees for one month from energy.month_map(p_month):
//   flow   — where the generated power physically goes (generators → feeders → substations → meters)
//   report — how each headline figure (gray, white, clinker I, clinker II) is built from meters, estimates and splits
// Every "sum" node is checked: its parts must add up to its value. Points that need attention are listed.

const MAP_SUM_TOL = 1; // kWh

function buildEnergyMap(D) {
  const N = x => (x === null || x === undefined || x === '' || isNaN(x)) ? 0 : Number(x);
  const F = k => N(D.F?.[k]), PP = k => N(D.pp?.[k]), DG = k => N(D.dg?.[k]), PU = k => N(D.pump?.[k]);
  const C = k => (D.calc?.[k] === null || D.calc?.[k] === undefined) ? null : Number(D.calc[k]);
  const R = k => D.rules?.[k];
  const RN = k => N(R(k));
  const nm = c => (D.names && D.names[c]) || c;
  const fk = (v, d = 0) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = (v, d = 1) => (v * 100).toFixed(d) + '%';

  // production with the same derivations calc_core uses
  const P = { ...D.P }; for (const k in P) P[k] = N(P[k]);
  if (D.per_product) {
    P.cm1_white_t = P.cm1_white_cem1_t + P.cm1_white_cem2_t;
    P.cm1_gray_t = P.cm1_opc_t + P.cm1_src_t + P.cm1_owc_t;
    P.cm1_h = P.cm1_white_cem1_h + P.cm1_white_cem2_h + P.cm1_opc_h + P.cm1_src_h + P.cm1_owc_h;
    P.cm1_gray_h = P.cm1_opc_h + P.cm1_src_h + P.cm1_owc_h;
    P.cm2_gray_t = P.cm2_opc_t + P.cm2_src_t + P.cm2_owc_t + P.cm2_fine_t + P.cm2_pozz_t;
    P.cm2_white_t = P.cm2_white_t;
    P.cm2_h = P.cm2_opc_h + P.cm2_src_h + P.cm2_owc_h + P.cm2_fine_h + P.cm2_white_h + P.cm2_pozz_h;
  } else { P.cm1_gray_h = 0; P.cm2_white_h = 0; P.cm2_white_t = 0; }
  const h1 = P.cm1_h, h2 = P.cm2_h, hs = h1 + h2;
  const white_t = N(C('Summary!D15')), gray_t = N(C('Summary!D18')), all_t = N(C('Summary!D21'));
  const kiln1_t = N(P.kiln1_t), kiln2_t = N(P.kiln2_t);
  const kf = C('A5_scale_factor');
  const scaled = kf !== null && D.calc?.A5_scale_factor !== undefined;

  const flags = [];
  let seq = 0;
  // ---- node makers ----
  const node = (o) => ({ id: o.id || ('n' + (++seq)), kids: [], ...o });
  const meter = (code, o = {}) => {
    const src = D.pp && code in D.pp ? PP(code) : D.dg && code in D.dg ? DG(code) : D.pump && code in D.pump ? PU(code) : F(code);
    return node({ kind: 'meter', code, name: nm(code), v: src, u: 'kWh', ...o });
  };
  const est = (name, v, how, o = {}) => node({ kind: 'est', name, v, u: 'kWh', sub: how, ...o });
  const share = (name, v, how, o = {}) => node({ kind: 'share', name, v, u: 'kWh', sub: how, ...o });
  const sum = (o, kids) => { const n = node({ u: 'kWh', ...o }); n.kids = kids.filter(Boolean); n.isSum = true; if (n.v === undefined) n.v = n.kids.reduce((s, k) => s + (k.minus ? -k.v : k.v), 0); return n; };

  // ---- physical tree ----
  const SC = D.sc || {};
  const toLine2 = new Set(['E2A_A01']);
  function substation(code, o = {}) {
    const ch = SC[code];
    if (!ch) {
      const m = meter(code, o);
      if (code === 'E22_1A01') {
        const e2a = meter('E2A_A01', { sub: 'Feeds Line II from this board', cross: 'Line II' });
        m.kids = [e2a];
        m.plain = 'Raw mill feed substation board. Besides raw mill 1 loads it carries unmetered crusher loads and the Line II feed (E2A_A01). How it is shared out is shown under Report figures → Raw mill 1.';
      }
      if (code === 'E14_1SA' || code === 'E1B_1S7') { m.sub = 'Feeds the water system'; m.link = 'water'; }
      return m;
    }
    const kids = ch.map(c => substation(c));
    const used = kids.reduce((s, k) => s + k.v, 0);
    const parent = F(code);
    const rem = parent - used;
    const remNode = node({ kind: 'diff', name: 'Not measured by a sub-meter', v: rem, u: 'kWh',
      sub: 'Incomer minus all sub-meters',
      plain: rem < 0 ? 'The sub-meters add up to MORE than the incoming meter. Physically that is not possible, so one of the readings (or a meter ratio) needs checking.' :
        'Small loads with no meter of their own, plus cable and transformer losses and reading-time differences.' });
    if (rem < 0 && Math.abs(rem) > Math.max(0.01 * Math.abs(parent), 1000)) {
      remNode.flag = 'red';
      flags.push({ sev: 'red', text: `${code} ${nm(code)}: sub-meters exceed the incomer by ${fk(-rem)} kWh (${pct(-rem / parent)})`, id: remNode.id });
    }
    const n = node({ kind: 'meter', code, name: nm(code), v: parent, u: 'kWh', ...o });
    n.kids = [...kids, remNode]; n.isSum = true;
    n.plain = n.plain || `Incoming meter of this substation. Below are its sub-meters; whatever they do not cover is shown as “not measured by a sub-meter”.`;
    return n;
  }
  function feeder(code, incomer, o = {}) {
    const f = meter(code, { ...o });
    f.name = `${code} · ${nm(code)}`;
    if (incomer) {
      const inc = substation(incomer);
      f.kids = [inc];
      const d = PP(code) ? (F(incomer) - PP(code)) / PP(code) : null;
      f.check = d === null ? null : { label: `Plant incomer ${incomer} vs this feeder`, value: (d > 0 ? '+' : '') + pct(d, 2), ok: Math.abs(d) <= 0.03 };
      if (d !== null && Math.abs(d) > 0.03 && Math.abs(F(incomer) - PP(code)) > N(R('X_FEEDER.min_kwh') || 30000)) flags.push({ sev: 'amber', text: `${code} vs ${incomer}: ${pct(d, 2)} (limit ±3%)`, id: f.id });
      f.plain = `Power plant outgoing feeder. At the plant end the same power is measured again by ${incomer}; the two should agree within ±3%.`;
    }
    return f;
  }

  const dgCodes = Object.keys(D.dg || {}).sort();
  const gen = dgCodes.reduce((s, c) => s + DG(c), 0);
  const genNode = sum({ id: 'gen', name: 'Generators', sub: 'Where the power comes from', plain: 'Each diesel generator has its own energy meter. Their sum is the total generation.' },
    dgCodes.map(c => meter(c)));
  const ppAux = sum({ id: 'ppaux', name: 'Power plant auxiliaries', c: 'pp', plain: 'The power plant’s own house load: pumps, separators, fans and lighting inside the power house.' },
    ['BAA901', 'BAA903', 'BAA906'].map(c => feeder(c)));
  const l1 = sum({ id: 'l1', name: 'Line I', c: 'l1', plain: 'Everything fed to Line I: crushers, raw mill 1, kiln 1, both cement mills, roller press and packing.' },
    [feeder('BAO901', 'E11_1S1'), feeder('BAO904', 'E12_1S1'), feeder('BAO905', 'E13_1S1'), feeder('BAO903', 'E14_1S1'),
     (() => { const f = feeder('BAO907'); f.plain = 'Roller press feeder. There is no separate meter at the plant end, so this power plant meter is used directly and shared between the cement mills by running hours.'; return f; })()]);
  const l2 = sum({ id: 'l2', name: 'Line II', c: 'l2', plain: 'Everything fed to Line II: raw mill 2 and kiln 2. Line II also takes a small feed from Line I’s board (E2A_A01).' },
    [feeder('BAO910', 'E1A_1S1'), feeder('BAO909', 'E1B_1S1'), PP('BAO911') ? feeder('BAO911') : null]);
  const colony = sum({ id: 'colony', name: 'Housing colony', c: 'pp', plain: 'Supply to the housing colony. Not part of any cement figure.' },
    ['BAO902', 'BAO906'].map(c => feeder(c)));
  const sent = ppAux.v + l1.v + l2.v + colony.v;
  const mdiff = gen - sent;
  const mdNode = node({ id: 'ppdiff', kind: 'diff', name: 'Power plant metering difference', v: mdiff, u: 'kWh', sub: 'Generation minus all feeders',
    plain: 'Generator meters and feeder meters never agree exactly (meter accuracy, reading time). This gap is kept separate and is never charged to cement.' });
  if (gen && Math.abs(mdiff / gen) > 0.01) flags.push({ sev: 'amber', text: `Generation vs feeders differ by ${pct(mdiff / gen, 2)}`, id: mdNode.id });
  const flow = node({ id: 'flow', name: 'Power plant generation', v: gen, u: 'kWh', isSum: false,
    plain: 'All electricity generated by the diesel generators this month, and where it went.',
    math: `<b>${fk(gen)}</b> generated = ${fk(ppAux.v)} PP auxiliaries + ${fk(l1.v)} Line I + ${fk(l2.v)} Line II + ${fk(colony.v)} colony ${mdiff >= 0 ? '+' : '−'} ${fk(Math.abs(mdiff))} metering difference` });
  flow.kids = [genNode, ppAux, l1, l2, colony, mdNode];
  // Line totals: how much of the feeders the report allocates
  const d155 = C('Consumption!D155'), d196 = C('Consumption!D196');
  if (d155 !== null) l1.check = { label: 'Not allocated to any process (metering mismatch)', value: `${fk(d155)} kWh (${pct(d155 / l1.v, 2)})`, ok: Math.abs(d155 / l1.v) <= 0.03 };
  if (d196 !== null) l2.check = { label: 'Not allocated to any process (metering mismatch)', value: `${fk(d196)} kWh (${pct(d196 / l2.v, 2)})`, ok: Math.abs(d196 / l2.v) <= 0.03 };

  // ---- report tree ----
  const a6 = RN('A6.kiln1_share'), k2 = RN('A6L2.kiln2_share'), cs = RN('A12.clinker_share');
  const kfTxt = scaled ? ` × ${N(kf).toFixed(3)} scale` : '';
  const scaleNote = scaled ? ` Estimates were larger than the meter this month, so they were scaled down by factor ${N(kf).toFixed(3)} (rule A5).` : '';

  const ls1 = sum({ id: 'ls1', name: 'Limestone crusher 1', v: C('Consumption!D84'), c: 'l1', rateT: P.ls1_t, rateU: 't limestone',
    plain: 'Crushes the quarry limestone. Two meters plus an estimate for small loads that have no meter.' },
    [meter('E21_1A01'), meter('E11_1S5'), est('Small unmetered loads (estimate)', C('Data!I17'), `${RN('A4a.kw')} kW × ${fk(P.ls1_h, 1)} running h${kfTxt}`)]);
  const i54 = RN('A8.kw') * P.add_h, i53 = F('C13_1A01') - i54;
  const corr = sum({ id: 'corr', name: 'Corrective crusher', v: C('Consumption!D90'), c: 'l1', rateT: P.corr_t, rateU: 't material',
    plain: 'Crushes the corrective materials that adjust the raw-mix chemistry.' },
    [meter('E11_1S7'), est('Small unmetered loads (estimate)', C('Data!I18'), `${RN('A4b.kw')} kW × ${fk(P.corr_h, 1)} running h${kfTxt}`),
     share('Its part of the crusher aux meter C13_1A01', i53, `${fk(F('C13_1A01'))} kWh minus additive crusher ${RN('A8.kw')} kW × ${fk(P.add_h, 1)} h`)]);
  const i20parts = [
    meter('E22_1A01'),
    est('Line II raw-mill feed loads on this board', C('Data!I12'), `3 × ${RN('A1.kw_each')} kW × ${fk(P.rm2_h, 1)} h raw mill 2${kfTxt}, plus E2A_A01 less LS crusher 2 share`, { minus: true }),
    est('LS crusher 2 auxiliaries (estimate)', C('Data!I16'), `(${RN('A3.kw')} + ${RN('A2.kw')}) kW × ${fk(P.ls2_h, 1)} h`, { minus: true }),
    est('LS crusher 1 small loads (estimate)', C('Data!I17'), 'see Limestone crusher 1', { minus: true }),
    est('Corrective crusher small loads (estimate)', C('Data!I18'), 'see Corrective crusher', { minus: true }),
    est('Additive crusher small loads (estimate)', C('Data!I19'), `${RN('A4c.kw')} kW × ${fk(P.add_h, 1)} h${kfTxt}`, { minus: true })];
  const i20 = sum({ id: 'i20', name: 'Unmetered remainder of raw mill feed board', v: C('Data!I20'), c: 'l1',
    plain: 'The raw mill feed board (E22_1A01) also carries loads that belong elsewhere. Their estimates are subtracted; what remains belongs to raw mill 1.' + scaleNote + (N(C('Data!I20')) === 0 && scaled ? ' The remainder is therefore zero.' : '') }, i20parts);
  if (scaled) { i20.isSum = false; i20.math = `Estimates (${fk(C('Data!I12') + C('Data!I16') + C('Data!I17') + C('Data!I18') + C('Data!I19'))} kWh after scaling) used up the whole meter: remainder = <b>0</b>`; }
  const rm1 = sum({ id: 'rm1', name: 'Raw mill 1', v: C('Consumption!D98'), c: 'l1', rateT: P.rm1_t, rateU: 't raw meal',
    plain: 'Grinds and dries the raw mix into raw meal. It also carries half of the preheater/compressed-air/A-C meter.' },
    [meter('E12_1S3'), meter('E12_1S5'), meter('E12_1S6'),
     share('Preheater, compressed air, A/C — raw mill share', F('E12_1S4') * (1 - a6), `E12_1S4 ${fk(F('E12_1S4'))} kWh × ${pct(1 - a6, 0)} (rule A6)`, { code: 'E12_1S4' }), i20]);
  const k1 = sum({ id: 'k1', name: 'Kiln 1', v: C('Consumption!D110'), c: 'l1', rateT: kiln1_t, rateU: 't clinker',
    plain: 'Burns raw meal into clinker. The largest users are the gas fans and the kiln incomer (drive, transformers, ESP fan).' },
    [share('Preheater, compressed air, A/C — kiln share', F('E12_1S4') * a6, `E12_1S4 ${fk(F('E12_1S4'))} kWh × ${pct(a6, 0)} (rule A6)`, { code: 'E12_1S4' }),
     meter('E12_1S7'), meter('E12_1S8'), meter('E12_1S9'), meter('E12_1SA'), substation('E13_1S1')]);
  const w1v = C('Data!I66'), w2v = C('Data!I67'), wt = C('water_treatment_station');
  const plantUtil = R('A9c.treatment') === 'plant_utility';
  const pool = F('E14_1SA') + F('E1B_1S7'), wrem = pool - PU('M21_1A01') - PU('M21_1A02') - PU('M21_1A05'), s1 = RN('A9.line1_share');
  const water1 = sum({ id: 'w1', name: 'Water pumps, Line I', v: w1v, c: 'ut', plain: 'Line I water pumps, metered separately.' },
    [meter('M21_1A01'), meter('M21_1A02'), plantUtil ? share('Share of water-system remainder', s1 * wrem, `${fk(wrem)} kWh × ${pct(s1, 0)}`) : null]);
  const water2 = sum({ id: 'w2', name: 'Water pumps, Line II', v: w2v, c: 'ut', plain: 'Line II water pump, metered separately.' },
    [meter('M21_1A05'), plantUtil ? share('Share of water-system remainder', (1 - s1) * wrem, `${fk(wrem)} kWh × ${pct(1 - s1, 0)}`) : null]);
  const wts = node({ id: 'wts', kind: 'share', name: 'Water treatment station', v: wt, u: 'kWh', sub: 'Pool minus the pumps',
    plain: 'What the water feeders supply beyond the metered pumps. Treated as non-plant use (rule A9c), so it is not in any cement figure.' });
  const water = sum({ id: 'water', name: 'Water system', v: pool, c: 'ut',
    plain: 'Two feeders supply the water system: E14_1SA (Line I board) and E1B_1S7 (Line II board). The pumps are metered; the rest is the water treatment station.' },
    [meter('E14_1SA'), meter('E1B_1S7')]);
  water.math = `${fk(F('E14_1SA'))} + ${fk(F('E1B_1S7'))} = <b>${fk(pool)} kWh</b> → Line I pumps ${fk(w1v)} + Line II pumps ${fk(w2v)} + treatment station ${fk(wt)}`;
  water.isSum = true; water.also = [water1, water2, wts];
  const c28 = C('Summary!C28');
  const utilPool = sum({ id: 'upool', name: 'Shared utilities pool', v: c28, c: 'ut',
    plain: 'Plant-wide loads that serve both clinker and cement: the workshop and the Line I water pumps.' },
    [meter('E11_1S8'), water1, R('A12c.treatment') === 'into_utilities' ? node({ kind: 'diff', name: 'Line I unallocated difference', v: d155, u: 'kWh' }) : null]);
  const ut1 = node({ id: 'ut1', name: 'Utilities, clinker share', v: C('Summary!C11'), u: 'kWh', c: 'ut', kids: [utilPool],
    plain: `The shared utilities pool is split ${pct(cs, 0)} to clinker and ${pct(1 - cs, 0)} to cement grinding (rule A12).`,
    math: `${fk(c28)} kWh pool × ${pct(cs, 0)} = <b>${fk(C('Summary!C11'))} kWh</b>` });
  const clk1 = node({ id: 'clk1', name: 'Clinker I incl. utilities', v: C('Summary!E12'), u: 'kWh/t', d: 2, c: 'l1', per: { div: kiln1_t, u: 'kWh/t clinker' },
    plain: 'All Line I energy up to the kiln, divided by the clinker kiln 1 made. Raw mill and crusher energy is also counted per tonne of clinker here.',
    math: `${fk(C('Summary!C12'))} kWh ÷ ${fk(kiln1_t)} t clinker = <b>${fk(C('Summary!E12'), 2)} kWh/t</b>` });
  clk1.kids = [ls1, corr, rm1, k1, ut1]; clk1.sumOf = C('Summary!C12');

  // cement grinding
  const i45 = F('E14_1S3') + F('E14_1S4'), sh1 = hs ? h1 / hs : 0;
  const rem14 = C('E14_substation_remainder'), useS2 = R('S2.treatment') === 'cement_mills', shareS = hs ? h1 / hs : 0.5;
  const cm1 = sum({ id: 'cm1', name: 'Cement mill 1 area', v: C('Consumption!D122'), c: 'cm',
    plain: `Cement mill 1 motors plus its share of meters that serve both mills. Shares follow running hours: mill 1 ran ${fk(h1, 1)} h, mill 2 ${fk(h2, 1)} h.` },
    [meter('E14_1S6'), meter('E14_1S8'), share('Shared mill transformers, mill 1 share', i45 * sh1, `(E14_1S3 + E14_1S4) ${fk(i45)} kWh × ${pct(sh1)}`),
     useS2 ? share('Unmetered rest of cement substation, mill 1 share', rem14 * shareS, `${fk(rem14)} kWh × ${pct(shareS)} (rule S2)`) : null]);
  const cm2 = sum({ id: 'cm2', name: 'Cement mill 2 area', v: C('Consumption!D128'), c: 'cm',
    plain: `Cement mill 2 motors plus its share of meters that serve both mills. Shares follow running hours: mill 1 ran ${fk(h1, 1)} h, mill 2 ${fk(h2, 1)} h.` },
    [meter('E14_1S7'), meter('E14_1S9'), share('Shared mill transformers, mill 2 share', i45 * (1 - sh1), `(E14_1S3 + E14_1S4) ${fk(i45)} kWh × ${pct(1 - sh1)}`),
     useS2 ? share('Unmetered rest of cement substation, mill 2 share', rem14 * (1 - shareS), `${fk(rem14)} kWh × ${pct(1 - shareS)} (rule S2)`) : null]);
  const pooled = R('A10.method') === 'pooled';
  const f1w = h1 ? (h1 - P.cm1_gray_h) / h1 : 1, f2g = h2 ? (h2 - P.cm2_white_h) / h2 : 1, psh = hs ? h1 / hs : 0;
  const part = (area, f, label) => f > 1e-9 ? share(`${label}`, area.v * f, `${area.name} ${fk(area.v)} kWh × ${pct(f)}`, { kids: [area] }) : null;
  const grayMills = sum({ id: 'gmills', name: 'Gray cement — mills', v: C('Consumption!G137'), c: 'cm',
    plain: pooled ? 'Both mill areas are pooled and shared by running hours.' : 'Each mill’s energy is shared between gray and white by the hours that mill ran on each product.' },
    pooled ? [part(cm1, 1 - psh, 'Cement mill 1 area, gray share'), part(cm2, 1 - psh, 'Cement mill 2 area, gray share')]
      : [part(cm1, 1 - f1w, 'Cement mill 1 area, gray share'), part(cm2, f2g, 'Cement mill 2 area, gray share')]);
  const whiteMills = sum({ id: 'wmills', name: 'White cement — mills', v: C('Consumption!F137'), c: 'cm', plain: grayMills.plain },
    pooled ? [part(cm1, psh, 'Cement mill 1 area, white share'), part(cm2, psh, 'Cement mill 2 area, white share')]
      : [part(cm1, f1w, 'Cement mill 1 area, white share'), part(cm2, 1 - f2g, 'Cement mill 2 area, white share')]);
  const rpG = C('Consumption!G143'), rpW = C('Consumption!F143');
  const rpGray = node({ id: 'rpg', kind: 'share', name: 'Roller press, gray share', v: rpG, u: 'kWh', c: 'cm', kids: [meter('BAO907')],
    plain: 'The roller press pre-grinds for both mills, so its feeder is shared by mill running hours and product.', math: `${fk(PP('BAO907'))} kWh roller press → gray share <b>${fk(rpG)} kWh</b>` });
  const rpWhite = node({ id: 'rpw', kind: 'share', name: 'Roller press, white share', v: rpW, u: 'kWh', c: 'cm', kids: [meter('BAO907')],
    plain: rpGray.plain, math: `${fk(PP('BAO907'))} kWh roller press → white share <b>${fk(rpW)} kWh</b>` });
  const cemUtil = c28 * (1 - cs), c23 = C('Summary!C23'), whUtil = cemUtil - c23;
  const utG = node({ id: 'utg', kind: 'share', name: 'Utilities, gray share', v: c23, u: 'kWh', c: 'ut', kids: [utilPool],
    plain: `The ${pct(1 - cs, 0)} of the utilities pool that belongs to cement grinding, shared between gray and white by mill hours (rule A12b).`,
    math: `${fk(c28)} × ${pct(1 - cs, 0)} = ${fk(cemUtil)} kWh → gray share <b>${fk(c23)} kWh</b>` });
  const utW = node({ id: 'utw', kind: 'share', name: 'Utilities, white share', v: whUtil, u: 'kWh', c: 'ut', kids: [utilPool], plain: utG.plain,
    math: `${fk(c28)} × ${pct(1 - cs, 0)} = ${fk(cemUtil)} kWh → white share <b>${fk(whUtil)} kWh</b>` });
  const pack = node({ id: 'pack', name: 'Packing', v: C('Summary!C36'), u: 'kWh/t', d: 2, c: 'pk', kids: [meter('E14_1S5')],
    plain: 'The packing plant bags both gray and white cement, so its meter is divided by all cement made.',
    math: `${fk(F('E14_1S5'))} kWh ÷ (${fk(gray_t)} gray + ${fk(white_t)} white = ${fk(all_t)} t) = <b>${fk(C('Summary!C36'), 2)} kWh/t</b>` });
  const grind = node({ id: 'grind', name: 'Grinding incl. utilities', v: C('Summary!C35'), u: 'kWh/t', d: 2, c: 'cm', per: { div: gray_t, u: 'kWh/t' },
    plain: 'Gray share of the cement mills, the roller press and the utilities, divided by the gray cement made.',
    math: `${fk(C('Summary!C24'))} kWh ÷ ${fk(gray_t)} t gray = <b>${fk(C('Summary!C35'), 2)} kWh/t</b>` });
  grind.kids = [grayMills, rpGray, utG]; grind.sumOf = C('Summary!C24');
  const k2bas = R('K2.basis');
  const ratioG = node({ id: 'ratg', name: 'Clinker per tonne of gray cement', v: C('Summary!C30'), u: 't/t', d: 3, c: 'l1',
    plain: 'Gray cement is clinker plus additives. This ratio turns “per tonne of clinker” into “per tonne of cement”.',
    math: `${fk(P.clinker_gray_t, 1)} t clinker used ÷ ${fk(k2bas === 'cm2_only' ? P.cm2_gray_t : gray_t)} t gray = <b>${fk(C('Summary!C30'), 3)}</b>` });
  const clkG = node({ id: 'clkg', name: 'Clinker part', v: C('Summary!C33'), u: 'kWh/t', d: 2, c: 'l1', kids: [clk1, ratioG],
    plain: 'Energy per tonne of Line I clinker, scaled to the clinker inside one tonne of gray cement.',
    math: `${fk(C('Summary!E12'), 2)} kWh/t clinker × ${fk(C('Summary!C30'), 3)} = <b>${fk(C('Summary!C33'), 2)} kWh/t</b>` });
  const grayEst = D.calc?.status_gray, whiteEst = D.calc?.status_white;
  if (grayEst && C('Summary!C38') !== null) {
    const est33 = C('Summary!C38') - N(C('Summary!C35')) - N(C('Summary!C36'));
    clkG.v = est33; clkG.kids = [ratioG]; clkG.est = true;
    clkG.plain = 'Kiln 1 did not run this month, so there is no clinker energy of its own. The report uses the average clinker kWh/t of the last three months when kiln 1 ran (decision 51), scaled by this month’s clinker ratio.';
    clkG.math = `Average clinker kWh/t (last 3 running months) ${N(C('Summary!C30')) ? fk(est33 / C('Summary!C30'), 2) : '—'} × ${fk(C('Summary!C30'), 3)} = <b>${fk(est33, 2)} kWh/t</b> (estimate)`;
  }
  const gray = node({ id: 'gray', name: 'Gray cement', v: C('Summary!C38'), u: 'kWh/t', d: 2, c: 'l1', kids: [clkG, grind, pack], addKids: true, sub: grayEst ? 'Estimated: kiln 1 stopped' : undefined,
    plain: 'Electricity per tonne of gray cement: making its clinker, grinding it, and packing it.',
    math: `${fk(C('Summary!C33'), 2)} clinker + ${fk(C('Summary!C35'), 2)} grinding + ${fk(C('Summary!C36'), 2)} packing = <b>${fk(C('Summary!C38'), 2)} kWh/t</b>` });

  // Line II
  const i15 = RN('A2.kw') * P.ls2_h, i11 = F('E2A_A01') - i15, i12 = N(C('Data!I12'));
  const ls2 = sum({ id: 'ls2', name: 'Limestone crusher 2', v: C('Summary!K6'), c: 'l2', rateT: P.ls2_t, rateU: 't limestone',
    plain: 'Second limestone crusher. Main drive and auxiliaries are metered; small loads are estimated.' },
    [meter('E21_M05'), meter('E11_1S9'), est('Small unmetered loads (estimate)', C('Data!I16'), `(${RN('A3.kw')} + ${RN('A2.kw')}) kW × ${fk(P.ls2_h, 1)} h`)]);
  const d182 = sum({ id: 'd182', name: 'Raw mill 2 loads on Line I board', v: i12, c: 'l2',
    plain: 'Raw mill 2 feed equipment is supplied from Line I’s raw mill feed board. It is moved to Line II here.' },
    [est('Feed motors (estimate)', i12 - i11, `3 × ${RN('A1.kw_each')} kW × ${fk(P.rm2_h, 1)} h${kfTxt}`),
     share('Line II feed meter less LS crusher 2 share', i11, `E2A_A01 ${fk(F('E2A_A01'))} − ${RN('A2.kw')} kW × ${fk(P.ls2_h, 1)} h`, { code: 'E2A_A01' })]);
  const useS1 = R('S1.treatment') === 'raw_mill_2_area', e1arem = C('E1A_substation_remainder');
  const d180 = sum({ id: 'd180', name: 'Raw mill 2 area meters', v: C('Consumption!D180'), c: 'l2', plain: 'Raw mill 2 meters on its own substation.' },
    [meter('E1A_1S3'), meter('E1A_1S5'), meter('E1A_1S6'), useS1 ? share('Unmetered rest of raw mill 2 substation', e1arem, 'Rule S1') : null,
     k2 < 1 ? share('Preheater 2 transformer, raw mill share', F('E1A_1S4') * (1 - k2), `× ${pct(1 - k2, 0)}`, { code: 'E1A_1S4' }) : null]);
  const rm2 = sum({ id: 'rm2', name: 'Raw mill 2', v: C('Summary!K8'), c: 'l2', rateT: P.rm2_t, rateU: 't raw meal',
    plain: 'Raw mill 2, including its loads that sit on Line I’s board.' }, [d180, d182]);
  const kl2 = sum({ id: 'kl2', name: 'Kiln 2', v: C('Summary!K9'), c: 'l2', rateT: kiln2_t, rateU: 't clinker', plain: 'Kiln 2 with its fans and auxiliaries.' },
    [meter('E1A_1S8'), meter('E1A_1S7'), share('Preheater 2 transformer, kiln share', F('E1A_1S4') * k2, `E1A_1S4 × ${pct(k2, 0)} (rule A6L2)`, { code: 'E1A_1S4' }),
     meter('E1B_1S6'), meter('E1B_1S3'), meter('E1B_1S4'), meter('E1B_1S5')]);
  const ut2 = sum({ id: 'ut2', name: 'Utilities Line II', v: C('Summary!K11'), c: 'ut', plain: 'Line II water pumps' + (R('A13.treatment') === 'into_utilities' ? ' plus the Line II metering mismatch (rule A13).' : '.') },
    [water2, N(C('Consumption!D187')) ? node({ kind: 'meter', code: 'E1B_1S7', name: 'Water pump feeder counted again (rule A9b)', v: C('Consumption!D187'), u: 'kWh' }) : null,
     N(C('Summary!J11')) ? node({ kind: 'diff', name: 'Line II mismatch', v: C('Summary!J11'), u: 'kWh' }) : null]);
  const clk2 = node({ id: 'clk2', name: 'Clinker II incl. utilities', v: C('Summary!M12'), u: 'kWh/t', d: 2, c: 'l2', per: { div: kiln2_t, u: 'kWh/t clinker' },
    plain: 'All Line II energy up to kiln 2, divided by the clinker kiln 2 made.',
    math: `${fk(C('Summary!K12'))} kWh ÷ ${fk(kiln2_t, 1)} t clinker = <b>${fk(C('Summary!M12'), 2)} kWh/t</b>` });
  clk2.kids = [ls2, rm2, kl2, ut2]; clk2.sumOf = C('Summary!K12');

  // white cement
  const ratioW = node({ id: 'ratw', name: 'Clinker per tonne of white cement', v: C('Summary!J29'), u: 't/t', d: 3, c: 'l2',
    plain: 'White cement is made from Line II clinker. This ratio turns “per tonne of clinker” into “per tonne of white cement”.',
    math: `${fk(P.clinker_white_t, 1)} t clinker ÷ ${fk(white_t)} t white = <b>${fk(C('Summary!J29'), 3)}</b>` });
  const clkW = node({ id: 'clkw', name: 'Clinker part', v: C('Summary!J32'), u: 'kWh/t', d: 2, c: 'l2', kids: [clk2, ratioW],
    plain: 'Energy per tonne of Line II clinker, scaled to the clinker inside one tonne of white cement.',
    math: `${fk(C('Summary!M12'), 2)} kWh/t clinker × ${fk(C('Summary!J29'), 3)} = <b>${fk(C('Summary!J32'), 2)} kWh/t</b>` });
  const grindW = node({ id: 'grindw', name: 'Grinding incl. utilities', v: C('Summary!J34'), u: 'kWh/t', d: 2, c: 'cm', per: { div: white_t, u: 'kWh/t' },
    plain: 'White share of the cement mills, the roller press and the utilities, divided by the white cement made.',
    math: `${fk(C('Summary!C17') + (R('A12b.basis') === 'gray_only' ? 0 : whUtil))} kWh ÷ ${fk(white_t)} t white = <b>${fk(C('Summary!J34'), 2)} kWh/t</b>` });
  grindW.kids = [whiteMills, rpWhite, R('A12b.basis') === 'gray_only' ? null : utW].filter(Boolean);
  grindW.sumOf = C('Summary!C17') + (R('A12b.basis') === 'gray_only' ? 0 : whUtil);
  if (whiteEst && C('Summary!J37') !== null) {
    const estW = C('Summary!J37') - N(C('Summary!J34')) - N(C('Summary!J35'));
    clkW.v = estW; clkW.kids = [ratioW]; clkW.est = true;
    clkW.plain = 'Kiln 2 did not run this month. The report uses the average clinker kWh/t of the last three months when kiln 2 ran, scaled by this month’s clinker ratio.';
    clkW.math = `Average clinker kWh/t (last 3 running months) × ${fk(C('Summary!J29'), 3)} = <b>${fk(estW, 2)} kWh/t</b> (estimate)`;
  }
  const white = node({ id: 'white', name: 'White cement', v: C('Summary!J37'), u: 'kWh/t', d: 2, c: 'l2', kids: [clkW, grindW, pack], addKids: true, sub: whiteEst ? 'Estimated: kiln 2 stopped' : undefined,
    plain: 'Electricity per tonne of white cement: its clinker (from Line II), grinding, and packing.',
    math: `${fk(C('Summary!J32'), 2)} clinker + ${fk(C('Summary!J34'), 2)} grinding + ${fk(C('Summary!J35'), 2)} packing = <b>${fk(C('Summary!J37'), 2)} kWh/t</b>` });

  const report = node({ id: 'report', name: 'Headline figures', v: null, kids: [gray, white, clk1, clk2, water],
    plain: 'The four headline figures of the monthly report. Tap one to see how it is built, down to the meters.' });

  // ---- checks: every sum must add up ----
  let checked = 0; const broken = [];
  const seen = new Set();
  (function walk(n) {
    if (seen.has(n)) return; seen.add(n);
    let target = null, got = null;
    if (n.isSum && n.kids.length) { target = n.v; got = n.kids.reduce((s, k) => s + (k.minus ? -k.v : k.v), 0); }
    else if (n.sumOf !== undefined && n.sumOf !== null) { target = n.sumOf; got = n.kids.filter(k => k.u === 'kWh').reduce((s, k) => s + k.v, 0); }
    else if (n.addKids) { target = n.v; got = n.kids.reduce((s, k) => s + k.v, 0); }
    if (target !== null && n.kind !== 'diff' && !(n.kind === 'meter' && SC[n.code])) {
      checked++;
      const tol = n.u === 'kWh/t' ? 0.02 : MAP_SUM_TOL;
      if (Math.abs(target - got) > tol) { n.broken = true; broken.push(n); }
    }
    (n.kids || []).forEach(walk); (n.also || []).forEach(walk);
  })({ kids: [flow, report] });

  // report freshness
  const st = D.stored || {};
  const stale = ['Summary!C38', 'Summary!J37', 'Summary!E12', 'Summary!M12'].some(k => st[k] !== undefined && st[k] !== null && C(k) !== null && Math.abs(Number(st[k]) - C(k)) > 0.01);

  return { flow, report, flags, checked, broken, stale, gen, sent, mdiff, l1, l2, ppAux, colony, gray, white, clk1, clk2, water };
}

// ---------------- UI ----------------
let MAP = null, MAPSTACK = [], MAPVIEW = 'flow', MAPMONTH = null;

async function mapTab() {
  const pane = $('#pane');
  pane.innerHTML = '<div class="card">Loading the energy map…</div>';
  let D;
  try { D = await q(sb.schema('energy').rpc('month_map', { p_month: state.month })); }
  catch (e) { pane.innerHTML = `<div class="card"><h2>Energy map</h2><p class="neg">Could not load this month: ${esc(e.message || e)}</p></div>`; return; }
  if (!D || !D.dg || !Object.keys(D.dg).length) { pane.innerHTML = '<div class="card"><h2>Energy map</h2><p class="muted">No readings for this month yet.</p></div>'; return; }
  try { MAP = buildEnergyMap(D); }
  catch (e) { pane.innerHTML = `<div class="card"><h2>Energy map</h2><p class="neg">This month’s data is incomplete for the map (${esc(e.message)}).</p></div>`; return; }
  if (MAPMONTH !== state.month) { MAPSTACK = []; MAPMONTH = state.month; }
  mapRender();
}

function mapFind(root, pred) {
  const path = [], seen = new Set();
  function dfs(n) { if (seen.has(n)) return false; seen.add(n); path.push(n); if (pred(n)) return true; for (const k of [...(n.kids || []), ...(n.also || [])]) if (dfs(k)) return true; path.pop(); return false; }
  return dfs(root) ? path : null;
}
function mapUses(code) {
  const out = [], seen = new Set();
  (function dfs(n, path) { if (seen.has(n)) return; seen.add(n); if (n.code === code && path.length) out.push(path); (n.kids || []).forEach(k => dfs(k, [...path, n])); (n.also || []).forEach(k => dfs(k, [...path, n])); })(MAP.report, []);
  const names = new Set();
  return out.map(p => p.filter(x => x.id !== 'report')).filter(p => { const k = p[p.length - 1]?.id; if (!k || names.has(k)) return false; names.add(k); return true; });
}

function mapGo(view, ids) {
  MAPVIEW = view; const root = MAP[view];
  if (!ids || !ids.length) { MAPSTACK = [root]; return mapRender(); }
  const path = mapFind(root, n => n.id === ids[ids.length - 1]);
  MAPSTACK = path || [root]; mapRender();
}

function mapRender() {
  const pane = $('#pane');
  const root = MAP[MAPVIEW];
  if (!MAPSTACK.length || MAPSTACK[0] !== root) MAPSTACK = [root];
  const cur = MAPSTACK[MAPSTACK.length - 1];
  const M = MAP;
  const val = (n, u) => n.v === null || n.v === undefined ? '—' : `${fmt(n.v, n.d ?? (n.u === 'kWh' ? 0 : 2))}<small> ${esc(u || n.u)}</small>`;
  const status = M.stale
    ? `<div class="mp-chk warn">The report was not recalculated after the last change. Recalculate on the Checks tab so the map and the report agree.</div>`
    : `<div class="mp-chk ok">Map matches the report · ${M.checked - M.broken.length} of ${M.checked} sums add up${M.broken.length ? ` · <b>${M.broken.length} do not</b>` : ''}</div>`;
  const flagsHtml = M.flags.length ? `<details class="mp-flags"><summary>${M.flags.length} point${M.flags.length > 1 ? 's' : ''} to look at</summary>${M.flags.map((f, i) => `<button class="mp-flag ${f.sev}" data-flag="${i}">${esc(f.text)}</button>`).join('')}</details>` : '';
  const codes = Object.keys({ ...(MAPDATA_NAMES()) });
  pane.innerHTML = `<div class="card mp">
    <div class="mp-head"><div><h2>Energy map</h2><div class="muted">${monthLabel(state.month)} · tap any box to go one level deeper</div></div>
      <div class="mp-seg" role="tablist"><button class="${MAPVIEW === 'flow' ? 'on' : ''}" data-view="flow">Power flow</button><button class="${MAPVIEW === 'report' ? 'on' : ''}" data-view="report">Report figures</button></div></div>
    ${status}${flagsHtml}
    <div class="mp-search"><input id="mpSearch" list="mpCodes" placeholder="Find a meter, e.g. E12_1S7 or ID fan" autocomplete="off"><datalist id="mpCodes">${codes.map(c => `<option value="${esc(c)}">${esc(MAPDATA_NAMES()[c])}</option>`).join('')}</datalist></div>
    ${MAPSTACK.length === 1 ? mapOverview() : ''}
  </div>
  <div class="card mp" id="mpNode">
    <div class="mp-crumbs">${MAPSTACK.map((n, i) => `<button data-depth="${i}" ${i === MAPSTACK.length - 1 ? 'aria-current="page"' : ''}>${esc(n.name)}</button>`).join('<span aria-hidden="true">›</span>')}</div>
    <div class="mp-top"><div><h2>${esc(cur.name)}${cur.code ? ` <span class="mp-code">${esc(cur.code)}</span>` : ''}</h2>${cur.sub ? `<div class="muted">${esc(cur.sub)}</div>` : ''}</div>
      <div class="mp-big ${cur.v < 0 ? 'neg' : ''}">${val(cur)}</div></div>
    ${cur.plain ? `<p class="mp-plain">${esc(cur.plain)}</p>` : ''}
    ${mapMath(cur)}
    ${cur.rateT ? `<p class="muted">Own rate: ${fmt(cur.v / cur.rateT, 2)} kWh per ${esc(cur.rateU)} (${fmt(cur.rateT)} t).</p>` : ''}
    ${cur.check ? `<div class="mp-chk ${cur.check.ok ? 'ok' : 'warn'}">${esc(cur.check.label)}: <b>${esc(cur.check.value)}</b></div>` : ''}
    ${cur.broken ? `<div class="mp-chk warn">The parts below do not add up to this value. Please report this.</div>` : ''}
    ${mapKids(cur)}
    ${cur.also ? `<h3>Where it goes</h3><div class="mp-rows">${cur.also.map(k => mapRow(k, cur)).join('')}</div>` : ''}
    ${cur.code ? mapUsedIn(cur) : ''}
    <div class="mp-nav noprint">${MAPSTACK.length > 1 ? '<button class="sec" id="mpUp">Back one level</button>' : ''}</div>
  </div>`;
  pane.querySelectorAll('[data-view]').forEach(b => b.onclick = () => mapGo(b.dataset.view));
  pane.querySelectorAll('[data-depth]').forEach(b => b.onclick = () => { MAPSTACK = MAPSTACK.slice(0, +b.dataset.depth + 1); mapRender(); });
  pane.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const n = mapChildById(cur, b.dataset.open); if (n) { MAPSTACK.push(n); mapRender(); mapScroll(); } });
  pane.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => { const [v, ...ids] = b.dataset.jump.split('/'); mapGo(v, ids); mapScroll(); });
  pane.querySelectorAll('[data-flag]').forEach(b => b.onclick = () => { const f = M.flags[+b.dataset.flag]; mapGo('flow', [f.id]); mapScroll(); });
  const up = $('#mpUp'); if (up) up.onclick = () => { MAPSTACK.pop(); mapRender(); };
  const s = $('#mpSearch');
  s.onchange = () => { const v = s.value.trim().toUpperCase(); const name = s.value.trim().toLowerCase();
    let path = mapFind(MAP.flow, n => n.code && n.code.toUpperCase() === v) || mapFind(MAP.flow, n => n.code && (n.name || '').toLowerCase().includes(name));
    let view = 'flow';
    if (!path) { path = mapFind(MAP.report, n => n.code && n.code.toUpperCase() === v); view = 'report'; }
    if (path) { MAPVIEW = view; MAPSTACK = path; mapRender(); mapScroll(); } else toast('No meter found for “' + s.value + '”'); };
}
function MAPDATA_NAMES() { const o = {}; const seen = new Set(); (function w(n) { if (seen.has(n)) return; seen.add(n); if (n.code && n.kind === 'meter') o[n.code] = n.name.replace(/^\w+ · /, ''); (n.kids || []).forEach(w); (n.also || []).forEach(w); })({ kids: [MAP.flow, MAP.report] }); return o; }
function mapScroll() { const el = $('#mpNode'); if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
function mapChildById(cur, id) { return [...(cur.kids || []), ...(cur.also || [])].find(k => k.id === id); }

function mapMath(n) {
  if (n.math) return `<div class="mp-math">${n.math}</div>`;
  if (n.isSum && n.kids.length > 1) {
    const parts = n.kids.map((k, i) => { const neg = (k.minus ? -1 : 1) * k.v < 0; return `${i ? (neg ? ' − ' : ' + ') : (neg ? '− ' : '')}${fmt(Math.abs(k.v))}`; }).join('');
    return `<div class="mp-math">${parts} = <b>${fmt(n.v)} kWh</b></div>`;
  }
  if (n.isSum && n.kids.length === 1 && n.kids[0].kind === 'meter') return '';
  return '';
}
function mapRow(k, parent) {
  const per = parent.per;
  const v = per && k.u === 'kWh' && per.div ? k.v / per.div : k.v;
  const u = per && k.u === 'kWh' && per.div ? per.u : k.u;
  const d = k.d ?? (u === 'kWh' ? 0 : 2);
  const base = parent.u === u && parent.v ? Math.abs(parent.v) : Math.max(...[...(parent.kids || []), ...(parent.also || [])].map(x => Math.abs(per && x.u === 'kWh' && per.div ? x.v / per.div : x.v)), 1);
  const w = isFinite(v) ? Math.min(100, 100 * Math.abs(v) / (base || 1)) : 0;
  const open = (k.kids && k.kids.length) || k.also || k.plain || k.code;
  const tag = k.est ? 'estimate' : { est: 'estimate', share: 'share', diff: 'difference' }[k.kind];
  const sub = [k.code && !k.name.startsWith(k.code) && !(k.sub || '').includes(k.code) ? k.code : '', k.sub || '', per && k.u === 'kWh' ? `${fmt(k.v)} kWh` : '', k.cross ? `→ ${k.cross}` : ''].filter(Boolean).join(' · ');
  return `<${open ? 'button' : 'div'} class="mp-row ${k.flag || ''} c-${k.c || parent.c || 'pp'}" ${open ? `data-open="${k.id}"` : ''}>
    <span class="mp-n">${k.minus ? '− ' : ''}${esc(k.name)}${tag ? ` <span class="mp-tag">${tag}</span>` : ''}${k.flag ? ' <span class="mp-tag red">check</span>' : ''}${k.broken ? ' <span class="mp-tag red">sum</span>' : ''}</span>
    <span class="mp-v ${v < 0 ? 'neg' : ''}">${fmt(v, d)} <small>${esc(u)}</small></span>
    ${sub ? `<span class="mp-s">${esc(sub)}</span>` : ''}
    <span class="mp-bar"><i style="width:${w.toFixed(1)}%"></i></span>${open ? '<span class="mp-go" aria-hidden="true">›</span>' : ''}</${open ? 'button' : 'div'}>`;
}
function mapKids(n) {
  if (!n.kids || !n.kids.length) return n.code ? '' : '<p class="muted">This is the bottom level: it comes straight from the meter readings or production figures.</p>';
  const title = n.kids.every(k => k.kind === 'meter') ? 'Meters' : 'Made of';
  return `<h3>${title}</h3><div class="mp-rows">${n.kids.map(k => mapRow(k, n)).join('')}</div>`;
}
function mapUsedIn(n) {
  const uses = mapUses(n.code);
  const loc = mapFind(MAP.flow, x => x.code === n.code);
  const locTxt = loc ? loc.slice(1, -1).map(x => x.name).join(' › ') : '';
  return `${locTxt && MAPVIEW !== 'flow' ? `<h3>Where it sits</h3><button class="mp-link" data-jump="flow/${loc.map(x => x.id).slice(1).join('/')}">${esc(locTxt)}</button>` : ''}
    ${uses.length ? `<h3>Used in the report</h3>${uses.map(p => `<button class="mp-link" data-jump="report/${p.map(x => x.id).join('/')}">${esc(p.map(x => x.name).join(' › '))}</button>`).join('')}` : (n.code ? '<h3>Used in the report</h3><p class="muted">Not used directly in any cement figure (it is checked against its feeder or substation only).</p>' : '')}`;
}

function mapOverview() {
  const M = MAP;
  if (MAPVIEW === 'report') {
    const card = (n, cls) => `<button class="mp-kpi c-${cls}" data-jump="report/${n.id}"><span>${esc(n.name)}</span><b>${fmt(n.v, 2)}</b><small>${esc(n.v === null ? 'not in operation' : n.u)}${n.sub ? ' · ' + esc(n.sub) : ''}</small></button>`;
    return `<div class="mp-kpis">${card(M.gray, 'l1')}${card(M.white, 'l2')}${card(M.clk1, 'l1')}${card(M.clk2, 'l2')}</div>`;
  }
  const box = (x, y, w, n, cls, label) => `<g class="mp-box c-${cls}" data-jump="flow/${n.id}" tabindex="0" role="button" aria-label="${esc(n.name)}">
    <rect x="${x}" y="${y}" width="${w}" height="58" rx="9"/><text x="${x + w / 2}" y="${y + 23}" class="t1">${esc(label || n.name)}</text><text x="${x + w / 2}" y="${y + 43}" class="t2">${fmt(n.v)} kWh</text></g>`;
  const kpi = (x, n, cls, label) => `<g class="mp-box c-${cls}" data-jump="report/${n.id}" tabindex="0" role="button" aria-label="${esc(label)}">
    <rect x="${x}" y="250" width="150" height="58" rx="9"/><text x="${x + 75}" y="273" class="t1">${esc(label)}</text><text x="${x + 75}" y="293" class="t2">${n.v === null ? 'not in operation' : fmt(n.v, 2) + ' kWh/t' + (n.sub ? ' *' : '')}</text></g>`;
  const L = (d) => `<path d="${d}" class="mp-ln"/>`;
  const svg = `<svg class="mp-svg" viewBox="0 0 700 320" role="img" aria-label="Power flow overview">
    <defs><marker id="mpA" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1L8 5L1 9" fill="none" stroke="currentColor" stroke-width="1.6"/></marker></defs>
    ${L('M350 76 V100 H95 V124')}${L('M350 100 H265 V124')}${L('M350 100 H435 V124')}${L('M350 100 H605 V124')}
    ${L('M265 182 V212 H95 V248')}${L('M265 182 V248')}${L('M265 212 H435 V248')}${L('M455 182 V226 H605 V248')}<path d="M528 279 H514" class="mp-ln mp-dash"/>
    ${box(225, 18, 250, M.flow, 'pp', 'Generation')}
    ${box(20, 124, 150, M.ppAux, 'pp', 'PP auxiliaries')}${box(190, 124, 150, M.l1, 'l1')}${box(360, 124, 150, M.l2, 'l2')}${box(530, 124, 150, M.colony, 'pp', 'Housing colony')}
    ${kpi(20, M.clk1, 'l1', 'Clinker I')}${kpi(190, M.gray, 'l1', 'Gray cement')}${kpi(360, M.white, 'cm', 'White cement')}${kpi(530, M.clk2, 'l2', 'Clinker II')}
  </svg>`;
  const pctTxt = M.gen ? (100 * M.mdiff / M.gen).toFixed(2) : '0';
  return `${svg}<p class="muted mp-note">Feeders vs generation: ${fmt(M.sent)} kWh sent out, ${M.mdiff >= 0 ? '' : '−'}${fmt(Math.abs(M.mdiff))} kWh (${pctTxt}%) metering difference. White cement is ground on Line I from Line II clinker (dotted arrow).${(M.gray.sub || M.white.sub) ? ' * estimated, kiln stopped.' : ''}</p>`;
}

// keyboard access for the overview boxes
if (typeof document !== 'undefined') document.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const g = e.target.closest && e.target.closest('.mp-svg [data-jump]'); if (!g) return; e.preventDefault(); const [v, ...ids] = g.dataset.jump.split('/'); mapGo(v, ids); mapScroll(); });

if (typeof module !== 'undefined') module.exports = { buildEnergyMap };
