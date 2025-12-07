/**
 * Yeildin Protocol - Mainnet Initialization Script
 * 
 * This script initializes the protocol on Solana mainnet:
 * 1. Initialize AMM Config (index=0, ONE TIME ONLY)
 * 2. Initialize Pool State
 * 3. Update LP Token Metadata
 */

import * as anchor from "@coral-xyz/anchor";
import { Program, AnchorProvider, web3 } from "@coral-xyz/anchor";
import { TOKEN_2022_PROGRAM_ID, createInitializeMetadataPointerInstruction, createInitializeMintInstruction, TYPE_SIZE, LENGTH_SIZE, ExtensionType, getMintLen } from "@solana/spl-token";
import { Keypair, SystemProgram, SYSVAR_RENT_PUBKEY, PublicKey } from "@solana/web3.js";
import fs from "fs";
import path from "path";

// Load IDL
const idlPath = path.join(__dirname, "../target/idl/yeildin.json");
const idl = JSON.parse(fs.readFileSync(idlPath, "utf-8"));

// Program ID
const PROGRAM_ID = new PublicKey("8DVcjWUSBobmb4b3wdEksb9jwoxfUC55nzkky3u8s4qW");

// Configuration
const CONFIG = {
  rpcUrl: process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
  configIndex: 0, // ALWAYS use 0 - DO NOT CHANGE
  fees: {
    baseFeeRate: 300_000n,        // 0.03% (0.0003 * 1e9)
    protocolFeeRate: 100_000n,    // 0.01% (0.0001 * 1e9)
    fundFeeRate: 200_000n,        // 0.02% (0.0002 * 1e9)
    createPoolFee: 1_000_000_000n // 1 SOL in lamports
  },
  lpToken: {
    name: "Yeildin LP Token",
    symbol: "YLDLP",
    uri: "MTURI" // Placeholder metadata URI
  }
};

async function main() {
  console.log("🚀 Yeildin Protocol Mainnet Initialization\n");

  // Setup provider
  const connection = new web3.Connection(CONFIG.rpcUrl, "confirmed");
  const wallet = new anchor.Wallet(
    Keypair.fromSecretKey(
      Uint8Array.from(
        JSON.parse(fs.readFileSync(path.join(process.env.HOME!, ".config/solana/id.json"), "utf-8"))
      )
    )
  );
  
  const provider = new AnchorProvider(connection, wallet, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  anchor.setProvider(provider);

  const program = new Program(idl, provider);

  console.log("📋 Configuration:");
  console.log(`  Authority: ${wallet.publicKey.toString()}`);
  console.log(`  Program ID: ${PROGRAM_ID.toString()}`);
  console.log(`  Config Index: ${CONFIG.configIndex}`);
  console.log(`  Network: Mainnet (Shyft RPC)\n`);

  // Check balance
  const balance = await connection.getBalance(wallet.publicKey);
  console.log(`💰 Wallet Balance: ${(balance / web3.LAMPORTS_PER_SOL).toFixed(4)} SOL\n`);

  if (balance < 0.5 * web3.LAMPORTS_PER_SOL) {
    throw new Error("❌ Insufficient balance. Need at least 0.5 SOL for initialization");
  }

  // Derive PDAs
  const [ammConfig] = PublicKey.findProgramAddressSync(
    [Buffer.from("amm_config"), Buffer.from(new Uint16Array([CONFIG.configIndex]).buffer)],
    PROGRAM_ID
  );

  const [poolState] = PublicKey.findProgramAddressSync(
    [Buffer.from("unified_pool")],
    PROGRAM_ID
  );

  const [lpMint] = PublicKey.findProgramAddressSync(
    [Buffer.from("lp_mint")],
    PROGRAM_ID
  );

  console.log("📍 Derived PDAs:");
  console.log(`  AMM Config: ${ammConfig.toString()}`);
  console.log(`  Pool State: ${poolState.toString()}`);
  console.log(`  LP Mint: ${lpMint.toString()}\n`);

  // Check if already initialized
  try {
    const configAccount = await connection.getAccountInfo(ammConfig);
    if (configAccount) {
      console.log("⚠️  AMM Config already exists!");
      console.log("⚠️  Protocol has already been initialized.");
      console.log("⚠️  Skipping initialization to prevent duplicate config.\n");
      
      // Display existing accounts
      console.log("✅ Existing Accounts:");
      console.log(`  AMM Config: ${ammConfig.toString()}`);
      console.log(`  Pool State: ${poolState.toString()}`);
      console.log(`  LP Mint: ${lpMint.toString()}`);
      
      return;
    }
  } catch (e) {
    // Config doesn't exist, proceed with initialization
  }

  console.log("🔄 Step 1: Initializing Protocol...");
  
  try {
    const tx = await program.methods
      .initializeProtocol(
        CONFIG.configIndex,
        new anchor.BN(CONFIG.fees.baseFeeRate.toString()),
        new anchor.BN(CONFIG.fees.protocolFeeRate.toString()),
        new anchor.BN(CONFIG.fees.fundFeeRate.toString()),
        new anchor.BN(CONFIG.fees.createPoolFee.toString())
      )
      .accounts({
        authority: wallet.publicKey,
        ammConfig: ammConfig,
        poolState: poolState,
        lpMint: lpMint,
        tokenProgram: TOKEN_2022_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        rent: SYSVAR_RENT_PUBKEY,
      })
      .rpc();

    console.log("✅ Protocol initialized!");
    console.log(`  Transaction: ${tx}`);
    console.log(`  Explorer: https://solscan.io/tx/${tx}\n`);

    // Wait for confirmation
    await connection.confirmTransaction(tx, "confirmed");
    
    console.log("✅ Initialization Complete!\n");
    console.log("📝 Account Addresses:");
    console.log(`  AMM Config: ${ammConfig.toString()}`);
    console.log(`  Pool State: ${poolState.toString()}`);
    console.log(`  LP Mint: ${lpMint.toString()}`);

    // Save addresses for future use
    const addresses = {
      programId: PROGRAM_ID.toString(),
      ammConfig: ammConfig.toString(),
      poolState: poolState.toString(),
      lpMint: lpMint.toString(),
      authority: wallet.publicKey.toString(),
      network: "mainnet",
      initialized: new Date().toISOString(),
      configIndex: CONFIG.configIndex
    };

    const addressesPath = path.join(__dirname, "../.mainnet-accounts/addresses.json");
    fs.writeFileSync(addressesPath, JSON.stringify(addresses, null, 2));
    console.log(`\n💾 Addresses saved to: ${addressesPath}`);

    // Check final balance
    const finalBalance = await connection.getBalance(wallet.publicKey);
    const cost = (balance - finalBalance) / web3.LAMPORTS_PER_SOL;
    console.log(`\n💰 Initialization Cost: ${cost.toFixed(6)} SOL`);
    console.log(`💰 Remaining Balance: ${(finalBalance / web3.LAMPORTS_PER_SOL).toFixed(6)} SOL`);

  } catch (error: any) {
    console.error("❌ Initialization failed:");
    console.error(error);
    
    if (error.logs) {
      console.error("\n📋 Program Logs:");
      error.logs.forEach((log: string) => console.error(log));
    }
    
    throw error;
  }
}

main()
  .then(() => {
    console.log("\n✨ Script completed successfully");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\n💥 Script failed:", error);
    process.exit(1);
  });
