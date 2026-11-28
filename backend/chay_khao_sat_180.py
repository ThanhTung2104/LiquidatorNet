from __future__ import annotations
import sys
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

import csv
import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import backend.survey as srv
from backend.survey_metadata import provenance


BASE_DIR = Path(__file__).resolve().parent.parent
OUT_DIR = BASE_DIR / "ket_qua_khao_sat"

CONFIG: dict[str, Any] = {
    "n_agents": 30,
    "first_seed": 1,
    "seed_count": 20,
    "period_seconds": 24,
    "price_times_sec": [0, 8, 16],
    "prices_usdc_per_weth": [1800.0, 1700.0, 1600.0],
    "mechanisms": ["M0", "M1", "M2"],
    # M1 và M2 có trần hỗ trợ 90 USDC/kỳ; M0 là đường cơ sở không hỗ trợ (0 USDC)
    "budget_b_m0_usdc": 0.0,
    "budget_b_m1_m2_usdc": 90.0,
    "cb_rate_annual": 0.0325,
    "cr_rate_annual": 0.08,
    "borrow_missing_only": True,
    # Chốt True/False theo quyết định của nhóm trước khi lấy số liệu cuối
    "enable_prob_learning": False,
    "enable_reaction_noise": False,
    "conditions": [
        {"name": "co_so", "gas_usdc": 2, "fl_usdc": 30000, "scarce": False},
        {"name": "gas_cao", "gas_usdc": 160, "fl_usdc": 30000, "scarce": False},
        {"name": "flash_han_che", "gas_usdc": 2, "fl_usdc": 5000, "scarce": True},
    ],
}


def get_git_commit() -> str:
    try:
        res = subprocess.run(
            ["git", "rev-parse", "HEAD"],
            cwd=BASE_DIR,
            capture_output=True,
            text=True,
            check=True,
        )
        return res.stdout.strip()
    except Exception:
        return "unknown"


def extract_rows(raw: Any, base: dict[str, Any]) -> list[dict[str, Any]]:
    if isinstance(raw, dict):
        for key in ("rows", "results", "runs", "data", "items"):
            if key in raw and isinstance(raw[key], list):
                return extract_rows(raw[key], base)
        merged = dict(base)
        for k, v in raw.items():
            merged[k] = json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else v
        return [merged]

    if isinstance(raw, list):
        out: list[dict[str, Any]] = []
        for item in raw:
            out.extend(extract_rows(item, base))
        return out

    merged = dict(base)
    merged["value"] = raw
    return [merged]


def write_rows_csv(path: Path, rows: list[dict[str, Any]]) -> list[str]:
    fieldnames: list[str] = []
    seen: set[str] = set()
    for r in rows:
        for k in r.keys():
            if k not in seen:
                seen.add(k)
                fieldnames.append(k)
    with path.open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
    return fieldnames


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    source = provenance()
    commit_hash = source["commit"]
    all_rows: list[dict[str, Any]] = []
    per_condition_files: dict[str, str] = {}

    for cond in CONFIG["conditions"]:
        raw = srv.survey(
            n=CONFIG["n_agents"],
            first=CONFIG["first_seed"],
            count=CONFIG["seed_count"],
            gas=cond["gas_usdc"],
            scarce=cond["scarce"],
        )
        base = {
            "commit": commit_hash,
            "condition": cond["name"],
            "gas_usdc": cond["gas_usdc"],
            "fl_usdc": cond["fl_usdc"],
            "scarce": cond["scarce"],
            "budget_b_m0_usdc": CONFIG["budget_b_m0_usdc"],
            "budget_b_m1_m2_usdc": CONFIG["budget_b_m1_m2_usdc"],
            "enable_prob_learning": CONFIG["enable_prob_learning"],
            "enable_reaction_noise": CONFIG["enable_reaction_noise"],
        }
        cond_rows = extract_rows(raw, base)
        cond_csv = OUT_DIR / f"khao_sat_{cond['name']}_60_luot.csv"
        write_rows_csv(cond_csv, cond_rows)
        per_condition_files[cond["name"]] = cond_csv.name
        print(f"Điều kiện {cond['name']}: {len(cond_rows)} dòng -> {cond_csv.name}")
        all_rows.extend(cond_rows)

    assert len(all_rows) == 180
    assert len({(r["condition"], r["seed"], r["policy"]) for r in all_rows}) == 180
    assert {r["source_digest"] for r in all_rows} == {source["source_digest"]}
    csv_path = OUT_DIR / "khao_sat_180_luot.csv"
    fieldnames = write_rows_csv(csv_path, all_rows)

    meta = {
        "source": source,
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "commit": commit_hash,
        "total_rows": len(all_rows),
        "per_condition_files": per_condition_files,
        "columns": fieldnames,
        "config": CONFIG,
    }
    (OUT_DIR / "metadata_tham_so.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"Hoàn tất: tổng {len(all_rows)} dòng -> {csv_path}")


if __name__ == "__main__":
    main()