"""List all Other-structures (OTH) projects for reclassification review."""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

SEED = Path(__file__).resolve().parents[1] / "data" / "seed.json"

HORIZONTAL_HINTS = (
    "road",
    "concreting",
    "drainage",
    "drain",
    "slope",
    "riprap",
    "riprapping",
    "culvert",
    "flood",
    "erosion",
    "seawall",
    "sea wall",
    "foot bridge",
    "bridge",
    "farm to market",
    "box culvert",
    "sidewalk",
    "curb",
)


def hint_for(name: str) -> str:
    n = name.lower()
    if any(k in n for k in HORIZONTAL_HINTS):
        return "likely → Horizontal"
    return "review / keep Other?"


def main() -> None:
    seed = json.loads(SEED.read_text(encoding="utf-8"))
    oths = [p for p in seed["projects"] if p["section"] == "other"]
    oths.sort(key=lambda p: (p["ldfYear"], p["publicId"]))
    print(f"OTHER STRUCTURES: {len(oths)} projects\n")
    print(
        f"{'publicId':<12} {'Year':<6} {'Hint':<22} {'Location':<18} Name"
    )
    print("-" * 120)
    likely = []
    other = []
    for p in oths:
        name = p.get("name") or ""
        h = hint_for(name)
        loc = (p.get("location") or "—")[:16]
        line = f"{p['publicId']:<12} {p['ldfYear']:<6} {h:<22} {loc:<18} {name}"
        print(line)
        row = {
            "publicId": p["publicId"],
            "year": p["ldfYear"],
            "hint": h,
            "location": p.get("location"),
            "code": p.get("legacyProjectCode"),
            "saaob": p.get("accountCode"),
            "budget": p.get("approvedBudget"),
            "status": p.get("excelStatus"),
            "name": name,
        }
        if h.startswith("likely"):
            likely.append(row)
        else:
            other.append(row)

    out = Path(__file__).resolve().parents[1] / "data" / "oth-reclass-review.json"
    out.write_text(
        json.dumps({"likelyHorizontal": likely, "reviewKeepOther": other}, indent=2),
        encoding="utf-8",
    )
    print(f"\nLikely Horizontal: {len(likely)}")
    print(f"Review / keep Other: {len(other)}")
    print(f"Wrote {out}")


if __name__ == "__main__":
    main()
