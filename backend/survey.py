from .experiment import compare
def survey(n, first, count, gas, scarce):
    records = []
    flash_usdc = 5000 if scarce else 30000
    for seed in range(first, first + count):
        for r in compare(seed, gas, scarce, n):
            ds = r["decisions"]
            policy = r["policy"]
            # Điều kiện đủ suất hỗ trợ khi lợi ích kỳ vọng dương (benefit > 0);
            # đăng ký nhận hỗ trợ (registered) không đồng nghĩa đã giải ngân/dùng vốn Cr (used).
            eligible_count = sum(1 for d in ds if d.get("benefit", 0) > 0)
            registered_count = sum(1 for d in ds if d.get("registered"))
            used_cr_count = sum(1 for d in ds if d.get("used"))
            budget_b = 0.0 if policy == "M0" else 90.0

            records.append(
                dict(
                    n=n,
                    seed=seed,
                    gas=gas,
                    flash=flash_usdc,
                    policy=policy,
                    budget_b=budget_b,
                    cap=r["cap"],
                    eligible_count=eligible_count,
                    registered=registered_count,
                    used=used_cr_count,
                    spent=r["spent"],
                    processed=r["processed"],
                    unsafe=r["unsafe"],
                    gain=sum(r["gains"]),
                    reverts=sum(e["state"] == "Hoàn tác" for e in r["events"]),
                )
            )
    return records