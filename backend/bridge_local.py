"""Python decisions -> real transactions on a disposable Hardhat EVM (chain 31337)."""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTRACTS = ROOT / "contracts"


def run(mode="both"):
    if mode not in ("O", "Cb", "both"):
        raise ValueError("mode must be O, Cb or both")
    process = subprocess.Popen(
        [str(CONTRACTS / "node_modules" / ".bin" / ("hardhat.cmd" if __import__("os").name == "nt" else "hardhat")),
         "run", "--no-compile", "scripts/python-bridge-local.ts"],
        cwd=CONTRACTS, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        text=True, bufsize=1,
    )
    history = []

    def receive():
        line = process.stdout.readline()
        if not line:
            raise RuntimeError("Hardhat exited: " + process.stderr.read()[-3000:])
        return json.loads(line)

    def command(action, agent, amount=None):
        payload = dict(action=action, agent=agent)
        if amount is not None:
            payload["amount"] = str(amount)
        process.stdin.write(json.dumps(payload) + "\n")
        process.stdin.flush()
        result = receive()
        history.append(result)
        return result

    def check(result, event):
        assert result["ok"] and result["status"] == 1, result
        assert event in [e["name"] for e in result["events"]], result

    try:
        ready = receive()
        assert ready["ready"] and int(ready["chainId"]) == 31337
        q = int(ready["q"])
        assert q == 7500 * 10**6
        # Decisions originate in Python. All three attempt the SAME C01. The
        # first mined transaction wins; later ones are rejected by the EVM.
        if mode in ("O", "both"):
            initial = [int(x) for x in ready["initial"]["balances"]]
            assert initial == [10000 * 10**6, 1500 * 10**6, 500 * 10**6]
            check(command("liquidate", 0), "LiquidationExecuted")
            for i in (1, 2):
                failure = command("liquidate", i)
                assert not failure["ok"] and failure["status"] == 0, failure
            state = history[-1]["state"]
            assert state["opportunity"]["winner"].lower() == ready["addresses"][0].lower()
            assert int(state["targetDebt"]) == 7500 * 10**6
        if mode in ("Cb", "both"):
            for i, collateral in ((1, 15), (2, 1)):
                check(command("deposit", i, collateral * 10**18), "CollateralDeposited")
            check(command("borrow", 1, q), "Borrowed")
            # Agent 2 has only 1 WETH: its 60% LTV is 1080 USDC.
            small = 1000 * 10**6
            check(command("borrow", 2, small), "Borrowed")
            before = history[-1]["state"]
            assert int(before["debts"][1]) >= q and int(before["debts"][2]) >= small
            if mode == "Cb":
                check(command("liquidate", 1), "LiquidationExecuted")
                for i in (0, 2):
                    failed = command("liquidate", i)
                    assert failed["status"] == 0, failed
                assert history[-1]["state"]["opportunity"]["winner"].lower() == ready["addresses"][1].lower()
            else:
                # O already won. Borrowing despite closure is possible, and
                # losing does not cancel a borrower's independent pool debt.
                for i in (1, 2):
                    failed = command("liquidate", i)
                    assert failed["status"] == 0, failed
            outstanding = history[-1]["state"]
            assert all(int(outstanding["debts"][i]) > 0 for i in (1, 2))
            blocked = command("withdraw", 2, 10**18)
            assert blocked["status"] == 0
            # Interest and gas may advance between blocks. Only repay using
            # the contract's actual debt quote; agent 2 needs mock USDC topup
            # if its own funds cannot cover accrued interest (initial 500 does).
            for i, collateral in ((1, 15), (2, 1)):
                check(command("repay", i), "Repaid")
                check(command("withdraw", i, collateral * 10**18), "CollateralWithdrawn")
            final = history[-1]["state"]
            assert all(int(final["debts"][i]) == int(final["collateral"][i]) == 0 for i in (1, 2))
        return {"mode": mode, "chainId": 31337, "q": q, "winner": history[-1]["state"]["opportunity"]["winner"],
                "transactions": history, "contracts": ready["contracts"]}
    finally:
        if process.poll() is None:
            process.stdin.close()
            process.wait(timeout=15)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=("O", "Cb", "both"), default="both")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    report = run(args.mode)
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"PASS {args.mode}: {len(report['transactions'])} transactions; winner {report['winner']}; local chain 31337")
