"""Parse one Ashraf 'Monthly Energy Consumption' workbook into the rows the
NRCC energy app stores for a history month (energy.reading, energy.production,
energy.legacy_reported) plus warnings.

Usage:
  python3 -I tools/parse_month.py <workbook.xlsx> <YYYY-MM>                 # summary + warnings
  python3 -I tools/parse_month.py <workbook.xlsx> <YYYY-MM> --json          # parsed rows
  python3 -I tools/parse_month.py <workbook.xlsx> <YYYY-MM> --sql "<source>" # one SQL call for
        energy.load_history_month(month, data, source); source e.g. "email of 4 Feb 2025, C:\\NRCC_Email_Attachments"
Parity-proven on 16 months (Jul-2025..Oct-2026) on 2 Dec 2026: every difference was a later documented correction.
"""
import json, re, sys
import openpyxl

PLANT_ROWS = {  # Consumption sheet row -> meter code (row = meter.entry_order)
 4:'E11_1S1',5:'E11_1S3',6:'E21_1A01',7:'E21_M05',8:'E11_1S4',9:'E22_1A01',10:'C13_1A01',
 11:'E2A_A01',12:'E11_1S5',13:'E11_1S6',14:'E11_1S7',15:'E11_1S8',16:'E11_1S9',
 18:'E12_1S1',19:'E12_1S3',20:'E12_1S4',21:'E12_1S5',22:'E12_1S6',23:'E12_1S7',24:'E12_1S8',
 25:'E12_1S9',26:'E12_1SA',28:'E13_1S1',29:'E13_1S3',30:'E13_1S4',31:'E13_1S5',32:'E13_1S6',
 34:'E14_1S1',35:'E14_1S3',36:'E14_1S4',37:'E14_1S5',38:'E14_1S6',39:'E14_1S7',40:'E14_1S8',
 41:'E14_1S9',42:'E14_1SA',57:'E1A_1S1',58:'E1A_1S3',59:'E1A_1S4',60:'E1A_1S5',61:'E1A_1S6',
 62:'E1A_1S7',63:'E1A_1S8',65:'E1B_1S1',66:'E1B_1S3',67:'E1B_1S4',68:'E1B_1S5',69:'E1B_1S6',
 70:'E1B_1S7'}
PUMP_ROWS = {63:'M21_1A01',64:'M21_1A02',65:'M21_1A05'}  # Data sheet G=opening H=closing
DG_ROWS = {4:'DG1',5:'DG2',6:'DG3',7:'DG4',8:'DG5',9:'DG6',11:'DG7',12:'DG8',13:'DG9'}  # PP sheet col C
FEEDERS = ['BAO901','BAO902','BAO903','BAO904','BAO905','BAO906','BAO907','BAA901','BAA903',
           'BAO909','BAO910','BAO911','BAA906']  # PP sheet: code in col F, kWh in col H
PROD = {  # production item -> Data sheet cell
 'ls1_t':'C2','ls2_t':'C3','corr_t':'C4','add_t':'C5','rm1_t':'C6','rm2_t':'C7','kiln1_t':'C8',
 'cm1_white_t':'C9','cm2_gray_t':'C10','gray_dispatch_t':'C11','clinker_gray_t':'C32',
 'ls1_h':'C13','ls2_h':'C14','corr_h':'C15','add_h':'C16','rm1_h':'C17','rm2_h':'C18',
 'kiln1_h':'C19','cm1_h':'C20','cm2_h':'C21','kiln2_t':'C23','kiln2_h':'C24',
 'clinker_white_t':'C33','cm1_gray_t':'C45','opc_dispatch_t':'C67','src_dispatch_t':'C68'}
LEGACY_REFS = """C10 C11 C12 C14 C15 C16 C17 C18 C19 C20 C21 C22 C23 C24 C26 C28 C30 C32 C33 C34 C35
C36 C38 C40 C41 C42 C44 C47 C6 C7 C8 C9 D10 D11 D12 D14 D15 D16 D17 D18 D19 D20 D21 D22 D23 D24
D26 D6 D7 D8 D9 E10 E11 E12 E14 E15 E16 E17 E18 E19 E20 E21 E22 E23 E24 E26 E6 E7 E8 E9 G28 G29
G31 G32 H10 H11 H12 H18 H6 H8 I10 I11 I12 I14 I16 I18 I19 I21 I22 I24 I25 I26 I8 I9 J11 J25 J29
J31 J32 J33 J34 J35 J37 J39 K10 K11 K12 K14 K18 K6 K7 K8 K9 L10 L11 L12 L22 L23 L24 L25 L6 L8 L9
M10 M11 M12 M6 M7 M8 M9""".split()


def num(v):
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, (int, float)):
        return v
    if isinstance(v, str):
        s = v.strip().replace(',', '')
        try:
            return float(s) if s else None
        except ValueError:
            return None
    return None


def norm(code):
    return re.sub(r'[\s\-]+', '_', str(code or '').strip()).upper()


def parse(path, month):
    wv = openpyxl.load_workbook(path, data_only=True)
    wf = openpyxl.load_workbook(path, data_only=False)
    warn = []
    names = wv.sheetnames
    for need in ('Data', 'Consumption', 'POWER PLANT data'):
        if need not in names:
            raise SystemExit(f'{path}: sheet {need!r} missing; sheets={names}')
    summ, data, cons, pp = wv[names[0]], wv['Data'], wv['Consumption'], wv['POWER PLANT data']
    consf = wf['Consumption']
    readings = []
    for r, code in PLANT_ROWS.items():
        b = norm(cons.cell(r, 2).value)
        if not b.endswith(code.upper()):
            warn.append(f'Consumption row {r}: expected {code}, found {cons.cell(r,2).value!r}')
        o, c, f = num(cons.cell(r, 4).value), num(cons.cell(r, 5).value), num(cons.cell(r, 6).value)
        ff = consf.cell(r, 6).value
        readings.append(dict(meter=code, opening=o, closing=c, kwh_doc=None))
        if o is not None and c is not None:
            if f is not None and abs((c - o) - f) > 0.5:
                warn.append(f'{code}: sheet kWh {f:,.1f} but closing-opening = {c-o:,.1f}; formula {ff!r}')
        else:
            warn.append(f'{code}: reading missing (opening={o}, closing={c})')
    for r, code in PUMP_ROWS.items():
        lab = str(data.cell(r, 6).value or '')
        if norm(code) not in norm(lab):
            warn.append(f'Data row {r}: expected pump {code}, found {lab!r}')
        readings.append(dict(meter=code, opening=num(data.cell(r, 7).value), closing=num(data.cell(r, 8).value), kwh_doc=None))
    for r, code in DG_ROWS.items():
        lab = re.sub(r'\W', '', str(pp.cell(r, 2).value or '')).upper()
        if lab != code:
            warn.append(f'PP row {r}: expected {code}, found {pp.cell(r,2).value!r}')
        readings.append(dict(meter=code, opening=None, closing=None, kwh_doc=num(pp.cell(r, 3).value)))
    found = {}
    for r in range(1, 40):
        k = norm(pp.cell(r, 6).value)
        if k in FEEDERS and k not in found:
            found[k] = num(pp.cell(r, 8).value)
    for code in FEEDERS:
        if code not in found:
            warn.append(f'PP feeder {code} not found')
        readings.append(dict(meter=code, opening=None, closing=None, kwh_doc=found.get(code)))
    prod = {k: num(data[c].value) for k, c in PROD.items()}
    # Old (2024) template: C41/C46 typed separately from C9/C10. The month summary takes
    # white production from C9 and gray production from C47 (=C45+C46), so use C46 for gray.
    c10, c46, c9, c41 = (num(data[c].value) for c in ('C10', 'C46', 'C9', 'C41'))
    if c46 is not None and c10 is not None and abs(c46 - c10) > 0.01:
        warn.append(f'PRODUCTION CONFLICT gray CM2: Data!C10={c10:,.2f} vs C46={c46:,.2f}; summary uses C46 -> loaded {c46:,.2f}. Ask Fiaz.')
        prod['cm2_gray_t'] = c46
    if c41 is not None and c9 is not None and abs(c41 - c9) > 0.01:
        warn.append(f'PRODUCTION CONFLICT white CM1: Data!C9={c9:,.2f} vs C41={c41:,.2f}; summary uses C9 -> loaded {c9:,.2f}. Ask Fiaz.')
    if prod['clinker_gray_t'] is None and num(data['C12'].value) is not None:
        prod['clinker_gray_t'] = num(data['C12'].value)
    legacy = {}
    for ref in LEGACY_REFS:
        v = num(summ[ref].value)
        if v is not None:
            legacy['Summary!' + ref] = round(v, 6)
    return dict(month=month, sheet=names[0], readings=readings, production=prod, legacy=legacy, warnings=warn)


def to_sql(out, source):
    def n(x):
        if x is None:
            return None
        return int(x) if float(x).is_integer() else round(x, 6)
    j = {'r': [[r['meter'], n(r['opening']), n(r['closing']), n(r['kwh_doc'])] for r in out['readings']],
         'p': {k: n(v) for k, v in out['production'].items()},
         'l': {k.split('!')[1]: v for k, v in out['legacy'].items()}}
    js = json.dumps(j, separators=(',', ':')).replace("'", "''")
    return f"select energy.load_history_month('{out['month']}', '{js}'::jsonb, '{source.replace(chr(39), chr(39)*2)}') r;"


if __name__ == '__main__':
    out = parse(sys.argv[1], sys.argv[2])
    if '--sql' in sys.argv:
        for w in out['warnings']:
            print('-- !', w)
        print(to_sql(out, sys.argv[sys.argv.index('--sql') + 1]))
    elif '--json' in sys.argv:
        print(json.dumps(out))
    else:
        print(out['month'], out['sheet'], len(out['legacy']), 'legacy cells')
        for w in out['warnings']:
            print('  !', w)
