// NRCC Energy — SEEC annual report and Energy Performance Report.
// Method: SEEC Cement Sector Data Reporting Guidelines (DCT). Each section's kWh is divided by its own
// product and converted to "per tonne of cement" with the clinker-to-cement ratio, then summed.
// Excluded from the electrical KPI: residential colony, water desalination/treatment, power-plant
// auxiliaries, and power used to produce white cement (white = Line II clinker + white grinding share).

const SEEC_IND = ['PP!C15', 'Summary!C40', 'Summary!C41', 'Summary!I14', 'water_treatment_station', 'Summary!L22', 'Summary!L23', 'Summary!L24', 'Consumption!D155',
  'Summary!C6', 'Summary!C7', 'Summary!C8', 'Summary!C9', 'Summary!C10', 'Summary!C11', 'Summary!C12', 'Summary!C14', 'Summary!C15', 'Summary!C16', 'Summary!C17',
  'Summary!C18', 'Summary!C19', 'Summary!C23', 'Summary!C24', 'Summary!C26', 'Summary!C28', 'Summary!C38', 'Summary!I26',
  'Summary!K6', 'Summary!K8', 'Summary!K9', 'Summary!K11', 'Summary!K12', 'Summary!D8', 'Summary!D9', 'Summary!D15', 'Summary!D18', 'Summary!D21', 'Summary!L9'];
const SEEC_PROD = ['clinker_gray_t', 'clinker_white_t', 'clinker_sales_t', 'kiln1_t', 'kiln2_t', 'rm1_t', 'kiln1_h', 'kiln2_h', 'rm1_h', 'cm1_h', 'cm2_h'];
const HFO_LHV_DEFAULT = 9485.65;   // kCal per litre, SEEC DCT conversion table
const KCAL_TO_MMBTU = 3.97 / 1e6;  // 1 kCal = 3.97 BTU (SEEC DCT)

function seecCompute(months, byMonth, prodByMonth, Y = {}, B = {}) {
  const N = x => (x === null || x === undefined || x === '' || isNaN(x)) ? 0 : Number(x);
  const S = k => months.reduce((s, m) => s + N(byMonth[m]?.[k]?.value), 0);
  const SP = k => months.reduce((s, m) => s + N(prodByMonth[m]?.[k]), 0);
  const div = (a, b) => b ? a / b : null;
  const kiln1_t = S('Summary!D9'), kiln2_t = S('Summary!L9'), gray_t = S('Summary!D18'), white_t = S('Summary!D15'), all_t = S('Summary!D21'), rm1_t = S('Summary!D8');
  const clGray = SP('clinker_gray_t'), clWhite = SP('clinker_white_t');
  const CR = div(clGray, gray_t);
  const e = { crush: S('Summary!C6') + S('Summary!C7'), rm: S('Summary!C8'), kiln: S('Summary!C9'), utilCl: S('Summary!C11'), cm: S('Summary!C18') + S('Summary!C19'),
    utilCm: S('Summary!C23'), add: S('Summary!C14'), pack: S('Summary!C26') };
  const perCl = k => div(e[k], kiln1_t), perCem = k => (perCl(k) === null || CR === null) ? null : perCl(k) * CR;
  const sections = [
    { key: 'crush', name: 'Quarry and raw material crushing', kwh: e.crush, own: perCl('crush'), ownU: 'kWh/t clinker', cem: perCem('crush'), how: 'LS crusher 1 + corrective crusher, ÷ clinker × clinker factor' },
    { key: 'rm', name: 'Raw mill section', kwh: e.rm, own: div(e.rm, rm1_t), ownU: 'kWh/t raw meal', cem: perCem('rm'), how: 'Raw mill 1 area, ÷ raw meal × raw-meal-to-cement ratio' },
    { key: 'kiln', name: 'Kiln section (kiln 1)', kwh: e.kiln, own: perCl('kiln'), ownU: 'kWh/t clinker', cem: perCem('kiln'), how: 'Kiln 1, ÷ clinker × clinker factor' },
    { key: 'utilCl', name: 'Common services — clinker share', kwh: e.utilCl, own: perCl('utilCl'), ownU: 'kWh/t clinker', cem: perCem('utilCl'), how: 'Workshop + Line I water pumps, clinker share (rule A12)' },
    { key: 'cm', name: 'Cement mill section (gray)', kwh: e.cm, own: div(e.cm, gray_t), ownU: 'kWh/t gray cement', cem: div(e.cm, gray_t), how: 'Gray share of cement mills and roller press ÷ gray cement' },
    { key: 'utilCm', name: 'Common services — cement share (gray)', kwh: e.utilCm, own: div(e.utilCm, gray_t), ownU: 'kWh/t gray cement', cem: div(e.utilCm, gray_t), how: 'Gray share of cement utilities ÷ gray cement' },
    { key: 'add', name: 'Gypsum and additive crushing', kwh: e.add, own: div(e.add, all_t), ownU: 'kWh/t cement', cem: div(e.add, all_t), how: 'Additive crusher ÷ all cement' },
    { key: 'pack', name: 'Packing section', kwh: e.pack, own: div(e.pack, all_t), ownU: 'kWh/t cement', cem: div(e.pack, all_t), how: 'Packing plant ÷ all cement' }];
  const spcParts = sections.map(s => s.cem);
  const spc = spcParts.some(v => v === null) ? null : spcParts.reduce((a, b) => a + b, 0);
  // excluded (white cement)
  const cemUtilAll = S('Summary!C28') - S('Summary!C11');
  const excluded = [
    ['Line II (white clinker): crusher 2, raw mill 2, kiln 2, utilities', S('Summary!K12')],
    ['White cement grinding (mills + roller press)', S('Summary!C17')],
    ['Common services — white cement share', cemUtilAll - S('Summary!C23')]];
  // power balance
  const gen = S('PP!C15'), aux = S('Summary!C41') + S('Summary!I14'), colony = S('Summary!C40'), water = S('water_treatment_station');
  const plant = S('Summary!I26') - S('Summary!C40') - S('Summary!C41') - S('Summary!I14'), loss = S('Summary!L24');
  const balance = { gen, imported: 0, plant, aux, colony, water, exported: 0, loss, lossPct: div(loss, gen),
    lossParts: [['Generators vs power plant feeders', S('Summary!L22')], ['Line I feeders vs plant meters', S('Consumption!D155')], ['Line II feeders vs plant meters', S('Summary!L23')]] };
  // thermal (kiln 1 in scope; kiln 2 makes white clinker and is excluded)
  const lhv = N(Y.hfo_lhv_kcal_l) || HFO_LHV_DEFAULT;
  const shc = (l, t) => N(l) && t ? N(l) * lhv * KCAL_TO_MMBTU / t : null;
  const thermal = { lhv, lhvSource: N(Y.hfo_lhv_kcal_l) ? 'lab analysis' : 'SEEC default', k1: shc(Y.kiln1_hfo_l, kiln1_t), k2: shc(Y.kiln2_hfo_l, kiln2_t) };
  // clinker reconciliation
  const rec = ['clinker_open_t', 'clinker_close_t'].every(k => Y[k] !== undefined && Y[k] !== '') ? (() => {
    const prod = kiln1_t + kiln2_t, used = clGray + clWhite, sold = N(Y.clinker_sold_t) || SP('clinker_sales_t');
    const diff = N(Y.clinker_open_t) + prod + N(Y.clinker_imported_t) - sold - N(Y.clinker_exported_t) - used - N(Y.clinker_close_t);
    return { open: N(Y.clinker_open_t), prod, imported: N(Y.clinker_imported_t), sold, exported: N(Y.clinker_exported_t), used, close: N(Y.clinker_close_t), diff };
  })() : null;
  // monthly EnPI (same method per month; estimated months flagged)
  const monthly = months.map(m => { const r = byMonth[m] || {}; const c38 = r['Summary!C38'];
    const v = c38?.value == null ? null : Number(c38.value) + div(N(r['Summary!C14']?.value), N(r['Summary!D21']?.value));
    return { m, spc: v, est: c38?.status === 'estimated', gray: N(r['Summary!D18']?.value), clinker: N(r['Summary!D9']?.value) }; });
  // energy performance vs baseline
  const epr = B.spc ? (() => {
    const out = { baseYear: B.year || 2024, spcBase: N(B.spc), spc, spcImp: spc === null ? null : (N(B.spc) - spc) / N(B.spc), kwhSaved: spc === null ? null : (N(B.spc) - spc) * gray_t };
    if (N(B.shc_k1) && thermal.k1 !== null) { out.shcBase = N(B.shc_k1); out.shcImp = (N(B.shc_k1) - thermal.k1) / N(B.shc_k1); out.mmbtuSaved = (N(B.shc_k1) - thermal.k1) * kiln1_t; }
    return out; })() : null;
  return { months, kiln1_t, kiln2_t, gray_t, white_t, all_t, rm1_t, clGray, clWhite, CR, sections, spc, excluded, balance, thermal, rec, monthly, epr };
}

// ---------------- UI ----------------
async function seecReport(P, yearArg) {
  P.innerHTML = '<div class="card">Loading the SEEC report…</div>';
  const monthsAll = await q(sb.from('month').select('month_key,status').order('month_key'));
  const years = [...new Set(monthsAll.map(m => +m.month_key.slice(0, 4)))].sort((a, b) => b - a);
  const year = +yearArg || years[0];
  const months = monthsAll.filter(m => m.month_key.startsWith(year + '-')).map(m => m.month_key);
  const [res, prod, yrs] = await Promise.all([
    months.length ? q(sb.from('result').select('month_key,indicator,value,status').in('month_key', months).in('indicator', SEEC_IND)) : [],
    months.length ? q(sb.from('production').select('month_key,item_code,value').in('month_key', months).in('item_code', SEEC_PROD)) : [],
    q(sb.from('seec_year').select('*').in('year', [year, 2024]))]);
  const byMonth = {}, prodByMonth = {};
  res.forEach(r => { (byMonth[r.month_key] ||= {})[r.indicator] = r; });
  prod.forEach(r => { (prodByMonth[r.month_key] ||= {})[r.item_code] = r.value; });
  const Yrow = yrs.find(y => y.year === year), Brow = yrs.find(y => y.year === 2024);
  const Y = Yrow?.data || {}, B = { year: 2024, ...(Brow?.data?.baseline || {}) };
  const R = seecCompute(months, byMonth, prodByMonth, Y, B);
  window.SEEC_LAST = { R, year, Y, B };
  const st = monthsAll.filter(m => months.includes(m.month_key));
  const missing = []; for (let i = 1; i <= 12; i++) { const k = `${year}-${String(i).padStart(2, '0')}`; if (!months.includes(k)) missing.push(monthLabel(k).split(' ')[0]); }
  const notFinal = st.filter(m => m.status !== 'final').map(m => monthLabel(m.month_key));
  const ed = seecCanEdit();
  const f2 = v => v === null || v === undefined || isNaN(v) ? '—' : fmt(v, 2);
  const pc = (v, d = 1) => v === null || v === undefined || isNaN(v) ? '—' : (v * 100).toFixed(d) + '%';
  const B_ = R.balance; const lossOk = B_.lossPct !== null && Math.abs(B_.lossPct) <= 0.01;
  const ep = R.epr;
  P.innerHTML = `<div class="card">
    <div class="sx-head"><div><h2>SEEC annual report ${year}</h2><p class="muted">Calculated by the method of SEEC's Cement Sector Data Reporting Guidelines: each section ÷ its own product, converted to per tonne of cement, then added. Colony, water desalination/treatment, power-plant auxiliaries and white cement are excluded.</p></div>
      <div class="sx-yr"><label>Year</label><select id="yrSel">${years.map(y => `<option ${y === year ? 'selected' : ''}>${y}</option>`).join('')}</select></div></div>
    <div class="mp-chk ${missing.length || notFinal.length ? 'warn' : 'ok'}">${months.length} of 12 months in the app${missing.length ? ` · missing: ${missing.join(', ')}` : ''}${notFinal.length ? ` · not final: ${notFinal.join(', ')}` : ''}${missing.length ? ' · figures are year-to-date' : ' · complete calendar year'}</div>
    <div class="sx-kpis">
      <div class="sx-kpi"><span>Electrical KPI</span><b>${f2(R.spc)}</b><small>kWh per tonne of cement (white excluded)</small></div>
      <div class="sx-kpi"><span>Thermal KPI · kiln 1</span><b>${f2(R.thermal.k1)}</b><small>MMBTU per tonne of clinker${R.thermal.k1 === null ? ' · enter kiln 1 HFO below' : ' · LHV ' + R.thermal.lhvSource}</small></div>
      <div class="sx-kpi ${lossOk ? '' : 'bad'}"><span>Internal distribution loss</span><b>${pc(B_.lossPct, 2)}</b><small>SEEC limit 1% · ${lossOk ? 'within limit' : 'above limit — check meters'}</small></div>
      <div class="sx-kpi"><span>vs 2024 baseline</span><b>${ep ? pc(ep.spcImp) : '—'}</b><small>${ep ? (ep.spcImp >= 0 ? 'improvement' : 'worse than baseline') : 'enter the 2024 baseline below'}</small></div></div>
    <div class="actions noprint"><button class="sec" id="xlsx">Download Excel (SEEC template order)</button><button class="sec" id="audit" title="KPI traced to sections, meters, readings, production, rules and corrections">Audit pack (Excel)</button><button class="sec" onclick="window.print()">Print</button></div>
    <p class="muted noprint">Audit pack: one file that traces every figure of this report back to the meter readings, production, calculation rules and logged corrections — for a SEEC audit.</p></div>

  <div class="card"><h2>Electrical KPI by section</h2>
    <div class="scroll"><table class="t stack sx-tab"><thead><tr><th>Section</th><th class="n">kWh</th><th class="n">Own SPC</th><th>Unit</th><th class="n">kWh/t cement</th></tr></thead><tbody>
    ${R.sections.map(s => `<tr><td data-l="Section"><b>${esc(s.name)}</b><div class="muted">${esc(s.how)}</div></td><td data-l="kWh" class="n">${fmt(s.kwh)}</td><td data-l="Own SPC" class="n">${f2(s.own)}</td><td data-l="Unit">${esc(s.ownU)}</td><td data-l="kWh/t cement" class="n"><b>${f2(s.cem)}</b></td></tr>`).join('')}
    <tr class="sub"><td colspan="4"><b>Specific power consumption (KPI)</b></td><td class="n"><b>${f2(R.spc)} kWh/t</b></td></tr></tbody></table></div>
    <p class="muted">Production: clinker kiln 1 ${fmt(R.kiln1_t)} t · gray cement ${fmt(R.gray_t)} t · all cement ${fmt(R.all_t)} t · raw meal ${fmt(R.rm1_t)} t · clinker factor ${R.CR === null ? '—' : R.CR.toFixed(3)} (clinker used in gray ÷ gray cement).</p>
    <h3>Excluded as white cement</h3><table class="t"><tbody>${R.excluded.map(([l, v]) => `<tr><td>${esc(l)}</td><td class="n">${fmt(v)} kWh</td></tr>`).join('')}</tbody></table></div>

  <div class="card"><h2>Power balance (SEEC total plant data)</h2><table class="t"><tbody>
    <tr><td>Total gross power generated at site</td><td class="n">${fmt(B_.gen)} kWh</td></tr>
    <tr><td>Power imported from grid</td><td class="n">0 kWh</td></tr>
    <tr><td>Power consumed by the cement plant (incl. white cement)</td><td class="n">${fmt(B_.plant)} kWh</td></tr>
    <tr><td>Power consumed by the power generation plant (auxiliaries)</td><td class="n">${fmt(B_.aux)} kWh</td></tr>
    <tr><td>Power sent to residential colony</td><td class="n">${fmt(B_.colony)} kWh</td></tr>
    <tr><td>Power sent to water desalination / treatment</td><td class="n">${fmt(B_.water)} kWh</td></tr>
    <tr><td>Power exported to grid</td><td class="n">0 kWh</td></tr>
    <tr class="sub"><td>Loss / metering difference in internal distribution</td><td class="n">${fmt(B_.loss)} kWh (${pc(B_.lossPct, 2)})</td></tr></tbody></table>
    <p class="muted">The balance closes by construction: generation = plant + auxiliaries + colony + water + loss. A negative loss means downstream meters read more than the generator meters, which is meter error rather than real loss. Breakdown: ${B_.lossParts.map(([l, v]) => `${esc(l)} ${fmt(v)} kWh`).join(' · ')}.</p></div>

  <div class="card"><h2>Monthly electrical KPI</h2><div class="scroll"><table class="t"><thead><tr><th>Month</th><th class="n">kWh/t cement</th><th class="n">Gray cement t</th><th class="n">Clinker K1 t</th></tr></thead><tbody>
    ${R.monthly.map(x => `<tr><td>${monthLabel(x.m)}</td><td class="n">${f2(x.spc)}${x.est ? '*' : ''}</td><td class="n">${fmt(x.gray)}</td><td class="n">${fmt(x.clinker)}</td></tr>`).join('')}</tbody></table></div>
    <p class="muted">* kiln 1 stopped, clinker part estimated (decision 51). The yearly KPI above uses the year's totals instead, as SEEC does.</p></div>

  <div class="card"><h2>Energy Performance Report vs 2024 baseline</h2>
    ${ep ? `<table class="t"><thead><tr><th>EnPI</th><th class="n">Baseline ${ep.baseYear}</th><th class="n">${year}</th><th class="n">Improvement</th><th class="n">Savings</th></tr></thead><tbody>
      <tr><td>Electrical (kWh/t cement)</td><td class="n">${f2(ep.spcBase)}</td><td class="n">${f2(ep.spc)}</td><td class="n">${pc(ep.spcImp)}</td><td class="n">${ep.kwhSaved === null ? '—' : fmt(ep.kwhSaved) + ' kWh'}</td></tr>
      <tr><td>Thermal kiln 1 (MMBTU/t clinker)</td><td class="n">${f2(ep.shcBase)}</td><td class="n">${f2(R.thermal.k1)}</td><td class="n">${pc(ep.shcImp)}</td><td class="n">${ep.mmbtuSaved == null ? '—' : fmt(ep.mmbtuSaved) + ' MMBTU'}</td></tr></tbody></table>
      <p class="muted">Savings = (baseline − this year) × this year's production, the intensity normalisation SEEC uses for its KPIs. ${missing.length ? 'This year is not complete yet, so the figures are year-to-date.' : ''}</p>`
      : '<p class="muted">The 2024 baseline is not entered yet. Enter the 2024 KPI values as reported to SEEC (or load the 2024 months into the app later).</p>'}
    ${ed ? `<details class="sx-det"><summary>2024 baseline values</summary><div class="grid2">
      ${[['spc', 'Electrical KPI 2024 (kWh/t cement)'], ['shc_k1', 'Thermal KPI 2024 kiln 1 (MMBTU/t clinker)'], ['gray_t', 'Gray cement 2024 (t)'], ['clinker_t', 'Clinker kiln 1 2024 (t)'], ['source', 'Source (e.g. 2024 DCT submitted to SEEC)']].map(([k, l]) => `<div><label>${l}</label><input data-b="${k}" value="${esc(B[k] ?? '')}" ${k === 'source' ? '' : 'inputmode="decimal" class="num"'}></div>`).join('')}
      </div><div class="actions"><button class="primary" id="bSave">Save baseline</button></div></details>` : ''}</div>

  <div class="card"><h2>Yearly inputs ${year}</h2><p class="muted">Values SEEC asks for that are not in the monthly meter data. Kiln 2 makes white clinker, so its fuel is recorded for the balance but is outside the thermal KPI.</p>
    <div class="grid2">${[['kiln1_hfo_l', 'HFO burned in kiln 1 (litres)'], ['kiln2_hfo_l', 'HFO burned in kiln 2 (litres)'], ['hfo_lhv_kcal_l', `HFO LHV from lab (kCal/litre) · default ${HFO_LHV_DEFAULT}`],
      ['clinker_open_t', 'Clinker stock 1 Jan (t)'], ['clinker_close_t', 'Clinker stock 31 Dec (t)'], ['clinker_sold_t', 'Clinker sold (t)'], ['clinker_exported_t', 'Clinker exported (t)'], ['clinker_imported_t', 'Clinker imported (t)'],
      ['rm1_tech', 'Raw mill 1 technology'], ['rm1_design', 'Raw mill 1 design SPC (kWh/t)'], ['kiln1_tech', 'Kiln 1 technology'], ['kiln1_design', 'Kiln 1 design SPC (kWh/t clinker)'],
      ['cm1_tech', 'Cement mill 1 technology'], ['cm1_design', 'Cement mill 1 design SPC (kWh/t, main drive)'], ['cm2_tech', 'Cement mill 2 technology'], ['cm2_design', 'Cement mill 2 design SPC (kWh/t, main drive)']]
      .map(([k, l]) => `<div><label>${l}</label><input data-y="${k}" value="${esc(Y[k] ?? '')}" ${ed ? '' : 'disabled'} ${/_tech$/.test(k) ? '' : 'inputmode="decimal" class="num"'}></div>`).join('')}</div>
    ${ed ? '<div class="actions"><button class="primary" id="ySave">Save yearly inputs</button></div>' : ''}
    <h3>Clinker reconciliation</h3>${R.rec ? `<table class="t"><tbody>
      <tr><td>Opening stock</td><td class="n">${fmt(R.rec.open)} t</td></tr><tr><td>+ Production (kiln 1 + kiln 2)</td><td class="n">${fmt(R.rec.prod)} t</td></tr><tr><td>+ Imported</td><td class="n">${fmt(R.rec.imported)} t</td></tr>
      <tr><td>− Sold</td><td class="n">${fmt(R.rec.sold)} t</td></tr><tr><td>− Exported</td><td class="n">${fmt(R.rec.exported)} t</td></tr><tr><td>− Used in cement (gray + white)</td><td class="n">${fmt(R.rec.used)} t</td></tr>
      <tr><td>− Closing stock</td><td class="n">${fmt(R.rec.close)} t</td></tr><tr class="sub"><td>Difference (should be 0)</td><td class="n ${Math.abs(R.rec.diff) > 1 ? 'neg' : ''}">${fmt(R.rec.diff)} t</td></tr></tbody></table>` : '<p class="muted">Enter opening and closing clinker stock to run the reconciliation SEEC requires.</p>'}</div>`;
  $('#yrSel').onchange = e => { location.hash = `seec/report/${e.target.value}`; };
  $('#xlsx').onclick = () => seecExcel(R, year, Y, B);
  $('#audit').onclick = async e => { const b = e.currentTarget; b.disabled = true; try { await seecAuditPack(year); } catch (err) { toast('Audit pack failed: ' + (err.message || err)); } finally { b.disabled = false; } };
  const save = async (yr, patch) => { const { data: cur } = await sb.from('seec_year').select('data').eq('year', yr).maybeSingle();
    await q(sb.from('seec_year').upsert({ year: yr, data: { ...(cur?.data || {}), ...patch } }, { onConflict: 'year' })); };
  const collect = sel => { const o = {}; let bad = false; P.querySelectorAll(`[${sel}]`).forEach(el => { const k = el.getAttribute(sel); let v = el.value.trim();
    if (v !== '' && el.classList.contains('num')) { const n = parseNum(v); if (isNaN(n)) { el.classList.add('err'); bad = true; } else v = n; } o[k] = v === '' ? undefined : v; }); return bad ? null : o; };
  const yS = $('#ySave'); if (yS) yS.onclick = async () => { const o = collect('data-y'); if (!o) return toast('Check the highlighted numbers'); await save(year, o); toast('Yearly inputs saved'); seecView(`seec/report/${year}`); };
  const bS = $('#bSave'); if (bS) bS.onclick = async () => { const o = collect('data-b'); if (!o) return toast('Check the highlighted numbers'); await save(2024, { baseline: o }); toast('Baseline saved'); seecView(`seec/report/${year}`); };
}

async function seecExcel(R, year, Y, B) {
  await loadScript(EXCEL_JS);
  const wb = new ExcelJS.Workbook(); wb.creator = 'NRCC Energy'; wb.created = new Date();
  const G = 'FF0F5132', head = (ws, cells) => { const r = ws.addRow(cells); r.eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: G } }; }); };
  const title = (ws, t, s) => { ws.addRow([t]).getCell(1).font = { bold: true, size: 14 }; if (s) ws.addRow([s]).getCell(1).font = { italic: true, color: { argb: 'FF667085' } }; ws.addRow([]); };
  const K = '#,##0', K2 = '#,##0.00', P2 = '0.00%';
  let ws = wb.addWorksheet('Electrical KPI'); ws.columns = [{ width: 44 }, { width: 16 }, { width: 14 }, { width: 22 }, { width: 16 }, { width: 60 }];
  title(ws, `NRCC — SEEC specific power consumption ${year}`, 'Method: SEEC Cement Sector Data Reporting Guidelines. White cement, colony, water desalination and power-plant auxiliaries excluded.');
  head(ws, ['Section', 'kWh', 'Own SPC', 'Unit', 'kWh/t cement', 'How calculated']);
  R.sections.forEach(s => { const r = ws.addRow([s.name, s.kwh, s.own, s.ownU, s.cem, s.how]); r.getCell(2).numFmt = K; r.getCell(3).numFmt = K2; r.getCell(5).numFmt = K2; });
  const tr = ws.addRow(['Specific power consumption (KPI)', null, null, null, R.spc]); tr.font = { bold: true }; tr.getCell(5).numFmt = K2;
  ws.addRow([]); [['Clinker kiln 1 (t)', R.kiln1_t], ['Gray cement (t)', R.gray_t], ['All cement (t)', R.all_t], ['Raw meal (t)', R.rm1_t], ['Clinker factor (t/t)', R.CR]].forEach(([a, v]) => { const r = ws.addRow([a, v]); r.getCell(2).numFmt = a.startsWith('Clinker factor') ? '0.000' : K; });
  ws.addRow([]); ws.addRow(['Excluded as white cement']).font = { bold: true }; R.excluded.forEach(([a, v]) => { ws.addRow([a, v]).getCell(2).numFmt = K; });
  ws = wb.addWorksheet('Power balance'); ws.columns = [{ width: 56 }, { width: 18 }];
  title(ws, `Total plant data — power balance ${year}`);
  head(ws, ['Item', 'kWh']); const b = R.balance;
  [['Total gross power generated at site', b.gen], ['Total power imported from grid', 0], ['Total power consumed by the cement plant', b.plant], ['Total power consumed by the power generation plant', b.aux],
   ['Total power sent to residential colony', b.colony], ['Total power sent to water desalination section', b.water], ['Total power exported to grid', 0], ['Total power loss in the internal distribution system', b.loss]]
   .forEach(([a, v]) => { ws.addRow([a, v]).getCell(2).numFmt = K; });
  ws.addRow(['Loss as % of generation (SEEC max 1%)', b.lossPct]).getCell(2).numFmt = P2;
  ws = wb.addWorksheet('Monthly'); ws.columns = [{ width: 14 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 12 }];
  title(ws, `Monthly electrical KPI ${year}`); head(ws, ['Month', 'kWh/t cement', 'Gray cement t', 'Clinker K1 t', 'Estimated']);
  R.monthly.forEach(x => { const r = ws.addRow([monthLabel(x.m), x.spc, x.gray, x.clinker, x.est ? 'yes' : '']); r.getCell(2).numFmt = K2; r.getCell(3).numFmt = K; r.getCell(4).numFmt = K; });
  ws = wb.addWorksheet('Thermal & clinker'); ws.columns = [{ width: 46 }, { width: 18 }];
  title(ws, `Thermal KPI and clinker reconciliation ${year}`);
  [['HFO kiln 1 (litres)', Y.kiln1_hfo_l], ['HFO kiln 2 (litres, white — excluded)', Y.kiln2_hfo_l], ['HFO LHV (kCal/litre)', R.thermal.lhv], ['LHV source', R.thermal.lhvSource], ['SHC kiln 1 (MMBTU/t clinker)', R.thermal.k1], ['SHC kiln 2 (MMBTU/t clinker, info)', R.thermal.k2]]
    .forEach(([a, v]) => ws.addRow([a, v ?? '']));
  if (R.rec) { ws.addRow([]); [['Opening stock', R.rec.open], ['Production', R.rec.prod], ['Imported', R.rec.imported], ['Sold', R.rec.sold], ['Exported', R.rec.exported], ['Used in cement', R.rec.used], ['Closing stock', R.rec.close], ['Difference', R.rec.diff]].forEach(([a, v]) => { ws.addRow([a, v]).getCell(2).numFmt = K; }); }
  if (R.epr) { ws = wb.addWorksheet('Energy performance'); ws.columns = [{ width: 36 }, { width: 16 }, { width: 16 }, { width: 14 }, { width: 18 }];
    title(ws, `Energy Performance Report ${year} vs ${R.epr.baseYear}`); head(ws, ['EnPI', 'Baseline', String(year), 'Improvement', 'Savings']);
    const r1 = ws.addRow(['Electrical (kWh/t cement)', R.epr.spcBase, R.epr.spc, R.epr.spcImp, R.epr.kwhSaved]); r1.getCell(4).numFmt = P2; r1.getCell(5).numFmt = K;
    if (R.epr.shcBase) { const r2 = ws.addRow(['Thermal kiln 1 (MMBTU/t clinker)', R.epr.shcBase, R.thermal.k1, R.epr.shcImp, R.epr.mmbtuSaved]); r2.getCell(4).numFmt = P2; r2.getCell(5).numFmt = K; } }
  const buf = await wb.xlsx.writeBuffer(); const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = `NRCC SEEC report ${year}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Excel downloaded');
}

if (typeof module !== 'undefined') module.exports = { seecCompute };
