"""Cross-check dashboard metrics vs seed.json vs yLDF mother file."""
from __future__ import annotations

import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, str(Path(__file__).resolve().parent))

from openpyxl import load_workbook

import yldf_merge_lib as lib

ROOT = Path(__file__).resolve().parents[1]
SEED = ROOT / "data" / "seed.json"
Y_LDF = Path(r"c:\Users\Kopher Ken Salada\Downloads\yLDF 2023-2026 (1).xlsx")


def main() -> None:
    seed = json.loads(SEED.read_text(encoding="utf-8"))
    projects = seed["projects"]

    def is_abc(p: dict) -> bool:
        return any(
            c.get("stepCode") == "abc_done" for c in (p.get("completions") or [])
        ) and not p.get("holdReason")

    total = len(projects)
    abc_n = sum(1 for p in projects if is_abc(p))
    print("=== DASHBOARD / SEED (what app shows) ===")
    print(f"Total Projects: {total}")
    print(f"Endorsed to BAC: {abc_n}")
    print(f"Ongoing: {total - abc_n}")
    print(f"Completion Rate: {round(100 * abc_n / total)}%")
    by_year: dict[int, dict[str, int]] = defaultdict(lambda: {"t": 0, "a": 0})
    for p in projects:
        by_year[p["ldfYear"]]["t"] += 1
        if is_abc(p):
            by_year[p["ldfYear"]]["a"] += 1
    for y in sorted(by_year):
        print(f"  LDF {y}: {by_year[y]['a']} / {by_year[y]['t']}")

    # Screenshot claimed
    shot = {
        "total": 148,
        "abc": 34,
        "ongoing": 114,
        "rate": 23,
        "years": {2022: (1, 1), 2023: (8, 22), 2024: (18, 50), 2025: (7, 43), 2026: (0, 32)},
    }
    print("\n=== vs SCREENSHOT ===")
    print(
        "totals match screenshot:",
        total == shot["total"] and abc_n == shot["abc"] and (total - abc_n) == shot["ongoing"],
    )
    for y, (a, t) in shot["years"].items():
        got = by_year[y]
        ok = got["a"] == a and got["t"] == t
        print(f"  {y} shot {a}/{t} seed {got['a']}/{got['t']} {'OK' if ok else 'MISMATCH'}")

    # yLDF via merge mapping (HOR+VER only — same as import scope)
    yldf = lib.load_yldf_rows()
    hv = [r for r in yldf if r.get("sectionInAppScope")]
    print("\n=== yLDF HOR+VER (mother file, import scope) ===")
    print(f"Total HOR+VER rows: {len(hv)}")
    # Status distribution from mapper
    labels = Counter(r["proposedStatus"]["label"] for r in hv)
    print("Proposed status distribution:")
    for k, v in labels.most_common():
        print(f"  {v:3d}  {k}")

    yldf_abc = [
        r
        for r in hv
        if r["proposedStatus"]["kind"] == "step" and r["proposedStatus"]["code"] == "abc_done"
    ]
    print(f"\nyLDF mapped → ABC Done: {len(yldf_abc)}")
    yldf_by = defaultdict(lambda: {"t": 0, "a": 0})
    for r in hv:
        y = r.get("fundYear")
        if y is None:
            continue
        yldf_by[y]["t"] += 1
        if r["proposedStatus"]["kind"] == "step" and r["proposedStatus"]["code"] == "abc_done":
            yldf_by[y]["a"] += 1
    print("yLDF by year (ABC Done / total HOR+VER):")
    for y in sorted(y for y in yldf_by if y is not None):
        print(f"  LDF {y}: {yldf_by[y]['a']} / {yldf_by[y]['t']}")

    # Raw yLDF FINAL STATUS for HOR+VER (ground truth stages)
    print("\n=== yLDF raw FINAL STATUS (HOR+VER) ===")
    final_c = Counter((r.get("finalStatus") or "(blank)").upper() for r in hv)
    for k, v in final_c.most_common():
        print(f"  {v:3d}  {k}")

    # Post-ABC finals in mother DB (true past-planning count, uncapped semantics)
    POST = {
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
    raw_post = sum(1 for r in hv if (r.get("finalStatus") or "").upper() in POST)
    raw_has_abc_cols = sum(1 for r in hv if r.get("abcDate") or r.get("abcApproved"))
    print(f"\nRaw FINAL in post-ABC stages: {raw_post}")
    print(f"Raw ABC Date/Approved filled: {raw_has_abc_cols}")

    # Seed vs yLDF ABC by year
    print("\n=== SEED vs yLDF ABC Done by year ===")
    years = sorted(set(by_year) | {y for y in yldf_by if y is not None})
    print(f"{'Year':<8}{'Dash/Seed':>12}{'yLDF map':>12}{'Delta':>8}")
    for y in years:
        s_a, s_t = by_year[y]["a"], by_year[y]["t"]
        y_a, y_t = yldf_by[y]["a"], yldf_by[y]["t"]
        print(f"{y:<8}{s_a:>4}/{s_t:<6}{y_a:>4}/{y_t:<6}{s_a - y_a:>+8}")

    print("\n=== SCOPE NOTE ===")
    print(f"yLDF all rows: {len(yldf)}")
    print(f"yLDF HOR+VER: {len(hv)}")
    print(f"yLDF blocked other/blank: {len(yldf) - len(hv)}")
    print(f"Seed/dashboard total: {total} (matched+added HOR/VER after remove)")
    print(
        "Dashboard 'Endorsed to BAC' = isAbcComplete "
        "(completions through abc_done AND no holdReason)."
    )


if __name__ == "__main__":
    main()
