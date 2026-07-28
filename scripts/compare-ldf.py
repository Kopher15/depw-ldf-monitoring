"""Compare yLDF 2023-2026 workbook against app seed.json (current DB/preview data)."""
from __future__ import annotations

import json
import re
import unicodedata
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[1]
XLSX = Path(r"c:\Users\Kopher Ken Salada\Downloads\yLDF 2023-2026 (1).xlsx")
SEED = ROOT / "data" / "seed.json"
OUT_XLSX = ROOT / "data" / "LDF-comparative-2023-2026-vs-app.xlsx"
OUT_JSON = ROOT / "data" / "ldf-comparative-summary.json"


def norm_text(s) -> str | None:
    if s is None:
        return None
    s = unicodedata.normalize("NFKC", str(s)).strip()
    s = re.sub(r"\s+", " ", s)
    return s or None


def norm_name(s) -> str | None:
    s = norm_text(s)
    if not s:
        return None
    s = s.lower()
    s = re.sub(r"[^a-z0-9\s]", "", s)
    return re.sub(r"\s+", " ", s).strip() or None


def digits_only(s: str) -> str:
    return re.sub(r"[^0-9]", "", s)


def normalize_account_code(raw) -> str | None:
    """Normalize account codes to dashed form when possible (5-07-03-010-143)."""
    if raw is None:
        return None
    t = norm_text(raw)
    if not t:
        return None
    # Prefer parenthetical compact code: (50704010-130). ...
    m = re.search(r"\((\d{8})-(\d+)\)", t)
    if m:
        d, suffix = m.group(1), m.group(2)
        return f"{d[0]}-{d[1:3]}-{d[3:5]}-{d[5:8]}-{suffix}"
    # Standalone dashed SAAOB: 5-07-04-010-130
    m = re.search(r"(\d-\d{2}-\d{2}-\d{3}-\d+)", t)
    if m:
        return m.group(1)
    # Compact 50703010143 or 50703010-143
    m = re.search(r"(\d{8})-(\d+)", t)
    if m:
        d, suffix = m.group(1), m.group(2)
        return f"{d[0]}-{d[1:3]}-{d[3:5]}-{d[5:8]}-{suffix}"
    d = digits_only(t)
    if len(d) >= 11:
        return f"{d[0]}-{d[1:3]}-{d[3:5]}-{d[5:8]}-{d[8:]}"
    return t.lower()


def section_of(raw) -> str | None:
    v = norm_text(raw)
    if not v:
        return None
    v = v.lower()
    if v == "horizontal":
        return "horizontal"
    if v == "vertical":
        return "vertical"
    return v  # keep other sections for inventory


def money(v):
    if v is None or v == "":
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def year_of(v) -> int | None:
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return int(v)
    s = norm_text(v)
    if not s:
        return None
    m = re.search(r"(20\d{2})", s)
    return int(m.group(1)) if m else None


def load_new_workbook():
    wb = load_workbook(XLSX, data_only=True)
    ws = wb["june 22"]
    headers = [norm_text(c.value) for c in ws[1]]
    # Map known columns by header text
    idx = {h: i for i, h in enumerate(headers) if h}

    def col(*names):
        for n in names:
            if n in idx:
                return idx[n]
        raise KeyError(names)

    i_fund = col("FUND YEAR")
    i_ldf = col("LDF YEAR")
    i_code = col("PROJECT CODE")
    i_acct_name = col("ACCOUNT NAME AND ACCOUNT CODE")
    i_saaob = col("SAAOB CODE")
    i_name = col("PROJECT NAME")
    i_section = col("SECTION")
    i_type = col("TYPE OF PROJECT")
    i_sitio = col("SITIO / STREET")
    i_brgy = col("Barangay/ Location")
    i_budget_lsa = col("APPROVED BUDGET LSA")
    i_budget_spec = col("APPROVED BUDGET SPECIFIC")
    i_amt_sp = None
    for h, i in idx.items():
        if h and "PROJECT AMOUNT WITH SP APPROVAL" in h:
            i_amt_sp = i
            break
    i_powe_amt = None
    for h, i in idx.items():
        if h and h.upper().startswith("PROJECT POWE AMOUNT"):
            i_powe_amt = i
            break
    # Also grab extra useful cols by scanning remaining headers
    i_statusish = {}
    for h, i in idx.items():
        if h:
            i_statusish[h] = i

    inventory = []
    for r in range(2, ws.max_row + 1):
        vals = [ws.cell(r, c).value for c in range(1, ws.max_column + 1)]
        if not any(v not in (None, "") for v in vals):
            continue
        name = norm_text(vals[i_name])
        if not name:
            continue
        saaob = normalize_account_code(vals[i_saaob]) or normalize_account_code(vals[i_acct_name])
        section_raw = section_of(vals[i_section])
        inventory.append(
            {
                "sourceSheet": "june 22",
                "fundYear": year_of(vals[i_fund]),
                "ldfYearLabel": norm_text(vals[i_ldf]),
                "projectCode": norm_text(vals[i_code]),
                "accountNameCode": norm_text(vals[i_acct_name]),
                "saaobCode": saaob,
                "name": name,
                "nameKey": norm_name(name),
                "section": section_raw,
                "projectType": norm_text(vals[i_type]),
                "sitio": norm_text(vals[i_sitio]),
                "location": norm_text(vals[i_brgy]),
                "approvedBudgetLsa": money(vals[i_budget_lsa]),
                "approvedBudgetSpecific": money(vals[i_budget_spec]),
                "amountSpApproval": money(vals[i_amt_sp]) if i_amt_sp is not None else None,
                "poweAmount": money(vals[i_powe_amt]) if i_powe_amt is not None else None,
                "raw": {h: vals[i] for h, i in idx.items()},
            }
        )

    # Planning sheet (action/status overlay for subset)
    ws_p = wb["Planning"]
    ph = [norm_text(c.value) for c in ws_p[2]]
    pidx = {h: i for i, h in enumerate(ph) if h}
    planning = []
    for r in range(3, ws_p.max_row + 1):
        vals = [ws_p.cell(r, c).value for c in range(1, ws_p.max_column + 1)]
        name = norm_text(vals[pidx.get("PROJECT NAME", 7)]) if "PROJECT NAME" in pidx else norm_text(vals[7])
        if not name:
            continue
        saaob_i = pidx.get("SAAOB CODE")
        acct_i = pidx.get("ACCOUNT NAME AND ACCOUNT CODE")
        action_i = pidx.get("ACTION TAKEN")
        # col after PROJECT AMOUNT often has checklist note
        checklist = None
        for h, i in pidx.items():
            if h and "PROJECT AMOUNT WITH SP APPROVAL" in h:
                # there may be duplicate headers; take first non-null later
                pass
        # Planning sheet has two "PROJECT AMOUNT..." then ACTION TAKEN
        # From earlier inspect: col 17 = checklist note, col 18 = ACTION TAKEN
        checklist = norm_text(vals[16]) if len(vals) > 16 else None
        action = norm_text(vals[action_i]) if action_i is not None else (norm_text(vals[17]) if len(vals) > 17 else None)
        planning.append(
            {
                "no": vals[pidx.get("No.", 1)] if "No." in pidx else vals[1],
                "fundYear": year_of(vals[pidx.get("FUND YEAR", 2)]),
                "name": name,
                "nameKey": norm_name(name),
                "section": section_of(vals[pidx.get("SECTION", 8)]),
                "saaobCode": normalize_account_code(vals[saaob_i]) if saaob_i is not None else normalize_account_code(vals[acct_i] if acct_i is not None else None),
                "location": norm_text(vals[pidx.get("Barangay/ Location", 11)]),
                "amountSpApproval": money(vals[15]) if len(vals) > 15 else None,
                "planningNote": checklist,
                "actionTaken": action,
            }
        )

    # Summary totals
    summary = []
    ws_s = wb["SUMMARY"]
    for r in range(3, ws_s.max_row + 1):
        y = year_of(ws_s.cell(r, 1).value)
        if not y:
            continue
        summary.append(
            {
                "year": y,
                "totalProjects": int(ws_s.cell(r, 2).value or 0),
                "totalAmount": money(ws_s.cell(r, 3).value),
            }
        )

    reconciled = []
    ws_r = wb["RECONCILED Summary - Charts jun"]
    # row 3 = year headers
    year_headers = [ws_r.cell(3, c).value for c in range(3, 8)]
    for r in range(4, ws_r.max_row + 1):
        label = norm_text(ws_r.cell(r, 2).value)
        if not label:
            continue
        row = {"stage": label}
        for c, yh in enumerate(year_headers, start=3):
            key = str(int(yh)) if isinstance(yh, (int, float)) else norm_text(yh)
            if not key:
                continue
            row[key] = ws_r.cell(r, c).value
        reconciled.append(row)

    return inventory, planning, summary, reconciled, headers


def load_app_seed():
    data = json.loads(SEED.read_text(encoding="utf-8"))
    projects = []
    for p in data["projects"]:
        projects.append(
            {
                "publicId": p.get("publicId"),
                "itemNo": p.get("itemNo"),
                "ldfYear": p.get("ldfYear"),
                "section": p.get("section"),
                "name": p.get("name"),
                "nameKey": norm_name(p.get("name")),
                "location": p.get("location"),
                "approvedBudget": money(p.get("approvedBudget")),
                "poweAmount": money(p.get("poweAmount")),
                "accountCode": normalize_account_code(p.get("accountCode")),
                "legacyProjectCode": norm_text(p.get("legacyProjectCode")),
                "excelStatus": p.get("excelStatus"),
                "holdReason": p.get("holdReason"),
                "powePreparerName": p.get("powePreparerName"),
                "plansPreparerName": p.get("plansPreparerName"),
                "completionsCount": len(p.get("completions") or []),
            }
        )
    return data, projects


def match_key(row, *, prefer_code=True):
    """Stable match keys for inventory vs app."""
    keys = []
    year = row.get("fundYear") or row.get("ldfYear")
    code = row.get("saaobCode") or row.get("accountCode")
    if prefer_code and code and year:
        keys.append(("year+code", f"{year}|{code}"))
    if row.get("nameKey") and year:
        keys.append(("year+name", f"{year}|{row['nameKey']}"))
    if code:
        keys.append(("code", code))
    if row.get("nameKey"):
        keys.append(("name", row["nameKey"]))
    return keys


def compare(inventory, planning, app_projects):
    # Index app
    app_by = defaultdict(list)
    for p in app_projects:
        for kind, k in match_key(p):
            app_by[(kind, k)].append(p)

    used_app_ids = set()
    matches = []
    only_new = []

    planning_by = {}
    for pl in planning:
        for kind, k in match_key(pl):
            planning_by.setdefault((kind, k), pl)

    for inv in inventory:
        candidate = None
        match_method = None
        for kind, k in match_key(inv):
            for p in app_by.get((kind, k), []):
                if id(p) in used_app_ids:
                    continue
                # Prefer same year when available
                if kind.startswith("year") or (p.get("ldfYear") == inv.get("fundYear")) or p.get("ldfYear") is None:
                    candidate = p
                    match_method = kind
                    break
            if candidate:
                break
        # fallback: same name any year if unique
        if not candidate and inv.get("nameKey"):
            cands = [p for p in app_by.get(("name", inv["nameKey"]), []) if id(p) not in used_app_ids]
            if len(cands) == 1:
                candidate = cands[0]
                match_method = "name-unique"

        pl = None
        for kind, k in match_key(inv):
            if (kind, k) in planning_by:
                pl = planning_by[(kind, k)]
                break

        if candidate:
            used_app_ids.add(id(candidate))
            diffs = []
            # budget compare: new amountSp vs app approvedBudget
            new_budget = inv.get("amountSpApproval") or inv.get("approvedBudgetSpecific") or inv.get("approvedBudgetLsa")
            app_budget = candidate.get("approvedBudget")
            if new_budget is not None and app_budget is not None and abs(new_budget - app_budget) > 0.5:
                diffs.append("budget")
            elif new_budget is not None and app_budget is None:
                diffs.append("budget_new_only")
            elif new_budget is None and app_budget is not None:
                diffs.append("budget_app_only")

            new_powe = inv.get("poweAmount")
            app_powe = candidate.get("poweAmount")
            if new_powe is not None and app_powe is not None and abs(new_powe - app_powe) > 0.5:
                diffs.append("powe")
            elif new_powe is not None and app_powe is None:
                diffs.append("powe_new_only")
            elif new_powe is None and app_powe is not None:
                diffs.append("powe_app_only")

            if (inv.get("section") or "").lower() in ("horizontal", "vertical") and candidate.get("section") and inv.get("section") != candidate.get("section"):
                diffs.append("section")

            if (inv.get("location") or "").lower() != (candidate.get("location") or "").lower() and inv.get("location") and candidate.get("location"):
                diffs.append("location")

            if inv.get("projectCode") and candidate.get("legacyProjectCode") not in (None, "(pending)") and inv.get("projectCode") != candidate.get("legacyProjectCode"):
                diffs.append("project_code")
            elif inv.get("projectCode") and candidate.get("legacyProjectCode") in (None, "(pending)"):
                diffs.append("project_code_new")

            if inv.get("fundYear") != candidate.get("ldfYear"):
                diffs.append("year")

            status = "matched_with_diffs" if diffs else "matched_same"
            matches.append(
                {
                    "status": status,
                    "matchMethod": match_method,
                    "diffs": diffs,
                    "new": inv,
                    "app": candidate,
                    "planning": pl,
                    "newBudget": new_budget,
                    "appBudget": app_budget,
                }
            )
        else:
            only_new.append({"new": inv, "planning": pl})

    only_app = [p for p in app_projects if id(p) not in used_app_ids]
    return matches, only_new, only_app


def style_header(ws, row=1):
    fill = PatternFill("solid", fgColor="1F4E79")
    font = Font(name="Arial", bold=True, color="FFFFFF", size=10)
    thin = Border(
        left=Side(style="thin", color="D9D9D9"),
        right=Side(style="thin", color="D9D9D9"),
        top=Side(style="thin", color="D9D9D9"),
        bottom=Side(style="thin", color="D9D9D9"),
    )
    for cell in ws[row]:
        cell.fill = fill
        cell.font = font
        cell.alignment = Alignment(wrap_text=True, vertical="center")
        cell.border = thin
    ws.row_dimensions[row].height = 32


def autosize(ws, max_width=48):
    for col in ws.columns:
        letter = get_column_letter(col[0].column)
        width = 10
        for cell in col[:80]:
            if cell.value is None:
                continue
            width = min(max_width, max(width, len(str(cell.value)) + 2))
        ws.column_dimensions[letter].width = width


def write_workbook(inventory, planning, summary, reconciled, seed_meta, app_projects, matches, only_new, only_app):
    wb = Workbook()
    font = Font(name="Arial", size=10)
    blue = Font(name="Arial", size=10, color="0000FF")
    yellow = PatternFill("solid", fgColor="FFFF99")
    green = PatternFill("solid", fgColor="C6EFCE")
    red = PatternFill("solid", fgColor="FFC7CE")
    orange = PatternFill("solid", fgColor="FCE4D6")
    gray = PatternFill("solid", fgColor="F2F2F2")

    # --- Overview ---
    ws = wb.active
    ws.title = "Overview"
    ws["A1"] = "LDF Comparative: New workbook vs App seed"
    ws["A1"].font = Font(name="Arial", bold=True, size=14)
    ws["A2"] = f"New file: {XLSX.name}"
    ws["A3"] = f"App data source: {seed_meta.get('source')} (generated {seed_meta.get('generatedAt')})"
    ws["A4"] = f"Compared at: {datetime.now().isoformat(timespec='seconds')}"
    ws["A5"] = "Note: App currently tracks Horizontal + Vertical only from monitoring workbook; Neon projects store not yet primary."

    # Counts
    inv_years = Counter(i["fundYear"] for i in inventory)
    app_years = Counter(p["ldfYear"] for p in app_projects)
    inv_sec = Counter((i["section"] or "unknown") for i in inventory)
    app_sec = Counter(p["section"] for p in app_projects)
    hor_ver_new = [i for i in inventory if (i["section"] or "").lower() in ("horizontal", "vertical")]

    rows = [
        ("Metric", "New workbook (june 22)", "App seed (current)", "Delta (New − App)"),
        ("Total project rows", len(inventory), len(app_projects), len(inventory) - len(app_projects)),
        ("Horizontal + Vertical only", len(hor_ver_new), len(app_projects), len(hor_ver_new) - len(app_projects)),
        ("Matched projects", len(matches), len(matches), 0),
        ("Matched with field diffs", sum(1 for m in matches if m["status"] == "matched_with_diffs"), "—", "—"),
        ("In new file only", len(only_new), "—", len(only_new)),
        ("In app only (missing from new)", "—", len(only_app), -len(only_app)),
        ("Planning sheet rows (subset)", len(planning), "—", "—"),
        ("Years covered", "2023–2026", "2024–2026", "New adds 2023"),
    ]
    start = 7
    for r_i, row in enumerate(rows):
        for c_i, v in enumerate(row, 1):
            cell = ws.cell(start + r_i, c_i, v)
            cell.font = font if r_i else Font(name="Arial", bold=True, color="FFFFFF", size=10)
            if r_i == 0:
                cell.fill = PatternFill("solid", fgColor="1F4E79")
            elif r_i in (5, 6):
                cell.fill = orange if r_i == 5 else red

    ws.cell(18, 1, "Counts by year")
    ws.cell(18, 1).font = Font(name="Arial", bold=True, size=12)
    ws.cell(19, 1, "Year")
    ws.cell(19, 2, "New (all sections)")
    ws.cell(19, 3, "New (HOR+VER)")
    ws.cell(19, 4, "App seed")
    ws.cell(19, 5, "Delta HOR+VER − App")
    style_header(ws, 19)
    years = sorted(
        (y for y in (set(inv_years) | set(app_years) | {2023, 2024, 2025, 2026}) if y is not None),
    )
    for i, y in enumerate(years):
        hv = sum(1 for x in hor_ver_new if x["fundYear"] == y)
        app_n = app_years.get(y, 0)
        ws.cell(20 + i, 1, y).font = blue
        ws.cell(20 + i, 2, inv_years.get(y, 0)).font = blue
        ws.cell(20 + i, 3, hv).font = blue
        ws.cell(20 + i, 4, app_n).font = blue
        dcell = ws.cell(20 + i, 5, hv - app_n)
        dcell.font = blue
        if hv - app_n != 0:
            dcell.fill = yellow
    if inv_years.get(None):
        ws.cell(20 + len(years), 1, "(blank year)").font = blue
        ws.cell(20 + len(years), 2, inv_years.get(None, 0)).font = blue

    ws.cell(26, 1, "Section mix (new workbook)")
    ws.cell(26, 1).font = Font(name="Arial", bold=True, size=12)
    ws.cell(27, 1, "Section")
    ws.cell(27, 2, "New count")
    ws.cell(27, 3, "App count")
    style_header(ws, 27)
    secs = sorted(set(inv_sec) | set(app_sec))
    for i, s in enumerate(secs):
        ws.cell(28 + i, 1, s).font = blue
        ws.cell(28 + i, 2, inv_sec.get(s, 0)).font = blue
        ws.cell(28 + i, 3, app_sec.get(s, 0)).font = blue

    # New workbook SUMMARY vs app budgets
    ws.cell(34, 1, "Budget totals by year")
    ws.cell(34, 1).font = Font(name="Arial", bold=True, size=12)
    ws.cell(35, 1, "Year")
    ws.cell(35, 2, "New SUMMARY projects")
    ws.cell(35, 3, "New SUMMARY amount")
    ws.cell(35, 4, "App project count")
    ws.cell(35, 5, "App approvedBudget sum")
    style_header(ws, 35)
    app_budget_by_year = defaultdict(float)
    app_count_by_year = Counter()
    for p in app_projects:
        app_count_by_year[p["ldfYear"]] += 1
        if p["approvedBudget"] is not None:
            app_budget_by_year[p["ldfYear"]] += p["approvedBudget"]
    summary_by = {s["year"]: s for s in summary}
    for i, y in enumerate(sorted(set(summary_by) | set(app_budget_by_year))):
        s = summary_by.get(y, {})
        ws.cell(36 + i, 1, y).font = blue
        ws.cell(36 + i, 2, s.get("totalProjects")).font = blue
        c = ws.cell(36 + i, 3, s.get("totalAmount"))
        c.font = blue
        c.number_format = '#,##0.00'
        ws.cell(36 + i, 4, app_count_by_year.get(y, 0)).font = blue
        c2 = ws.cell(36 + i, 5, app_budget_by_year.get(y, 0) or None)
        c2.font = blue
        c2.number_format = '#,##0.00'

    ws.cell(42, 1, "Match quality")
    ws.cell(42, 1).font = Font(name="Arial", bold=True, size=12)
    method_counts = Counter(m["matchMethod"] for m in matches)
    ws.cell(43, 1, "Method")
    ws.cell(43, 2, "Count")
    style_header(ws, 43)
    for i, (m, n) in enumerate(sorted(method_counts.items(), key=lambda x: -x[1])):
        ws.cell(44 + i, 1, m).font = blue
        ws.cell(44 + i, 2, n).font = blue

    autosize(ws)

    # --- Matched ---
    ws_m = wb.create_sheet("Matched")
    headers = [
        "Status",
        "Match method",
        "Diff fields",
        "Year (new)",
        "Year (app)",
        "Section (new)",
        "Section (app)",
        "Project code (new)",
        "Legacy code (app)",
        "SAAOB / Account",
        "Project name (new)",
        "Project name (app)",
        "Location (new)",
        "Location (app)",
        "Budget (new)",
        "Budget (app)",
        "Budget delta",
        "POWE (new)",
        "POWE (app)",
        "App publicId",
        "App status",
        "App hold",
        "Planning note",
        "Action taken",
    ]
    for c, h in enumerate(headers, 1):
        ws_m.cell(1, c, h)
    style_header(ws_m)

    for r, m in enumerate(sorted(matches, key=lambda x: (x["new"].get("fundYear") or 0, x["new"].get("name") or "")), 2):
        inv, app, pl = m["new"], m["app"], m["planning"]
        budget_delta = None
        if m["newBudget"] is not None and m["appBudget"] is not None:
            budget_delta = m["newBudget"] - m["appBudget"]
        values = [
            m["status"],
            m["matchMethod"],
            ", ".join(m["diffs"]) if m["diffs"] else "",
            inv.get("fundYear"),
            app.get("ldfYear"),
            inv.get("section"),
            app.get("section"),
            inv.get("projectCode"),
            app.get("legacyProjectCode"),
            inv.get("saaobCode") or app.get("accountCode"),
            inv.get("name"),
            app.get("name"),
            inv.get("location"),
            app.get("location"),
            m["newBudget"],
            m["appBudget"],
            budget_delta,
            inv.get("poweAmount"),
            app.get("poweAmount"),
            app.get("publicId"),
            app.get("excelStatus"),
            app.get("holdReason"),
            (pl or {}).get("planningNote"),
            (pl or {}).get("actionTaken"),
        ]
        for c, v in enumerate(values, 1):
            cell = ws_m.cell(r, c, v)
            cell.font = blue if c in (4, 5, 15, 16, 17, 18, 19) else font
            if c in (15, 16, 17, 18, 19) and isinstance(v, (int, float)):
                cell.number_format = '#,##0.00'
        if m["diffs"]:
            for c in range(1, len(headers) + 1):
                if ws_m.cell(r, c).fill.fgColor is None or ws_m.cell(r, c).fill.fgColor.rgb == "00000000":
                    ws_m.cell(r, c).fill = yellow
        else:
            ws_m.cell(r, 1).fill = green

    autosize(ws_m)
    ws_m.auto_filter.ref = f"A1:{get_column_letter(len(headers))}{max(1, len(matches)+1)}"
    ws_m.freeze_panes = "A2"

    # --- Only in new ---
    ws_n = wb.create_sheet("Only in New File")
    headers_n = [
        "Year",
        "Section",
        "Tracked by app?",
        "Project code",
        "SAAOB",
        "Project name",
        "Type",
        "Location",
        "Sitio",
        "Amount (SP approval)",
        "POWE amount",
        "Planning note",
        "Action taken",
        "Implication",
    ]
    for c, h in enumerate(headers_n, 1):
        ws_n.cell(1, c, h)
    style_header(ws_n)
    for r, item in enumerate(sorted(only_new, key=lambda x: (x["new"].get("fundYear") or 0, x["new"].get("name") or "")), 2):
        inv, pl = item["new"], item["planning"]
        tracked = (inv.get("section") or "").lower() in ("horizontal", "vertical")
        values = [
            inv.get("fundYear"),
            inv.get("section"),
            "Yes (HOR/VER scope)" if tracked else "No (outside HOR/VER)",
            inv.get("projectCode"),
            inv.get("saaobCode"),
            inv.get("name"),
            inv.get("projectType"),
            inv.get("location"),
            inv.get("sitio"),
            inv.get("amountSpApproval"),
            inv.get("poweAmount"),
            (pl or {}).get("planningNote"),
            (pl or {}).get("actionTaken"),
            "Candidate to import" if tracked else "Out of current app scope",
        ]
        for c, v in enumerate(values, 1):
            cell = ws_n.cell(r, c, v)
            cell.font = blue if c in (1, 10, 11) else font
            if c in (10, 11) and isinstance(v, (int, float)):
                cell.number_format = '#,##0.00'
            if tracked:
                cell.fill = orange
            else:
                cell.fill = gray
    autosize(ws_n)
    ws_n.auto_filter.ref = f"A1:{get_column_letter(len(headers_n))}{max(1, len(only_new)+1)}"
    ws_n.freeze_panes = "A2"

    # --- Only in app ---
    ws_a = wb.create_sheet("Only in App")
    headers_a = [
        "Year",
        "Section",
        "publicId",
        "Item No",
        "Account code",
        "Legacy project code",
        "Project name",
        "Location",
        "Approved budget",
        "POWE amount",
        "Status",
        "Hold reason",
        "Implication",
    ]
    for c, h in enumerate(headers_a, 1):
        ws_a.cell(1, c, h)
    style_header(ws_a)
    for r, p in enumerate(sorted(only_app, key=lambda x: (x.get("ldfYear") or 0, x.get("name") or "")), 2):
        values = [
            p.get("ldfYear"),
            p.get("section"),
            p.get("publicId"),
            p.get("itemNo"),
            p.get("accountCode"),
            p.get("legacyProjectCode"),
            p.get("name"),
            p.get("location"),
            p.get("approvedBudget"),
            p.get("poweAmount"),
            p.get("excelStatus"),
            p.get("holdReason"),
            "Present in monitoring seed but not found in new inventory",
        ]
        for c, v in enumerate(values, 1):
            cell = ws_a.cell(r, c, v)
            cell.font = blue if c in (1, 9, 10) else font
            if c in (9, 10) and isinstance(v, (int, float)):
                cell.number_format = '#,##0.00'
            cell.fill = red
    autosize(ws_a)
    ws_a.auto_filter.ref = f"A1:{get_column_letter(len(headers_a))}{max(1, len(only_app)+1)}"
    ws_a.freeze_panes = "A2"

    # --- Field diffs detail ---
    ws_d = wb.create_sheet("Field Diffs")
    headers_d = ["publicId", "Year", "Name", "Field", "New value", "App value"]
    for c, h in enumerate(headers_d, 1):
        ws_d.cell(1, c, h)
    style_header(ws_d)
    r = 2
    for m in matches:
        if not m["diffs"]:
            continue
        inv, app = m["new"], m["app"]
        mapping = {
            "budget": (m["newBudget"], m["appBudget"]),
            "budget_new_only": (m["newBudget"], m["appBudget"]),
            "budget_app_only": (m["newBudget"], m["appBudget"]),
            "powe": (inv.get("poweAmount"), app.get("poweAmount")),
            "powe_new_only": (inv.get("poweAmount"), app.get("poweAmount")),
            "powe_app_only": (inv.get("poweAmount"), app.get("poweAmount")),
            "section": (inv.get("section"), app.get("section")),
            "location": (inv.get("location"), app.get("location")),
            "project_code": (inv.get("projectCode"), app.get("legacyProjectCode")),
            "project_code_new": (inv.get("projectCode"), app.get("legacyProjectCode")),
            "year": (inv.get("fundYear"), app.get("ldfYear")),
        }
        for d in m["diffs"]:
            nv, av = mapping.get(d, (None, None))
            ws_d.cell(r, 1, app.get("publicId")).font = font
            ws_d.cell(r, 2, inv.get("fundYear")).font = blue
            ws_d.cell(r, 3, inv.get("name")).font = font
            ws_d.cell(r, 4, d).font = font
            c5 = ws_d.cell(r, 5, nv)
            c5.font = blue
            c6 = ws_d.cell(r, 6, av)
            c6.font = blue
            if isinstance(nv, float):
                c5.number_format = '#,##0.00'
            if isinstance(av, float):
                c6.number_format = '#,##0.00'
            for c in range(1, 7):
                ws_d.cell(r, c).fill = yellow
            r += 1
    autosize(ws_d)
    ws_d.freeze_panes = "A2"

    # --- New inventory raw ---
    ws_i = wb.create_sheet("New Inventory")
    headers_i = [
        "Year",
        "LDF label",
        "Project code",
        "SAAOB",
        "Name",
        "Section",
        "Type",
        "Location",
        "Sitio",
        "Amount SP approval",
        "POWE amount",
        "In app?",
        "App publicId",
    ]
    for c, h in enumerate(headers_i, 1):
        ws_i.cell(1, c, h)
    style_header(ws_i)
    lookup = {}
    for m in matches:
        inv = m["new"]
        lookup[(inv.get("fundYear"), inv.get("projectCode") or inv.get("nameKey"))] = m["app"]

    for r, inv in enumerate(sorted(inventory, key=lambda x: (x.get("fundYear") or 0, x.get("name") or "")), 2):
        app = lookup.get((inv.get("fundYear"), inv.get("projectCode") or inv.get("nameKey")))
        values = [
            inv.get("fundYear"),
            inv.get("ldfYearLabel"),
            inv.get("projectCode"),
            inv.get("saaobCode"),
            inv.get("name"),
            inv.get("section"),
            inv.get("projectType"),
            inv.get("location"),
            inv.get("sitio"),
            inv.get("amountSpApproval"),
            inv.get("poweAmount"),
            "Yes" if app else "No",
            (app or {}).get("publicId"),
        ]
        for c, v in enumerate(values, 1):
            cell = ws_i.cell(r, c, v)
            cell.font = blue if c in (1, 10, 11) else font
            if c in (10, 11) and isinstance(v, (int, float)):
                cell.number_format = '#,##0.00'
            if not app:
                cell.fill = orange
    autosize(ws_i)
    ws_i.auto_filter.ref = f"A1:{get_column_letter(len(headers_i))}{max(1, len(inventory)+1)}"
    ws_i.freeze_panes = "A2"

    # --- Reconciled stages ---
    if reconciled:
        ws_r = wb.create_sheet("Reconciled Stages")
        keys = list(reconciled[0].keys())
        for c, h in enumerate(keys, 1):
            ws_r.cell(1, c, h)
        style_header(ws_r)
        for r, row in enumerate(reconciled, 2):
            for c, h in enumerate(keys, 1):
                cell = ws_r.cell(r, c, row.get(h))
                cell.font = blue if h != "stage" else font
        autosize(ws_r)

    # --- Planning ---
    ws_p = wb.create_sheet("Planning Actions")
    headers_p = ["No", "Year", "Section", "SAAOB", "Name", "Location", "Amount", "Planning note", "Action taken"]
    for c, h in enumerate(headers_p, 1):
        ws_p.cell(1, c, h)
    style_header(ws_p)
    for r, pl in enumerate(planning, 2):
        values = [
            pl.get("no"),
            pl.get("fundYear"),
            pl.get("section"),
            pl.get("saaobCode"),
            pl.get("name"),
            pl.get("location"),
            pl.get("amountSpApproval"),
            pl.get("planningNote"),
            pl.get("actionTaken"),
        ]
        for c, v in enumerate(values, 1):
            cell = ws_p.cell(r, c, v)
            cell.font = blue if c in (2, 7) else font
            if c == 7 and isinstance(v, (int, float)):
                cell.number_format = '#,##0.00'
    autosize(ws_p)
    ws_p.freeze_panes = "A2"

    OUT_XLSX.parent.mkdir(parents=True, exist_ok=True)
    wb.save(OUT_XLSX)
    return OUT_XLSX


def main():
    inventory, planning, summary, reconciled, headers = load_new_workbook()
    seed_meta, app_projects = load_app_seed()
    matches, only_new, only_app = compare(inventory, planning, app_projects)

    path = write_workbook(inventory, planning, summary, reconciled, seed_meta, app_projects, matches, only_new, only_app)

    hor_ver_new = [i for i in inventory if (i["section"] or "").lower() in ("horizontal", "vertical")]
    only_new_hv = [x for x in only_new if (x["new"].get("section") or "").lower() in ("horizontal", "vertical")]
    only_new_other = [x for x in only_new if (x["new"].get("section") or "").lower() not in ("horizontal", "vertical")]

    diff_counter = Counter()
    for m in matches:
        for d in m["diffs"]:
            diff_counter[d] += 1

    payload = {
        "comparedAt": datetime.now().isoformat(timespec="seconds"),
        "newFile": str(XLSX),
        "appSource": seed_meta.get("source"),
        "appGeneratedAt": seed_meta.get("generatedAt"),
        "counts": {
            "newTotal": len(inventory),
            "newHorVer": len(hor_ver_new),
            "appTotal": len(app_projects),
            "matched": len(matches),
            "matchedSame": sum(1 for m in matches if m["status"] == "matched_same"),
            "matchedDiffs": sum(1 for m in matches if m["status"] == "matched_with_diffs"),
            "onlyNew": len(only_new),
            "onlyNewHorVer": len(only_new_hv),
            "onlyNewOtherSections": len(only_new_other),
            "onlyApp": len(only_app),
            "planningRows": len(planning),
        },
        "byYear": {
            "new": dict(Counter(i["fundYear"] for i in inventory)),
            "newHorVer": dict(Counter(i["fundYear"] for i in hor_ver_new)),
            "app": dict(Counter(p["ldfYear"] for p in app_projects)),
        },
        "bySectionNew": dict(Counter((i["section"] or "unknown") for i in inventory)),
        "bySectionApp": dict(Counter(p["section"] for p in app_projects)),
        "diffFields": dict(diff_counter),
        "summarySheet": summary,
        "matchMethods": dict(Counter(m["matchMethod"] for m in matches)),
        "onlyNewHorVerSample": [
            {
                "year": x["new"]["fundYear"],
                "section": x["new"]["section"],
                "code": x["new"]["projectCode"],
                "name": x["new"]["name"],
                "budget": x["new"]["amountSpApproval"],
            }
            for x in only_new_hv[:30]
        ],
        "onlyAppSample": [
            {
                "year": p["ldfYear"],
                "section": p["section"],
                "publicId": p["publicId"],
                "name": p["name"],
                "status": p["excelStatus"],
                "budget": p["approvedBudget"],
            }
            for p in only_app[:30]
        ],
        "budgetDiffSample": [
            {
                "publicId": m["app"]["publicId"],
                "name": m["new"]["name"],
                "year": m["new"]["fundYear"],
                "newBudget": m["newBudget"],
                "appBudget": m["appBudget"],
                "delta": (m["newBudget"] - m["appBudget"]) if m["newBudget"] is not None and m["appBudget"] is not None else None,
            }
            for m in matches
            if "budget" in m["diffs"]
        ][:40],
        "outputXlsx": str(path),
    }
    OUT_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(json.dumps(payload["counts"], indent=2))
    print("byYear", payload["byYear"])
    print("bySectionNew", payload["bySectionNew"])
    print("diffFields", payload["diffFields"])
    print("matchMethods", payload["matchMethods"])
    print("Wrote", path)
    print("Wrote", OUT_JSON)


if __name__ == "__main__":
    main()
