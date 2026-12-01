# tools

`parse_month.py` reads one of Ashraf's "Monthly Energy Consumption" workbooks (same template since 2024)
and produces the rows the app keeps for a **history month**: meter readings, production, and the
workbook's own summary cells (`legacy_reported`). With `--sql` it prints one call to the database
function `energy.load_history_month(month, data, source)`, which inserts the month, calculates it
with the current rules, runs the checks and marks it final (entered by Fiaz).

Cell map (template): Consumption rows 4–70 = plant meters (D opening, E closing); Data rows 63–65
G/H = water pumps M21_*; POWER PLANT data C4–C13 = DG1–DG9 kWh, F/H = feeder code and kWh;
production on Data (C2–C24, C32/C33, C46, C67/C68); summary = first sheet.

Warnings to act on: `PRODUCTION CONFLICT` (old 2024 template, C10≠C46 or C9≠C41), any
"sheet kWh … but closing-opening" (rollover formula), and opening ≠ last closing (shown by check X4).
