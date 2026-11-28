# Local demo evidence

LOCAL Hardhat chain 31337; NOT Sepolia. No public explorer links.

All amounts in report.json are integer base units: USDC 6, WETH/ETH 18.
Transactions include mined success/revert receipts, events, timestamps and gas.
source-hashes.json pins source and package-lock. abi/ contains exported ABIs.

The chain is ephemeral and disappears when this script exits. Addresses are not live deployments.
Cb interest uses each mined timestamp, not a forced 24-second window.
The O comparison uses the changed shared AMM, not a controlled paired S0 experiment.

Status: passed. Transactions: 41. Scenarios: 8.
