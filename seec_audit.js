// NRCC Energy — SEEC audit pack.
// One Excel per year that lets an auditor trace every figure of the SEEC electrical KPI back to the
// meter readings, the production figures, the calculation rules and every logged correction:
//   KPI (sheet 1) → monthly section kWh and tonnes (2) → build-up of each section from meters,
//   estimates and rule-based shares (3) → meter readings (4) and production (5) → corrections (6),
//   monthly checks (7), rules in force (8), open deviations (9).
// The build-up reuses buildEnergyMap() (map.js) and the KPI reuses seecCompute() (seec_report.js),
// so the pack shows exactly the numbers the app shows.

const AUDIT_SECTIONS = [
  { key: 'crush', ind: ['Summary!C6', 'Summary!C7'], nodes: ['ls1', 'corr'], basis: 'clinker' },
  { key: 'rm', ind: ['Summary!C8'], nodes: ['rm1'], basis: 'clinker' },
  { key: 'kiln', ind: ['Summary!C9'], nodes: ['k1'], basis: 'clinker' },
  { key: 'utilCl', ind: ['Summary!C11'], nodes: ['ut1'], basis: 'clinker' },
  { key: 'cm', ind: ['Summary!C18', 'Summary!C19'], nodes: ['gmills', 'rpg'], basis: 'gray' },
  { key: 'utilCm', ind: ['Summary!C23'], nodes: ['utg'], basis: 'gray' },
  { key: 'add', ind: ['Summary!C14'], nodes: ['addc'], basis: 'all' },
  { key: 'pack', ind: ['Summary!C26'], nodes: ['packm'], basis: 'all' }];
const AUDIT_LOG_TABLES = ['reading', 'production', 'meter_event', 'correction', 'pp_crosscheck', 'rule'];

function auditMonthLabel(m) {
  if (typeof monthLabel === 'function') return monthLabel(m);
  const [y, mm] = m.split('-').map(Number); return new Date(y, mm - 1, 1).toLocaleString('en-GB', { month: 'short', year: 'numeric' });
}
const auditStrip = s => String(s ?? '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

// ---- build the model (pure: no database, no DOM) ----
function seecAuditBuild(year, I) {
  const bem = typeof buildEnergyMap !== 'undefined' ? buildEnergyMap : require('./map.js').buildEnergyMap;
  const comp = typeof seecCompute !== 'undefined' ? seecCompute : require('./seec_report.js').seecCompute;
  const N = x => (x === null || x === undefined || x === '' || isNaN(x)) ? 0 : Number(x);
  const months = I.months.map(m => m.month_key);
  const R = comp(months, I.byMonth, I.prodByMonth, I.Y || {}, I.B || {});
  const secName = Object.fromEntries(R.sections.map(s => [s.key, s.name]));
  const users = Object.fromEntries((I.users || []).map(u => [u.user_id, u.full_name]));
  const who = id => id ? (users[id] || 'app user') : '';

  // monthly section kWh and tonnes
  const V = (m, k) => N(I.byMonth[m]?.[k]?.value);
  const monthly = months.map(m => {
    const row = { m, label: auditMonthLabel(m), status: I.months.find(x => x.month_key === m)?.status || '' };
    AUDIT_SECTIONS.forEach(s => { row[s.key] = s.ind.reduce((a, k) => a + V(m, k), 0); });
    row.k1t = V(m, 'Summary!D9'); row.meal = V(m, 'Summary!D8'); row.gray = V(m, 'Summary!D18'); row.all = V(m, 'Summary!D21');
    row.clg = N(I.prodByMonth[m]?.clinker_gray_t);
    row.kpi = R.monthly.find(x => x.m === m)?.spc ?? null; row.est = R.monthly.find(x => x.m === m)?.est || false;
    return row;
  });

  // build-up from the energy map, one tree per section
  const build = [], mapIssues = [];
  for (const m of months) {
    const D = I.maps[m];
    if (!D || !D.dg) { mapIssues.push(`${auditMonthLabel(m)}: no map data`); continue; }
    let M;
    try { M = bem(D); } catch (e) { mapIssues.push(`${auditMonthLabel(m)}: ${e.message}`); continue; }
    if (M.broken.length) mapIssues.push(`${auditMonthLabel(m)}: ${M.broken.length} sum(s) in the map do not add up`);
    const byId = {}; const seenAll = new Set();
    (function idx(n) { if (!n || seenAll.has(n)) return; seenAll.add(n); if (n.id) byId[n.id] = n; (n.kids || []).forEach(idx); (n.also || []).forEach(idx); })(M.report);
    const C = k => (D.calc?.[k] === null || D.calc?.[k] === undefined) ? null : Number(D.calc[k]);
    const F = k => N(D.F?.[k]), PPk = k => N(D.pp?.[k]);
    const fk = (v, d = 0) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    const addH = N(D.P?.add_h), a8 = N(D.rules?.['A8.kw']), a4c = N(D.rules?.['A4c.kw']);
    const mk = (o) => ({ kids: [], ...o });
    byId.addc = mk({ name: 'Additive crusher', v: C('Summary!C14') ?? 0, isSum: true, kids: [
      mk({ kind: 'meter', code: 'E11_1S6', name: (D.names?.E11_1S6) || 'Additive crusher main drive', v: F('E11_1S6') }),
      N(C('Data!I19')) ? mk({ kind: 'est', name: 'Small unmetered loads (estimate)', v: N(C('Data!I19')), sub: `${a4c} kW × ${addH} running h (rule A4c)` }) : null,
      a8 * addH ? mk({ kind: 'share', name: 'Its part of the crusher aux meter C13_1A01', v: a8 * addH, sub: `${a8} kW × ${addH} h (rule A8)` }) : null].filter(Boolean) });
    byId.packm = mk({ name: 'Packing plant', v: C('Summary!C26') ?? F('E14_1S5'), isSum: true, kids: [mk({ kind: 'meter', code: 'E14_1S5', name: (D.names?.E14_1S5) || 'Packing plant transformer', v: F('E14_1S5') })] });
    if (!byId.rpg) byId.rpg = mk({ kind: 'share', name: 'Roller press, gray share', v: C('Summary!C19') ?? 0, kids: [mk({ kind: 'meter', code: 'BAO907', name: 'Roller press feeder', v: PPk('BAO907') })] });
    for (const s of AUDIT_SECTIONS) {
      const total = s.ind.reduce((a, k) => a + V(m, k), 0);
      build.push({ m, label: auditMonthLabel(m), section: secName[s.key], level: 0, role: 'Section total', name: secName[s.key], type: 'Section', code: '', kwh: total,
        how: `Monthly report figure ${s.ind.join(' + ')}` });
      const seen = new Set();
      const walk = (n, depth, role) => {
        if (!n) return;
        const type = n.kind === 'meter' ? 'Meter' : n.kind === 'est' ? 'Estimate' : n.kind === 'share' ? 'Share by rule' : n.kind === 'diff' ? 'Difference' : 'Sum';
        const ppm = n.kind === 'meter' && ((D.pp && n.code in D.pp) || (D.dg && n.code in D.dg));
        let how = n.kind === 'meter' ? (ppm ? `Power plant meter ${n.code}: kWh from the PIC monthly report / readings (sheet 4)` : `Meter ${n.code}: closing − opening (sheet 4)`) + (n.sub ? ' · ' + auditStrip(n.sub) : '')
          : auditStrip(n.sub || n.math || (n.isSum ? 'Sum of the rows below' : n.plain));
        if (n.id === 'rpg' && PPk('BAO907')) how = `Roller press feeder BAO907 ${fk(PPk('BAO907'))} kWh × ${(100 * N(n.v) / PPk('BAO907')).toFixed(1)}% gray share. The two roller presses have one meter, so it is shared by mill running hours: CM1 ${fk(N(D.P?.cm1_h), 1)} h, CM2 ${fk(N(D.P?.cm2_h), 1)} h (manual Annex A.3).`;
        build.push({ m, label: auditMonthLabel(m), section: secName[s.key], level: depth, role, name: auditStrip(n.name), type, code: n.code || '', kwh: n.minus ? -N(n.v) : N(n.v), how });
        if (seen.has(n) || depth >= 7) return; seen.add(n);
        const kids = (n.kids || []).filter(Boolean);
        const incomer = n.kind === 'meter' && n.isSum;
        kids.forEach(k => walk(k, depth + 1, incomer ? 'Breakdown of the meter above (not added again)'
          : n.isSum ? (k.minus ? 'Subtracted' : 'Added') : n.kind === 'share' ? 'Source shared by the rule above' : 'Input'));
      };
      s.nodes.forEach(id => walk(byId[id], 1, 'Added'));
    }
  }

  // readings, production, corrections, checks, rules, open items
  const meters = Object.fromEntries((I.meters || []).map(x => [x.code, x]));
  const evBy = {}; (I.events || []).forEach(e => { (evBy[e.month_key + '|' + e.meter_code] ||= []).push(e); });
  const coBy = {}; (I.corrections || []).forEach(c => { (coBy[c.month_key + '|' + c.target] ||= []).push(c); });
  const used = (m, code) => { const D = I.maps[m] || {}; for (const g of ['F', 'pp', 'dg', 'pump']) if (D[g] && code in D[g]) return N(D[g][code]); return null; };
  const readings = (I.readings || []).slice().sort((a, b) => a.month_key.localeCompare(b.month_key) || N(meters[a.meter_code]?.entry_order) - N(meters[b.meter_code]?.entry_order))
    .map(r => {
      const notes = [...(evBy[r.month_key + '|' + r.meter_code] || []).map(e => `${e.event_type}${e.kwh_override !== null && e.kwh_override !== undefined ? ` (kWh used ${Number(e.kwh_override).toLocaleString('en-US')})` : ''}: ${auditStrip(e.note)}`),
        ...(coBy[r.month_key + '|' + r.meter_code] || []).map(c => `correction ${c.field} = ${Number(c.value).toLocaleString('en-US')}: ${auditStrip(c.reason)}`)];
      return { m: r.month_key, label: auditMonthLabel(r.month_key), code: r.meter_code, name: meters[r.meter_code]?.name || '', line: meters[r.meter_code]?.line || '',
        opening: r.opening, closing: r.closing, doc: r.kwh_doc, used: used(r.month_key, r.meter_code), note: notes.join(' | '), source: r.source_doc || '', by: who(r.entered_by), at: r.entered_at || '' };
    });
  const items = Object.fromEntries((I.items || []).map(x => [x.code, x]));
  const production = (I.production || []).slice().sort((a, b) => a.month_key.localeCompare(b.month_key) || N(items[a.item_code]?.entry_order) - N(items[b.item_code]?.entry_order))
    .map(p => ({ m: p.month_key, label: auditMonthLabel(p.month_key), code: p.item_code, name: items[p.item_code]?.name || '', unit: items[p.item_code]?.unit || '', value: p.value, source: p.source_doc || '', by: who(p.entered_by) }));
  const diffTxt = (o, n) => {
    if (!o || !n) return o ? 'deleted' : 'added';
    const skip = new Set(['entered_at', 'entered_by', 'calculated_at', 'created_at', 'updated_at']);
    return Object.keys({ ...o, ...n }).filter(k => !skip.has(k) && JSON.stringify(o[k]) !== JSON.stringify(n[k])).map(k => `${k}: ${o[k] ?? '—'} → ${n[k] ?? '—'}`).join('; ');
  };
  const changes = [
    ...(I.events || []).map(e => ({ at: e.entered_at || '', m: e.month_key, what: `Meter event (${e.event_type})`, item: e.meter_code,
      change: [e.old_final !== null && e.old_final !== undefined ? `final before ${e.old_final}` : '', e.new_initial !== null && e.new_initial !== undefined ? `new initial ${e.new_initial}` : '', e.kwh_override !== null && e.kwh_override !== undefined ? `kWh used ${e.kwh_override}` : ''].filter(Boolean).join(', '),
      reason: auditStrip(e.note), by: who(e.entered_by) })),
    ...(I.corrections || []).map(c => ({ at: '', m: c.month_key, what: 'Correction', item: c.target, change: `${c.field} = ${c.value}`, reason: auditStrip(c.reason), by: '' })),
    ...(I.changeLog || []).map(c => ({ at: c.at, m: c.month_key || '', what: `Change to ${c.tbl}`, item: c.item || c.new_value?.meter_code || c.old_value?.meter_code || c.new_value?.item_code || c.old_value?.item_code || '',
      change: diffTxt(c.old_value, c.new_value), reason: auditStrip(c.reason), by: who(c.user_id) }))]
    .sort((a, b) => (a.m || '').localeCompare(b.m || '') || String(a.at).localeCompare(String(b.at)));
  const checks = (I.checks || []).slice().sort((a, b) => a.month_key.localeCompare(b.month_key) || a.check_id.localeCompare(b.check_id))
    .map(c => ({ m: c.month_key, label: auditMonthLabel(c.month_key), id: c.check_id, sev: c.severity, subject: c.subject, msg: c.message }));
  const rules = (I.rules || []).filter(r => r.profile !== 'legacy').sort((a, b) => a.rule_id.localeCompare(b.rule_id) || a.setting.localeCompare(b.setting) || a.valid_from.localeCompare(b.valid_from))
    .map(r => ({ id: r.rule_id, name: r.name || '', setting: r.setting, value: r.value, from: r.valid_from, profile: r.profile, reason: r.reason || '' }));
  const open = [
    ...(I.registerItems || []).filter(x => x.register === 'ncr' && (x.data?.status || x.status) !== 'Closed').map(x => ({ kind: 'Deviation', ref: x.data?.ref || '', date: x.data?.date || '', text: x.data?.description || '', action: x.data?.action || x.data?.correction || '', owner: x.data?.owner || '', due: x.data?.due || '' })),
    ...(I.registerItems || []).filter(x => x.register === 'calibration' && x.data?.result === 'Gap found, investigate').map(x => ({ kind: 'Meter accuracy gap', ref: x.data?.instrument || '', date: x.data?.last_check || '', text: x.data?.location || '', action: x.data?.action || '', owner: '', due: '' }))];
  return { year, R, months: I.months, monthly, build, readings, production, changes, checks, rules, open, mapIssues, generated: new Date() };
}

// ---- write the workbook ----
async function seecAuditWrite(ExcelJS, A) {
  const wb = new ExcelJS.Workbook(); wb.creator = 'NRCC Energy'; wb.created = A.generated;
  const G = 'FF0F5132', K = '#,##0', K2 = '#,##0.00', K3 = '0.000';
  const head = (ws, cells) => { const r = ws.addRow(cells); r.eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: G } }; c.alignment = { vertical: 'middle', wrapText: true }; }); return r; };
  const title = (ws, t, s) => { ws.addRow([t]).getCell(1).font = { bold: true, size: 14 }; if (s) { const c = ws.addRow([s]).getCell(1); c.font = { italic: true, color: { argb: 'FF667085' } }; } ws.addRow([]); };
  const ORDER = { '0 Read me': [30, 110], '1 KPI': [44, 16, 22, 16, 14, 14, 16, 70], '2 Monthly': [12, 10, 15, 15, 15, 15, 15, 15, 13, 13, 14, 14, 14, 14, 14, 12, 12],
    '3 Build-up': [10, 34, 52, 7, 30, 15, 11, 15, 90], '4 Readings': [10, 11, 34, 6, 15, 15, 14, 14, 60, 42, 14, 18], '5 Production': [10, 18, 46, 6, 15, 40, 14],
    '6 Corrections': [18, 10, 24, 14, 50, 80, 14], '7 Checks': [10, 8, 10, 26, 110], '8 Rules': [10, 40, 22, 20, 10, 8, 70], '9 Open items': [18, 16, 12, 70, 60, 16, 12] };
  for (const [n, w] of Object.entries(ORDER)) { const x = wb.addWorksheet(n, { views: [{ showGridLines: false }] }); x.columns = w.map(v => ({ width: v })); }
  const sheet = name => wb.getWorksheet(name);
  const yr = A.year, R = A.R, nM = A.monthly.length;
  const fixed = A.months.filter(m => m.is_history).length;

  // 0 Read me
  let ws = sheet('0 Read me');
  title(ws, `NRCC — SEEC audit pack ${yr}`, 'How every figure of the SEEC electrical KPI is built, from the KPI down to the meter readings.');
  [['Company / plant', 'Northern Region Cement Company — Turaif plant'],
   ['Reporting year', `${yr} (${nM} month${nM === 1 ? '' : 's'} in the app${nM < 12 ? ', year to date' : ', complete calendar year'})`],
   ['Electrical KPI', `${R.spc === null ? '—' : R.spc.toFixed(2)} kWh per tonne of cement (white cement, colony, water treatment and power plant auxiliaries excluded)`],
   ['Method', 'SEEC Cement Sector Data Reporting Guidelines: each section’s kWh ÷ its own product, converted to per tonne of cement with the clinker factor, then added.'],
   ['Calculation method document', 'Energy management manual NRCC-EnMS-MAN-01, Annex A “Calculation method” — every estimate and sharing rule with its rule number (sheet 8 shows the values in force).'],
   ['Generated', `${A.generated.toISOString().slice(0, 16).replace('T', ' ')} UTC from the NRCC Energy app`],
   ['Months loaded from old workbooks', fixed ? `${fixed} month(s) were loaded from the monthly energy workbooks (inputs as reported, recalculated with the rules on sheet 8).` : 'None'],
  ].forEach(([a, b]) => { const r = ws.addRow([a, b]); r.getCell(1).font = { bold: true }; r.getCell(2).alignment = { wrapText: true, vertical: 'top' }; });
  ws.addRow([]); ws.addRow(['How to trace a figure']).getCell(1).font = { bold: true, size: 12 };
  [['1 KPI', 'The KPI and each section in kWh/t cement. All figures are formulas on the year totals of sheet 2.'],
   ['2 Monthly', 'Each month’s section kWh and tonnes. Column “Build-up check” must be 0: it re-adds sheet 3 for that month.'],
   ['3 Build-up', 'For every month and section: the meters, estimates and rule-based shares it is made of. Level 1 rows add up to the section; deeper rows show where each part comes from.'],
   ['4 Readings', 'Opening and closing reading of every meter, kWh used, any meter change or correction, the source document and who entered it.'],
   ['5 Production', 'Tonnes and running hours used, with their source.'],
   ['6 Corrections', 'Every change made after a month was final, every meter change/reset and every correction, with the reason and who made it.'],
   ['7 Checks', 'The automatic monthly checks (meter chain, feeder vs incomer, sub-meters, production rates).'],
   ['8 Rules', 'Calculation rules in force (estimates, shares) with the month each value started.'],
   ['9 Open items', 'Known deviations still under investigation.'],
   ['Example', 'Kiln section: sheet 1 “Kiln section” → sheet 2 column Kiln for each month → sheet 3 section “Kiln section (kiln 1)” rows (ID fans E12_1S7/E12_1S8, bag house fan E12_1S9, kiln incomer E13_1S1, preheater share of E12_1S4 by rule A6) → sheet 4 readings of those meters → source document.'],
  ].forEach(([a, b]) => { const r = ws.addRow([a, b]); r.getCell(1).font = { bold: true }; r.getCell(2).alignment = { wrapText: true, vertical: 'top' }; });
  ws.addRow([]); ws.addRow(['Months']).getCell(1).font = { bold: true, size: 12 };
  head(ws, ['Month', 'Status and source']);
  A.months.forEach(m => { const r = ws.addRow([auditMonthLabel(m.month_key), `${m.status}${m.finalised_at ? ' (final ' + String(m.finalised_at).slice(0, 10) + ')' : ''}${m.is_history ? ' · ' + (m.note || 'loaded from the monthly workbook') : ' · entered in the app'}`]); r.getCell(2).alignment = { wrapText: true }; });
  if (A.mapIssues.length) { ws.addRow([]); ws.addRow(['Notes']).getCell(1).font = { bold: true }; A.mapIssues.forEach(t => ws.addRow(['', t])); }

  // 2 Monthly (written before sheet 1 so sheet 1 can reference its totals)
  const wsM = sheet('2 Monthly');
  title(wsM, `Monthly section kWh and tonnes ${yr}`, 'Section kWh as in the monthly report. Tonnes: clinker kiln 1, raw meal, gray cement, all cement, clinker used in gray cement.');
  const hM = head(wsM, ['Month', 'Status', 'Crushing kWh', 'Raw mill kWh', 'Kiln 1 kWh', 'Utilities (clinker) kWh', 'Cement mill gray kWh', 'Utilities (gray) kWh', 'Additive kWh', 'Packing kWh',
    'Clinker K1 t', 'Raw meal t', 'Gray cement t', 'All cement t', 'Clinker used in gray t', 'Month KPI kWh/t', 'Build-up check kWh']);
  const firstM = hM.number + 1; const keys = ['crush', 'rm', 'kiln', 'utilCl', 'cm', 'utilCm', 'add', 'pack'];
  const buildSum = {}; A.build.filter(b => b.level === 1).forEach(b => { buildSum[b.m] = (buildSum[b.m] || 0) + b.kwh; });
  A.monthly.forEach((x, i) => {
    const rn = firstM + i;
    const secSum = keys.reduce((s, k) => s + x[k], 0);
    const r = wsM.addRow([x.label, x.status, ...keys.map(k => x[k]), x.k1t, x.meal, x.gray, x.all, x.clg, x.kpi === null ? null : x.kpi,
      { formula: `SUMIFS('3 Build-up'!$H:$H,'3 Build-up'!$A:$A,A${rn},'3 Build-up'!$D:$D,1)-SUM(C${rn}:J${rn})`, result: (buildSum[x.m] || 0) - secSum }]);
    for (let c = 3; c <= 15; c++) r.getCell(c).numFmt = K; r.getCell(16).numFmt = K2; r.getCell(17).numFmt = K;
    if (x.est) r.getCell(16).note = 'Kiln 1 stopped: clinker part estimated from the last 3 running months (rule X18). The yearly KPI uses year totals instead.';
  });
  const lastM = firstM + nM - 1, totRow = lastM + 1;
  const tr = wsM.addRow(['Year', '', ...Array.from({ length: 13 }, (_, j) => { const col = String.fromCharCode(67 + j); return { formula: `SUM(${col}${firstM}:${col}${lastM})` }; }), '', { formula: `SUM(Q${firstM}:Q${lastM})` }]);
  tr.font = { bold: true }; for (let c = 3; c <= 15; c++) tr.getCell(c).numFmt = K; tr.getCell(17).numFmt = K;
  wsM.views = [{ state: 'frozen', ySplit: hM.number, xSplit: 1, showGridLines: false }];

  // 1 KPI (formulas on sheet 2 totals)
  ws = sheet('1 KPI');
  title(ws, `SEEC electrical KPI ${yr}`, 'Every number on this sheet is a formula on the year totals of sheet 2.');
  const hK = head(ws, ['Section', 'kWh', 'Divided by', 'Tonnes', 'Own kWh/t', '× clinker factor', 'kWh/t cement', 'How calculated']);
  const ref = c => `'2 Monthly'!${c}${totRow}`;
  const col = { crush: 'C', rm: 'D', kiln: 'E', utilCl: 'F', cm: 'G', utilCm: 'H', add: 'I', pack: 'J' };
  const basisCol = { clinker: ['Clinker kiln 1 (t)', 'K'], gray: ['Gray cement (t)', 'M'], all: ['All cement (t)', 'N'] };
  const firstK = hK.number + 1;
  AUDIT_SECTIONS.forEach((s, i) => {
    const sec = R.sections.find(x => x.key === s.key); const rn = firstK + i; const [bl, bc] = basisCol[s.basis];
    const r = ws.addRow([sec.name, { formula: ref(col[s.key]), result: sec.kwh }, bl, { formula: ref(bc) }, { formula: `IF(D${rn}=0,0,B${rn}/D${rn})` },
      s.basis === 'clinker' ? { formula: `IF(${ref('M')}=0,0,${ref('O')}/${ref('M')})`, result: R.CR } : 1, { formula: `E${rn}*F${rn}`, result: sec.cem }, sec.how]);
    r.getCell(2).numFmt = K; r.getCell(4).numFmt = K; r.getCell(5).numFmt = K2; r.getCell(6).numFmt = K3; r.getCell(7).numFmt = K2; r.getCell(8).alignment = { wrapText: true };
  });
  const lastK = firstK + AUDIT_SECTIONS.length - 1;
  const kr = ws.addRow(['Specific power consumption (KPI)', '', '', '', '', '', { formula: `SUM(G${firstK}:G${lastK})`, result: R.spc }, 'Sum of the sections']);
  kr.font = { bold: true }; kr.getCell(7).numFmt = K2;
  ws.addRow([]);
  const cf = ws.addRow(['Clinker factor (clinker used in gray ÷ gray cement)', '', '', '', '', { formula: `IF(${ref('M')}=0,0,${ref('O')}/${ref('M')})`, result: R.CR }]); cf.getCell(6).numFmt = K3;
  ws.addRow(['Raw mill own figure (kWh per t raw meal, information)', '', '', '', { formula: `IF(${ref('L')}=0,0,${ref('D')}/${ref('L')})` }]).getCell(5).numFmt = K2;
  ws.addRow([]); ws.addRow(['Excluded as white cement (not in the KPI)']).font = { bold: true };
  R.excluded.forEach(([a, v]) => { ws.addRow([a, v]).getCell(2).numFmt = K; });
  ws.views = [{ state: 'frozen', ySplit: hK.number, showGridLines: false }];

  // 3 Build-up
  ws = sheet('3 Build-up');
  title(ws, `Build-up of each section ${yr}`, 'Level 1 rows add up to the section total (level 0). Deeper rows show where each part comes from; they are not added again. Negative = subtracted.');
  const hB = head(ws, ['Month', 'Section', 'Item', 'Level', 'Role', 'Type', 'Meter', 'kWh', 'How calculated']);
  A.build.forEach(b => {
    const r = ws.addRow([b.m, b.section, b.name, b.level, b.role, b.type, b.code, b.kwh, b.how]);
    r.getCell(3).alignment = { indent: Math.min(b.level, 6) }; r.getCell(8).numFmt = K;
    if (b.level === 0) r.font = { bold: true };
  });
  ws.autoFilter = { from: { row: hB.number, column: 1 }, to: { row: hB.number, column: 9 } };
  ws.views = [{ state: 'frozen', ySplit: hB.number, showGridLines: false }];

  // 4 Readings
  ws = sheet('4 Readings');
  title(ws, `Meter readings ${yr}`, 'kWh used = closing − opening, unless a meter change/reset or correction is recorded (column “Meter change / correction”). Power plant meters: kWh from the PIC report.');
  const hR = head(ws, ['Month', 'Meter', 'Name', 'Line', 'Opening', 'Closing', 'kWh (PIC report)', 'kWh used', 'Meter change / correction', 'Source document', 'Entered by', 'Entered at']);
  A.readings.forEach(x => { const r = ws.addRow([x.m, x.code, x.name, x.line, x.opening, x.closing, x.doc, x.used, x.note, x.source, x.by, x.at ? String(x.at).slice(0, 16).replace('T', ' ') : '']);
    [5, 6, 7, 8].forEach(c => { r.getCell(c).numFmt = K; }); r.getCell(9).alignment = { wrapText: true }; });
  ws.autoFilter = { from: { row: hR.number, column: 1 }, to: { row: hR.number, column: 12 } };
  ws.views = [{ state: 'frozen', ySplit: hR.number, showGridLines: false }];

  // 5 Production
  ws = sheet('5 Production');
  title(ws, `Production and running hours ${yr}`);
  const hP = head(ws, ['Month', 'Item', 'Name', 'Unit', 'Value', 'Source document', 'Entered by']);
  A.production.forEach(x => { ws.addRow([x.m, x.code, x.name, x.unit, x.value, x.source, x.by]).getCell(5).numFmt = K2; });
  ws.autoFilter = { from: { row: hP.number, column: 1 }, to: { row: hP.number, column: 7 } };
  ws.views = [{ state: 'frozen', ySplit: hP.number, showGridLines: false }];

  // 6 Corrections
  ws = sheet('6 Corrections');
  title(ws, `Corrections, meter changes and changes after final ${yr}`, 'Every change to a final month needs a reason; the app logs it automatically.');
  const hC = head(ws, ['Date', 'Month', 'What', 'Item', 'Change', 'Reason', 'By']);
  A.changes.forEach(x => { const r = ws.addRow([x.at ? String(x.at).slice(0, 16).replace('T', ' ') : '', x.m, x.what, x.item, x.change, x.reason, x.by]); r.getCell(5).alignment = { wrapText: true }; r.getCell(6).alignment = { wrapText: true }; });
  if (!A.changes.length) ws.addRow(['', '', 'No corrections this year']);
  ws.views = [{ state: 'frozen', ySplit: hC.number, showGridLines: false }];

  // 7 Checks
  ws = sheet('7 Checks');
  title(ws, `Automatic monthly checks ${yr}`, 'STOP = must be explained; WARNING = review; INFO = for the record.');
  const hX = head(ws, ['Month', 'Check', 'Severity', 'Subject', 'Message']);
  A.checks.forEach(x => ws.addRow([x.m, x.id, x.sev, x.subject, x.msg]));
  ws.autoFilter = { from: { row: hX.number, column: 1 }, to: { row: hX.number, column: 5 } };
  ws.views = [{ state: 'frozen', ySplit: hX.number, showGridLines: false }];

  // 8 Rules
  ws = sheet('8 Rules');
  title(ws, 'Calculation rules in force', 'Estimates and sharing rules used where there is no separate meter (SEEC allows a documented calculation method).');
  const hU = head(ws, ['Rule', 'Name', 'Setting', 'Value', 'Valid from', 'Profile', 'Reason']);
  A.rules.forEach(x => ws.addRow([x.id, x.name, x.setting, x.value, x.from, x.profile, x.reason]));
  ws.views = [{ state: 'frozen', ySplit: hU.number, showGridLines: false }];

  // 9 Open items
  ws = sheet('9 Open items');
  title(ws, 'Known deviations under investigation', 'From the EnMS registers (deviations, meter accuracy). Shown so the auditor sees they are identified and handled.');
  head(ws, ['Type', 'Reference', 'Date', 'Description', 'Action', 'Owner', 'Due']);
  A.open.forEach(x => { const r = ws.addRow([x.kind, x.ref, x.date, x.text, x.action, x.owner, x.due]); r.getCell(4).alignment = { wrapText: true }; r.getCell(5).alignment = { wrapText: true }; });
  if (!A.open.length) ws.addRow(['None']);

  return wb;
}

// ---- load from the database and download ----
async function seecAuditPack(year) {
  toast(`Building the audit pack for ${year}…`);
  await loadScript(EXCEL_JS);
  const monthsRows = await q(sb.from('month').select('month_key,status,is_history,note,finalised_at').like('month_key', `${year}-%`).order('month_key'));
  const months = monthsRows.map(m => m.month_key);
  if (!months.length) return toast(`No months for ${year}`);
  const one = async m => ({ m, D: await q(sb.schema('energy').rpc('month_map', { p_month: m })), rd: await q(sb.from('reading').select('*').eq('month_key', m)) });
  const per = []; for (let i = 0; i < months.length; i += 4) per.push(...await Promise.all(months.slice(i, i + 4).map(one)));
  const [res, prod, meters, items, events, corrections, changeLog, checks, rules, yrs, regItems, users] = await Promise.all([
    q(sb.from('result').select('month_key,indicator,value,status').in('month_key', months).in('indicator', SEEC_IND)),
    q(sb.from('production').select('*').in('month_key', months)),
    q(sb.from('meter').select('*')),
    q(sb.from('production_item').select('*')),
    q(sb.from('meter_event').select('*').in('month_key', months)),
    q(sb.from('correction').select('*').in('month_key', months)),
    q(sb.from('change_log').select('*').in('tbl', AUDIT_LOG_TABLES).or(`month_key.in.(${months.join(',')}),month_key.is.null`).order('at')),
    q(sb.from('check_result').select('*').in('month_key', months)),
    q(sb.from('rule').select('*')),
    q(sb.from('seec_year').select('*').in('year', [year, 2024])),
    q(sb.from('enms_item').select('*').eq('archived', false).in('register', ['ncr', 'calibration'])),
    sb.from('app_user').select('user_id,full_name').then(r => r.data || [])]);
  const byMonth = {}, prodByMonth = {};
  res.forEach(r => { (byMonth[r.month_key] ||= {})[r.indicator] = r; });
  prod.forEach(r => { (prodByMonth[r.month_key] ||= {})[r.item_code] = r.value; });
  const Y = yrs.find(y => y.year === year)?.data || {}, B = { year: 2024, ...(yrs.find(y => y.year === 2024)?.data?.baseline || {}) };
  const A = seecAuditBuild(year, { months: monthsRows, byMonth, prodByMonth, Y, B, maps: Object.fromEntries(per.map(x => [x.m, x.D])), readings: per.flatMap(x => x.rd),
    meters, items, production: prod, events, corrections, changeLog, checks, rules, registerItems: regItems, users });
  const wb = await seecAuditWrite(ExcelJS, A);
  const buf = await wb.xlsx.writeBuffer(); const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = `NRCC SEEC audit pack ${year}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(A.mapIssues.length ? `Audit pack downloaded — ${A.mapIssues.length} note(s) on the Read me sheet` : 'Audit pack downloaded');
}

if (typeof module !== 'undefined') module.exports = { seecAuditBuild, seecAuditWrite, AUDIT_SECTIONS };
