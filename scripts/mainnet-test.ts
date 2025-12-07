/**
 * Yeildin Protocol - Mainnet Testing Suite
 * 
 * Tests all protocol functionality on mainnet with real tokens
 */

import * as anchor from "@coral-xyz/anchor";
import { Program, AnchorProvider, web3 } from "@coral-xyz/anchor";
import { 
  TOKEN_2022_PROGRAM_ID, 
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountInstruction,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getMint
} from "@solana/spl-token";
import { Keypair, SystemProgram, PublicKey, Transaction } from "@solana/web3.js";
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
const LP_MINT = new PublicKey(addresses.lpMint);

// Well-known mainnet tokens for testing
const TEST_TOKENS = {
  USDC: new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"),
  USDT: new PublicKey("Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"),
  SOL: new PublicKey("So11111111111111111111111111111111111111112"), // Wrapped SOL
};

// Pyth Oracle Price Feeds (Mainnet)
const PYTH_ORACLES = {
  SOL_USD: new PublicKey("H6ARHf6YXhGYeQfUzQNGk6rDNnLBQKrenN712K4AQJEG"),
  USDC_USD: new PublicKey("Gnt27xtC473ZT2Mw5u8wZ68Z3gULkSTb5DuxJy7eJotD"),
  USDT_USD: new PublicKey("3vxLXJqLqF3JG5TCbYycbKWRBbCJQLxQmBGCkyqEEefL"),
};

async function main() {
  console.log("🧪 Yeildin Protocol - Mainnet Testing Suite\n");

  // Setup provider
  const rpcUrl = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
  const connection = new web3.Connection(
    rpcUrl,
    "confirmed"
  );
  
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

  console.log("📋 Test Configuration:");
  console.log(`  Authority: ${wallet.publicKey.toString()}`);
  console.log(`  Program ID: ${PROGRAM_ID.toString()}`);
  console.log(`  AMM Config: ${AMM_CONFIG.toString()}`);
  console.log(`  Pool State: ${POOL_STATE.toString()}`);
  console.log(`  LP Mint: ${LP_MINT.toString()}\n`);

  // Check balance
  const balance = await connection.getBalance(wallet.publicKey);
  console.log(`💰 Wallet Balance: ${(balance / web3.LAMPORTS_PER_SOL).toFixed(6)} SOL\n`);

  // Test 1: Verify Protocol Initialization
  console.log("📝 Test 1: Verify Protocol Initialization");
  try {
    const ammConfigAccountInfo = await connection.getAccountInfo(AMM_CONFIG);
    const poolStateAccountInfo = await connection.getAccountInfo(POOL_STATE);
    
    if (!ammConfigAccountInfo || !poolStateAccountInfo) {
      throw new Error("Protocol accounts not found!");
    }
    
    console.log("✅ AMM Config verified");
    console.log(`  Size: ${ammConfigAccountInfo.data.length} bytes`);
    console.log(`  Owner: ${ammConfigAccountInfo.owner.toString()}`);
    
    console.log("✅ Pool State verified");
    console.log(`  Size: ${poolStateAccountInfo.data.length} bytes`);
    console.log(`  Owner: ${poolStateAccountInfo.owner.toString()}`);
    
    // Check LP mint
    const lpMintInfo = await getMint(connection, LP_MINT, "confirmed", TOKEN_2022_PROGRAM_ID);
    console.log("✅ LP Mint verified");
    console.log(`  Decimals: ${lpMintInfo.decimals}`);
    console.log(`  Supply: ${lpMintInfo.supply.toString()}`);
    console.log(`  Mint Authority: ${lpMintInfo.mintAuthority?.toString()}`);
    
  } catch (error) {
    console.error("❌ Verification failed:", error);
    throw error;
  }

  console.log("\n" + "=".repeat(80) + "\n");

  // Test 2: Create Token Config for Wrapped SOL
  console.log("📝 Test 2: Register Wrapped SOL Token");
  
  const tokenMint = TEST_TOKENS.SOL;
  const [tokenConfig] = PublicKey.findProgramAddressSync(
    [Buffer.from("token_config"), tokenMint.toBuffer()],
    PROGRAM_ID
  );
  
  const [tokenVault] = PublicKey.findProgramAddressSync(
    [Buffer.from("token_vault"), tokenMint.toBuffer()],
    PROGRAM_ID
  );

  console.log(`  Token Mint: ${tokenMint.toString()}`);
  console.log(`  Token Config PDA: ${tokenConfig.toString()}`);
  console.log(`  Token Vault PDA: ${tokenVault.toString()}`);

  try {
    // Check if already registered
    let configExists = false;
    try {
      await connection.getAccountInfo(tokenConfig);
      configExists = true;
      console.log("  ⚠️  Token already registered, skipping...");
    } catch (e) {
      // Token not registered yet
    }

    if (!configExists) {
      console.log("  🔄 Creating token config...");
      
      // Get token mint info to get decimals
      const mintInfo = await getMint(connection, tokenMint, "confirmed", TOKEN_PROGRAM_ID);
      
      const tx = await program.methods
        .createTokenConfig(0) // curve_type: 0 = Pump.fun style
        .accounts({
          payer: wallet.publicKey,
          ammConfig: AMM_CONFIG,
          poolState: POOL_STATE,
          tokenConfig: tokenConfig,
          tokenMint: tokenMint,
          tokenVault: tokenVault,
          curveConfig: wallet.publicKey, // Placeholder for now
          quotePythPriceFeed: PYTH_ORACLES.SOL_USD,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      console.log(`  ✅ Token registered!`);
      console.log(`  Transaction: ${tx}`);
      console.log(`  Explorer: https://solscan.io/tx/${tx}`);
      
      await connection.confirmTransaction(tx, "confirmed");
    }

    // Verify token config
    const tokenConfigAccountInfo = await connection.getAccountInfo(tokenConfig);
    if (tokenConfigAccountInfo) {
      console.log("  ✅ Token Config verified");
      console.log(`    Size: ${tokenConfigAccountInfo.data.length} bytes`);
      console.log(`    Owner: ${tokenConfigAccountInfo.owner.toString()}`);
    }

  } catch (error: any) {
    console.error("  ❌ Token registration failed:", error);
    if (error.logs) {
      console.error("\n  📋 Program Logs:");
      error.logs.forEach((log: string) => console.error("    " + log));
    }
  }

  console.log("\n" + "=".repeat(80) + "\n");

  // Test 3: Check Pool Status
  console.log("📝 Test 3: Verify Pool Status");
  try {
    const poolStateAccountInfo = await connection.getAccountInfo(POOL_STATE);
    
    if (!poolStateAccountInfo) {
      throw new Error("Pool state account not found");
    }
    
    console.log("  ✅ Pool State Account:");
    console.log(`    Size: ${poolStateAccountInfo.data.length} bytes`);
    console.log(`    Owner: ${poolStateAccountInfo.owner.toString()}`);
    console.log(`    Lamports: ${(poolStateAccountInfo.lamports / web3.LAMPORTS_PER_SOL).toFixed(6)} SOL`);
    
  } catch (error) {
    console.error("  ❌ Status check failed:", error);
  }

  console.log("\n" + "=".repeat(80) + "\n");

  // Display summary
  const finalBalance = await connection.getBalance(wallet.publicKey);
  const totalCost = (balance - finalBalance) / web3.LAMPORTS_PER_SOL;
  
  console.log("📊 Testing Summary:");
  console.log(`  Total Cost: ${totalCost.toFixed(6)} SOL`);
  console.log(`  Remaining Balance: ${(finalBalance / web3.LAMPORTS_PER_SOL).toFixed(6)} SOL`);
  console.log(`\n  Program: https://solscan.io/account/${PROGRAM_ID.toString()}`);
  console.log(`  AMM Config: https://solscan.io/account/${AMM_CONFIG.toString()}`);
  console.log(`  Pool State: https://solscan.io/account/${POOL_STATE.toString()}`);
  console.log(`  LP Mint: https://solscan.io/account/${LP_MINT.toString()}`);
}

main()
  .then(() => {
    console.log("\n✨ All tests completed");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\n💥 Tests failed:", error);
    process.exit(1);
  });
