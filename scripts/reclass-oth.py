"""Reclassify selected OTH projects to Horizontal / Vertical."""
from __future__ import annotations

import json
import re
import sys
from collections import Counter
from datetime import datetime
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

SEED = Path(__file__).resolve().parents[1] / "data" / "seed.json"

TO_HOR = {
    "OTH-20-01",  # Road Concreting
    "OTH-22-01",  # Flood and Erosion Control
    "OTH-23-01",  # Road Concreting with Drainage Hipodromo
    "OTH-23-02",  # Concreting with Drainage Kamuning/Orchid
    "OTH-23-04",  # Farmers MPB with Access Road (on confirmed list)
    "OTH-23-06",  # Elevated Road with Drainage
    "OTH-23-09",  # Road Concreting with Drainage Sambag 2
    "OTH-24-02",  # Road Railings Taptap
    "OTH-25-01",  # Road Concreting La Guardia
    "OTH-25-03",  # Slope Protection San Jose
}

TO_VER = {
    "OTH-21-01",  # Rehabilitation of Multi-purpose bldg.
}


def next_seq(projects: list[dict], section: str, year: int) -> int:
    prefix = {"horizontal": "HOR", "vertical": "VER", "other": "OTH"}[section]
    yy = str(year)[-2:]
    pat = re.compile(rf"^{prefix}-{yy}-(\d+)$", re.I)
    mx = 0
    for p in projects:
        m = pat.match(p.get("publicId") or "")
        if m:
            mx = max(mx, int(m.group(1)))
    return mx


def alloc(seq: dict[tuple[str, int], int], section: str, year: int) -> str:
    key = (section, year)
    seq[key] = seq.get(key, 0) + 1
    prefix = {"horizontal": "HOR", "vertical": "VER", "other": "OTH"}[section]
    return f"{prefix}-{str(year)[-2:]}-{seq[key]:02d}"


def main() -> None:
    seed = json.loads(SEED.read_text(encoding="utf-8"))
    projects = seed["projects"]

    # Auto-add any other OTH multipurpose rehab → vertical
    for p in projects:
        if p["section"] != "other":
            continue
        n = (p.get("name") or "").lower().replace("–", "-")
        if ("multi-purpose" in n or "multipurpose" in n or "multi purpose" in n) and (
            "rehab" in n
        ):
            TO_VER.add(p["publicId"])

    seq: dict[tuple[str, int], int] = {}
    for section in ("horizontal", "vertical", "other"):
        for year in range(2018, 2031):
            seq[(section, year)] = next_seq(projects, section, year)

    changes: list[tuple[str, str, str, str]] = []
    for p in projects:
        pid = p["publicId"]
        if pid in TO_HOR:
            new_id = alloc(seq, "horizontal", p["ldfYear"])
            changes.append((pid, "horizontal", new_id, p.get("name") or ""))
            p["section"] = "horizontal"
            p["publicId"] = new_id
        elif pid in TO_VER:
            new_id = alloc(seq, "vertical", p["ldfYear"])
            changes.append((pid, "vertical", new_id, p.get("name") or ""))
            p["section"] = "vertical"
            p["publicId"] = new_id

    seed["generatedAt"] = datetime.now().isoformat(timespec="seconds")
    SEED.write_text(json.dumps(seed, indent=2, ensure_ascii=False), encoding="utf-8")

    print(f"Reclassified: {len(changes)}")
    for old, section, new_id, name in changes:
        print(f"  {old} → {new_id} ({section}) | {name[:70]}")

    print("\nbySection:", dict(Counter(p["section"] for p in projects)))
    print("total:", len(projects))
    print("\nRemaining OTH:")
    for p in sorted(
        [p for p in projects if p["section"] == "other"],
        key=lambda x: x["publicId"],
    ):
        print(f"  {p['publicId']} | {p['name'][:75]}")


if __name__ == "__main__":
    main()
