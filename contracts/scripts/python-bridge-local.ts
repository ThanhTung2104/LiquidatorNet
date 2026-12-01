import { artifacts, network } from "hardhat";
import { createInterface } from "node:readline";

// A single ephemeral EVM lives for the lifetime of this process. Python sends
// one JSON command per line and receives one JSON response per line.
const { ethers } = await network.create({ network: "localEvidence" });
const [owner, ...agents] = await ethers.getSigners();
const U = 10n ** 6n, W = 10n ** 18n;
const usdc = await ethers.deployContract("MockUSDC");
const weth = await ethers.deployContract("MockWETH");
const oracle = await ethers.deployContract("MockOracle", [1800n * 10n ** 8n]);
const amm = await ethers.deployContract("MockAMM", [usdc.target, weth.target]);
const pool = await ethers.deployContract("CollateralFundingPool", [usdc.target, weth.target, oracle.target]);
const executor = await ethers.deployContract("LiquidationExecutor", [usdc.target, weth.target, oracle.target, amm.target]);
async function send(tx: Promise<any>) { const receipt = await (await tx).wait(); if (!receipt || receipt.status !== 1) throw Error("transaction reverted"); return receipt; }
await send(usdc.mint(owner.address, 2_000_000n * U));
await send(weth.mint(owner.address, 1010n * W));
await send(usdc.approve(amm.target, ethers.MaxUint256));
await send(weth.approve(amm.target, ethers.MaxUint256));
await send(amm.seed(1000n * W, 2_000_000n * U));
await send(weth.approve(executor.target, 10n * W));
await send(executor.seedPosition(10n * W, 15_000n * U));
await send(usdc.mint(pool.target, 30_000n * U));
for (let i = 0; i < 3; i++) {
  await send(usdc.mint(agents[i].address, [10000n, 1500n, 500n][i] * U));
  await send(weth.mint(agents[i].address, [2n, 15n, 1n][i] * W));
  await send((usdc.connect(agents[i]) as any).approve(executor.target, ethers.MaxUint256));
  await send((usdc.connect(agents[i]) as any).approve(pool.target, ethers.MaxUint256));
  await send((weth.connect(agents[i]) as any).approve(pool.target, ethers.MaxUint256));
}
await send(executor.openOpportunity());
const id = await executor.activeId();
const op = await executor.getOpportunity(id);
const serialize = (v: unknown) => JSON.stringify(v, (_, x) => typeof x === "bigint" ? x.toString() : x);
function output(value: unknown) { process.stdout.write(serialize(value) + "\n"); }
async function state() {
  return { id, opportunity: await executor.getOpportunity(id), balances: await Promise.all(agents.slice(0, 3).map(a => usdc.balanceOf(a.address))),
    debts: await Promise.all(agents.slice(0, 3).map(async a => (await pool.getPosition(a.address))[1])),
    collateral: await Promise.all(agents.slice(0, 3).map(async a => (await pool.getPosition(a.address))[0].collateralWeth)),
    poolLiquidity: await pool.availableLiquidity(), targetDebt: await executor.debtUsdc() };
}
output({ ready: true, chainId: (await ethers.provider.getNetwork()).chainId, addresses: agents.slice(0, 3).map(a => a.address),
  contracts: { executor: executor.target, pool: pool.target }, q: op.qUsdc, initial: await state(),
  abi: { executor: (await artifacts.readArtifact("LiquidationExecutor")).abi, pool: (await artifacts.readArtifact("CollateralFundingPool")).abi } });
for await (const line of createInterface({ input: process.stdin })) {
  try {
    const cmd = JSON.parse(line);
    if (cmd.action === "state") { output({ ok: true, state: await state() }); continue; }
    if (!Number.isInteger(cmd.agent) || cmd.agent < 0 || cmd.agent > 2) throw Error("agent must be 0..2");
    const a = agents[cmd.agent];
    let tx;
    if (cmd.action === "deposit") tx = (pool.connect(a) as any).depositCollateral(BigInt(cmd.amount));
    else if (cmd.action === "borrow") tx = (pool.connect(a) as any).borrow(BigInt(cmd.amount));
    else if (cmd.action === "repay") tx = (pool.connect(a) as any).repay(ethers.MaxUint256);
    else if (cmd.action === "withdraw") tx = (pool.connect(a) as any).withdrawCollateral(BigInt(cmd.amount));
    else if (cmd.action === "liquidate") {
      const latest = await ethers.provider.getBlock("latest");
      tx = (executor.connect(a) as any).liquidateAndSwap(id, 0n, BigInt(latest!.timestamp + 600), { gasLimit: 1_000_000n });
    } else throw Error("unknown action");
    const pending = await tx;
    let receipt;
    try { receipt = await pending.wait(); } catch { receipt = await ethers.provider.getTransactionReceipt(pending.hash); }
    if (!receipt) throw Error("missing receipt");
    const events = receipt.logs.flatMap((log: any) => {
      const contract = [executor, pool].find(c => String(c.target).toLowerCase() === log.address.toLowerCase());
      if (!contract) return [];
      try { const parsed = contract.interface.parseLog(log); return parsed ? [{ name: parsed.name, args: [...parsed.args] }] : []; } catch { return []; }
    });
    output({ ok: receipt.status === 1, action: cmd.action, agent: cmd.agent, txHash: pending.hash,
      status: receipt.status, blockNumber: receipt.blockNumber, events, state: await state() });
  } catch (error) { output({ ok: false, error: String(error), state: await state() }); }
}
