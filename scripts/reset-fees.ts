/**
 * Reset Fee Multiplier - Admin Function
 * 
 * Resets the pool's fee multiplier back to 1x baseline.
 * This is an emergency admin function to recover from extreme fee growth.
 */

import * as anchor from "@coral-xyz/anchor";
import { PublicKey, SystemProgram, SYSVAR_CLOCK_PUBKEY } from "@solana/web3.js";
import fs from "fs";
import path from "path";

// Load IDL and addresses
const idlPath = path.join(__dirname, "../target/idl/yeildin.json");
const addressesPath = path.join(__dirname, "../.mainnet-accounts/addresses.json");

const idl = JSON.parse(fs.readFileSync(idlPath, "utf-8"));
const addresses = JSON.parse(fs.readFileSync(addressesPath, "utf-8"));

const PROGRAM_ID = new PublicKey(addresses.programId);
const AMM_CONFIG = new PublicKey(addresses.ammConfig);
const POOL_STATE = new PublicKey(addresses.poolState);

async function main() {
  console.log("🔧 Reset Fee Multiplier - Admin Function\n");
  console.log("=".repeat(80) + "\n");

  // Connect to mainnet
  const connection = new anchor.web3.Connection("https://api.mainnet-beta.solana.com");
  const wallet = anchor.Wallet.local();
  const provider = new anchor.AnchorProvider(connection, wallet, {
    commitment: "confirmed",
  });
  const program = new anchor.Program(idl as anchor.Idl, provider);

  console.log("📋 Configuration:");
  console.log(`  Program ID: ${PROGRAM_ID.toString()}`);
  console.log(`  AMM Config: ${AMM_CONFIG.toString()}`);
  console.log(`  Pool State: ${POOL_STATE.toString()}`);
  console.log(`  Admin: ${wallet.publicKey.toString()}`);
  console.log();

  // Check current state before reset
  console.log("📊 Checking current fee multiplier...");
  const poolStateAccount = await connection.getAccountInfo(POOL_STATE);
  if (!poolStateAccount) {
    console.error("❌ Pool State account not found");
    return;
  }

  // Parse current fee multiplier (skip 8-byte discriminator, offset 80)
  const poolData = poolStateAccount.data.slice(8);
  const currentMultiplier = poolData.readBigUInt64LE(80);
  const currentMultiplierX = Number(currentMultiplier) / 1_000_000;
  
  console.log(`  Current Fee Multiplier: ${currentMultiplier} (${currentMultiplierX}x)`);
  
  if (currentMultiplierX === 1.0) {
    console.log("\n✅ Fee multiplier is already at 1x baseline. No reset needed.");
    return;
  }

  console.log("\n⚠️  Fee multiplier is elevated and needs reset.");
  console.log(`  Will reset from ${currentMultiplierX}x to 1.0x\n`);

  // Ask for confirmation
  const readline = require("readline");
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const confirmed = await new Promise<boolean>((resolve) => {
    rl.question("Proceed with reset? (yes/no): ", (answer: string) => {
      rl.close();
      resolve(answer.toLowerCase() === "yes");
    });
  });

  if (!confirmed) {
    console.log("\n❌ Reset cancelled by user.");
    return;
  }

  console.log("\n🔄 Sending reset_fee_multiplier transaction...");

  try {
    const tx = await program.methods
      .resetFeeMultiplier()
      .accounts({
        owner: wallet.publicKey,
        ammConfig: AMM_CONFIG,
        poolState: POOL_STATE,
        clock: SYSVAR_CLOCK_PUBKEY,
      })
      .rpc();

    console.log("\n✅ Fee multiplier reset successfully!");
    console.log(`  Transaction: ${tx}`);
    console.log(`  Explorer: https://solscan.io/tx/${tx}`);

    // Wait for confirmation and check new state
    await connection.confirmTransaction(tx, "confirmed");
    
    console.log("\n🔍 Verifying new state...");
    const newPoolStateAccount = await connection.getAccountInfo(POOL_STATE);
    if (newPoolStateAccount) {
      const newPoolData = newPoolStateAccount.data.slice(8);
      const newMultiplier = newPoolData.readBigUInt64LE(80);
      const newMultiplierX = Number(newMultiplier) / 1_000_000;
      
      console.log(`  New Fee Multiplier: ${newMultiplier} (${newMultiplierX}x)`);
      
      if (newMultiplierX === 1.0) {
        console.log("\n✅ Verification successful - fee multiplier is now at baseline!");
      } else {
        console.log("\n⚠️  Warning: Fee multiplier is not at 1x. Check transaction logs.");
      }
    }

  } catch (error: any) {
    console.error("\n❌ Error resetting fee multiplier:");
    console.error(error);
    
    if (error.logs) {
      console.log("\nProgram Logs:");
      error.logs.forEach((log: string) => console.log("  " + log));
    }
  }

  console.log("\n" + "=".repeat(80));
  console.log("Done!\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
