/**
 * Test Reset Fee Multiplier
 * 
 * Simple test to verify the reset_fee_multiplier admin function works.
 */

import * as anchor from "@coral-xyz/anchor";
import { PublicKey, SYSVAR_CLOCK_PUBKEY } from "@solana/web3.js";
import fs from "fs";
import path from "path";

const idlPath = path.join(__dirname, "../target/idl/yeildin.json");
const addressesPath = path.join(__dirname, "../.mainnet-accounts/addresses.json");

const idl = JSON.parse(fs.readFileSync(idlPath, "utf-8"));
const addresses = JSON.parse(fs.readFileSync(addressesPath, "utf-8"));

const PROGRAM_ID = new PublicKey(addresses.programId);
const AMM_CONFIG = new PublicKey(addresses.ammConfig);
const POOL_STATE = new PublicKey(addresses.poolState);

async function main() {
  const connection = new anchor.web3.Connection("https://api.mainnet-beta.solana.com");
  const wallet = anchor.Wallet.local();
  const provider = new anchor.AnchorProvider(connection, wallet, { commitment: "confirmed" });
  const program = new anchor.Program(idl as anchor.Idl, provider);

  console.log("Testing reset_fee_multiplier...\n");

  // Check current multiplier
  const poolStateAccount = await connection.getAccountInfo(POOL_STATE);
  if (!poolStateAccount) {
    console.error("Pool State account not found");
    return;
  }

  const poolData = poolStateAccount.data.slice(8);
  const beforeMultiplier = Number(poolData.readBigUInt64LE(80)) / 1_000_000;
  console.log(`Before: ${beforeMultiplier}x`);

  // Call reset
  console.log("\nCalling reset_fee_multiplier...");
  const tx = await program.methods
    .resetFeeMultiplier()
    .accounts({
      owner: wallet.publicKey,
      ammConfig: AMM_CONFIG,
      poolState: POOL_STATE,
      clock: SYSVAR_CLOCK_PUBKEY,
    })
    .rpc();

  console.log(`Transaction: ${tx}`);
  await connection.confirmTransaction(tx, "confirmed");

  // Check after
  const newPoolStateAccount = await connection.getAccountInfo(POOL_STATE);
  if (newPoolStateAccount) {
    const newPoolData = newPoolStateAccount.data.slice(8);
    const afterMultiplier = Number(newPoolData.readBigUInt64LE(80)) / 1_000_000;
    console.log(`After: ${afterMultiplier}x`);
    
    if (afterMultiplier === 1.0) {
      console.log("\n✅ Success! Fee multiplier reset to 1x");
    } else {
      console.log(`\n⚠️  Warning: Expected 1x, got ${afterMultiplier}x`);
    }
  }
}

main().catch(console.error);
