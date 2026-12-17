"""Identify the +5 seed projects beyond clean yLDF HOR+VER."""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, str(Path(__file__).resolve().parent))
import yldf_merge_lib as lib

SEED = Path(__file__).resolve().parents[1] / "data" / "seed.json"


def main() -> None:
    seed = json.loads(SEED.read_text(encoding="utf-8"))
    yldf = lib.load_yldf_rows()
    hv = [r for r in yldf if r.get("sectionInAppScope")]
    non_hv = [r for r in yldf if not r.get("sectionInAppScope")]

    # Rematch using same logic as merge: which yLDF rows matched which?
    # Build faux app list from CURRENT seed is wrong for historical match.
    # Instead: find seed projects that do NOT correspond to any HV yLDF row,
    # and separately list non-HV yLDF rows that match seed projects.

    def keys_for_yldf(r):
        out = []
        if r.get("fundYear") and r.get("saaobCode"):
            out.append(("yc", f"{r['fundYear']}|{r['saaobCode']}"))
        if r.get("fundYear") and r.get("nameKey"):
            out.append(("yn", f"{r['fundYear']}|{r['nameKey']}"))
        if r.get("nameKey"):
            out.append(("n", r["nameKey"]))
        if r.get("projectCode"):
            out.append(("pc", r["projectCode"]))
        return out

    def keys_for_seed(p):
        out = []
        code = lib.normalize_account_code(p.get("accountCode"))
        nk = lib.norm_name(p.get("name"))
        if p.get("ldfYear") and code:
            out.append(("yc", f"{p['ldfYear']}|{code}"))
        if p.get("ldfYear") and nk:
            out.append(("yn", f"{p['ldfYear']}|{nk}"))
        if nk:
            out.append(("n", nk))
        if p.get("legacyProjectCode"):
            out.append(("pc", p["legacyProjectCode"]))
        return out

    hv_index = defaultdict(list)
    for r in hv:
        for k in keys_for_yldf(r):
            hv_index[k].append(r)

    non_hv_index = defaultdict(list)
    for r in non_hv:
        for k in keys_for_yldf(r):
            non_hv_index[k].append(r)

    extras = []
    linked_hv = []
    for p in seed["projects"]:
        hits = []
        for k in keys_for_seed(p):
            hits.extend(hv_index.get(k, []))
        # dedupe by identity
        seen = set()
        uniq = []
        for h in hits:
            i = id(h)
            if i not in seen:
                seen.add(i)
                uniq.append(h)
        if uniq:
            linked_hv.append((p, uniq[0]))
        else:
            extras.append(p)

    print(f"Seed projects: {len(seed['projects'])}")
    print(f"yLDF HOR+VER: {len(hv)}")
    print(f"Seed with HV match: {len(linked_hv)}")
    print(f"Seed WITHOUT HV match (+extras): {len(extras)}")
    print()

    for p in extras:
        # find non-HV yLDF link if any
        nh = []
        for k in keys_for_seed(p):
            nh.extend(non_hv_index.get(k, []))
        seen = set()
        nh_u = []
        for h in nh:
            i = id(h)
            if i not in seen:
                seen.add(i)
                nh_u.append(h)
        print("---")
        print(f"{p['publicId']}  year={p['ldfYear']}  section={p['section']}")
        print(f"  name: {p['name']}")
        print(f"  location: {p.get('location')}")
        print(f"  projectCode: {p.get('legacyProjectCode')}  saaob: {p.get('accountCode')}")
        print(f"  budget: {p.get('approvedBudget')}  status: {p.get('excelStatus')}")
        if nh_u:
            r = nh_u[0]
            print(
                f"  linked yLDF NON-HOR/VER: section={r.get('section')!r} "
                f"year={r.get('fundYear')} final={r.get('finalStatus')!r}"
            )
            print(f"    yLDF name: {r.get('name')}")
            print(f"    yLDF code: {r.get('projectCode')} saaob: {r.get('saaobCode')}")
        else:
            print("  linked yLDF: NONE (orphan vs mother HOR+VER and non-HV)")

    # Also: non-HV rows that matched INTO seed during merge (explanation of +5)
    print("\n=== All non-HOR/VER yLDF rows that match a seed project ===")
    seed_index = defaultdict(list)
    for p in seed["projects"]:
        for k in keys_for_seed(p):
            seed_index[k].append(p)
    count = 0
    for r in non_hv:
        hits = []
        for k in keys_for_yldf(r):
            hits.extend(seed_index.get(k, []))
        seen = set()
        uniq = []
        for h in hits:
            if h["publicId"] not in seen:
                seen.add(h["publicId"])
                uniq.append(h)
        if not uniq:
            continue
        count += 1
        print("---")
        print(
            f"yLDF section={r.get('section')!r} year={r.get('fundYear')} "
            f"final={r.get('finalStatus')!r}"
        )
        print(f"  name: {r.get('name')}")
        print(f"  code: {r.get('projectCode')} saaob: {r.get('saaobCode')}")
        for h in uniq:
            print(f"  -> {h['publicId']} ({h['section']}) {h['name'][:70]}")
    print(f"\nNon-HV yLDF rows linked to seed: {count}")


if __name__ == "__main__":
    main()
