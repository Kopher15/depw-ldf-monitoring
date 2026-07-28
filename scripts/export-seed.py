"""Export LDF Excel (Horizontal + Vertical only) into data/seed.json."""
from __future__ import annotations

import json
import re
import uuid
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
XLSX = ROOT / "LDF 2024-2026 Monitoring.xlsx"
OUT = ROOT / "data" / "seed.json"

PROCESS_STEPS = [
    ("for_inspection", "For Inspection", "Project endorsed; awaiting ocular inspection.", 1, True),
    ("survey_ongoing", "Survey On-going", "Inspection done; survey work in progress.", 2, True),
    ("plans_powe_ongoing", "Plans & POWE On-going", "Design and cost estimate (POWE) being prepared.", 3, True),
    ("plans_powe_done", "Plans & POWE Done", "Plans and POWE finalized and approved.", 4, False),
    ("plans_powe_mayor", "Plans & POWE for signature /Mayor's", "Plans & POWE routed for the Mayor’s signature.", 5, False),
    ("caa_processing", "CAA Processing", "Certificate of Availability of Appropriation being prepared.", 6, False),
    ("caa_cbo", "CAA for signature /CBO", "CAA routed to the City Budget Office for signature.", 7, False),
    ("caf_processing", "CAF processing", "Certificate of Availability of Funds being prepared.", 8, False),
    ("caf_cto", "CAF for signature /CTO", "CAF routed to the City Treasurer’s Office for signature.", 9, False),
    ("caa_caf_enabling", "CAA, CAF Done/ for Enabling resolution", "CAA & CAF complete; awaiting enabling resolution.", 10, False),
    ("ppmp_processing", "PPMP Processing", "Project Procurement Management Plan being prepared.", 11, False),
    ("ppmp_cbo", "PPMP for signature /CBO", "PPMP routed to the City Budget Office for signature.", 12, False),
    ("ppmp_gilfer", "PPMP Done /endorsed to Gilfer", "PPMP complete; endorsed to Gilfer.", 13, False),
    ("abc_processing", "ABC Processing", "Approved Budget for the Contract being prepared.", 14, False),
    ("abc_cpdo", "ABC for signature /CPDO", "ABC routed to CPDO for signature.", 15, False),
    ("abc_cbo", "ABC for signature /CBO", "ABC routed to the City Budget Office for signature.", 16, False),
    ("abc_cto", "ABC for signature /CTO", "ABC routed to the City Treasurer’s Office for signature.", 17, False),
    ("abc_mayor", "ABC for signature /Mayor", "ABC routed for the Mayor’s signature.", 18, False),
    ("abc_done", "ABC Done /endorsed to Gilfer", "ABC complete; endorsed to Gilfer.", 19, False),
]

HOLD_FROM_STATUS = {
    "On Hold — Pending CPDO Endorsement": "pending_cpdo_endorsement",
    "On Hold — Private Property Issue": "private_property_issue",
    "On Hold — Pending Consent/Deed of Donation": "pending_consent_deed",
    "Realigned / Cancelled": "realigned_cancelled",
    "C/O City Architect": "co_city_architect",
    "C/O Other Office": "co_other_office",
    "Other remarks": "other",
}

POST_ABC = {
    "For Bidding",
    "Bid Out / Awarded",
    "On-going Construction",
    "Completed",
}

LABEL_TO_CODE = {label: code for code, label, *_ in PROCESS_STEPS}
CODE_ORDER = {code: order for code, _, _, order, _ in PROCESS_STEPS}


def new_id() -> str:
    return str(uuid.uuid4())


def iso(v):
    if v is None:
        return None
    if isinstance(v, datetime):
        return v.isoformat()
    if isinstance(v, date):
        return datetime(v.year, v.month, v.day).isoformat()
    return str(v)


def section_of(raw) -> str | None:
    if not raw:
        return None
    v = str(raw).strip().lower()
    if v == "horizontal":
        return "horizontal"
    if v == "vertical":
        return "vertical"
    return None


def public_id(section: str, year: int, seq: int) -> str:
    prefix = "HOR" if section == "horizontal" else "VER"
    return f"{prefix}-{str(year)[-2:]}-{seq:02d}"


def main() -> None:
    wb = load_workbook(XLSX, data_only=True)

    # Personnel
    personnel = []
    name_to_id: dict[str, str] = {}
    ws = wb["PERSONNEL"]
    for r in range(5, ws.max_row + 1):
        name = ws.cell(r, 3).value
        if not name:
            continue
        name = str(name).strip()
        pid = new_id()
        name_to_id[name] = pid
        personnel.append(
            {
                "id": pid,
                "displayName": name,
                "notes": ws.cell(r, 5).value,
                "isActive": True,
            }
        )

    steps = []
    step_code_to_id = {}
    for code, label, desc, order, pending in PROCESS_STEPS:
        sid = new_id()
        step_code_to_id[code] = sid
        steps.append(
            {
                "id": sid,
                "code": code,
                "label": label,
                "description": desc,
                "sortOrder": order,
                "countsAsPending": pending,
                "isActive": True,
            }
        )

    raw_projects = []
    for sheet_name in ("2024 DATA", "2025 DATA", "2026 DATA"):
        ws = wb[sheet_name]
        for r in range(6, ws.max_row + 1):
            name = ws.cell(r, 5).value
            if not name:
                continue
            section = section_of(ws.cell(r, 4).value)
            if not section:
                continue
            year = int(ws.cell(r, 3).value)
            status = ws.cell(r, 13).value
            status = str(status).strip() if status else None
            status_date = iso(ws.cell(r, 14).value)
            powe_name = ws.cell(r, 11).value
            plans_name = ws.cell(r, 12).value
            raw_projects.append(
                {
                    "itemNo": ws.cell(r, 2).value,
                    "ldfYear": year,
                    "section": section,
                    "name": str(name).strip(),
                    "location": (str(ws.cell(r, 6).value).strip() if ws.cell(r, 6).value else None),
                    "approvedBudget": ws.cell(r, 7).value,
                    "poweAmount": ws.cell(r, 8).value,
                    "accountCode": (str(ws.cell(r, 9).value).strip() if ws.cell(r, 9).value else None),
                    "legacyProjectCode": (str(ws.cell(r, 10).value).strip() if ws.cell(r, 10).value else None),
                    "powePreparerName": str(powe_name).strip() if powe_name else None,
                    "plansPreparerName": str(plans_name).strip() if plans_name else None,
                    "status": status,
                    "statusDate": status_date,
                    "statusLog": (str(ws.cell(r, 15).value) if ws.cell(r, 15).value else None),
                    "remarks": (str(ws.cell(r, 16).value) if ws.cell(r, 16).value else None),
                }
            )

    # Sort for public IDs
    groups: dict[tuple[str, int], list] = defaultdict(list)
    for p in raw_projects:
        groups[(p["section"], p["ldfYear"])].append(p)

    projects = []
    for (section, year), rows in sorted(groups.items()):
        rows.sort(
            key=lambda x: (
                float(x["itemNo"]) if x["itemNo"] is not None else 10**9,
                x["name"],
            )
        )
        for i, row in enumerate(rows, start=1):
            pid = new_id()
            hold = HOLD_FROM_STATUS.get(row["status"] or "")
            completions = []
            completed_through = None

            if row["status"] in POST_ABC or row["status"] == "ABC Done /endorsed to Gilfer":
                completed_through = "abc_done"
            elif row["status"] in LABEL_TO_CODE:
                completed_through = LABEL_TO_CODE[row["status"]]

            if completed_through:
                order = CODE_ORDER[completed_through]
                stamp = row["statusDate"] or datetime(year, 1, 1).isoformat()
                for code, _, _, sort_order, _ in PROCESS_STEPS:
                    if sort_order <= order:
                        completions.append(
                            {
                                "stepCode": code,
                                "completedAt": stamp if sort_order == order else stamp,
                            }
                        )

            # Ensure preparers exist even if missing from PERSONNEL sheet
            for key in ("powePreparerName", "plansPreparerName"):
                n = row[key]
                if n and n not in name_to_id:
                    nid = new_id()
                    name_to_id[n] = nid
                    personnel.append(
                        {"id": nid, "displayName": n, "notes": "Imported from project sheet", "isActive": True}
                    )

            projects.append(
                {
                    "id": pid,
                    "publicId": public_id(section, year, i),
                    "itemNo": row["itemNo"],
                    "ldfYear": year,
                    "section": section,
                    "name": row["name"],
                    "location": row["location"],
                    "approvedBudget": row["approvedBudget"],
                    "poweAmount": row["poweAmount"],
                    "accountCode": row["accountCode"],
                    "legacyProjectCode": row["legacyProjectCode"],
                    "powePreparerId": name_to_id.get(row["powePreparerName"]) if row["powePreparerName"] else None,
                    "plansPreparerId": name_to_id.get(row["plansPreparerName"]) if row["plansPreparerName"] else None,
                    "powePreparerName": row["powePreparerName"],
                    "plansPreparerName": row["plansPreparerName"],
                    "holdReason": hold,
                    "remarks": row["remarks"],
                    "excelStatus": row["status"],
                    "createdAt": f"{year}-01-15T00:00:00",
                    "completions": completions,
                }
            )

    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "generatedAt": datetime.now().isoformat(timespec="seconds"),
        "source": XLSX.name,
        "processSteps": steps,
        "personnel": personnel,
        "projects": projects,
    }
    OUT.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {OUT} — {len(projects)} projects, {len(personnel)} personnel, {len(steps)} steps")


if __name__ == "__main__":
    main()
