import assert from "node:assert/strict";
import { network } from "hardhat";

// Read-only: sends no transactions, prints no private key or RPC URL.
const { ethers } = await network.create({ network: "sepolia" });
assert.equal(BigInt(await ethers.provider.send("eth_chainId", [])), 11155111n, "Wrong chain");
const [deployer] = await ethers.getSigners();
const addresses = [deployer.address, process.env.DEMO_BORROWER_ADDRESS, process.env.DEMO_O_ADDRESS];
const names = ["Deployer", "Cb borrower", "O wallet"];
for (let i = 0; i < addresses.length; i++) {
  const value = addresses[i];
  if (!value) { console.log(`${names[i]}: public address not configured`); continue; }
  const address = ethers.getAddress(value);
  const balance = await ethers.provider.getBalance(address);
  console.log(`${names[i]}: ${address}; test ETH: ${ethers.formatEther(balance)}`);
}
const fee = await ethers.provider.getFeeData();
console.log(`Chain ID: 11155111; max fee estimate (wei/gas): ${fee.maxFeePerGas}`);
console.log("Read-only check complete. Positive ETH balance is not a guarantee of sufficient deployment budget.");
