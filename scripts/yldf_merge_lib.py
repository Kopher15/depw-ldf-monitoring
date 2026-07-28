"""Pre-merge impact report: yLDF as prevailing truth vs app seed.
Does NOT write seed.json — preview only.
"""
from __future__ import annotations

import json
import re
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[1]
Y_LDF = Path(r"c:\Users\Kopher Ken Salada\Downloads\yLDF 2023-2026 (1).xlsx")
SEED = ROOT / "data" / "seed.json"
OUT_XLSX = ROOT / "data" / "LDF-premerge-overwrite-preview.xlsx"
OUT_JSON = ROOT / "data" / "ldf-premerge-preview.json"

# App process steps through ABC (planning jurisdiction). Post-ABC stages cap here.
ABC_CAP = "abc_done"

PROCESS_STEPS = [
    "for_inspection",
    "survey_ongoing",
    "plans_powe_ongoing",
    "plans_powe_done",
    "plans_powe_mayor",
    "caa_processing",
    "caa_cbo",
    "caf_processing",
    "caf_cto",
    "caa_caf_enabling",
    "ppmp_processing",
    "ppmp_cbo",
    "ppmp_gilfer",
    "abc_processing",
    "abc_cpdo",
    "abc_cbo",
    "abc_cto",
    "abc_mayor",
    "abc_done",
]
STEP_LABEL = {
    "for_inspection": "For Inspection",
    "survey_ongoing": "Survey On-going",
    "plans_powe_ongoing": "Plans & POWE On-going",
    "plans_powe_done": "Plans & POWE Done",
    "plans_powe_mayor": "Plans & POWE for Mayor",
    "caa_processing": "CAA Processing",
    "caa_cbo": "CAA / CBO",
    "caf_processing": "CAF Processing",
    "caf_cto": "CAF / CTO",
    "caa_caf_enabling": "CAA/CAF Enabling",
    "ppmp_processing": "PPMP Processing",
    "ppmp_cbo": "PPMP / CBO",
    "ppmp_gilfer": "PPMP / Gilfer",
    "abc_processing": "ABC Processing",
    "abc_cpdo": "ABC / CPDO",
    "abc_cbo": "ABC / CBO",
    "abc_cto": "ABC / CTO",
    "abc_mayor": "ABC / Mayor",
    "abc_done": "ABC Done",
}

HOLD_LABEL = {
    "pending_cpdo_endorsement": "On Hold — Pending CPDO Endorsement",
    "private_property_issue": "On Hold — Private Property Issue",
    "pending_consent_deed": "On Hold — Pending Consent/Deed of Donation",
    "realigned_cancelled": "Realigned / Cancelled",
    "co_city_architect": "C/O City Architect",
    "co_other_office": "C/O Other Office",
    "other": "Other remarks",
}


def norm_text(s):
    if s is None:
        return None
    s = unicodedata.normalize("NFKC", str(s)).strip()
    s = re.sub(r"\s+", " ", s)
    return s or None


def norm_name(s):
    s = norm_text(s)
    if not s:
        return None
    s = s.lower()
    s = re.sub(r"[^a-z0-9\s]", "", s)
    return re.sub(r"\s+", " ", s).strip() or None


def normalize_account_code(raw):
    if raw is None:
        return None
    t = norm_text(raw)
    if not t:
        return None
    m = re.search(r"\((\d{8})-(\d+)\)", t)
    if m:
        d, suffix = m.group(1), m.group(2)
        return f"{d[0]}-{d[1:3]}-{d[3:5]}-{d[5:8]}-{suffix}"
    m = re.search(r"(\d-\d{2}-\d{2}-\d{3}-\d+)", t)
    if m:
        return m.group(1)
    m = re.search(r"(\d{8})-(\d+)", t)
    if m:
        d, suffix = m.group(1), m.group(2)
        return f"{d[0]}-{d[1:3]}-{d[3:5]}-{d[5:8]}-{suffix}"
    d = re.sub(r"[^0-9]", "", t)
    if len(d) >= 11:
        return f"{d[0]}-{d[1:3]}-{d[3:5]}-{d[5:8]}-{d[8:]}"
    return t.lower()


def money(v):
    if v is None or v == "":
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def year_of(v):
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return int(v)
    s = norm_text(v)
    if not s:
        return None
    m = re.search(r"(20\d{2})", s)
    return int(m.group(1)) if m else None


def section_of(raw):
    v = (norm_text(raw) or "").lower()
    if v == "horizontal":
        return "horizontal"
    if v == "vertical":
        return "vertical"
    if v in (
        "other",
        "other structures",
        "other structure",
        "other infrastructure",
    ):
        return "other"
    if not v:
        # Blank section in mother DB → Other structures (not HOR/VER)
        return "other"
    return v  # unknown labels stay as-is (out of scope)


def app_status_label(p):
    if p.get("holdReason"):
        return HOLD_LABEL.get(p["holdReason"], p["holdReason"])
    comps = p.get("completions") or []
    if not comps:
        return p.get("excelStatus") or "Not started"
    # highest step by PROCESS_STEPS order
    codes = {c.get("stepCode") for c in comps}
    highest = None
    for code in PROCESS_STEPS:
        if code in codes:
            highest = code
    if highest:
        return STEP_LABEL.get(highest, highest)
    return p.get("excelStatus") or "Not started"


def map_yldf_status(row):
    """Map yLDF mother-db status → app status, capped at ABC Done.

    Returns dict: {kind: 'step'|'hold'|'not_started', code, label, source, capped}
    """
    final = (norm_text(row.get("finalStatus")) or "").upper()
    code = (norm_text(row.get("statusCode")) or "").upper().replace(" ", "")
    remarks = (norm_text(row.get("remarks")) or "").upper()
    cpdo = (norm_text(row.get("cpdoStatus")) or "").upper()
    depw = (norm_text(row.get("depwStatus")) or "").upper()

    has_abc = bool(row.get("abcApproved") or row.get("abcDate"))
    has_ppmp = bool(row.get("ppmp"))
    has_powe_done = bool(row.get("poweDoneDate"))
    has_plans_done = bool(row.get("plansDoneDate"))

    capped = False
    source_bits = []

    # Defunded / cancelled
    if final in {"DEFUNDED"} or "DEFUNDED" in remarks or "CANCEL" in remarks:
        return {
            "kind": "hold",
            "code": "realigned_cancelled",
            "label": HOLD_LABEL["realigned_cancelled"],
            "source": f"FINAL={row.get('finalStatus')}",
            "capped": False,
        }

    # OCAR / City Architect
    if code.startswith("P0") or "OCAR" in code or final in {"PERMITTING"} and "ARCHITECT" in (cpdo + depw + remarks):
        if "OCAR" in code or "P0" in code or "CITY ARCHITECT" in (cpdo + depw + remarks) or "OCAR" in (cpdo + depw):
            return {
                "kind": "hold",
                "code": "co_city_architect",
                "label": HOLD_LABEL["co_city_architect"],
                "source": f"CODE={row.get('statusCode')}",
                "capped": False,
            }

    # CPDO hold / pending
    if "P5" in code or "R-CPDO" in code or "ON HOLD" in cpdo or "LACKING" in cpdo:
        if "P5" in code or "R-CPDO" in code or "ON HOLD" in cpdo:
            return {
                "kind": "hold",
                "code": "pending_cpdo_endorsement",
                "label": HOLD_LABEL["pending_cpdo_endorsement"],
                "source": f"CODE={row.get('statusCode')} / CPDO",
                "capped": False,
            }

    # Other office C/O
    for office, hold in [
        ("CCENRO", "co_other_office"),
        ("CCWFAC", "co_other_office"),
        ("DGS", "co_other_office"),
        ("DPWH", "co_other_office"),
    ]:
        if office in (cpdo + depw + remarks + (norm_text(row.get("finalStatus")) or "")):
            # only if clearly endorsed away and still early
            if final in {"PLANNING", "FOR VERIFICATION", ""} or "C/O" in (cpdo + depw + remarks):
                return {
                    "kind": "hold",
                    "code": hold,
                    "label": HOLD_LABEL[hold],
                    "source": f"routed {office}",
                    "capped": False,
                }

    # Post-ABC stages in mother DB → cap at ABC Done
    post_abc_finals = {
        "BIDDING",
        "REBIDDING",
        "POST QUA",
        "ONGOING",
        "SUSPENDED",
        "FOR IMPLEMENTATION",
        "FORWARD TO IMPLEMENTATION",
        "COMPLETED",
        "PERMITTING",
    }
    if has_abc or final in post_abc_finals or code.startswith("B") or code.startswith("I"):
        capped = final in post_abc_finals or (code.startswith("B") or code.startswith("I"))
        source_bits.append(f"FINAL={row.get('finalStatus')}")
        if has_abc:
            source_bits.append("ABC date/approved present")
        return {
            "kind": "step",
            "code": ABC_CAP,
            "label": STEP_LABEL[ABC_CAP],
            "source": "; ".join(source_bits) + (" [CAPPED at ABC]" if capped else ""),
            "capped": capped or has_abc,
        }

    if has_ppmp:
        return {
            "kind": "step",
            "code": "ppmp_processing",
            "label": STEP_LABEL["ppmp_processing"],
            "source": "PPMP column filled",
            "capped": False,
        }

    # POWE stage
    if final == "POWE":
        if has_powe_done or has_plans_done:
            return {
                "kind": "step",
                "code": "plans_powe_done",
                "label": STEP_LABEL["plans_powe_done"],
                "source": "FINAL=POWE + plans/powe date",
                "capped": False,
            }
        return {
            "kind": "step",
            "code": "plans_powe_ongoing",
            "label": STEP_LABEL["plans_powe_ongoing"],
            "source": "FINAL=POWE",
            "capped": False,
        }

    if has_powe_done and has_plans_done:
        return {
            "kind": "step",
            "code": "plans_powe_done",
            "label": STEP_LABEL["plans_powe_done"],
            "source": "Plans+POWE dates present",
            "capped": False,
        }

    if has_plans_done and final in {"PLANNING", "PLANNING".lower(), ""}:
        # Many rows have a boilerplate Plans Done date — treat carefully
        if final in {"PLANNING", "Planning".upper()} or (norm_text(row.get("finalStatus")) or "").upper() == "PLANNING":
            return {
                "kind": "step",
                "code": "for_inspection",
                "label": STEP_LABEL["for_inspection"],
                "source": "FINAL=Planning (plans date ignored as boilerplate if early)",
                "capped": False,
            }

    if final in {"PLANNING", "FOR VERIFICATION"} or (norm_text(row.get("finalStatus")) or "").upper() == "PLANNING":
        return {
            "kind": "step",
            "code": "for_inspection",
            "label": STEP_LABEL["for_inspection"],
            "source": f"FINAL={row.get('finalStatus')}",
            "capped": False,
        }

    if has_plans_done:
        return {
            "kind": "step",
            "code": "plans_powe_ongoing",
            "label": STEP_LABEL["plans_powe_ongoing"],
            "source": "Date PLANS Done present",
            "capped": False,
        }

    return {
        "kind": "not_started",
        "code": "not_started",
        "label": "Not started",
        "source": "No mappable yLDF status",
        "capped": False,
    }


def load_yldf():
    wb = load_workbook(Y_LDF, data_only=True)
    ws = wb["june 22"]
    headers = [norm_text(c.value) for c in ws[1]]
    # normalize header keys (collapse newlines)
    hmap = {}
    for i, h in enumerate(headers):
        if not h:
            continue
        key = re.sub(r"\s+", " ", h)
        hmap[key] = i

    def col_contains(*parts):
        for k, i in hmap.items():
            ok = all(p.lower() in k.lower() for p in parts)
            if ok:
                return i
        return None

    i_fund = hmap.get("FUND YEAR", 0)
    i_code = hmap.get("PROJECT CODE", 2)
    i_saaob = hmap.get("SAAOB CODE", 4)
    i_name = hmap.get("PROJECT NAME", 5)
    i_section = hmap.get("SECTION", 6)
    i_type = hmap.get("TYPE OF PROJECT", 7)
    i_sitio = hmap.get("SITIO / STREET", 8)
    i_brgy = hmap.get("Barangay/ Location", 9)
    i_amt = col_contains("PROJECT AMOUNT WITH SP APPROVAL")
    i_powe = hmap.get("Project POWE Amount")
    i_powe_done = hmap.get("Date POWE Done / approved")
    i_plans_done = hmap.get("Date PLANS Done")
    i_final = hmap.get("FINAL STATUS")
    i_scode = hmap.get("PROJECT STATUS CODE")
    i_remarks = hmap.get("REMARKS")
    i_ppmp = hmap.get("PPMP")
    i_abc_date = hmap.get("ABC Date")
    i_abc_appr = hmap.get("ABC APPROVED")
    i_designer = hmap.get("Designer")
    i_draftsman = hmap.get("Draftsman")
    i_estimator = hmap.get("Estimator")
    i_cpdo = None
    for k, i in hmap.items():
        if "CPDO STATUS" in k.upper() and "JULY" in k.upper():
            i_cpdo = i
            break
    if i_cpdo is None:
        for k, i in hmap.items():
            if k.upper().startswith("CPDO STATUS"):
                i_cpdo = i
                break
    i_depw = None
    for k, i in hmap.items():
        if "DEPW STATUS" in k.upper() and "MAY 26" in k.upper():
            i_depw = i
            break
    if i_depw is None:
        for k, i in hmap.items():
            if "DEPW STATUS" in k.upper():
                i_depw = i
                break

    rows = []
    for r in range(2, ws.max_row + 1):
        name = norm_text(ws.cell(r, i_name + 1).value)
        if not name:
            continue
        vals = lambda idx: ws.cell(r, idx + 1).value if idx is not None else None
        section = section_of(vals(i_section))
        row = {
            "fundYear": year_of(vals(i_fund)),
            "projectCode": norm_text(vals(i_code)),
            "saaobCode": normalize_account_code(vals(i_saaob)),
            "name": name,
            "nameKey": norm_name(name),
            "section": section,
            "sectionInAppScope": section in ("horizontal", "vertical", "other"),
            "projectType": norm_text(vals(i_type)),
            "sitio": norm_text(vals(i_sitio)),
            "location": norm_text(vals(i_brgy)),
            "approvedBudget": money(vals(i_amt)),
            "poweAmount": money(vals(i_powe)),
            "poweDoneDate": vals(i_powe_done),
            "plansDoneDate": vals(i_plans_done),
            "finalStatus": norm_text(vals(i_final)),
            "statusCode": norm_text(vals(i_scode)),
            "remarks": norm_text(vals(i_remarks)),
            "ppmp": vals(i_ppmp),
            "abcDate": vals(i_abc_date),
            "abcApproved": vals(i_abc_appr),
            "designer": norm_text(vals(i_designer)),
            "draftsman": norm_text(vals(i_draftsman)),
            "estimator": norm_text(vals(i_estimator)),
            "cpdoStatus": norm_text(vals(i_cpdo)),
            "depwStatus": norm_text(vals(i_depw)),
        }
        row["proposedStatus"] = map_yldf_status(row)
        rows.append(row)
    return rows


def load_app():
    data = json.loads(SEED.read_text(encoding="utf-8"))
    projects = []
    for p in data["projects"]:
        projects.append(
            {
                "id": p.get("id"),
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
                "remarks": p.get("remarks"),
                "powePreparerId": p.get("powePreparerId"),
                "plansPreparerId": p.get("plansPreparerId"),
                "powePreparerName": p.get("powePreparerName"),
                "plansPreparerName": p.get("plansPreparerName"),
                "createdAt": p.get("createdAt"),
                "completions": p.get("completions") or [],
                "statusLabel": None,
            }
        )
    for p in projects:
        p["statusLabel"] = app_status_label(p)
    return data, projects


def public_id(section: str, year: int, seq: int) -> str:
    prefix = {"horizontal": "HOR", "vertical": "VER", "other": "OTH"}.get(
        section, "OTH"
    )
    return f"{prefix}-{str(year)[-2:]}-{seq:02d}"


def load_app_seed():
    return json.loads(SEED.read_text(encoding="utf-8"))


def load_yldf_rows():
    return load_yldf()


def match_all(yldf, app):
    app_by = defaultdict(list)
    for p in app:
        year = p.get("ldfYear")
        code = p.get("accountCode")
        if year and code:
            app_by[("year+code", f"{year}|{code}")].append(p)
        if year and p.get("nameKey"):
            app_by[("year+name", f"{year}|{p['nameKey']}")].append(p)
        if p.get("nameKey"):
            app_by[("name", p["nameKey"])].append(p)

    used = set()
    matched = []
    only_new = []

    for inv in yldf:
        candidate = None
        method = None
        keys = []
        if inv.get("fundYear") and inv.get("saaobCode"):
            keys.append(("year+code", f"{inv['fundYear']}|{inv['saaobCode']}"))
        if inv.get("fundYear") and inv.get("nameKey"):
            keys.append(("year+name", f"{inv['fundYear']}|{inv['nameKey']}"))
        for kind, k in keys:
            for p in app_by.get((kind, k), []):
                if id(p) in used:
                    continue
                candidate = p
                method = kind
                break
            if candidate:
                break
        if not candidate and inv.get("nameKey"):
            cands = [p for p in app_by.get(("name", inv["nameKey"]), []) if id(p) not in used]
            if len(cands) == 1:
                candidate = cands[0]
                method = "name-unique"
        if candidate:
            used.add(id(candidate))
            matched.append({"new": inv, "app": candidate, "method": method})
        else:
            only_new.append(inv)

    only_app = [p for p in app if id(p) not in used]
    return matched, only_new, only_app


def field_changes(inv, app):
    """Return list of {field, from, to, willOverwrite}."""
    changes = []

    def add(field, old, new, *, overwrite=True, note=""):
        # normalize empty
        o = old if old not in ("",) else None
        n = new if new not in ("",) else None
        if isinstance(o, float) and isinstance(n, float):
            same = abs(o - n) < 0.5
        elif isinstance(o, str) and isinstance(n, str):
            same = o.strip().lower() == n.strip().lower()
        else:
            same = o == n
        if same:
            return
        # skip if new is empty and we'd keep old? Policy: yLDF prevails — empty may clear
        changes.append(
            {
                "field": field,
                "from": o,
                "to": n,
                "willOverwrite": overwrite,
                "note": note,
            }
        )

    add("ldfYear", app.get("ldfYear"), inv.get("fundYear"))
    add("section", app.get("section"), inv.get("section") if inv.get("sectionInAppScope") else app.get("section"),
        overwrite=bool(inv.get("sectionInAppScope")),
        note="" if inv.get("sectionInAppScope") else f"yLDF section={inv.get('section')} outside app enum — keep app")
    add("name", app.get("name"), inv.get("name"))
    add("location", app.get("location"), inv.get("location"), note="yLDF Barangay/Location")
    add("approvedBudget", app.get("approvedBudget"), inv.get("approvedBudget"), note="SP approval amount")
    add("poweAmount", app.get("poweAmount"), inv.get("poweAmount"))
    add("accountCode", app.get("accountCode"), inv.get("saaobCode"))
    add(
        "legacyProjectCode",
        app.get("legacyProjectCode"),
        inv.get("projectCode"),
        note="yLDF PROJECT CODE",
    )
    # remarks: merge note — yLDF remarks overwrite
    add("remarks", app.get("remarks"), inv.get("remarks"))

    # status
    prop = inv["proposedStatus"]
    old_status = app["statusLabel"]
    new_status = prop["label"]
    if (old_status or "").strip().lower() != (new_status or "").strip().lower():
        changes.append(
            {
                "field": "status (through ABC only)",
                "from": old_status,
                "to": new_status,
                "willOverwrite": True,
                "note": prop["source"] + (" | capped" if prop.get("capped") else ""),
            }
        )
    return changes


def style_header(ws, row=1):
    fill = PatternFill("solid", fgColor="1F4E79")
    font = Font(name="Arial", bold=True, color="FFFFFF", size=10)
    for cell in ws[row]:
        cell.fill = fill
        cell.font = font
        cell.alignment = Alignment(wrap_text=True, vertical="center")
    ws.row_dimensions[row].height = 30


def autosize(ws, max_width=42):
    for col in ws.columns:
        letter = get_column_letter(col[0].column)
        width = 10
        for cell in col[:100]:
            if cell.value is None:
                continue
            width = min(max_width, max(width, len(str(cell.value)) + 2))
        ws.column_dimensions[letter].width = width


def write_preview(matched, only_new, only_app, yldf):
    wb = Workbook()
    font = Font(name="Arial", size=10)
    blue = Font(name="Arial", size=10, color="0000FF")
    yellow = PatternFill("solid", fgColor="FFFF99")
    green = PatternFill("solid", fgColor="C6EFCE")
    red = PatternFill("solid", fgColor="FFC7CE")
    orange = PatternFill("solid", fgColor="FCE4D6")
    gray = PatternFill("solid", fgColor="F2F2F2")
    cyan = PatternFill("solid", fgColor="DDEBF7")

    # Policy sheet
    ws = wb.active
    ws.title = "00 Merge Policy"
    policy = [
        ("Proposed merge policy (preview only — nothing written yet)", ""),
        ("Prevailing source", "yLDF 2023-2026 (june 22) = mother database"),
        ("App data today", "data/seed.json from LDF 2024-2026 Monitoring.xlsx"),
        ("Master fields overwritten from yLDF", "year, section (HOR/VER only), name, location, approvedBudget (SP amount), poweAmount, accountCode (SAAOB), projectCode, remarks"),
        ("Status rule", "Map yLDF FINAL STATUS / PROJECT STATUS CODE / ABC-PPMP-POWE dates → app checklist, CAPPED at ABC Done"),
        ("Post-ABC in yLDF", "BIDDING / ONGOING / COMPLETED / etc. → stored as ABC Done (planning jurisdiction ends)"),
        ("Holds", "P5-CPDO / lacking docs → Pending CPDO; P0-OCAR → C/O City Architect; DEFUNDED → Realigned/Cancelled"),
        ("Personnel", "Designer/Draftsman/Estimator noted but NOT auto-mapped to POWE/Plans preparers in this preview"),
        ("Out of app section enum", "OTHER INFRASTRUCTURE / blank section → listed as BLOCKED until schema allows (app only has horizontal|vertical)"),
        ("App-only projects", "Proposed REMOVE (not in mother DB) — review before confirming"),
        ("New HOR/VER in yLDF", "Proposed ADD"),
        ("Matched projects", "Proposed UPDATE with field-level overwrite list"),
    ]
    for r, (a, b) in enumerate(policy, 1):
        ws.cell(r, 1, a).font = Font(name="Arial", bold=True, size=10)
        ws.cell(r, 2, b).font = font
    autosize(ws, 80)

    # Summary
    updates_with_changes = []
    updates_unchanged = []
    field_change_rows = []
    status_change_rows = []
    for m in matched:
        ch = field_changes(m["new"], m["app"])
        m["changes"] = ch
        if ch:
            updates_with_changes.append(m)
        else:
            updates_unchanged.append(m)
        for c in ch:
            field_change_rows.append({**c, "publicId": m["app"]["publicId"], "name": m["new"]["name"], "year": m["new"]["fundYear"], "method": m["method"]})
            if c["field"].startswith("status"):
                status_change_rows.append({**c, "publicId": m["app"]["publicId"], "name": m["new"]["name"], "year": m["new"]["fundYear"], "yldfFinal": m["new"].get("finalStatus"), "yldfCode": m["new"].get("statusCode")})

    in_scope_new = [x for x in only_new if x.get("sectionInAppScope")]
    blocked_new = [x for x in only_new if not x.get("sectionInAppScope")]

    ws_s = wb.create_sheet("01 Summary")
    headers = ["Action", "Count", "Meaning"]
    for c, h in enumerate(headers, 1):
        ws_s.cell(1, c, h)
    style_header(ws_s)
    summary_rows = [
        ("UPDATE (fields change)", len(updates_with_changes), "Matched; at least one master/status field differs — yLDF overwrites", yellow),
        ("KEEP (no field change)", len(updates_unchanged), "Matched; identical on compared fields", green),
        ("ADD (HOR/VER)", len(in_scope_new), "In yLDF, not in app, section allowed by schema", orange),
        ("BLOCKED ADD (other/blank section)", len(blocked_new), "In yLDF but section not in app enum — needs schema decision", gray),
        ("REMOVE (app-only)", len(only_app), "In app seed, not found in yLDF mother DB", red),
        ("yLDF total rows", len(yldf), "Mother inventory rows", cyan),
        ("App total today", len(matched) + len(only_app), "Current seed projects", cyan),
        ("Resulting app size (if approved)", len(matched) + len(in_scope_new), "After REMOVE app-only + ADD in-scope (blocked excluded)", cyan),
    ]
    for r, (a, b, c, fill) in enumerate(summary_rows, 2):
        ws_s.cell(r, 1, a).font = font
        ws_s.cell(r, 2, b).font = blue
        ws_s.cell(r, 3, c).font = font
        for col in range(1, 4):
            ws_s.cell(r, col).fill = fill
    autosize(ws_s, 70)

    # Field overwrite counts
    ws_s.cell(12, 1, "Overwrite frequency by field (among UPDATE rows)").font = Font(name="Arial", bold=True, size=12)
    fc = Counter(r["field"] for r in field_change_rows)
    ws_s.cell(13, 1, "Field")
    ws_s.cell(13, 2, "# projects overwritten")
    style_header(ws_s, 13)
    for i, (f, n) in enumerate(fc.most_common(), 14):
        ws_s.cell(i, 1, f).font = font
        ws_s.cell(i, 2, n).font = blue
        ws_s.cell(i, 2).fill = yellow

    # 02 UPDATE overview
    ws_u = wb.create_sheet("02 UPDATE overview")
    uh = [
        "publicId",
        "Year",
        "Name",
        "# fields changing",
        "Fields",
        "App status →",
        "→ Proposed (ABC-capped)",
        "yLDF FINAL",
        "yLDF CODE",
        "Budget app → yLDF",
        "Code app → yLDF",
    ]
    for c, h in enumerate(uh, 1):
        ws_u.cell(1, c, h)
    style_header(ws_u)
    for r, m in enumerate(sorted(updates_with_changes, key=lambda x: (x["new"].get("fundYear") or 0, x["new"]["name"])), 2):
        ch = m["changes"]
        fields = ", ".join(c["field"] for c in ch)
        st = next((c for c in ch if c["field"].startswith("status")), None)
        bud = next((c for c in ch if c["field"] == "approvedBudget"), None)
        code = next((c for c in ch if c["field"] == "legacyProjectCode"), None)
        vals = [
            m["app"]["publicId"],
            m["new"]["fundYear"],
            m["new"]["name"],
            len(ch),
            fields,
            st["from"] if st else m["app"]["statusLabel"],
            st["to"] if st else m["new"]["proposedStatus"]["label"],
            m["new"].get("finalStatus"),
            m["new"].get("statusCode"),
            f"{bud['from']} → {bud['to']}" if bud else "",
            f"{code['from']} → {code['to']}" if code else "",
        ]
        for c, v in enumerate(vals, 1):
            cell = ws_u.cell(r, c, v)
            cell.font = blue if c in (2, 4) else font
            cell.fill = yellow
    autosize(ws_u)
    ws_u.auto_filter.ref = f"A1:{get_column_letter(len(uh))}{max(1, len(updates_with_changes)+1)}"
    ws_u.freeze_panes = "A2"

    # 03 Field-level overwrite
    ws_f = wb.create_sheet("03 Field-level overwrite")
    fh = ["publicId", "Year", "Project", "Field", "Current (app)", "New (yLDF)", "Will overwrite?", "Note"]
    for c, h in enumerate(fh, 1):
        ws_f.cell(1, c, h)
    style_header(ws_f)
    for r, row in enumerate(sorted(field_change_rows, key=lambda x: (x["year"] or 0, x["publicId"], x["field"])), 2):
        vals = [
            row["publicId"],
            row["year"],
            row["name"],
            row["field"],
            row["from"],
            row["to"],
            "YES" if row["willOverwrite"] else "NO",
            row["note"],
        ]
        for c, v in enumerate(vals, 1):
            cell = ws_f.cell(r, c, v)
            cell.font = blue if c in (2, 5, 6) else font
            if row["field"] == "approvedBudget" or "budget" in row["field"].lower():
                if isinstance(v, float):
                    cell.number_format = "#,##0.00"
            cell.fill = yellow if row["willOverwrite"] else gray
    autosize(ws_f)
    ws_f.auto_filter.ref = f"A1:{get_column_letter(len(fh))}{max(1, len(field_change_rows)+1)}"
    ws_f.freeze_panes = "A2"

    # 04 Status changes
    ws_st = wb.create_sheet("04 Status changes")
    sh = ["publicId", "Year", "Project", "App status (now)", "Proposed status", "yLDF FINAL STATUS", "yLDF STATUS CODE", "Mapping note"]
    for c, h in enumerate(sh, 1):
        ws_st.cell(1, c, h)
    style_header(ws_st)
    for r, row in enumerate(sorted(status_change_rows, key=lambda x: (x["year"] or 0, x["publicId"])), 2):
        vals = [row["publicId"], row["year"], row["name"], row["from"], row["to"], row["yldfFinal"], row["yldfCode"], row["note"]]
        for c, v in enumerate(vals, 1):
            cell = ws_st.cell(r, c, v)
            cell.font = font
            cell.fill = cyan
    # also matched with same status? skip
    autosize(ws_st)
    ws_st.freeze_panes = "A2"

    # 05 ADD
    ws_a = wb.create_sheet("05 ADD from yLDF")
    ah = ["Year", "Section", "Project code", "SAAOB", "Name", "Location", "Budget", "Proposed status", "Mapping source", "In app scope?"]
    for c, h in enumerate(ah, 1):
        ws_a.cell(1, c, h)
    style_header(ws_a)
    add_list = sorted(in_scope_new, key=lambda x: (x.get("fundYear") or 0, x["name"]))
    for r, inv in enumerate(add_list, 2):
        prop = inv["proposedStatus"]
        vals = [
            inv.get("fundYear"),
            inv.get("section"),
            inv.get("projectCode"),
            inv.get("saaobCode"),
            inv.get("name"),
            inv.get("location"),
            inv.get("approvedBudget"),
            prop["label"],
            prop["source"],
            "YES",
        ]
        for c, v in enumerate(vals, 1):
            cell = ws_a.cell(r, c, v)
            cell.font = blue if c in (1, 7) else font
            if c == 7 and isinstance(v, float):
                cell.number_format = "#,##0.00"
            cell.fill = orange
    autosize(ws_a)
    ws_a.freeze_panes = "A2"

    # 06 BLOCKED
    ws_b = wb.create_sheet("06 BLOCKED other sections")
    for c, h in enumerate(ah, 1):
        ws_b.cell(1, c, h)
    style_header(ws_b)
    for r, inv in enumerate(sorted(blocked_new, key=lambda x: (x.get("fundYear") or 0, x["name"])), 2):
        prop = inv["proposedStatus"]
        vals = [
            inv.get("fundYear"),
            inv.get("section") or "(blank)",
            inv.get("projectCode"),
            inv.get("saaobCode"),
            inv.get("name"),
            inv.get("location"),
            inv.get("approvedBudget"),
            prop["label"],
            prop["source"],
            "NO — needs schema",
        ]
        for c, v in enumerate(vals, 1):
            cell = ws_b.cell(r, c, v)
            cell.font = font
            cell.fill = gray
            if c == 7 and isinstance(v, float):
                cell.number_format = "#,##0.00"
    autosize(ws_b)

    # 07 REMOVE
    ws_r = wb.create_sheet("07 REMOVE app-only")
    rh = ["publicId", "Year", "Section", "Name", "Location", "Budget", "App status", "Hold", "Why remove"]
    for c, h in enumerate(rh, 1):
        ws_r.cell(1, c, h)
    style_header(ws_r)
    for r, p in enumerate(sorted(only_app, key=lambda x: (x.get("ldfYear") or 0, x["publicId"])), 2):
        vals = [
            p["publicId"],
            p["ldfYear"],
            p["section"],
            p["name"],
            p["location"],
            p["approvedBudget"],
            p["statusLabel"],
            p.get("holdReason"),
            "Not found in yLDF mother DB — proposed delete",
        ]
        for c, v in enumerate(vals, 1):
            cell = ws_r.cell(r, c, v)
            cell.font = font
            cell.fill = red
            if c == 6 and isinstance(v, float):
                cell.number_format = "#,##0.00"
    autosize(ws_r)

    # 08 Status mapping legend
    ws_l = wb.create_sheet("08 Status mapping legend")
    legend = [
        ("yLDF signal", "Maps to app status", "Notes"),
        ("FINAL=DEFUNDED", "Realigned / Cancelled", "Hold"),
        ("CODE P5-CPDO / ON HOLD lacking docs", "On Hold — Pending CPDO Endorsement", "Hold"),
        ("CODE P0-OCAR / City Architect", "C/O City Architect", "Hold"),
        ("Routed CCENRO/CCWFAC/DGS/DPWH (early)", "C/O Other Office", "Hold"),
        ("FINAL=POWE (no done dates)", "Plans & POWE On-going", "Within ABC"),
        ("FINAL=POWE + plans/powe dates", "Plans & POWE Done", "Within ABC"),
        ("PPMP column filled", "PPMP Processing", "Within ABC"),
        ("ABC Date / ABC APPROVED present", "ABC Done", "Within ABC"),
        ("FINAL=BIDDING/ONGOING/COMPLETED/…", "ABC Done", "CAPPED — post-ABC not stored as later steps"),
        ("CODE B* or I*", "ABC Done", "CAPPED — bidding/implementation codes"),
        ("FINAL=Planning / FOR VERIFICATION", "For Inspection", "Start of planning track"),
        ("No signal", "Not started", "Blank"),
    ]
    for r, row in enumerate(legend, 1):
        for c, v in enumerate(row, 1):
            cell = ws_l.cell(r, c, v)
            if r == 1:
                cell.font = Font(name="Arial", bold=True, color="FFFFFF")
                cell.fill = PatternFill("solid", fgColor="1F4E79")
            else:
                cell.font = font
    autosize(ws_l, 55)

    OUT_XLSX.parent.mkdir(parents=True, exist_ok=True)
    wb.save(OUT_XLSX)

    # JSON for canvas
    budget_overwrites = [r for r in field_change_rows if r["field"] == "approvedBudget"]
    code_overwrites = [r for r in field_change_rows if r["field"] == "legacyProjectCode"]
    payload = {
        "generatedAt": datetime.now().isoformat(timespec="seconds"),
        "policy": {
            "prevailing": "yLDF june 22 mother DB",
            "statusCap": "abc_done",
            "sectionsInScope": ["horizontal", "vertical"],
        },
        "counts": {
            "updateWithChanges": len(updates_with_changes),
            "keepUnchanged": len(updates_unchanged),
            "addHorVer": len(in_scope_new),
            "blockedOtherSection": len(blocked_new),
            "removeAppOnly": len(only_app),
            "fieldChangeRows": len(field_change_rows),
            "statusChanges": len(status_change_rows),
            "resultingSize": len(matched) + len(in_scope_new),
            "yldfTotal": len(yldf),
            "appTotal": len(matched) + len(only_app),
        },
        "overwriteByField": dict(fc),
        "proposedStatusDistribution": dict(
            Counter(x["proposedStatus"]["label"] for x in yldf if x.get("sectionInAppScope"))
        ),
        "budgetOverwrites": [
            {
                "publicId": r["publicId"],
                "name": r["name"],
                "year": r["year"],
                "from": r["from"],
                "to": r["to"],
                "delta": (r["to"] - r["from"]) if isinstance(r["from"], (int, float)) and isinstance(r["to"], (int, float)) else None,
            }
            for r in budget_overwrites
        ],
        "statusChangesSample": [
            {
                "publicId": r["publicId"],
                "name": r["name"][:70],
                "year": r["year"],
                "from": r["from"],
                "to": r["to"],
                "yldfFinal": r["yldfFinal"],
                "note": r["note"],
            }
            for r in sorted(status_change_rows, key=lambda x: (x["year"] or 0, x["publicId"]))
        ],
        "addSample": [
            {
                "year": x.get("fundYear"),
                "section": x.get("section"),
                "code": x.get("projectCode"),
                "name": x.get("name"),
                "budget": x.get("approvedBudget"),
                "status": x["proposedStatus"]["label"],
            }
            for x in add_list
        ],
        "blockedSample": [
            {
                "year": x.get("fundYear"),
                "section": x.get("section") or "(blank)",
                "name": x.get("name"),
                "budget": x.get("approvedBudget"),
            }
            for x in sorted(blocked_new, key=lambda z: (z.get("fundYear") or 0, z["name"]))
        ],
        "removeSample": [
            {
                "publicId": p["publicId"],
                "year": p["ldfYear"],
                "name": p["name"],
                "status": p["statusLabel"],
                "budget": p["approvedBudget"],
            }
            for p in sorted(only_app, key=lambda x: (x.get("ldfYear") or 0, x["publicId"]))
        ],
        "codeBackfills": [
            {
                "publicId": r["publicId"],
                "from": r["from"],
                "to": r["to"],
                "name": r["name"][:60],
            }
            for r in code_overwrites
            if str(r["from"] or "").lower() in {"(pending)", "pending", "none"}
        ],
        "outputXlsx": str(OUT_XLSX),
    }
    OUT_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(json.dumps(payload["counts"], indent=2))
    print("overwriteByField", payload["overwriteByField"])
    print("Wrote", OUT_XLSX)
    return payload


def main():
    yldf = load_yldf()
    _, app = load_app()
    matched, only_new, only_app = match_all(yldf, app)
    write_preview(matched, only_new, only_app, yldf)


if __name__ == "__main__":
    main()
