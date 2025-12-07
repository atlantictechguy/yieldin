/**
 * Yeildin Protocol - Direct Mainnet Testing
 * Tests protocol functionality without external API dependencies
 */

import * as anchor from "@coral-xyz/anchor";
import { Program, AnchorProvider, web3 } from "@coral-xyz/anchor";
import { 
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountInstruction,
  createSyncNativeInstruction,
  NATIVE_MINT,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getMint,
  getAccount,
  createCloseAccountInstruction
} from "@solana/spl-token";
import { Keypair, SystemProgram, PublicKey, Transaction } from "@solana/web3.js";
import fs from "fs";
import path from "path";

const idlPath = path.join(__dirname, "../target/idl/yeildin.json");
const addressesPath = path.join(__dirname, "../.mainnet-accounts/addresses.json");

const idl = JSON.parse(fs.readFileSync(idlPath, "utf-8"));
const addresses = JSON.parse(fs.readFileSync(addressesPath, "utf-8"));

const PROGRAM_ID = new PublicKey(addresses.programId);
const AMM_CONFIG = new PublicKey(addresses.ammConfig);
const POOL_STATE = new PublicKey(addresses.poolState);
const LP_MINT = new PublicKey(addresses.lpMint);
const PYTH_SOL_USD = new PublicKey("H6ARHf6YXhGYeQfUzQNGk6rDNnLBQKrenN712K4AQJEG");

const TOKEN_2022_PROGRAM_ID = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
  console.log("🚀 Yeildin Protocol - Direct Mainnet Testing\n");
  console.log("=" .repeat(80) + "\n");
  
  const rpcUrl = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
  const connection = new web3.Connection(rpcUrl, "confirmed");
  const wallet = new anchor.Wallet(
    Keypair.fromSecretKey(
      Uint8Array.from(JSON.parse(fs.readFileSync(path.join(process.env.HOME!, ".config/solana/id.json"), "utf-8")))
    )
  );
  
  const provider = new AnchorProvider(connection, wallet, { commitment: "confirmed" });
  anchor.setProvider(provider);
  const program = new Program(idl, provider);
  
  const startBalance = await connection.getBalance(wallet.publicKey);
  console.log(`💰 Starting Balance: ${(startBalance / web3.LAMPORTS_PER_SOL).toFixed(6)} SOL\n`);
  
  // Test with Wrapped SOL (native mint)
  const tokenMint = NATIVE_MINT;
  console.log("📝 Testing with Wrapped SOL (Native Mint)");
  console.log(`  Mint: ${tokenMint.toString()}\n`);
  
  // Step 1: Create wrapped SOL account and wrap 0.02 SOL
  console.log("🔄 Step 1: Wrapping 0.02 SOL");
  const wsolAccount = getAssociatedTokenAddressSync(tokenMint, wallet.publicKey, false, TOKEN_PROGRAM_ID);
  
  let wsolBalance = 0n;
  try {
    const account = await getAccount(connection, wsolAccount, "confirmed", TOKEN_PROGRAM_ID);
    wsolBalance = account.amount;
    console.log(`  ℹ️  Wrapped SOL account exists with balance: ${Number(wsolBalance) / 1e9} SOL`);
  } catch (e) {
    console.log(`  ℹ️  Creating wrapped SOL account...`);
  }
  
  const wrapTx = new Transaction();
  
  // Create ATA if needed
  try {
    await getAccount(connection, wsolAccount, "confirmed", TOKEN_PROGRAM_ID);
  } catch (e) {
    wrapTx.add(
      createAssociatedTokenAccountInstruction(
        wallet.publicKey,
        wsolAccount,
        wallet.publicKey,
        tokenMint,
        TOKEN_PROGRAM_ID,
        ASSOCIATED_TOKEN_PROGRAM_ID
      )
    );
  }
  
  // Transfer 0.02 SOL to the account
  wrapTx.add(
    SystemProgram.transfer({
      fromPubkey: wallet.publicKey,
      toPubkey: wsolAccount,
      lamports: 20_000_000 // 0.02 SOL
    })
  );
  
  // Sync native (wraps the SOL)
  wrapTx.add(createSyncNativeInstruction(wsolAccount, TOKEN_PROGRAM_ID));
  
  const wrapSig = await web3.sendAndConfirmTransaction(connection, wrapTx, [wallet.payer]);
  console.log(`  ✅ Wrapped 0.02 SOL`);
  console.log(`    Tx: ${wrapSig}\n`);
  
  await sleep(2000);
  
  // Verify wrapped balance
  const wsolAccountData = await getAccount(connection, wsolAccount, "confirmed", TOKEN_PROGRAM_ID);
  console.log(`  💰 Wrapped SOL Balance: ${Number(wsolAccountData.amount) / 1e9} SOL\n`);
  
  // Step 2: Register wrapped SOL in protocol
  console.log("🔄 Step 2: Registering Wrapped SOL in Protocol");
  
  const [tokenConfig] = PublicKey.findProgramAddressSync(
    [Buffer.from("token_config"), tokenMint.toBuffer()],
    PROGRAM_ID
  );
  
  const [tokenVault] = PublicKey.findProgramAddressSync(
    [Buffer.from("token_vault"), tokenMint.toBuffer()],
    PROGRAM_ID
  );
  
  console.log(`  Token Config PDA: ${tokenConfig.toString()}`);
  console.log(`  Token Vault PDA: ${tokenVault.toString()}`);
  
  try {
    const configInfo = await connection.getAccountInfo(tokenConfig);
    if (configInfo) {
      console.log(`  ℹ️  Token already registered\n`);
    } else {
      const registerTx = await program.methods
        .createTokenConfig(0)
        .accounts({
          payer: wallet.publicKey,
          ammConfig: AMM_CONFIG,
          poolState: POOL_STATE,
          tokenConfig: tokenConfig,
          tokenMint: tokenMint,
          tokenVault: tokenVault,
          curveConfig: wallet.publicKey,
          quotePythPriceFeed: PYTH_SOL_USD,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
      
      console.log(`  ✅ Token registered!`);
      console.log(`    Tx: ${registerTx}\n`);
      await sleep(2000);
    }
  } catch (error: any) {
    console.log(`  ❌ Registration failed: ${error.message}\n`);
    return;
  }
  
  // Step 3: Deposit (50% of wrapped SOL)
  console.log("🔄 Step 3: Testing Deposit");
  
  const userLpAccount = getAssociatedTokenAddressSync(LP_MINT, wallet.publicKey, false, TOKEN_2022_PROGRAM_ID);
  
  const wsolBefore = await getAccount(connection, wsolAccount, "confirmed", TOKEN_PROGRAM_ID);
  const depositAmount = wsolBefore.amount / 2n;
  
  console.log(`  Depositing: ${Number(depositAmount) / 1e9} SOL`);
  
  // Create LP token account if needed
  const depositTx = new Transaction();
  try {
    await getAccount(connection, userLpAccount, "confirmed", TOKEN_2022_PROGRAM_ID);
  } catch (e) {
    depositTx.add(
      createAssociatedTokenAccountInstruction(
        wallet.publicKey,
        userLpAccount,
        wallet.publicKey,
        LP_MINT,
        TOKEN_2022_PROGRAM_ID,
        ASSOCIATED_TOKEN_PROGRAM_ID
      )
    );
  }
  
  try {
    const depositIx = await program.methods
      .deposit(new anchor.BN(depositAmount.toString()), new anchor.BN(1))
      .accounts({
        user: wallet.publicKey,
        ammConfig: AMM_CONFIG,
        poolState: POOL_STATE,
        tokenConfig: tokenConfig,
        tokenMint: tokenMint,
        tokenVault: tokenVault,
        userTokenAccount: wsolAccount,
        lpMint: LP_MINT,
        userLpAccount: userLpAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        lpTokenProgram: TOKEN_2022_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
    
    depositTx.add(depositIx);
    const depositSig = await web3.sendAndConfirmTransaction(connection, depositTx, [wallet.payer]);
    
    console.log(`  ✅ Deposit successful!`);
    console.log(`    Tx: ${depositSig}`);
    
    const wsolAfter = await getAccount(connection, wsolAccount, "confirmed", TOKEN_PROGRAM_ID);
    const lpAfter = await getAccount(connection, userLpAccount, "confirmed", TOKEN_2022_PROGRAM_ID);
    const vaultAfter = await getAccount(connection, tokenVault, "confirmed", TOKEN_PROGRAM_ID);
    
    console.log(`\n  📊 State After Deposit:`);
    console.log(`    Wrapped SOL: ${Number(wsolBefore.amount) / 1e9} → ${Number(wsolAfter.amount) / 1e9} SOL`);
    console.log(`    LP Tokens: ${0} → ${Number(lpAfter.amount) / 1e6}`);
    console.log(`    Vault Balance: ${Number(vaultAfter.amount) / 1e9} SOL\n`);
    
    await sleep(2000);
    
    // Step 4: Withdraw (10% of LP tokens)
    console.log("🔄 Step 4: Testing Withdrawal");
    
    const withdrawAmount = lpAfter.amount / 10n;
    console.log(`  Withdrawing: ${Number(withdrawAmount) / 1e6} LP tokens`);
    
    const withdrawTx = await program.methods
      .withdraw(new anchor.BN(withdrawAmount.toString()), new anchor.BN(1))
      .accounts({
        user: wallet.publicKey,
        ammConfig: AMM_CONFIG,
        poolState: POOL_STATE,
        tokenConfig: tokenConfig,
        tokenMint: tokenMint,
        tokenVault: tokenVault,
        userTokenAccount: wsolAccount,
        lpMint: LP_MINT,
        userLpAccount: userLpAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        lpTokenProgram: TOKEN_2022_PROGRAM_ID,
      })
      .rpc();
    
    console.log(`  ✅ Withdrawal successful!`);
    console.log(`    Tx: ${withdrawTx}`);
    
    const wsolFinal = await getAccount(connection, wsolAccount, "confirmed", TOKEN_PROGRAM_ID);
    const lpFinal = await getAccount(connection, userLpAccount, "confirmed", TOKEN_2022_PROGRAM_ID);
    const vaultFinal = await getAccount(connection, tokenVault, "confirmed", TOKEN_PROGRAM_ID);
    
    console.log(`\n  📊 State After Withdrawal:`);
    console.log(`    Wrapped SOL: ${Number(wsolAfter.amount) / 1e9} → ${Number(wsolFinal.amount) / 1e9} SOL`);
    console.log(`    LP Tokens: ${Number(lpAfter.amount) / 1e6} → ${Number(lpFinal.amount) / 1e6}`);
    console.log(`    Vault Balance: ${Number(vaultFinal.amount) / 1e9} SOL\n`);
    
  } catch (error: any) {
    console.log(`  ❌ Deposit/Withdrawal failed: ${error.message}`);
    if (error.logs) {
      console.log(`\n  📋 Program Logs:`);
      error.logs.forEach((log: string) => console.log(`    ${log}`));
    }
  }
  
  console.log("=" .repeat(80) + "\n");
  
  // Final summary
  const finalBalance = await connection.getBalance(wallet.publicKey);
  const totalCost = (startBalance - finalBalance) / web3.LAMPORTS_PER_SOL;
  
  console.log("📊 Test Summary:");
  console.log(`  Total Cost: ${totalCost.toFixed(6)} SOL`);
  console.log(`  Final Balance: ${(finalBalance / web3.LAMPORTS_PER_SOL).toFixed(6)} SOL`);
  console.log(`\n  Solscan Links:`);
  console.log(`  Pool State: https://solscan.io/account/${POOL_STATE.toString()}`);
  console.log(`  Token Vault: https://solscan.io/account/${tokenVault.toString()}`);
  
  console.log("\n✅ Direct testing complete!");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n💥 Test failed:", error);
    process.exit(1);
  });
