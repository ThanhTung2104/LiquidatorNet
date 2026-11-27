# Python to local smart contracts

From the repository root, with dependencies installed and Hardhat artifacts compiled:

```powershell
cd contracts
.\node_modules\.bin\hardhat.cmd build
cd ..
python backend/bridge_local.py --mode O --output local-o.json
python backend/bridge_local.py --mode Cb --output local-cb.json
python backend/bridge_local.py --mode both --output local-both.json
```

`O`: three agents target the same C01. L01 pays from its own USDC first; L02 and L03 submit afterwards and receive reverted receipts. `Cb`: on a fresh local chain, L02 pledges 15 WETH, borrows 7,500 USDC and executes C01. L03 pledges 1 WETH and borrows 1,000 USDC but loses C01. Both debts remain until repaid; a withdrawal with outstanding debt reverts, then both repay and withdraw. `both`: O wins first, then L02/L03 borrow, attempt the already closed opportunity, repay and withdraw. These are deterministic sequential block orders, not a measurement of transaction latency or a simultaneous mempool race.

The JSON report contains local transaction hashes, receipt statuses, parsed contract events, pool debt and collateral, balances and the winner read from the contract. Each invocation uses a new disposable Hardhat EVM with chain ID 31337; these addresses and hashes are not on Sepolia. The demo keeps C01 as a seeded mock loan and uses mock tokens, AMM and oracle. It does not connect the 30 agent simulation or frontend.
