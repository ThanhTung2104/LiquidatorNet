from __future__ import annotations
import sys
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

import csv
import math
from collections import defaultdict
from pathlib import Path


CSV_PATH = Path(__file__).resolve().parent.parent / "ket_qua_khao_sat" / "khao_sat_180_luot.csv"
OUT_MD = Path(__file__).resolve().parent.parent / "ket_qua_khao_sat" / "bang_tong_hop_muc_2.md"

METRIC_COLS = [
    "budget_b",
    "cap",
    "eligible_count",
    "registered",
    "used",
    "spent",
    "processed",
    "unsafe",
    "gain",
    "reverts",
]


def to_float(val: str | None) -> float | None:
    if val is None or val == "":
        return None
    try:
        return float(val)
    except ValueError:
        return None


def calc_stats(arr: list[float]) -> tuple[float, float, float, float]:
    n = len(arr)
    mean = sum(arr) / n
    var = sum((x - mean) ** 2 for x in arr) / (n - 1 if n > 1 else 1)
    return mean, math.sqrt(max(0.0, var)), min(arr), max(arr)


def main() -> None:
    with CSV_PATH.open("r", encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))

    grouped: dict[tuple[str, str], dict[str, list[float]]] = defaultdict(lambda: defaultdict(list))
    by_seed: dict[tuple[str, str], dict[str, dict[str, str]]] = defaultdict(dict)

    for r in rows:
        cond = r.get("condition", "")
        pol = r.get("policy", "")
        seed = r.get("seed", "")
        by_seed[(cond, seed)][pol] = r
        for col in METRIC_COLS:
            num = to_float(r.get(col))
            if num is not None:
                grouped[(cond, pol)][col].append(num)

    lines: list[str] = ["# Bảng tổng hợp khảo sát n = 30 (180 lượt)", ""]
    lines.append("## 1. Trung bình và độ phân tán (SD, Min–Max) theo 20 seed")
    lines.append("| Điều kiện | Chính sách | Số lượt | Chỉ tiêu | Mean | SD | Min | Max |")
    lines.append("|---|---|---:|---|---:|---:|---:|---:|")

    for (cond, pol), cols_map in sorted(grouped.items()):
        cnt = max((len(v) for v in cols_map.values()), default=0)
        for col in METRIC_COLS:
            arr = cols_map.get(col, [])
            if arr:
                mean_v, sd_v, min_v, max_v = calc_stats(arr)
                lines.append(
                    f"| {cond} | {pol} | {cnt} | {col} | {mean_v:.4f} | {sd_v:.4f} | {min_v:.4f} | {max_v:.4f} |"
                )

    lines.append("")
    lines.append("## 2. So sánh giá trị lớn hơn / bằng / nhỏ hơn (không tự suy ra tốt hơn) và chênh lệch trên cùng seed")
    lines.append("| Điều kiện | Chỉ tiêu | M2 > M0 | M2 = M0 | M2 < M0 | M2 > M1 | M2 = M1 | M2 < M1 | TB (M1 - M0) | TB (M2 - M0) |")
    lines.append("|---|---|---:|---:|---:|---:|---:|---:|---:|---:|")

    conds = sorted({c for (c, _) in by_seed.keys()})
    for cond in conds:
        seeds_in_cond = [s for (c, s) in by_seed.keys() if c == cond]
        for col in METRIC_COLS:
            gt0 = eq0 = lt0 = gt1 = eq1 = lt1 = 0
            diffs_10: list[float] = []
            diffs_20: list[float] = []
            for seed in seeds_in_cond:
                pol_rows = by_seed[(cond, seed)]
                v0 = to_float(pol_rows.get("M0", {}).get(col))
                v1 = to_float(pol_rows.get("M1", {}).get(col))
                v2 = to_float(pol_rows.get("M2", {}).get(col))
                if v0 is not None and v1 is not None:
                    diffs_10.append(v1 - v0)
                if v0 is not None and v2 is not None:
                    diffs_20.append(v2 - v0)
                    if v2 > v0 + 1e-9:
                        gt0 += 1
                    elif v2 < v0 - 1e-9:
                        lt0 += 1
                    else:
                        eq0 += 1
                if v1 is not None and v2 is not None:
                    if v2 > v1 + 1e-9:
                        gt1 += 1
                    elif v2 < v1 - 1e-9:
                        lt1 += 1
                    else:
                        eq1 += 1
            avg_10 = f"{sum(diffs_10) / len(diffs_10):+.4f}" if diffs_10 else "N/A"
            avg_20 = f"{sum(diffs_20) / len(diffs_20):+.4f}" if diffs_20 else "N/A"
            lines.append(
                f"| {cond} | {col} | {gt0} | {eq0} | {lt0} | {gt1} | {eq1} | {lt1} | {avg_10} | {avg_20} |"
            )

    lines.append("")
    lines.append("## 3. Chi tiết chênh lệch trên cùng seed (M1 - M0, M2 - M0 và M2 - M1)")
    lines.append("| Điều kiện | Seed | Chỉ tiêu | M0 | M1 | M2 | M1 - M0 | M2 - M0 | M2 - M1 |")
    lines.append("|---|---|---|---:|---:|---:|---:|---:|---:|")

    for (cond, seed), pol_rows in sorted(by_seed.items(), key=lambda x: (x[0][0], int(x[0][1]))):
        for col in METRIC_COLS:
            v0 = to_float(pol_rows.get("M0", {}).get(col))
            v1 = to_float(pol_rows.get("M1", {}).get(col))
            v2 = to_float(pol_rows.get("M2", {}).get(col))
            if v0 is not None and v1 is not None and v2 is not None:
                lines.append(
                    f"| {cond} | {seed} | {col} | {v0:.4f} | {v1:.4f} | {v2:.4f} | {v1 - v0:+.4f} | {v2 - v0:+.4f} | {v2 - v1:+.4f} |"
                )

    OUT_MD.write_text("\n".join(lines), encoding="utf-8")
    print(f"Đã ghi bảng tổng hợp tại {OUT_MD}")


if __name__ == "__main__":
    main()