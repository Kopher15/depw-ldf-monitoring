"""Merge yLDF mother DB into data/seed.json as prevailing project truth.

- Keep app publicId for matched HOR/VER projects
- Other structures (blank / other infrastructure / other structures) → section=other, OTH-yy-nn
- When a matched row is reclassified to other, assign a new OTH publicId
- ADD missing in-scope rows (HOR/VER/OTH), incl. 2023
- REMOVE app-only rows not in yLDF
- Status capped at abc_done
"""
from __future__ import annotations

import json
import re
import shutil
import uuid
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

import yldf_merge_lib as lib

ROOT = Path(__file__).resolve().parents[1]
SEED = ROOT / "data" / "seed.json"
# Prefer original pre-yLDF backup for clean rebuild when present
ORIGINAL_BACKUP = ROOT / "data" / "seed.backup-before-yldf-20260728-144743.json"
BACKUP = ROOT / "data" / f"seed.backup-before-oth-{datetime.now().strftime('%Y%m%d-%H%M%S')}.json"

IN_SCOPE = ("horizontal", "vertical", "other")


def new_id() -> str:
    return str(uuid.uuid4())


def completions_for(status: dict, year: int | None) -> list[dict]:
    kind = status["kind"]
    if kind in ("hold", "not_started"):
        return []
    code = status["code"]
    if code not in lib.PROCESS_STEPS:
        return []
    order = lib.PROCESS_STEPS.index(code)
    stamp = datetime(year or 2024, 1, 1).isoformat()
    return [
        {"stepCode": step, "completedAt": stamp}
        for step in lib.PROCESS_STEPS[: order + 1]
    ]


def excel_status_for(status: dict) -> str:
    if status["kind"] == "hold":
        return lib.HOLD_LABEL.get(status["code"], status["label"])
    if status["kind"] == "not_started":
        return "Not started"
    return lib.STEP_LABEL.get(status["code"], status["label"])


def next_seq_map(existing_public_ids: list[str]) -> dict[tuple[str, int], int]:
    highest: dict[tuple[str, int], int] = defaultdict(int)
    for pid in existing_public_ids:
        m = re.match(r"^(HOR|VER|OTH)-(\d{2})-(\d+)$", pid or "")
        if not m:
            continue
        section = {"HOR": "horizontal", "VER": "vertical", "OTH": "other"}[m.group(1)]
        year = 2000 + int(m.group(2))
        seq = int(m.group(3))
        highest[(section, year)] = max(highest[(section, year)], seq)
    return highest


def alloc_public_id(
    seq_map: dict[tuple[str, int], int], section: str, year: int
) -> str:
    seq_map[(section, year)] = seq_map.get((section, year), 0) + 1
    return lib.public_id(section, year, seq_map[(section, year)])


def main() -> None:
    # Rebuild from original pre-yLDF seed when available (avoids double-add)
    if ORIGINAL_BACKUP.exists():
        shutil.copy2(ORIGINAL_BACKUP, SEED)

    seed = lib.load_app_seed()
    BACKUP.write_text(json.dumps(seed, indent=2, ensure_ascii=False), encoding="utf-8")

    yldf = lib.load_yldf_rows()
    _, app_projects = lib.load_app()
    matched, only_new, only_app = lib.match_all(yldf, app_projects)

    in_scope_new = [x for x in only_new if x.get("sectionInAppScope")]
    blocked = [x for x in only_new if not x.get("sectionInAppScope")]

    # Keep HOR/VER publicIds from matches that stay HOR/VER
    kept_public_ids: list[str] = []
    for m in matched:
        inv = m["new"]
        app = m["app"]
        section = inv["section"] if inv.get("sectionInAppScope") else app["section"]
        if section in ("horizontal", "vertical") and app["section"] == section:
            kept_public_ids.append(app["publicId"])
        elif section in ("horizontal", "vertical") and app["section"] in (
            "horizontal",
            "vertical",
        ):
            # same family of prefixes — keep id even if section flips HOR↔VER rarely
            kept_public_ids.append(app["publicId"])

    seq_map = next_seq_map(kept_public_ids)
    projects_out: list[dict] = []
    reclassified_to_other: list[str] = []

    for m in matched:
        inv = m["new"]
        app = m["app"]
        status = inv["proposedStatus"]
        hold = status["code"] if status["kind"] == "hold" else None
        section = inv["section"] if inv.get("sectionInAppScope") else app["section"]
        year = inv.get("fundYear") or app["ldfYear"]

        if section == "other":
            public_id = alloc_public_id(seq_map, "other", year)
            reclassified_to_other.append(f"{app['publicId']}→{public_id}")
        elif section in ("horizontal", "vertical"):
            public_id = app["publicId"]
        else:
            public_id = app["publicId"]

        projects_out.append(
            {
                "id": app["id"],
                "publicId": public_id,
                "itemNo": app.get("itemNo"),
                "ldfYear": year,
                "section": section,
                "name": inv["name"],
                "location": inv.get("location"),
                "approvedBudget": inv.get("approvedBudget"),
                "poweAmount": inv.get("poweAmount"),
                "accountCode": inv.get("saaobCode") or app.get("accountCode"),
                "legacyProjectCode": inv.get("projectCode")
                or app.get("legacyProjectCode"),
                "powePreparerId": app.get("powePreparerId"),
                "plansPreparerId": app.get("plansPreparerId"),
                "powePreparerName": app.get("powePreparerName"),
                "plansPreparerName": app.get("plansPreparerName"),
                "holdReason": hold,
                "remarks": inv.get("remarks"),
                "excelStatus": excel_status_for(status),
                "createdAt": app.get("createdAt") or f"{year}-01-15T00:00:00",
                "completions": completions_for(status, year),
            }
        )

    adds = sorted(
        in_scope_new,
        key=lambda x: (
            x.get("fundYear") or 9999,
            x.get("section") or "",
            x.get("name") or "",
        ),
    )
    added_oth: list[str] = []
    for inv in adds:
        section = inv["section"]
        year = inv["fundYear"]
        if section not in IN_SCOPE or not year:
            continue
        public_id = alloc_public_id(seq_map, section, year)
        if section == "other":
            added_oth.append(public_id)
        status = inv["proposedStatus"]
        hold = status["code"] if status["kind"] == "hold" else None
        projects_out.append(
            {
                "id": new_id(),
                "publicId": public_id,
                "itemNo": None,
                "ldfYear": year,
                "section": section,
                "name": inv["name"],
                "location": inv.get("location"),
                "approvedBudget": inv.get("approvedBudget"),
                "poweAmount": inv.get("poweAmount"),
                "accountCode": inv.get("saaobCode"),
                "legacyProjectCode": inv.get("projectCode"),
                "powePreparerId": None,
                "plansPreparerId": None,
                "powePreparerName": None,
                "plansPreparerName": None,
                "holdReason": hold,
                "remarks": inv.get("remarks"),
                "excelStatus": excel_status_for(status),
                "createdAt": f"{year}-01-15T00:00:00",
                "completions": completions_for(status, year),
            }
        )

    projects_out.sort(key=lambda p: (p["ldfYear"], p["section"], p["publicId"]))

    payload = {
        "generatedAt": datetime.now().isoformat(timespec="seconds"),
        "source": (
            "yLDF 2023-2026 (1).xlsx — june 22 (prevailing); "
            "sections: HOR/VER/OTH; publicIds retained for matched HOR/VER"
        ),
        "processSteps": seed["processSteps"],
        "personnel": seed["personnel"],
        "projects": projects_out,
        "allowlist": seed.get("allowlist", []),
    }
    SEED.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")

    by_section = Counter(p["section"] for p in projects_out)
    by_year = Counter(p["ldfYear"] for p in projects_out)
    oth_ids = [p["publicId"] for p in projects_out if p["section"] == "other"]

    print(
        json.dumps(
            {
                "baseUsed": str(ORIGINAL_BACKUP.name)
                if ORIGINAL_BACKUP.exists()
                else "current seed",
                "backup": BACKUP.name,
                "updated": len(matched),
                "added": len(adds),
                "removed": len(only_app),
                "blockedSkipped": len(blocked),
                "totalProjects": len(projects_out),
                "bySection": dict(by_section),
                "byYear": dict(sorted(by_year.items())),
                "reclassifiedToOther": reclassified_to_other,
                "otherPublicIds": oth_ids,
                "addedOther": added_oth,
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
