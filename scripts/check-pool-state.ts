import * as anchor from "@coral-xyz/anchor";
import { Connection, PublicKey } from "@solana/web3.js";
import fs from "fs";
import path from "path";

const addresses = JSON.parse(fs.readFileSync(path.join(__dirname, "../.mainnet-accounts/addresses.json"), "utf-8"));

const POOL_STATE = new PublicKey(addresses.poolState);
const AMM_CONFIG = new PublicKey(addresses.ammConfig);

async function main() {
  // Use environment variable for RPC endpoint
  const rpcUrl = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
  const connection = new Connection(rpcUrl);

  console.log("📊 Yeildin Protocol State Check\n");
  console.log("=".repeat(80) + "\n");

  // Fetch AMM Config account data
  const ammConfigAccount = await connection.getAccountInfo(AMM_CONFIG);
  if (!ammConfigAccount) {
    console.error("❌ AMM Config account not found");
    return;
  }

  // Parse AMM Config (skip 8-byte discriminator)
  const ammData = ammConfigAccount.data.slice(8);
  // Structure (from state/amm_config.rs):
  // index(2) + owner(32) + protocol_fee_destination(32) + fund_fee_destination(32) + base_fee_rate(8) + protocol_fee_rate(8) + fund_fee_rate(8) + create_pool_fee(8) + disable_protocol(1) + padding(7)
  const baseFeeRate = ammData.readBigUInt64LE(98); // offset: 2 + 32 + 32 + 32 = 98
  const protocolFeeRate = ammData.readBigUInt64LE(106); // offset: 98 + 8 = 106
  const fundFeeRate = ammData.readBigUInt64LE(114); // offset: 106 + 8 = 114
  
  console.log("💰 AMM Config:");
  console.log(`  Base Fee Rate: ${baseFeeRate} (${Number(baseFeeRate) / 1_000_000}%)`);
  console.log(`  Protocol Fee Rate: ${protocolFeeRate} basis points`);
  console.log(`  Fund Fee Rate: ${fundFeeRate} basis points`);
  console.log();

  // Fetch Pool State account data
  const poolStateAccount = await connection.getAccountInfo(POOL_STATE);
  if (!poolStateAccount) {
    console.error("❌ Pool State account not found");
    return;
  }

  // Parse Pool State (skip 8-byte discriminator)
  const poolData = poolStateAccount.data.slice(8);
  // Structure: bump(1) + _padding1(7) + amm_config(32) + lp_mint(32) + lp_supply(8) + internal_virtual_lp_supply(16) + total_tokens_registered(8) + last_fee_update_timestamp(8) + current_fee_multiplier(8) + max_fee_multiplier(8) + ...
  const bump = poolData.readUInt8(0);
  const lpSupply = poolData.readBigUInt64LE(72);
  const internalVirtualLpSupply = poolData.readBigUInt64LE(80); // Read as u128 but only first 64 bits for display
  const totalTokensRegistered = poolData.readBigUInt64LE(96);
  const lastFeeUpdateTimestamp = poolData.readBigInt64LE(104);
  const currentFeeMultiplier = poolData.readBigUInt64LE(112);
  const maxFeeMultiplier = poolData.readBigUInt64LE(120);
  
  console.log("🏊 Pool State:");
  console.log(`  Bump: ${bump}`);
  console.log(`  LP Supply: ${lpSupply} (${Number(lpSupply) / 1_000_000} tokens with 6 decimals)`);
  console.log(`  Internal Virtual LP Supply: ${internalVirtualLpSupply}`);
  console.log(`  Total Tokens Registered: ${totalTokensRegistered}`);
  console.log(`  Last Fee Update: ${new Date(Number(lastFeeUpdateTimestamp) * 1000).toISOString()}`);
  console.log(`  Current Fee Multiplier: ${currentFeeMultiplier} (${Number(currentFeeMultiplier) / 1_000_000}x)`);
  console.log(`  Max Fee Multiplier: ${maxFeeMultiplier} (${Number(maxFeeMultiplier) / 1_000_000}x)`);
  console.log();

  // Calculate current effective fee
  const effectiveFeeRate = (Number(baseFeeRate) * Number(currentFeeMultiplier)) / 1_000_000;
  const effectiveFeePercent = effectiveFeeRate / 1_000_000 * 100;
  
  console.log("📈 Current Effective Fee:");
  console.log(`  Rate: ${effectiveFeeRate} (${effectiveFeePercent.toFixed(6)}%)`);
  console.log(`  Could exceed 100%: ${effectiveFeePercent > 100 ? "YES ⚠️" : "NO ✅"}`);
  console.log();

  // Calculate redemption rate
  if (lpSupply > 0n) {
    const redemptionRate = (internalVirtualLpSupply * 1_000_000n) / lpSupply;
    console.log("💱 Redemption Rate:");
    console.log(`  Rate: ${redemptionRate} (${Number(redemptionRate) / 1_000_000} virtual LP per 1 actual LP token)`);
    console.log();
  }
  
  // Fee multiplier growth analysis
  console.log("🔬 Fee Multiplier Analysis:");
  const initialMultiplier = 1_000_000;
  const growthFactor = Number(currentFeeMultiplier) / initialMultiplier;
  console.log(`  Growth from initial 1x: ${growthFactor.toFixed(2)}x`);
  
  // Estimate number of 3x operations to reach current multiplier
  if (growthFactor > 1) {
    const estimatedOps = Math.log(growthFactor) / Math.log(3);
    console.log(`  Estimated withdraw/swap operations: ~${Math.round(estimatedOps)} (if all 3x increases)`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Error:", error);
    process.exit(1);
  });
