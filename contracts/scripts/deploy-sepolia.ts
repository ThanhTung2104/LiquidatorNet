import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { artifacts, network } from "hardhat";
import type { BaseContract, ContractTransactionResponse } from "ethers";

// Default is a full local rehearsal. Only DEPLOY_TO_SEPOLIA=1 broadcasts publicly.
const live = process.env.DEPLOY_TO_SEPOLIA === "1";
const { ethers } = await network.create({ network: live ? "sepolia" : "localEvidence" });
const actualChain = BigInt(await ethers.provider.send("eth_chainId", []));
assert.equal(actualChain, live ? 11155111n : 31337n, "Wrong chain: refusing deployment");
const [owner, localBorrower, localO] = await ethers.getSigners();
const borrower = ethers.getAddress(live ? (process.env.DEMO_BORROWER_ADDRESS ?? "") : localBorrower.address);
const ownFunds = ethers.getAddress(live ? (process.env.DEMO_O_ADDRESS ?? "") : localO.address);
assert.ok(borrower !== ethers.ZeroAddress && ownFunds !== ethers.ZeroAddress);
assert.equal(new Set([owner.address, borrower, ownFunds]).size, 3, "Use three separate demo addresses");
const initialEth = await ethers.provider.getBalance(owner.address);
assert.ok(initialEth > 0n, "Deployer needs Sepolia test ETH for gas");
// Planning reserve, not a guaranteed fee or a spending cap. Rehearsal used
// 7,252,453 gas; allow 2x and budget at least 1 gwei despite very low RPC quotes.
const fees = await ethers.provider.getFeeData();
const quotedFee = fees.maxFeePerGas ?? fees.gasPrice;
assert.ok(quotedFee !== null && quotedFee > 0n, "Cannot obtain a positive gas fee quote");
const planningFee = quotedFee > 1_000_000_000n ? quotedFee : 1_000_000_000n;
const planningReserve = 14_504_906n * planningFee;
console.log(`Deployer balance: ${ethers.formatEther(initialEth)} ETH`);
console.log(`Planning reserve: ${ethers.formatEther(planningReserve)} ETH (2x rehearsal gas; minimum planning fee 1 gwei)`);
assert.ok(initialEth >= planningReserve, "Insufficient planning reserve; no deployment transaction sent");
if (process.env.DEPLOY_CHECK_ONLY === "1") {
  console.log("Budget check passed. No transaction sent. Fees can change before deployment.");
  process.exit(0);
}
const dir = path.resolve("deployments", `${live ? "sepolia" : "rehearsal"}-${new Date().toISOString().replace(/[:.]/g, "-")}`);
await mkdir(path.join(dir, "abi"), { recursive: true });
const json = (v: unknown) => JSON.stringify(v, (_, x) => typeof x === "bigint" ? x.toString() : x, 2);
const deployed: Record<string, { address: string; abi: string; bytecodeSha256: string }> = {};
type TxEntry = { label: string; hash: string; explorer: string | null; status: string; receipt?: unknown };
const transactions: TxEntry[] = [];
const manifest = {
  status: "in_progress", network: live ? "Sepolia" : "LOCAL REHEARSAL — NOT Sepolia",
  chainId: actualChain, createdAt: new Date().toISOString(),
  wallets: { deployer: owner.address, borrower, ownFunds },
  initialDeployerEthWei: initialEth, deployed, transactions,
  note: "Deployment/seed only; borrower has NOT borrowed or liquidated yet. No private keys or RPC URL exported.",
};
const save = () => writeFile(path.join(dir, "manifest.json"), json(manifest));
await save();
async function confirmed(label: string, txPromise: Promise<ContractTransactionResponse>) {
  const tx = await txPromise;
  const entry: TxEntry = { label, hash: tx.hash, explorer: live ? `https://sepolia.etherscan.io/tx/${tx.hash}` : null, status: "submitted" };
  transactions.push(entry);
  await save(); // Save hash BEFORE waiting: never silently retry pending transactions.
  const receipt = await tx.wait(1, 180_000);
  assert.ok(receipt);
  entry.receipt = receipt.toJSON();
  entry.status = receipt.status === 1 ? "confirmed" : "reverted";
  await save();
  assert.equal(receipt.status, 1, label);
  console.log(`Confirmed: ${label}`);
}
async function track(name: string, c: BaseContract) {
  const artifact = await artifacts.readArtifact(name);
  deployed[name] = { address: await c.getAddress(), abi: `abi/${name}.json`, bytecodeSha256: createHash("sha256").update(artifact.bytecode).digest("hex") };
  await writeFile(path.join(dir, "abi", `${name}.json`), json(artifact.abi));
  await save();
  const tx = c.deploymentTransaction(); assert.ok(tx);
  await confirmed(`deploy ${name}`, Promise.resolve(tx));
  assert.notEqual(await ethers.provider.getCode(await c.getAddress()), "0x");
}

try {
  await writeFile(path.join(dir, "build-inputs.json"), json({
    configSha256: createHash("sha256").update(await readFile("hardhat.config.ts")).digest("hex"),
    lockfileSha256: createHash("sha256").update(await readFile("package-lock.json")).digest("hex"),
    scriptSha256: createHash("sha256").update(await readFile("scripts/deploy-sepolia.ts")).digest("hex"),
    evmVersion: "paris", compiler: "0.8.34",
  }));
  const usdc = await ethers.deployContract("MockUSDC"); await track("MockUSDC", usdc);
  const weth = await ethers.deployContract("MockWETH"); await track("MockWETH", weth);
  const oracle = await ethers.deployContract("MockOracle", [1800n * 10n ** 8n]); await track("MockOracle", oracle);
  const amm = await ethers.deployContract("MockAMM", [usdc.target, weth.target]); await track("MockAMM", amm);
  const pool = await ethers.deployContract("CollateralFundingPool", [usdc.target, weth.target, oracle.target]); await track("CollateralFundingPool", pool);
  const executor = await ethers.deployContract("LiquidationExecutor", [usdc.target, weth.target, oracle.target, amm.target]); await track("LiquidationExecutor", executor);
  const U = 10n ** 6n, W = 10n ** 18n, background = 54173817247553956295n;
  await confirmed("mint AMM USDC", usdc.mint(owner.address, 2_000_000n * U));
  await confirmed("mint seed collateral", weth.mint(owner.address, 1010n * W + background));
  await confirmed("approve AMM USDC", usdc.approve(amm.target, 2_000_000n * U));
  await confirmed("approve AMM WETH", weth.approve(amm.target, 1000n * W + background));
  await confirmed("seed AMM", amm.seed(1000n * W, 2_000_000n * U));
  const backgroundQuote = await amm.quote(background);
  await confirmed("S0 background swap", amm.swapExactWethForUsdc(background, backgroundQuote, owner.address));
  await confirmed("approve target collateral", weth.approve(executor.target, 10n * W));
  await confirmed("seed target loan", executor.seedPosition(10n * W, 15000n * U));
  await confirmed("seed Cb pool", usdc.mint(pool.target, 30000n * U));
  await confirmed("seed borrower USDC", usdc.mint(borrower, 1500n * U));
  await confirmed("seed borrower WETH", weth.mint(borrower, 15n * W));
  await confirmed("seed O wallet", usdc.mint(ownFunds, 10000n * U));
  await confirmed("open C01", executor.openOpportunity());
  assert.equal(await pool.availableLiquidity(), 30000n * U);
  assert.equal(await usdc.balanceOf(borrower), 1500n * U);
  assert.equal(await weth.balanceOf(borrower), 15n * W);
  assert.equal(await usdc.balanceOf(ownFunds), 10000n * U);
  assert.equal(await executor.healthFactor(), 960000000000000000n);
  const op = await executor.getOpportunity(1n);
  assert.ok(op.open);
  assert.equal(op.qUsdc, 7500n * U);
  await writeFile(path.join(dir, "frontend-config.json"), json({
    network: manifest.network, chainId: actualChain, contracts: deployed,
    wallets: manifest.wallets, explorerBaseUrl: live ? "https://sepolia.etherscan.io" : null,
    decimals: { USDC: 6, WETH: 18, oracle: 8 }, opportunityId: 1,
    usableOnPublicNetwork: live,
  }));
  manifest.status = "deployed_and_seeded";
  await save();
  console.log(`\n${live ? "SEPOLIA DEPLOYED" : "LOCAL REHEARSAL PASSED"}: ${transactions.length} transactions.\nOutput: ${dir}`);
} catch {
  manifest.status = "incomplete_check_receipts_before_retry";
  await save();
  console.error(`Deployment incomplete. Inspect ${dir}/manifest.json. Do not rerun blindly; pending hashes may confirm later.`);
  process.exitCode = 1;
}
