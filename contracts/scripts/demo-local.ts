import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { artifacts, network } from "hardhat";
import type { BaseContract, ContractTransactionResponse } from "ethers";

// Deliberately fixed to an ephemeral LOCAL chain, even if CLI --network differs.
const { ethers } = await network.create({ network: "localEvidence" });
const chain = await ethers.provider.getNetwork();
assert.equal(chain.chainId, 31337n);
const [owner, borrower, ownFunds] = await ethers.getSigners();
const U = 10n ** 6n;
const W = 10n ** 18n;
const outputDir = path.resolve("evidence", `local-${new Date().toISOString().replace(/[:.]/g, "-")}`);
await mkdir(path.join(outputDir, "abi"), { recursive: true });
const json = (value: unknown) => JSON.stringify(value, (_, v) => typeof v === "bigint" ? v.toString() : v, 2);
const transactions: unknown[] = [];
const scenarios: unknown[] = [];
const deployed: Record<string, { address: string; abi: string }> = {};
const report = {
  status: "running", environment: "LOCAL Hardhat EDR — NOT Sepolia",
  chainId: chain.chainId, generatedAt: new Date().toISOString(),
  wallets: { owner: owner.address, borrower: borrower.address, ownFunds: ownFunds.address },
  deployed, transactions, scenarios,
};
async function save() { await writeFile(path.join(outputDir, "report.json"), json(report)); }

async function record(label: string, pending: Promise<ContractTransactionResponse>, expectedStatus = 1) {
  const tx = await pending;
  try { await tx.wait(); } catch (error) {
    // ethers throws on a mined reverted transaction. The receipt is still evidence.
    if (expectedStatus !== 0) throw error;
  }
  const receipt = await ethers.provider.getTransactionReceipt(tx.hash);
  assert.ok(receipt, `Missing receipt: ${label}`);
  const block = await ethers.provider.getBlock(receipt.blockNumber);
  assert.ok(block);
  const parsedEvents: unknown[] = [];
  for (const log of receipt.logs) {
    for (const contract of interfaces) {
      if ((await contract.getAddress()).toLowerCase() !== log.address.toLowerCase()) continue;
      try {
        const event = contract.interface.parseLog({ topics: [...log.topics], data: log.data });
        if (event) parsedEvents.push({ address: log.address, name: event.name, args: Array.from(event.args) });
      } catch { /* Keep raw log even when no ABI matches. */ }
    }
  }
  transactions.push({ label, expectedStatus, txHash: tx.hash, from: tx.from, to: tx.to,
    data: tx.data, blockNumber: receipt.blockNumber, timestamp: block.timestamp,
    status: receipt.status, gasUsed: receipt.gasUsed, gasPrice: receipt.gasPrice,
    gasFeeWei: receipt.gasUsed * receipt.gasPrice, events: parsedEvents,
    logs: receipt.logs.map(log => ({ address: log.address, topics: log.topics, data: log.data })),
    receipt: receipt.toJSON(),
  });
  await save();
  assert.equal(receipt.status, expectedStatus, `Unexpected receipt status: ${label}`);
  console.log(`${expectedStatus === 1 ? "OK" : "EXPECTED REVERT"}: ${label}`);
  return receipt;
}
const interfaces: BaseContract[] = [];
async function track(name: string, contract: BaseContract) {
  await contract.waitForDeployment();
  interfaces.push(contract);
  const tx = contract.deploymentTransaction();
  assert.ok(tx);
  await record(`deploy ${name}`, Promise.resolve(tx));
  const artifact = await artifacts.readArtifact(name);
  deployed[name] = { address: await contract.getAddress(), abi: `abi/${name}.json` };
  await writeFile(path.join(outputDir, "abi", `${name}.json`), json(artifact.abi));
  await save();
}

try {
  // Fingerprint source/config/lockfile without reading wallet keys or .env files.
  const hashes: Record<string, string> = {};
  async function hashTree(directory: string) {
    for (const item of await readdir(directory, { withFileTypes: true })) {
      const file = path.join(directory, item.name);
      if (item.isDirectory()) await hashTree(file);
      else hashes[file] = createHash("sha256").update(await readFile(file)).digest("hex");
    }
  }
  await hashTree("contracts");
  await hashTree("scripts");
  for (const file of ["hardhat.config.ts", "package.json", "package-lock.json"]) {
    hashes[file] = createHash("sha256").update(await readFile(file)).digest("hex");
  }
  await writeFile(path.join(outputDir, "source-hashes.json"), json(hashes));

  const usdc = await ethers.deployContract("MockUSDC"); await track("MockUSDC", usdc);
  const weth = await ethers.deployContract("MockWETH"); await track("MockWETH", weth);
  const oracle = await ethers.deployContract("MockOracle", [1800n * 10n ** 8n]); await track("MockOracle", oracle);
  const amm = await ethers.deployContract("MockAMM", [usdc.target, weth.target]); await track("MockAMM", amm);
  const pool = await ethers.deployContract("CollateralFundingPool", [usdc.target, weth.target, oracle.target]); await track("CollateralFundingPool", pool);
  const executor = await ethers.deployContract("LiquidationExecutor", [usdc.target, weth.target, oracle.target, amm.target]); await track("LiquidationExecutor", executor);

  await record("mint AMM USDC", usdc.mint(owner.address, 2_000_000n * U));
  const background = 54173817247553956295n;
  await record("mint seed WETH", weth.mint(owner.address, 1010n * W + background));
  await record("approve AMM USDC", usdc.approve(amm.target, ethers.MaxUint256));
  await record("approve AMM WETH", weth.approve(amm.target, ethers.MaxUint256));
  await record("seed AMM", amm.seed(1000n * W, 2_000_000n * U));
  await record("S0 background swap", amm.swapExactWethForUsdc(background, 0n, owner.address));
  await record("approve target collateral", weth.approve(executor.target, 10n * W));
  await record("seed target loan", executor.seedPosition(10n * W, 15_000n * U));
  await record("seed Cb liquidity", usdc.mint(pool.target, 30_000n * U));
  await record("seed borrower USDC", usdc.mint(borrower.address, 1500n * U));
  await record("seed borrower collateral", weth.mint(borrower.address, 15n * W));
  await record("seed O wallet", usdc.mint(ownFunds.address, 10_000n * U));
  await record("approve borrower collateral", weth.connect(borrower).approve(pool.target, 15n * W));
  await record("deposit borrower collateral", pool.connect(borrower).depositCollateral(15n * W));
  await record("approve repayment", usdc.connect(borrower).approve(pool.target, ethers.MaxUint256));
  await record("approve liquidation Cb", usdc.connect(borrower).approve(executor.target, ethers.MaxUint256));
  await record("approve liquidation O", usdc.connect(ownFunds).approve(executor.target, ethers.MaxUint256));
  await record("open C01", executor.openOpportunity());
  const id = await executor.activeId();
  assert.equal(id, 1n);
  assert.equal(await executor.healthFactor(), 960000000000000000n);
  assert.equal((await executor.getOpportunity(id)).qUsdc, 7500n * U);

  async function snapshot() {
    const [p, debt] = await pool.getPosition(borrower.address);
    const op = await executor.getOpportunity(id);
    return {
      borrowerUsdc: await usdc.balanceOf(borrower.address), borrowerWeth: await weth.balanceOf(borrower.address),
      borrowerEthWei: await ethers.provider.getBalance(borrower.address),
      ownFundsUsdc: await usdc.balanceOf(ownFunds.address),
      cbLiquidity: await pool.availableLiquidity(), cbPrincipal: p.principalUsdc,
      cbInterest: p.accruedInterestUsdc, cbRemainder: p.interestRemainder, cbDebt: debt,
      cbCollateral: p.collateralWeth, cbTotalPrincipal: await pool.totalPrincipal(),
      targetCollateral: await executor.collateralWeth(), targetDebt: await executor.debtUsdc(),
      targetUsdc: await usdc.balanceOf(executor.target), targetWeth: await weth.balanceOf(executor.target),
      reserveWeth: await amm.reserveWeth(), reserveUsdc: await amm.reserveUsdc(),
      ammWeth: await weth.balanceOf(amm.target), ammUsdc: await usdc.balanceOf(amm.target),
      opportunityOpen: op.open, winner: op.winner, hf: await executor.healthFactor(),
    };
  }
  async function deadline() {
    const block = await ethers.provider.getBlock("latest"); assert.ok(block);
    return BigInt(block.timestamp + 600);
  }
  async function failure(label: string, send: () => Promise<ContractTransactionResponse>) {
    const before = await snapshot();
    const receipt = await record(label, send(), 0);
    const after = await snapshot();
    // Gas is spent and Cb interest advances with time even on failed transactions.
    const stable = (s: typeof before) => {
      const { borrowerEthWei, cbInterest, cbRemainder, cbDebt, ...rest } = s;
      return rest;
    };
    assert.deepEqual(stable(after), stable(before), `${label}: state changed`);
    assert.ok(after.cbDebt >= before.cbDebt);
    assert.equal(receipt.logs.length, 0);
    scenarios.push({ label, result: "expected mined revert; state rollback verified", before, after, txHash: receipt.hash });
    await save();
  }

  let expires = await deadline();
  await failure("insufficient funds", () => executor.connect(borrower).liquidateAndSwap(id, 0n, expires, { gasLimit: 1_000_000n }));
  const beforeBorrow = await snapshot();
  await record("borrow Cb 7500", pool.connect(borrower).borrow(7500n * U));
  const afterBorrow = await snapshot();
  assert.equal(afterBorrow.borrowerUsdc, 9000n * U);
  scenarios.push({ label: "borrow Cb", before: beforeBorrow, after: afterBorrow });

  await record("enable demo swap failure", amm.setFailSwap(true));
  expires = await deadline();
  await failure("swap failure retains Cb debt", () => executor.connect(borrower).liquidateAndSwap(id, 0n, expires, { gasLimit: 1_000_000n }));
  await record("disable demo swap failure", amm.setFailSwap(false));
  const quote = await amm.quote(4375n * W / 1000n);
  assert.ok(quote >= 7819022083n && quote <= 7819022085n);
  expires = await deadline();
  await failure("slippage minimum too high", () => executor.connect(borrower).liquidateAndSwap(id, quote + 1n, expires, { gasLimit: 1_000_000n }));

  const beforeLiquidation = await snapshot();
  await record("Cb liquidation and swap C01", executor.connect(borrower).liquidateAndSwap(id, quote, await deadline()));
  const afterLiquidation = await snapshot();
  assert.equal(afterLiquidation.borrowerUsdc, 1500n * U + quote);
  assert.equal(afterLiquidation.hf, 1080000000000000000n);
  assert.equal(afterLiquidation.winner, borrower.address);
  scenarios.push({ label: "Cb liquidation success", before: beforeLiquidation, after: afterLiquidation });
  expires = await deadline();
  await failure("late transaction after ID closed", () => executor.connect(ownFunds).liquidateAndSwap(id, 0n, expires, { gasLimit: 1_000_000n }));

  const beforeRepay = await snapshot();
  await record("repay Cb principal and actual timestamp interest", pool.connect(borrower).repay(ethers.MaxUint256));
  await record("withdraw borrower collateral", pool.connect(borrower).withdrawCollateral(15n * W));
  const afterRepay = await snapshot();
  assert.equal(afterRepay.cbDebt, 0n);
  assert.equal(afterRepay.borrowerWeth, 15n * W);
  assert.equal(afterRepay.cbCollateral, 0n);
  scenarios.push({ label: "repay and withdraw", before: beforeRepay, after: afterRepay });

  // O comparison uses a NEW target, but shares the now changed AMM. Not a paired S0 experiment.
  const executorO = await ethers.deployContract("LiquidationExecutor", [usdc.target, weth.target, oracle.target, amm.target]);
  interfaces.push(executorO);
  await executorO.waitForDeployment();
  await record("deploy O comparison target", Promise.resolve(executorO.deploymentTransaction()!));
  deployed.OComparisonTarget = { address: await executorO.getAddress(), abi: "abi/LiquidationExecutor.json" };
  await record("mint O target collateral", weth.mint(owner.address, 10n * W));
  await record("approve O target", weth.approve(executorO.target, 10n * W));
  await record("seed O target", executorO.seedPosition(10n * W, 15000n * U));
  await record("approve own funds", usdc.connect(ownFunds).approve(executorO.target, 7500n * U));
  await record("open O opportunity", executorO.openOpportunity());
  const ownBefore = await usdc.balanceOf(ownFunds.address);
  const ownQuote = await amm.quote(4375n * W / 1000n);
  await record("O liquidation without borrowing", executorO.connect(ownFunds).liquidateAndSwap(1n, ownQuote, await deadline()));
  const ownAfter = await usdc.balanceOf(ownFunds.address);
  assert.equal(ownAfter, ownBefore - 7500n * U + ownQuote);
  assert.equal((await pool.getPosition(ownFunds.address))[1], 0n);
  scenarios.push({ label: "O functional comparison (shared changed AMM, not paired S0)", beforeUsdc: ownBefore, afterUsdc: ownAfter, cbDebt: 0n });
  report.status = "passed";
  await save();
  await writeFile(path.join(outputDir, "README.md"), `# Local demo evidence\n\nLOCAL Hardhat chain 31337; NOT Sepolia. No public explorer links.\n\nAll amounts in report.json are integer base units: USDC 6, WETH/ETH 18.\nTransactions include mined success/revert receipts, events, timestamps and gas.\nsource-hashes.json pins source and package-lock. abi/ contains exported ABIs.\n\nThe chain is ephemeral and disappears when this script exits. Addresses are not live deployments.\nCb interest uses each mined timestamp, not a forced 24-second window.\nThe O comparison uses the changed shared AMM, not a controlled paired S0 experiment.\n\nStatus: passed. Transactions: ${transactions.length}. Scenarios: ${scenarios.length}.\n`);
  console.log(`\nPASS: ${transactions.length} transactions; ${scenarios.length} scenarios.\nEvidence: ${outputDir}`);
} catch (error) {
  report.status = "failed";
  await save();
  throw error;
}
