// NRCC Energy — SEEC50001 Ready energy management system (EnMS).
// The 25 tasks come from seec_tasks.json (Navigator task guidance + SEEC notes).
// Status per task, registers (enms_item), documents and evidence (enms_file + storage bucket "enms").

const SEEC_SECTIONS = ['Context of the organization', 'Leadership', 'Planning', 'Support', 'Operation', 'Performance evaluation', 'Improvement'];
const SEEC_STATUS = { not_started: 'Not started', in_progress: 'In progress', complete: 'Complete' };
const YN = ['Yes', 'No'];
// Register definitions. dueKey feeds the overdue list; statusKey is copied to enms_item.status.
const SEEC_REG = {
  issues: { task: 1, title: 'Internal and external issues', fields: [['issue', 'Issue', 'textarea'], ['kind', 'Type', ['Internal', 'External']], ['effect', 'Effect on energy performance', 'textarea'], ['review_date', 'Next review', 'date']], cols: ['issue', 'kind', 'review_date'], dueKey: 'review_date' },
  parties: { task: 2, title: 'Interested parties and legal requirements', fields: [['party', 'Interested party', 'text'], ['needs', 'Needs and expectations', 'textarea'], ['req_type', 'Requirement type', ['Legal', 'Contractual', 'Voluntary', 'Not a requirement']], ['reference', 'Reference (law, contract, clause)', 'text'], ['review_interval', 'Review interval', ['Monthly', 'Quarterly', 'Yearly']], ['last_evaluated', 'Last compliance evaluation', 'date'], ['compliance', 'Compliance', ['Compliant', 'Partly compliant', 'Not compliant', 'Not yet evaluated']], ['action', 'Action where not compliant', 'textarea'], ['next_due', 'Next evaluation due', 'date']], cols: ['party', 'req_type', 'compliance', 'next_due'], dueKey: 'next_due', statusKey: 'compliance' },
  team: { task: 6, title: 'Energy team', fields: [['name', 'Name', 'text'], ['position', 'Position', 'text'], ['department', 'Department', ['Top management', 'Production', 'Electrical', 'Instrumentation', 'Power plant', 'Mechanical', 'Laboratory', 'Finance', 'Procurement', 'Other']], ['role', 'EnMS role', ['Top management representative', 'Energy team leader', 'SEEC liaison', 'Team member', 'Data owner', 'Internal auditor']], ['responsibilities', 'Responsibilities and authority', 'textarea'], ['contact', 'Phone / email', 'text']], cols: ['name', 'role', 'department'] },
  meetings: { task: 6, title: 'Energy team meetings', fields: [['date', 'Date', 'date'], ['attendees', 'Attendees', 'textarea'], ['topics', 'Topics', 'textarea'], ['decisions', 'Decisions and actions', 'textarea'], ['next_date', 'Next meeting', 'date']], cols: ['date', 'topics', 'next_date'], dueKey: 'next_date' },
  risks: { task: 7, title: 'Risks and opportunities', fields: [['description', 'Description', 'textarea'], ['kind', 'Type', ['Risk', 'Opportunity']], ['source', 'Source (issue / requirement)', 'text'], ['likelihood', 'Likelihood', ['Low', 'Medium', 'High']], ['impact', 'Impact', ['Low', 'Medium', 'High']], ['action', 'Planned action', 'textarea'], ['effectiveness', 'Effectiveness check and result', 'textarea'], ['status', 'Status', ['Open', 'Action in place', 'Closed']], ['review_date', 'Next review', 'date']], cols: ['description', 'kind', 'impact', 'status'], dueKey: 'review_date', statusKey: 'status' },
  sources: { task: 8, title: 'Energy sources and uses', fields: [['source', 'Energy source', ['Electricity (own generation)', 'Electricity (grid)', 'Heavy fuel oil', 'Diesel', 'Other']], ['uses', 'Used by (equipment / process)', 'textarea'], ['measured_by', 'Measured by', 'text'], ['unit', 'Unit', 'text'], ['share', 'Share of site energy (%)', 'number']], cols: ['source', 'measured_by', 'share'] },
  dataplan: { task: 8, title: 'Data collection plan', fields: [['parameter', 'What is measured', 'text'], ['meter', 'Meter / data source', 'text'], ['method', 'Collection method', 'text'], ['frequency', 'Frequency', ['Continuous', 'Daily', 'Monthly', 'Yearly']], ['responsible', 'Responsible', 'text'], ['storage', 'Where stored', 'text'], ['analysis', 'Analysis method', 'textarea']], cols: ['parameter', 'meter', 'frequency', 'responsible'] },
  calibration: { task: 8, title: 'Meter calibration register', fields: [['instrument', 'Meter / instrument (code)', 'text'], ['location', 'Location', 'text'], ['accuracy', 'Accuracy class', 'text'], ['last_calibrated', 'Last calibrated', 'date'], ['next_due', 'Next due', 'date'], ['certificate', 'Certificate reference', 'text'], ['result', 'Result', ['Pass', 'Adjusted', 'Fail', 'Not yet calibrated']]], cols: ['instrument', 'last_calibrated', 'next_due', 'result'], dueKey: 'next_due', statusKey: 'result' },
  seus: { task: 9, title: 'Significant energy uses (SEUs)', fields: [['name', 'SEU', 'text'], ['area', 'Area / process', 'text'], ['meters', 'Meters (codes)', 'text'], ['share', 'Share of energy (%)', 'number'], ['variables', 'Relevant variables', 'textarea'], ['persons', 'Persons who affect it (positions)', 'textarea'], ['criteria', 'Operating criteria', 'textarea'], ['enpi', 'EnPI', 'text'], ['review_date', 'Next review', 'date']], cols: ['name', 'share', 'enpi'], dueKey: 'review_date' },
  opportunities: { task: 10, title: 'Improvement opportunities (SEEC improvement plan)', fields: [['title', 'Opportunity', 'text'], ['seu', 'SEU', 'text'], ['description', 'Description', 'textarea'], ['savings_kwh', 'Saving (kWh/year)', 'number'], ['savings_mmbtu', 'Saving (MMBTU/year)', 'number'], ['savings_sar', 'Saving (SAR/year)', 'number'], ['investment_sar', 'Investment (SAR)', 'number'], ['priority', 'Priority', ['High', 'Medium', 'Low']], ['source', 'Source (audit, suggestion…)', 'text'], ['status', 'Status', ['Identified', 'Approved', 'In progress', 'Implemented', 'Rejected']]], cols: ['title', 'savings_kwh', 'savings_sar', 'priority', 'status'], statusKey: 'status' },
  enpis: { task: 11, title: 'EnPIs and energy baselines', fields: [['name', 'EnPI', 'text'], ['unit', 'Unit', 'text'], ['formula', 'How it is calculated', 'textarea'], ['normalised', 'Normalised by', 'text'], ['baseline_period', 'Baseline period', 'text'], ['baseline_value', 'Baseline value', 'number'], ['adjust_rule', 'When the baseline is adjusted', 'textarea'], ['approved_by', 'Approved by', 'text'], ['approved_on', 'Approved on', 'date']], cols: ['name', 'unit', 'baseline_period', 'baseline_value'] },
  objectives: { task: 12, title: 'Objectives and targets', fields: [['objective', 'Objective', 'textarea'], ['target', 'Target', 'text'], ['enpi', 'EnPI', 'text'], ['baseline', 'Baseline value', 'number'], ['target_value', 'Target value', 'number'], ['target_date', 'Target date', 'date'], ['approved_by', 'Approved by', 'text'], ['approved_on', 'Approved on', 'date'], ['status', 'Status', ['Open', 'Achieved', 'Not achieved']]], cols: ['objective', 'target', 'target_date', 'status'], dueKey: 'target_date', statusKey: 'status' },
  actions: { task: 13, title: 'Action plans', fields: [['project', 'Project', 'text'], ['objective', 'Objective it serves', 'text'], ['leader', 'Project leader', 'text'], ['activities', 'Activities', 'textarea'], ['resources', 'Resources / budget', 'text'], ['start', 'Start', 'date'], ['finish', 'Finish', 'date'], ['verification', 'How savings are verified', 'textarea'], ['expected', 'Expected saving', 'text'], ['actual', 'Actual saving', 'text'], ['status', 'Status', ['Planned', 'In progress', 'Completed', 'Cancelled']]], cols: ['project', 'leader', 'finish', 'status'], dueKey: 'finish', statusKey: 'status' },
  training: { task: 14, title: 'Competence and training', fields: [['person', 'Person', 'text'], ['position', 'Position', 'text'], ['course', 'Course / competence', 'text'], ['type', 'Type', ['CEM', 'CIEP', 'Other SEEC-recognised certificate', 'Awareness', 'Internal auditor', 'On-the-job']], ['provider', 'Provider', 'text'], ['date', 'Date', 'date'], ['certificate', 'Certificate reference', 'text'], ['effective', 'Effectiveness checked', ['Yes', 'Pending', 'No']]], cols: ['person', 'course', 'type', 'date'] },
  communication: { task: 15, title: 'Awareness and communication', fields: [['date', 'Date', 'date'], ['direction', 'Internal / external', ['Internal', 'External']], ['topic', 'Topic', 'text'], ['audience', 'Audience', 'text'], ['method', 'Method', 'text'], ['by', 'Communicated by', 'text'], ['attendance', 'Attendance / reach', 'text']], cols: ['date', 'topic', 'audience', 'direction'] },
  suggestions: { task: 15, title: 'Suggestions', fields: [['date', 'Date', 'date'], ['from', 'From', 'text'], ['suggestion', 'Suggestion', 'textarea'], ['response', 'Response given', 'textarea'], ['status', 'Status', ['Open', 'Accepted', 'Implemented', 'Rejected']]], cols: ['date', 'suggestion', 'status'], statusKey: 'status' },
  controls: { task: 17, title: 'Operational controls (SEU criteria)', fields: [['seu', 'SEU', 'text'], ['parameter', 'Critical parameter', 'text'], ['criteria', 'Operating / maintenance criteria', 'textarea'], ['method', 'How it is controlled', 'text'], ['frequency', 'Check frequency', 'text'], ['responsible', 'Responsible', 'text'], ['record', 'Where recorded', 'text']], cols: ['seu', 'parameter', 'responsible'] },
  design: { task: 18, title: 'Energy in design', fields: [['project', 'Project', 'text'], ['considerations', 'Energy considerations', 'textarea'], ['decision', 'Decision taken', 'textarea'], ['date', 'Date', 'date'], ['reference', 'Drawing / spec reference', 'text']], cols: ['project', 'date'] },
  procurement: { task: 19, title: 'Energy in procurement', fields: [['item', 'Item / service', 'text'], ['seu', 'SEU affected', 'text'], ['criteria', 'Energy / life-cycle criteria', 'textarea'], ['specification', 'Specification', 'textarea'], ['supplier_informed', 'Supplier told energy is evaluated', YN], ['reference', 'PR / PO reference', 'text']], cols: ['item', 'seu', 'supplier_informed', 'reference'] },
  deviations: { task: 21, title: 'Significant deviations', fields: [['date', 'Date', 'date'], ['what', 'EnPI / meter', 'text'], ['deviation', 'Deviation', 'textarea'], ['cause', 'Investigation and cause', 'textarea'], ['response', 'Response', 'textarea'], ['status', 'Status', ['Open', 'Closed']]], cols: ['date', 'what', 'status'], statusKey: 'status' },
  audits: { task: 22, title: 'Audits', fields: [['date', 'Date', 'date'], ['kind', 'Audit type', ['Internal EnMS audit', 'Energy audit (SEEC, ≥90% of energy)', 'External / SEEC audit']], ['scope', 'Scope', 'textarea'], ['auditor', 'Auditor', 'text'], ['coverage', 'Energy covered (%)', 'number'], ['findings', 'Findings (positive and nonconformities)', 'textarea'], ['ncs', 'Number of nonconformities', 'number'], ['reported', 'Reported to management', YN], ['next_due', 'Next audit due', 'date']], cols: ['date', 'kind', 'ncs', 'next_due'], dueKey: 'next_due' },
  reviews: { task: 23, title: 'Management reviews', fields: [['date', 'Date', 'date'], ['participants', 'Participants and positions', 'textarea'], ['inputs', 'Inputs covered', 'textarea'], ['decisions', 'Decisions (policy, EnPIs, objectives, resources)', 'textarea'], ['actions', 'Actions assigned', 'textarea'], ['suitable', 'EnMS suitable, adequate and effective', YN], ['next_due', 'Next review', 'date']], cols: ['date', 'suitable', 'next_due'], dueKey: 'next_due' },
  ncr: { task: 24, title: 'Nonconformities and corrective actions', fields: [['ref', 'Reference', 'text'], ['date', 'Date found', 'date'], ['source', 'Source', ['Internal audit', 'Monitoring', 'Management review', 'SEEC', 'Other']], ['description', 'Nonconformity', 'textarea'], ['correction', 'Immediate correction', 'textarea'], ['cause', 'Root cause', 'textarea'], ['action', 'Corrective action', 'textarea'], ['owner', 'Owner', 'text'], ['due', 'Due', 'date'], ['effectiveness', 'Effectiveness review', 'textarea'], ['status', 'Status', ['Open', 'Closed']]], cols: ['ref', 'description', 'due', 'status'], dueKey: 'due', statusKey: 'status' },
  reviewplan: { task: 25, title: 'Review and update schedule', fields: [['element', 'EnMS element', 'text'], ['owner', 'Owner', 'text'], ['interval', 'Interval', ['Monthly', 'Quarterly', 'Six-monthly', 'Yearly']], ['last_reviewed', 'Last reviewed', 'date'], ['next_due', 'Next due', 'date']], cols: ['element', 'owner', 'next_due'], dueKey: 'next_due' }
};
const SEEC_DOC_TYPES = ['Energy policy', 'Scope and boundaries', 'Energy manual', 'Procedure', 'Work instruction', 'Plan', 'Form / template', 'Record', 'Certificate', 'Report', 'Minutes', 'Other'];

let SEEC = null;
const seecCanEdit = () => ['admin', 'entry'].includes(state.role);
const seecToday = () => new Date().toISOString().slice(0, 10);
const seecDate = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

async function seecLoad() {
  const [tasks, st, items, files, base] = await Promise.all([
    fetch('seec_tasks.json?v=1').then(r => r.json()),
    q(sb.from('enms_task_status').select('*').order('task_no')),
    q(sb.from('enms_item').select('*').eq('archived', false).order('id')),
    q(sb.from('enms_file').select('*').eq('archived', false).order('id')),
    q(sb.from('seec_year').select('data').eq('year', 2024).maybeSingle())
  ]);
  SEEC = { tasks, st: Object.fromEntries(st.map(s => [s.task_no, s])), items, files, baseline: base?.data?.baseline || null };
  if (seecCanEdit() && !SEEC.seeded) await seecSeedDocs();
}

async function seecView(h) {
  $('#title').textContent = 'SEEC 50001 Ready';
  app.innerHTML = topNav('seec') + '<div class="card">Loading…</div>';
  try { await seecLoad(); } catch (e) { app.innerHTML = topNav('seec') + `<div class="card"><p class="neg">Could not load the EnMS: ${esc(e.message || e)}</p></div>`; return; }
  const parts = h.split('/');
  const sub = parts[1] || 'overview';
  const tabs = [['overview', 'Overview'], ['tasks', '25 tasks'], ['registers', 'Registers'], ['docs', 'Documents'], ['report', 'SEEC report']];
  const cur = sub === 'task' ? 'tasks' : sub === 'reg' ? 'registers' : sub === 'doc' ? 'docs' : sub;
  app.innerHTML = topNav('seec') + `<div class="tabs">${tabs.map(([k, l]) => `<button class="${cur === k ? 'on' : ''}" onclick="location.hash='seec/${k}'">${l}</button>`).join('')}</div><div id="sx"></div>`;
  const P = $('#sx');
  if (sub === 'task') return seecTask(P, +parts[2]);
  if (sub === 'reg') return seecRegister(P, parts[2], parts[3]);
  if (sub === 'tasks') return seecTasks(P);
  if (sub === 'registers') return seecRegisters(P);
  if (sub === 'docs') return seecDocs(P);
  if (sub === 'report') return seecReport(P, parts[2]);
  if (sub === 'doc') return seecDocView(P, +parts[2], parts[3] === 'edit');
  seecOverview(P);
}

// ---------- helpers ----------
const seecItems = reg => SEEC.items.filter(i => i.register === reg);
const seecTaskFiles = no => SEEC.files.filter(f => f.task_no === no);
function seecTaskProgress(t) {
  const s = SEEC.st[t.no] || {}; const ch = s.checks || {};
  const done = t.records.filter((_, i) => ch[i]?.done).length;
  return { done, total: t.records.length, status: s.status || 'not_started' };
}
const seecPill = s => `<span class="pill sx-${s}">${SEEC_STATUS[s]}</span>`;
function seecReadiness() {
  const year = new Date().getFullYear(), yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  const docOk = type => SEEC.files.some(f => f.doc_type === type && f.status === 'approved');
  const complete = SEEC.tasks.filter(t => (SEEC.st[t.no]?.status) === 'complete').length;
  const team = seecItems('team');
  const certs = seecItems('training').filter(i => ['CEM', 'CIEP', 'Other SEEC-recognised certificate'].includes(i.data.type) && (i.data.date || '').startsWith(String(year)));
  const audits = seecItems('audits');
  return [
    ['All 25 tasks complete', complete === 25, `${complete} of 25`, 'seec/tasks'],
    ['Energy policy approved by top management', docOk('Energy policy'), '', 'seec/task/5'],
    ['Scope and boundaries approved', docOk('Scope and boundaries'), '', 'seec/task/3'],
    ['Energy team with a named leader', team.some(i => i.data.role === 'Energy team leader'), `${team.length} member${team.length === 1 ? '' : 's'}`, 'seec/reg/team'],
    ['Top management representative named', team.some(i => i.data.role === 'Top management representative'), '', 'seec/reg/team'],
    ['SEU list', seecItems('seus').length > 0, `${seecItems('seus').length} SEUs`, 'seec/reg/seus'],
    ['EnPIs and baselines documented', seecItems('enpis').length > 0, `${seecItems('enpis').length} EnPIs`, 'seec/reg/enpis'],
    ['Objectives and targets approved', seecItems('objectives').some(i => i.data.approved_on), '', 'seec/reg/objectives'],
    ['Meter calibration register', seecItems('calibration').length > 0, `${seecItems('calibration').length} meter${seecItems('calibration').length === 1 ? '' : 's'}`, 'seec/reg/calibration'],
    ['Internal EnMS audit in the last 12 months', audits.some(i => i.data.kind === 'Internal EnMS audit' && (i.data.date || '') >= yearAgo), '', 'seec/reg/audits'],
    ['Management review in the last 12 months', seecItems('reviews').some(i => (i.data.date || '') >= yearAgo), '', 'seec/reg/reviews'],
    [`SEEC: two certified trainings in ${year}`, certs.length >= 2, `${certs.length} of 2`, 'seec/reg/training'],
    ['SEEC: energy audit covering ≥90% of energy', audits.some(i => i.data.kind?.startsWith('Energy audit') && Number(i.data.coverage) >= 90), '', 'seec/reg/audits'],
    ['Energy Performance Report: 2024 baseline entered', !!(SEEC.baseline && SEEC.baseline.spc), '', 'seec/report'],
    ['SEEC: improvement plan (opportunities with savings)', seecItems('opportunities').some(i => Number(i.data.savings_kwh) > 0 || Number(i.data.savings_mmbtu) > 0), `${seecItems('opportunities').length} items`, 'seec/reg/opportunities']
  ];
}
function seecDue() {
  const today = seecToday(), soon = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  const out = [];
  for (const i of SEEC.items) {
    const r = SEEC_REG[i.register]; if (!r?.dueKey) continue;
    const d = i.data[r.dueKey]; if (!d || d > soon) continue;
    if (['Closed', 'Completed', 'Implemented', 'Achieved', 'Cancelled', 'Rejected'].includes(i.status)) continue;
    out.push({ d, late: d < today, text: `${r.title}: ${seecLabel(i, r)}`, href: `seec/reg/${i.register}/${i.id}` });
  }
  for (const t of SEEC.tasks) { const s = SEEC.st[t.no]; if (s?.target_date && s.status !== 'complete' && s.target_date <= soon) out.push({ d: s.target_date, late: s.target_date < today, text: `Task ${t.no}: ${t.title}`, href: `seec/task/${t.no}` }); }
  for (const f of SEEC.files) if (f.review_due && f.status !== 'obsolete' && f.review_due <= soon) out.push({ d: f.review_due, late: f.review_due < today, text: `Document review: ${f.doc_code ? f.doc_code + ' ' : ''}${f.title}`, href: 'seec/docs' });
  return out.sort((a, b) => a.d.localeCompare(b.d));
}
const seecLabel = (i, r) => String(i.data[r.cols[0]] ?? '').slice(0, 80) || `#${i.id}`;

// ---------- overview ----------
function seecOverview(P) {
  const all = SEEC.tasks.map(t => seecTaskProgress(t));
  const done = all.filter(x => x.status === 'complete').length, prog = all.filter(x => x.status === 'in_progress').length;
  const R = seecReadiness(), ok = R.filter(r => r[1]).length, due = seecDue();
  const sec = SEEC_SECTIONS.map(s => { const ts = SEEC.tasks.filter(t => t.section === s); const c = ts.filter(t => SEEC.st[t.no]?.status === 'complete').length;
    return `<button class="sx-sec" onclick="location.hash='seec/tasks'"><span>${esc(s)}</span><b>${c}/${ts.length}</b><span class="sx-bar"><i style="width:${100 * c / ts.length}%"></i></span><small>Tasks ${ts[0].no}–${ts[ts.length - 1].no}</small></button>`; }).join('');
  P.innerHTML = `<div class="card">
    <div class="sx-head"><div><h2>SEEC50001 Ready energy management system</h2><p class="muted">Self-declared EnMS aligned with ISO 50001:2018, built from the 25 tasks of the SEEC Ready 50001 self-assessment guide. When all tasks are complete and the energy performance report is ready, the energy team leader and a senior management representative sign the SEEC self-declaration.</p></div>
    <div class="sx-big"><b>${done}</b><span>of 25 tasks complete</span><small>${prog} in progress</small></div></div>
    <div class="sx-bar big"><i style="width:${4 * done}%"></i><i class="p" style="width:${4 * prog}%"></i></div>
    <div class="sx-secs">${sec}</div></div>
  <div class="card"><h2>Declaration readiness · ${ok} of ${R.length}</h2>
    <div class="sx-ready">${R.map(([l, k, n, href]) => `<button onclick="location.hash='${href}'" class="${k ? 'ok' : 'no'}"><span class="sx-tick">${k ? '✓' : '·'}</span><span>${esc(l)}</span><small>${esc(n)}</small></button>`).join('')}</div>
    <p class="muted">The SEEC report tab calculates the yearly KPIs, the power balance and the Energy Performance Report against the 2024 baseline.</p></div>
  <div class="card"><h2>Due in the next 30 days</h2>${due.length ? `<div class="sx-due">${due.map(x => `<button onclick="location.hash='${x.href}'" class="${x.late ? 'late' : ''}"><b>${seecDate(x.d)}</b><span>${esc(x.text)}</span>${x.late ? '<small>overdue</small>' : ''}</button>`).join('')}</div>` : '<p class="muted">Nothing due.</p>'}</div>`;
}

// ---------- tasks list ----------
function seecTasks(P) {
  P.innerHTML = SEEC_SECTIONS.map(s => `<div class="card"><h2>${esc(s)}</h2><div class="sx-tasks">${SEEC.tasks.filter(t => t.section === s).map(t => {
    const p = seecTaskProgress(t), st = SEEC.st[t.no] || {};
    return `<button onclick="location.hash='seec/task/${t.no}'"><span class="sx-no">${t.no}</span><span class="sx-tt"><b>${esc(t.title)}</b><small>ISO 50001 ${esc(t.iso)}${st.owner ? ' · ' + esc(st.owner) : ''}${st.target_date ? ' · target ' + seecDate(st.target_date) : ''}</small></span><span class="sx-rt">${seecPill(p.status)}<small>${p.done}/${p.total} records</small></span></button>`; }).join('')}</div></div>`).join('');
}

// ---------- one task ----------
function seecTask(P, no) {
  const t = SEEC.tasks.find(x => x.no === no); if (!t) { P.innerHTML = '<div class="card">Unknown task.</div>'; return; }
  const s = SEEC.st[no] || { status: 'not_started', checks: {} }; const ch = s.checks || {};
  const ed = seecCanEdit(); const files = seecTaskFiles(no);
  const prev = no > 1 ? `<button class="sec" onclick="location.hash='seec/task/${no - 1}'">‹ Task ${no - 1}</button>` : '';
  const next = no < 25 ? `<button class="sec" onclick="location.hash='seec/task/${no + 1}'">Task ${no + 1} ›</button>` : '';
  P.innerHTML = `<div class="card">
    <div class="sx-head"><div><div class="muted">${esc(t.section)} · ISO 50001 clause ${esc(t.iso)}</div><h2>Task ${t.no}. ${esc(t.title)}</h2></div><div>${seecPill(s.status)}</div></div>
    ${t.seec ? `<div class="sx-note"><b>SEEC</b> ${esc(t.seec)}</div>` : ''}
    <div class="grid2 sx-form">
      <div><label>Status</label><select id="tSt" ${ed ? '' : 'disabled'}>${Object.entries(SEEC_STATUS).map(([k, l]) => `<option value="${k}" ${s.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div><label>Owner</label><input id="tOw" value="${esc(s.owner || '')}" ${ed ? '' : 'disabled'}></div>
      <div><label>Target date</label><input id="tTd" type="date" value="${s.target_date || ''}" ${ed ? '' : 'disabled'}></div>
      <div><label>Completed on</label><input value="${s.completed_on ? seecDate(s.completed_on) : '—'}" disabled></div></div>
    <label>Notes</label><textarea id="tNo" rows="2" ${ed ? '' : 'disabled'}>${esc(s.notes || '')}</textarea>
    ${ed ? '<div class="actions"><button class="primary" id="tSave">Save task</button></div>' : ''}
  </div>
  <div class="card"><h2>Steps</h2><ol class="sx-steps">${t.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>
  <div class="card"><h2>Required records · ${t.records.filter((_, i) => ch[i]?.done).length} of ${t.records.length}</h2>
    <p class="muted">Tick a record when it exists, and attach or link the evidence.</p>
    <div class="sx-recs">${t.records.map((r, i) => { const c = ch[i] || {}; const f = c.file ? SEEC.files.find(x => x.id === c.file) : null;
      return `<div class="sx-rec ${c.done ? 'done' : ''}"><label class="sx-chk"><input type="checkbox" data-rec="${i}" ${c.done ? 'checked' : ''} ${ed ? '' : 'disabled'}><span>${esc(r)}</span></label>
        <div class="sx-ev">${f ? `<button class="sx-link" data-open="${f.id}">${esc(f.doc_code ? f.doc_code + ' · ' : '')}${esc(f.title)}</button>` : ''}
        ${ed ? `<select data-ev="${i}"><option value="">${f ? 'Change evidence…' : 'Link evidence…'}</option>${SEEC.files.map(x => `<option value="${x.id}">${esc((x.doc_code ? x.doc_code + ' · ' : '') + x.title)}</option>`).join('')}</select>` : ''}</div></div>`; }).join('')}</div></div>
  ${t.registers.length ? `<div class="card"><h2>Registers for this task</h2><div class="sx-regs">${t.registers.map(k => k === 'documents'
      ? `<button onclick="location.hash='seec/docs'"><b>Document register</b><small>${SEEC.files.length} documents</small></button>`
      : `<button onclick="location.hash='seec/reg/${k}'"><b>${esc(SEEC_REG[k].title)}</b><small>${seecItems(k).length} entr${seecItems(k).length === 1 ? 'y' : 'ies'}</small></button>`).join('')}</div></div>` : ''}
  ${seecAppEvidence(no)}
  <div class="card"><h2>Evidence documents for this task</h2>
    ${files.length ? seecFileTable(files) : '<p class="muted">None yet.</p>'}
    ${ed ? `<div class="actions"><button class="sec" onclick="seecDocForm(${no})">Add document or evidence</button></div>` : ''}<div id="docForm"></div></div>
  <div class="actions noprint">${prev}${next}</div>`;
  if (ed) {
    $('#tSave').onclick = async () => {
      await q(sb.from('enms_task_status').upsert({ task_no: no, status: $('#tSt').value, owner: $('#tOw').value.trim() || null, target_date: $('#tTd').value || null, notes: $('#tNo').value.trim() || null, checks: ch }));
      toast('Task saved'); seecView(location.hash.slice(1));
    };
    P.querySelectorAll('[data-rec]').forEach(b => b.onchange = async () => { const i = b.dataset.rec; ch[i] = { ...(ch[i] || {}), done: b.checked, at: seecToday() };
      await q(sb.from('enms_task_status').update({ checks: ch }).eq('task_no', no));
      if (b.checked && s.status === 'not_started') await q(sb.from('enms_task_status').update({ status: 'in_progress' }).eq('task_no', no));
      seecView(location.hash.slice(1)); });
    P.querySelectorAll('[data-ev]').forEach(sel => sel.onchange = async () => { if (!sel.value) return; const i = sel.dataset.ev; ch[i] = { ...(ch[i] || {}), file: +sel.value, done: true, at: seecToday() };
      await q(sb.from('enms_task_status').update({ checks: ch }).eq('task_no', no)); seecView(location.hash.slice(1)); });
  }
  seecWireFiles(P);
}

// evidence that already lives in this app
function seecAppEvidence(no) {
  const ev = {
    8: [['Monthly meter readings, meter changes and reasons', 'Every month in the app (Power plant and Plant meters tabs)', ''], ['Documented calculation rules and estimates', 'Rules screen (every rule with its reason and date)', 'rules'], ['Change log of every correction', 'History screen', 'history']],
    9: [['Energy balance down to each meter', 'Energy map tab of any month', '']],
    11: [['SEEC KPIs by section and the Energy Performance Report', 'SEEC report tab', 'seec/report'], ['kWh/t per process and per product, with the expected-energy yardstick', 'Report tab of each month, Trends screen', 'trends']],
    20: [['Automatic checks per month (STOP / warning)', 'Checks tab of each month', '']],
    21: [['Yearly EnPI vs 2024 baseline (Energy Performance Report)', 'SEEC report tab', 'seec/report'], ['Monthly EnPI values and trends', 'Trends screen', 'trends'], ['Flags for substation and feeder gaps', 'Energy map tab · points to look at', '']]
  }[no];
  if (!ev) return '';
  return `<div class="card"><h2>Evidence already in this app</h2><div class="sx-regs">${ev.map(([a, b, h]) => `<button ${h ? `onclick="location.hash='${h}'"` : 'onclick="location.hash=\'\'"'}><b>${esc(a)}</b><small>${esc(b)}</small></button>`).join('')}</div></div>`;
}

// ---------- registers ----------
function seecRegisters(P) {
  const byTask = Object.entries(SEEC_REG).sort((a, b) => a[1].task - b[1].task);
  P.innerHTML = `<div class="card"><h2>Registers</h2><p class="muted">The records ISO 50001 and SEEC expect to be kept. Each register belongs to a task.</p>
    <div class="sx-regs">${byTask.map(([k, r]) => `<button onclick="location.hash='seec/reg/${k}'"><b>${esc(r.title)}</b><small>Task ${r.task} · ${seecItems(k).length} entr${seecItems(k).length === 1 ? 'y' : 'ies'}</small></button>`).join('')}
    <button onclick="location.hash='seec/docs'"><b>Document register</b><small>Task 16 · ${SEEC.files.length} documents</small></button></div></div>`;
}
function seecRegister(P, key, openId) {
  const r = SEEC_REG[key]; if (!r) { P.innerHTML = '<div class="card">Unknown register.</div>'; return; }
  const items = seecItems(key), ed = seecCanEdit();
  const fl = SEEC_REG[key].fields, lab = Object.fromEntries(fl.map(f => [f[0], f[1]])), typ = Object.fromEntries(fl.map(f => [f[0], f[2]]));
  const cell = (k, v) => typ[k] === 'date' ? seecDate(v) : typ[k] === 'number' && v !== '' && v != null ? fmt(v, Number(v) % 1 ? 2 : 0) : esc(v ?? '');
  P.innerHTML = `<div class="card"><div class="sx-head"><div><div class="muted"><button class="sx-back" onclick="location.hash='seec/task/${r.task}'">Task ${r.task}</button></div><h2>${esc(r.title)}</h2></div>
    ${ed ? '<button class="primary" id="rAdd">Add entry</button>' : ''}</div>
    <div id="rForm"></div>
    ${items.length ? `<div class="scroll"><table class="t stack sx-tab"><thead><tr>${r.cols.map(c => `<th class="${typ[c] === 'number' ? 'n' : ''}">${esc(lab[c])}</th>`).join('')}<th></th></tr></thead><tbody>
      ${items.map(i => `<tr><td data-l="${esc(lab[r.cols[0]])}">${cell(r.cols[0], i.data[r.cols[0]])}</td>${r.cols.slice(1).map(c => `<td data-l="${esc(lab[c])}" class="${typ[c] === 'number' ? 'n' : ''}">${cell(c, i.data[c])}</td>`).join('')}<td><button class="sec" data-edit="${i.id}">${ed ? 'Open' : 'View'}</button></td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">No entries yet.</p>'}</div>`;
  const form = it => seecItemForm($('#rForm'), key, it);
  if (ed) $('#rAdd').onclick = () => form(null);
  P.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => form(items.find(i => i.id === +b.dataset.edit)));
  if (openId) { const it = items.find(i => i.id === +openId); if (it) form(it); }
}
function seecItemForm(box, key, it) {
  const r = SEEC_REG[key], d = it?.data || {}, ed = seecCanEdit();
  const input = ([k, l, ty]) => {
    const v = d[k] ?? '', dis = ed ? '' : 'disabled';
    if (Array.isArray(ty)) return `<label>${esc(l)}</label><select data-k="${k}" ${dis}><option value=""></option>${ty.map(o => `<option ${v === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    if (ty === 'textarea') return `<label>${esc(l)}</label><textarea data-k="${k}" rows="3" ${dis}>${esc(v)}</textarea>`;
    return `<label>${esc(l)}</label><input data-k="${k}" type="${ty === 'number' ? 'text' : ty}" ${ty === 'number' ? 'inputmode="decimal" class="num"' : ''} value="${esc(v)}" ${dis}>`;
  };
  const files = it ? SEEC.files.filter(f => f.item_id === it.id) : [];
  box.innerHTML = `<div class="sx-formbox"><h3>${it ? 'Entry #' + it.id : 'New entry'}</h3>
    <div class="grid2">${r.fields.map(f => `<div class="${f[2] === 'textarea' ? 'sx-wide' : ''}">${input(f)}</div>`).join('')}</div>
    ${it ? `<h3>Attachments</h3>${files.length ? seecFileTable(files) : '<p class="muted">None.</p>'}${ed ? `<button class="sec" onclick="seecDocForm(${r.task}, ${it.id})">Attach a file or link</button><div id="docForm"></div>` : ''}` : ''}
    <div class="actions">${ed ? `<button class="primary" id="iSave">Save</button>${it ? '<button class="sec" id="iArch">Archive</button>' : ''}` : ''}<button class="sec" id="iClose">Close</button></div>
    ${it ? `<p class="muted">Last changed ${new Date(it.updated_at).toLocaleString('en-GB')}</p>` : ''}</div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('#iClose').onclick = () => { box.innerHTML = ''; };
  seecWireFiles(box);
  if (!ed) return;
  $('#iSave').onclick = async () => {
    const data = {}; let bad = null;
    box.querySelectorAll('[data-k]').forEach(el => { let v = el.value.trim(); const ty = r.fields.find(f => f[0] === el.dataset.k)[2];
      if (ty === 'number' && v !== '') { const n = parseNum(v); if (isNaN(n)) bad = el; else v = n; }
      if (v !== '') data[el.dataset.k] = v; });
    if (bad) { bad.classList.add('err'); return toast('Enter a number'); }
    if (!Object.keys(data).length) return toast('Fill in at least one field');
    const row = { register: key, data, status: r.statusKey ? (data[r.statusKey] || null) : null, due_date: r.dueKey ? (data[r.dueKey] || null) : null };
    if (it) await q(sb.from('enms_item').update(row).eq('id', it.id)); else await q(sb.from('enms_item').insert(row));
    toast('Saved'); seecView(`seec/reg/${key}`);
  };
  const a = $('#iArch'); if (a) a.onclick = async () => { await q(sb.from('enms_item').update({ archived: true }).eq('id', it.id)); toast('Archived (kept in the change log)'); seecView(`seec/reg/${key}`); };
}

// ---------- documents ----------
function seecFileTable(files) {
  return `<div class="scroll"><table class="t stack sx-tab"><thead><tr><th>Document</th><th>Type</th><th>Version</th><th>Status</th><th>Review due</th><th></th></tr></thead><tbody>
    ${files.map(f => `<tr><td data-l="Document"><b>${esc(f.doc_code || '')}</b> ${esc(f.title)}${f.task_no ? `<div class="muted">Task ${f.task_no}</div>` : ''}</td><td data-l="Type">${esc(f.doc_type || '')}</td><td data-l="Version">${esc(f.version || '')}</td>
      <td data-l="Status"><span class="pill sx-d-${f.status}">${f.status}</span>${f.approved_on ? `<div class="muted">${esc(f.approver || '')} ${seecDate(f.approved_on)}</div>` : ''}</td><td data-l="Review due">${seecDate(f.review_due)}</td>
      <td>${f.content ? `<button class="sec" onclick="location.hash='seec/doc/${f.id}'">Read</button> ` : ''}${f.storage_path || f.url ? `<button class="sec" data-open="${f.id}">${f.content ? 'Signed copy' : 'Open'}</button>` : ''} ${seecCanEdit() ? `<button class="sec" data-fedit="${f.id}">Edit</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
function seecWireFiles(root) {
  root.querySelectorAll('[data-open]').forEach(b => b.onclick = async () => {
    const f = SEEC.files.find(x => x.id === +b.dataset.open); if (!f) return;
    if (f.url) return window.open(f.url, '_blank', 'noopener');
    const { data, error } = await sb.storage.from('enms').createSignedUrl(f.storage_path, 600);
    if (error) return toast(error.message, 5000);
    window.open(data.signedUrl, '_blank', 'noopener');
  });
  root.querySelectorAll('[data-fedit]').forEach(b => b.onclick = () => { const f = SEEC.files.find(x => x.id === +b.dataset.fedit); seecDocForm(f.task_no, f.item_id, f); });
}
function seecDocs(P) {
  const ed = seecCanEdit();
  const byType = SEEC_DOC_TYPES.map(t => [t, SEEC.files.filter(f => f.doc_type === t)]).filter(x => x[1].length);
  const other = SEEC.files.filter(f => !SEEC_DOC_TYPES.includes(f.doc_type));
  P.innerHTML = `<div class="card"><div class="sx-head"><div><h2>Document register</h2><p class="muted">Controlled EnMS documents and records (Task 16): code, version, owner, approval and review date. Files are kept privately in the app.</p></div>${ed ? '<button class="primary" onclick="seecDocForm(16)">Add document</button>' : ''}</div><div id="docForm"></div>
    ${SEEC.files.length ? [...byType, ...(other.length ? [['Other', other]] : [])].map(([t, fs]) => `<h3>${esc(t)}</h3>${seecFileTable(fs)}`).join('') : '<p class="muted">No documents yet.</p>'}</div>`;
  seecWireFiles(P);
}
function seecDocForm(taskNo, itemId, f) {
  const box = $('#docForm'); if (!box) return; f = f || {};
  box.innerHTML = `<div class="sx-formbox"><h3>${f.id ? 'Edit document' : 'Add document or evidence'}</h3><div class="grid2">
    <div><label>Title</label><input id="dTi" value="${esc(f.title || '')}"></div>
    <div><label>Document code</label><input id="dCo" value="${esc(f.doc_code || '')}" placeholder="e.g. NRCC-EnMS-POL-01"></div>
    <div><label>Type</label><select id="dTy">${SEEC_DOC_TYPES.map(t => `<option ${f.doc_type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label>Task</label><select id="dTa"><option value="">—</option>${SEEC.tasks.map(t => `<option value="${t.no}" ${(f.task_no ?? taskNo) === t.no ? 'selected' : ''}>${t.no}. ${esc(t.title)}</option>`).join('')}</select></div>
    <div><label>Version</label><input id="dVe" value="${esc(f.version || '1.0')}"></div>
    <div><label>Status</label><select id="dSt">${['draft', 'approved', 'obsolete'].map(s => `<option ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    <div><label>Owner</label><input id="dOw" value="${esc(f.owner || '')}"></div>
    <div><label>Approved by</label><input id="dAp" value="${esc(f.approver || '')}"></div>
    <div><label>Approved on</label><input id="dAo" type="date" value="${f.approved_on || ''}"></div>
    <div><label>Next review due</label><input id="dRd" type="date" value="${f.review_due || ''}"></div>
    <div class="sx-wide"><label>File (PDF, Word, Excel, image — up to 50 MB)${f.storage_path ? ' · a file is already attached; choose one only to replace it' : ''}</label><input id="dFi" type="file"></div>
    <div class="sx-wide"><label>…or a link (SharePoint, Drive)</label><input id="dUr" type="url" value="${esc(f.url || '')}" placeholder="https://"></div>
    <div class="sx-wide"><label>Notes</label><textarea id="dNo" rows="2">${esc(f.notes || '')}</textarea></div></div>
    <div class="actions"><button class="primary" id="dSave">Save</button><button class="sec" id="dCancel">Cancel</button>${f.id ? '<button class="sec" id="dArch">Archive</button>' : ''}</div></div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('#dCancel').onclick = () => { box.innerHTML = ''; };
  $('#dSave').onclick = async () => {
    const title = $('#dTi').value.trim(); if (!title) { $('#dTi').classList.add('err'); return toast('Give the document a title'); }
    if ($('#dSt').value === 'approved' && (!$('#dAp').value.trim() || !$('#dAo').value)) return toast('An approved document needs “approved by” and “approved on”');
    const btn = $('#dSave'); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      let path = f.storage_path || null; const file = $('#dFi').files[0];
      if (file) {
        const safe = file.name.replace(/[^\w.\-]+/g, '_');
        path = `task-${$('#dTa').value || 'none'}/${Date.now()}-${safe}`;
        const { error } = await sb.storage.from('enms').upload(path, file, { upsert: false, contentType: file.type || 'application/octet-stream' });
        if (error) throw error;
      }
      const row = { title, doc_code: $('#dCo').value.trim() || null, doc_type: $('#dTy').value, task_no: +$('#dTa').value || null, item_id: itemId || f.item_id || null,
        version: $('#dVe').value.trim() || null, status: $('#dSt').value, owner: $('#dOw').value.trim() || null, approver: $('#dAp').value.trim() || null,
        approved_on: $('#dAo').value || null, review_due: $('#dRd').value || null, storage_path: path, url: $('#dUr').value.trim() || null, notes: $('#dNo').value.trim() || null };
      if (f.id) await q(sb.from('enms_file').update(row).eq('id', f.id)); else await q(sb.from('enms_file').insert(row));
      toast('Document saved'); seecView(location.hash.slice(1));
    } catch (e) { toast(e.message || String(e), 5000); btn.disabled = false; btn.textContent = 'Save'; }
  };
  const a = $('#dArch'); if (a) a.onclick = async () => { await q(sb.from('enms_file').update({ archived: true }).eq('id', f.id)); toast('Archived'); seecView(location.hash.slice(1)); };
}


// ---------- controlled documents written in the app ----------
async function seecSeedDocs() {
  SEEC.seeded = true;
  const { data: have } = await sb.from('enms_file').select('id').like('doc_code', 'NRCC-EnMS-%').limit(1);
  if (have && have.length) return;
  const docs = await fetch('seec_docs.json?v=1').then(r => r.json());
  const t = new Date(), review = `${t.getFullYear() + 1}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  const { error } = await sb.from('enms_file').insert(docs.map(d => ({ ...d, review_due: review, notes: 'Draft prepared for NRCC; review, adjust and approve.' })));
  if (error) return toast(error.message, 5000);
  SEEC.files = await q(sb.from('enms_file').select('*').eq('archived', false).order('id'));
  toast(`${docs.length} draft EnMS documents added to the Documents register`);
}
function seecMd(md) {
  const inl = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
  const out = []; const L = md.split('\n'); let i = 0;
  while (i < L.length) {
    const l = L[i];
    if (/^\s*$/.test(l)) { i++; continue; }
    let m;
    if ((m = l.match(/^(#{2,4})\s+(.*)/))) { const n = m[1].length; out.push(`<h${n + 1}>${inl(m[2])}</h${n + 1}>`); i++; continue; }
    if (l.startsWith('|')) { const rows = []; while (i < L.length && L[i].startsWith('|')) { rows.push(L[i]); i++; }
      const cells = r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const body = rows.filter(r => !/^\|[\s\-:|]+\|$/.test(r));
      out.push(`<table class="t sx-doct"><thead><tr>${cells(body[0]).map(c => `<th>${inl(c)}</th>`).join('')}</tr></thead><tbody>${body.slice(1).map(r => `<tr>${cells(r).map(c => `<td>${inl(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`); continue; }
    if (/^\s*[-*]\s+/.test(l)) { const it = []; while (i < L.length && /^\s*[-*]\s+/.test(L[i])) { it.push(L[i].replace(/^\s*[-*]\s+/, '')); i++; } out.push(`<ul>${it.map(x => `<li>${inl(x)}</li>`).join('')}</ul>`); continue; }
    if (/^\s*\d+\.\s+/.test(l)) { const it = []; while (i < L.length && /^\s*\d+\.\s+/.test(L[i])) { it.push(L[i].replace(/^\s*\d+\.\s+/, '')); i++; } out.push(`<ol>${it.map(x => `<li>${inl(x)}</li>`).join('')}</ol>`); continue; }
    const para = []; while (i < L.length && L[i].trim() && !/^(#{2,4}\s|\||\s*[-*]\s|\s*\d+\.\s)/.test(L[i])) { para.push(L[i]); i++; }
    out.push(`<p>${inl(para.join(' '))}</p>`);
  }
  return out.join('\n');
}
function seecDocHead(f) {
  return `<table class="t sx-dochead"><tbody>
    <tr><td>Document</td><td><b>${esc(f.doc_code || '')}</b></td><td>Version</td><td>${esc(f.version || '')}</td></tr>
    <tr><td>Title</td><td>${esc(f.title)}</td><td>Status</td><td>${esc(f.status)}</td></tr>
    <tr><td>Owner</td><td>${esc(f.owner || '')}</td><td>${f.status === 'approved' ? 'Approved by' : 'Approver'}</td><td>${esc(f.approver || '')}${f.status === 'approved' && f.approved_on ? ' · ' + seecDate(f.approved_on) : ''}</td></tr>
    <tr><td>Organization</td><td>Northern Region Cement Company, Turaif</td><td>Next review</td><td>${seecDate(f.review_due)}</td></tr></tbody></table>`;
}
function seecDocView(P, id, edit) {
  const f = SEEC.files.find(x => x.id === id); if (!f) { P.innerHTML = '<div class="card">Document not found.</div>'; return; }
  const ed = seecCanEdit();
  if (edit && ed) {
    P.innerHTML = `<div class="card"><div class="sx-head"><h2>Edit ${esc(f.doc_code || '')} ${esc(f.title)}</h2></div>
      <p class="muted">Simple formatting: <code>## Heading</code>, <code>- list item</code>, <code>1. numbered</code>, <code>**bold**</code>, tables with <code>| a | b |</code>. Raise the version number in the document details when you change an approved document.</p>
      <textarea id="dTxt" rows="28" class="sx-mono">${esc(f.content || '')}</textarea>
      <div class="actions"><button class="primary" id="dTxtSave">Save text</button><button class="sec" onclick="location.hash='seec/doc/${id}'">Cancel</button></div></div>`;
    $('#dTxtSave').onclick = async () => {
      const patch = { content: $('#dTxt').value };
      if (f.status === 'approved') { patch.status = 'draft'; toast('Text changed — the document is back to draft until it is approved again'); }
      await q(sb.from('enms_file').update(patch).eq('id', id)); seecView(`seec/doc/${id}`);
    };
    return;
  }
  P.innerHTML = `<div class="card sx-doc">
    <div class="actions noprint"><button class="sec" onclick="location.hash='seec/docs'">‹ Documents</button><button class="sec" onclick="window.print()">Print</button><button class="sec" id="dWord">Download Word</button>
      ${ed ? `<button class="sec" onclick="location.hash='seec/doc/${id}/edit'">Edit text</button><button class="sec" id="dMeta">Details and approval</button>` : ''}
      ${f.storage_path || f.url ? `<button class="sec" data-open="${f.id}">Signed copy</button>` : ''}</div>
    <div id="docForm"></div>
    ${f.status !== 'approved' ? `<div class="mp-chk warn noprint">This document is a ${esc(f.status)}. It becomes valid when top management approves it (Details and approval).</div>` : ''}
    ${seecDocHead(f)}<h2 class="sx-doctitle">${esc(f.title)}</h2><div class="sx-docbody">${seecMd(f.content || '')}</div></div>`;
  $('#dWord').onclick = () => {
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(f.title)}</title>
      <style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt}table{border-collapse:collapse;width:100%;margin:6pt 0}td,th{border:1px solid #999;padding:4pt 6pt;vertical-align:top;font-size:10pt}th{background:#e8f0ec}h2{font-size:14pt;color:#0f5132}h3{font-size:12pt;color:#0f5132}</style></head>
      <body>${seecDocHead(f)}<h2>${esc(f.title)}</h2>${seecMd(f.content || '')}</body></html>`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿', html], { type: 'application/msword' }));
    a.download = `${f.doc_code || 'EnMS'} ${f.title} v${f.version || ''}.doc`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const m = $('#dMeta'); if (m) m.onclick = () => seecDocForm(f.task_no, f.item_id, f);
  seecWireFiles(P);
}
