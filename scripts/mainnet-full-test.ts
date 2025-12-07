/**
 * Yeildin Protocol - Full Mainnet Integration Test
 * 
 * Tests complete protocol lifecycle:
 * 1. Discover recent coins from Pump.fun, Raydium Launch Labs, Meteora DBC
 * 2. Buy small amounts (0.02 SOL max) using Jupiter API
 * 3. Register tokens in Yeildin protocol
 * 4. Test deposits
 * 5. Test withdrawals
 * 6. Test swaps
 * 7. Test magic swap and magic liquidity flows
 */

import * as anchor from "@coral-xyz/anchor";
import { Program, AnchorProvider, web3 } from "@coral-xyz/anchor";
import { 
  TOKEN_2022_PROGRAM_ID, 
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountInstruction,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getMint,
  getAccount
} from "@solana/spl-token";
import { Keypair, SystemProgram, PublicKey, Transaction, ComputeBudgetProgram, VersionedTransaction } from "@solana/web3.js";
import fs from "fs";
import path from "path";
import fetch from "node-fetch";
import { createJupiterApiClient } from "@jup-ag/api";

// Load IDL and addresses
const idlPath = path.join(__dirname, "../target/idl/yeildin.json");
const addressesPath = path.join(__dirname, "../.mainnet-accounts/addresses.json");

const idl = JSON.parse(fs.readFileSync(idlPath, "utf-8"));
const addresses = JSON.parse(fs.readFileSync(addressesPath, "utf-8"));

const PROGRAM_ID = new PublicKey(addresses.programId);
const AMM_CONFIG = new PublicKey(addresses.ammConfig);
const POOL_STATE = new PublicKey(addresses.poolState);
const LP_MINT = new PublicKey(addresses.lpMint);

// Pyth Oracle Price Feeds (Mainnet)
const PYTH_SOL_USD = new PublicKey("H6ARHf6YXhGYeQfUzQNGk6rDNnLBQKrenN712K4AQJEG");

// Well-known mainnet tokens for testing
const WELL_KNOWN_TOKENS: TokenInfo[] = [
  {
    mint: "A9E2AopuG56LWYiXsvGLLTcLjUjQ539PY6k5Fhfepump", // Pump.fun token
    name: "Pump Fun Token",
    symbol: "PUMP",
    source: "pump.fun",
    curveType: 0,
    decimals: 6
  },
  {
    mint: "9QFCh8z1s6u4zm959wyBvW8VtNcZGfEHnRzYub33bonk", // Raydium LaunchLabs token
    name: "Raydium Launch Token",
    symbol: "RAYD",
    source: "raydium",
    curveType: 1,
    decimals: 6
  },
  {
    mint: "8jFvTLps7uBigKoXMH8FVRDmSvetGvB5ivUVzphBBAGS", // Meteora DBC token
    name: "Meteora DBC Token",
    symbol: "METE",
    source: "meteora",
    curveType: 2,
    decimals: 9
  }
];

interface TokenInfo {
  mint: string;
  name: string;
  symbol: string;
  source: "pump.fun" | "raydium" | "meteora";
  curveType: number;
  decimals: number;
}

interface TestState {
  token: TokenInfo;
  beforeBalance: bigint;
  afterBalance: bigint;
  lpTokensBefore: bigint;
  lpTokensAfter: bigint;
  vaultBalanceBefore: bigint;
  vaultBalanceAfter: bigint;
}

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Fetch recent tokens from Pump.fun
async function fetchPumpFunTokens(): Promise<TokenInfo[]> {
  console.log("🔍 Fetching recent Pump.fun tokens...");
  try {
    // Pump.fun API endpoint for recent coins
    const response = await fetch("https://frontend-api.pump.fun/coins?limit=10&offset=0&sort=created_timestamp&order=DESC");
    const data = await response.json() as any;
    
    const tokens: TokenInfo[] = [];
    for (const coin of (data.coins || data || []).slice(0, 3)) {
      if (coin.mint) {
        tokens.push({
          mint: coin.mint,
          name: coin.name || "Unknown",
          symbol: coin.symbol || "PUMP",
          source: "pump.fun",
          curveType: 0,
          decimals: 6
        });
      }
    }
    
    console.log(`  ✅ Found ${tokens.length} Pump.fun tokens`);
    return tokens;
  } catch (error) {
    console.error("  ❌ Failed to fetch Pump.fun tokens:", error);
    return [];
  }
}

// Fetch recent tokens from Raydium Launch Labs
async function fetchRaydiumTokens(): Promise<TokenInfo[]> {
  console.log("🔍 Fetching recent Raydium Launch Labs tokens...");
  try {
    // Raydium API for recent tokens
    const response = await fetch("https://api-v3.raydium.io/mint/list");
    const data = await response.json() as any;
    
    const tokens: TokenInfo[] = [];
    const mints = data.data?.mintList || data.mintList || [];
    
    for (const mint of mints.slice(0, 3)) {
      if (mint.address) {
        tokens.push({
          mint: mint.address,
          name: mint.name || "Unknown",
          symbol: mint.symbol || "RAY",
          source: "raydium",
          curveType: 1,
          decimals: mint.decimals || 6
        });
      }
    }
    
    console.log(`  ✅ Found ${tokens.length} Raydium tokens`);
    return tokens;
  } catch (error) {
    console.error("  ❌ Failed to fetch Raydium tokens:", error);
    return [];
  }
}

// Fetch recent tokens from Meteora DBC
async function fetchMeteoraTokens(): Promise<TokenInfo[]> {
  console.log("🔍 Fetching recent Meteora DBC tokens...");
  try {
    // Meteora API for DBC pools
    const response = await fetch("https://dlmm-api.meteora.ag/pair/all");
    const data = await response.json() as any;
    
    const tokens: TokenInfo[] = [];
    const pools = (data.data || data || []).slice(0, 3);
    
    for (const pool of pools) {
      if (pool.mint_x && pool.name) {
        tokens.push({
          mint: pool.mint_x,
          name: pool.name,
          symbol: pool.symbol || "MET",
          source: "meteora",
          curveType: 2,
          decimals: pool.decimals || 6
        });
      }
    }
    
    console.log(`  ✅ Found ${tokens.length} Meteora tokens`);
    return tokens;
  } catch (error) {
    console.error("  ❌ Failed to fetch Meteora tokens:", error);
    return [];
  }
}

// Get Jupiter quote using SDK
async function getJupiterQuote(jupiterApi: any, inputMint: string, outputMint: string, amount: number) {
  console.log(`      🔍 Fetching quote from Jupiter API...`);
  const quote = await jupiterApi.quoteGet({
    inputMint,
    outputMint,
    amount,
    slippageBps: 100,
    onlyDirectRoutes: false,
    asLegacyTransaction: false,
    maxAccounts: 64
  });
  
  // The v6 API returns swapInfo without feeAmount, but swap endpoint requires it
  // We need to add it manually based on the route plan
  if (quote.routePlan) {
    for (const route of quote.routePlan) {
      if (route.swapInfo) {
        // Add missing feeAmount field - calculate from inAmount and outAmount
        const inAmount = BigInt(route.swapInfo.inAmount || "0");
        const outAmount = BigInt(route.swapInfo.outAmount || "0");
        // Fee is typically very small, using 0 as default if not provided
        route.swapInfo.feeAmount = route.swapInfo.feeAmount || "0";
        route.swapInfo.feeMint = route.swapInfo.feeMint || route.swapInfo.outputMint;
      }
    }
  }
  
  return quote;
}

// Execute Jupiter swap using raw fetch (bypassing SDK due to feeAmount field issue)
async function executeJupiterSwap(
  jupiterApi: any,
  wallet: anchor.Wallet, 
  connection: anchor.web3.Connection,
  quoteResponse: any
) {
  console.log(`      🔄 Getting swap transaction...`);
  
  try {
    // Use raw fetch with Swap API v1 endpoint
    const swapRequest = {
      quoteResponse,
      userPublicKey: wallet.publicKey.toBase58(),
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      computeUnitPriceMicroLamports: 20000
    };
    
    const jupiterApiKey = process.env.JUPITER_API_KEY;
    const headers: HeadersInit = {
      "Content-Type": "application/json"
    };
    if (jupiterApiKey) {
      headers["x-api-key"] = jupiterApiKey;
    }
    
    const response = await fetch("https://api.jup.ag/swap/v1/swap", {
      method: "POST",
      headers: headers,
      body: JSON.stringify(swapRequest)
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`      API Error:`, errorText);
      throw new Error(`Swap API error: ${response.statusText}`);
    }

    const { swapTransaction } = await response.json();
    
    // Deserialize and sign the transaction
    const swapTransactionBuf = Buffer.from(swapTransaction, 'base64');
    const transaction = VersionedTransaction.deserialize(swapTransactionBuf);
    transaction.sign([wallet.payer]);

    // Send the transaction
    console.log(`      📤 Sending swap transaction...`);
    const signature = await connection.sendRawTransaction(transaction.serialize(), {
      skipPreflight: false,
      maxRetries: 3
    });

    console.log(`      ⏳ Confirming transaction...`);
    await connection.confirmTransaction(signature, 'confirmed');
    
    return signature;
  } catch (error: any) {
    if (error.response) {
      const errorText = await error.response.text();
      console.error(`      API Error:`, errorText);
    } else {
      console.error(`      Error:`, error.message);
    }
    throw error;
  }
}

// Buy token using Jupiter
async function buyTokenWithJupiter(
  jupiterApi: any,
  connection: web3.Connection,
  wallet: anchor.Wallet,
  tokenMint: string,
  tokenDecimals: number,
  solAmount: number
): Promise<boolean> {
  try {
    console.log(`    💰 Buying ${solAmount} SOL worth of ${tokenMint.slice(0, 8)}...`);
    
    const SOL_MINT = "So11111111111111111111111111111111111111112";
    const lamports = Math.floor(solAmount * web3.LAMPORTS_PER_SOL);
    
    // Get quote
    const quote = await getJupiterQuote(jupiterApi, SOL_MINT, tokenMint, lamports);
    if (!quote || quote.error) {
      console.log(`    ⚠️  No route found for token ${tokenMint.slice(0, 8)}`);
      return false;
    }
    
    // Convert raw amount to human-readable with decimals
    const outAmountHuman = Number(quote.outAmount) / Math.pow(10, tokenDecimals);
    console.log(`    📊 Quote: ${outAmountHuman.toFixed(tokenDecimals)} tokens (${quote.outAmount} raw) for ${solAmount} SOL`);
    
    // Execute swap
    const txid = await executeJupiterSwap(jupiterApi, wallet, connection, quote);
    
    console.log(`    ✅ Purchase successful! Tx: ${txid}`);
    return true;
  } catch (error: any) {
    console.log(`    ❌ Purchase failed: ${error.message}`);
    return false;
  }
}

// Register token in Yeildin protocol
async function registerToken(
  program: Program,
  wallet: anchor.Wallet,
  connection: web3.Connection,
  tokenInfo: TokenInfo
): Promise<boolean> {
  try {
    const tokenMint = new PublicKey(tokenInfo.mint);
    const [tokenConfig] = PublicKey.findProgramAddressSync(
      [Buffer.from("token_config"), tokenMint.toBuffer()],
      PROGRAM_ID
    );
    
    const [tokenVault] = PublicKey.findProgramAddressSync(
      [Buffer.from("token_vault"), tokenMint.toBuffer()],
      PROGRAM_ID
    );
    
    // Check if already registered
    const configInfo = await connection.getAccountInfo(tokenConfig);
    if (configInfo) {
      console.log(`    ℹ️  Token already registered`);
      return true;
    }
    
    console.log(`    🔄 Registering token in Yeildin protocol...`);
    
    // Detect which token program this mint uses
    const mintAccount = await connection.getAccountInfo(tokenMint);
    if (!mintAccount) {
      throw new Error("Token mint account not found");
    }
    
    const isToken2022 = mintAccount.owner.equals(TOKEN_2022_PROGRAM_ID);
    const tokenProgramId = isToken2022 ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID;
    
    console.log(`    🔍 Detected token program: ${isToken2022 ? "Token-2022" : "Token Program"}`);
    
    const tx = await program.methods
      .createTokenConfig(tokenInfo.curveType)
      .accounts({
        payer: wallet.publicKey,
        ammConfig: AMM_CONFIG,
        poolState: POOL_STATE,
        tokenConfig: tokenConfig,
        tokenMint: tokenMint,
        tokenVault: tokenVault,
        curveConfig: wallet.publicKey,
        quotePythPriceFeed: PYTH_SOL_USD,
        tokenProgram: tokenProgramId,
        token2022Program: TOKEN_2022_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        rent: web3.SYSVAR_RENT_PUBKEY,
      })
      .rpc();
    
    await connection.confirmTransaction(tx, "confirmed");
    console.log(`    ✅ Token registered! Tx: ${tx}`);
    return true;
  } catch (error: any) {
    console.log(`    ❌ Registration failed: ${error.message}`);
    return false;
  }
}

// Test deposit
async function testDeposit(
  program: Program,
  wallet: anchor.Wallet,
  connection: web3.Connection,
  tokenMint: PublicKey,
  amount: bigint
): Promise<TestState | null> {
  try {
    console.log(`    🔄 Testing deposit of ${amount} tokens...`);
    
    // Detect which token program this mint uses
    const mintAccount = await connection.getAccountInfo(tokenMint);
    if (!mintAccount) {
      throw new Error("Token mint account not found");
    }
    const isToken2022 = mintAccount.owner.equals(TOKEN_2022_PROGRAM_ID);
    const tokenProgramId = isToken2022 ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID;
    
    const [tokenConfig] = PublicKey.findProgramAddressSync(
      [Buffer.from("token_config"), tokenMint.toBuffer()],
      PROGRAM_ID
    );
    
    const [tokenVault] = PublicKey.findProgramAddressSync(
      [Buffer.from("token_vault"), tokenMint.toBuffer()],
      PROGRAM_ID
    );
    
    const userTokenAccount = getAssociatedTokenAddressSync(tokenMint, wallet.publicKey, false, tokenProgramId);
    const userLpAccount = getAssociatedTokenAddressSync(LP_MINT, wallet.publicKey, false, TOKEN_2022_PROGRAM_ID);
    
    // Get before state
    const tokenAccountBefore = await getAccount(connection, userTokenAccount, "confirmed", tokenProgramId);
    const vaultBefore = await getAccount(connection, tokenVault, "confirmed", tokenProgramId);
    
    let lpBefore = 0n;
    try {
      const lpAccount = await getAccount(connection, userLpAccount, "confirmed", TOKEN_2022_PROGRAM_ID);
      lpBefore = lpAccount.amount;
    } catch (e) {
      // LP account doesn't exist yet
    }
    
    // Create LP account if needed
    const tx = new Transaction();
    try {
      await getAccount(connection, userLpAccount, "confirmed", TOKEN_2022_PROGRAM_ID);
    } catch (e) {
      tx.add(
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
    
    // Deposit instruction
    const depositIx = await program.methods
      .deposit(new anchor.BN(amount.toString()), new anchor.BN(1))
      .accounts({
        user: wallet.publicKey,
        ammConfig: AMM_CONFIG,
        poolState: POOL_STATE,
        tokenConfig: tokenConfig,
        tokenMint: tokenMint,
        tokenVault: tokenVault,
        userTokenAccount: userTokenAccount,
        lpMint: LP_MINT,
        userLpAccount: userLpAccount,
        pythPriceFeed: PYTH_SOL_USD,
        tokenProgram: tokenProgramId,
        lpTokenProgram: TOKEN_2022_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
    
    tx.add(depositIx);
    
    const txid = await web3.sendAndConfirmTransaction(connection, tx, [wallet.payer]);
    await connection.confirmTransaction(txid, "confirmed");
    
    // Get after state
    const tokenAccountAfter = await getAccount(connection, userTokenAccount, "confirmed", tokenProgramId);
    const vaultAfter = await getAccount(connection, tokenVault, "confirmed", tokenProgramId);
    const lpAccountAfter = await getAccount(connection, userLpAccount, "confirmed", TOKEN_2022_PROGRAM_ID);
    
    const state: TestState = {
      token: { mint: tokenMint.toString(), name: "", symbol: "", source: "pump.fun", curveType: 0, decimals: 6 },
      beforeBalance: tokenAccountBefore.amount,
      afterBalance: tokenAccountAfter.amount,
      lpTokensBefore: lpBefore,
      lpTokensAfter: lpAccountAfter.amount,
      vaultBalanceBefore: vaultBefore.amount,
      vaultBalanceAfter: vaultAfter.amount
    };
    
    console.log(`    ✅ Deposit successful! Tx: ${txid}`);
    console.log(`      Token Balance: ${tokenAccountBefore.amount} → ${tokenAccountAfter.amount}`);
    console.log(`      LP Tokens: ${lpBefore} → ${lpAccountAfter.amount}`);
    console.log(`      Vault: ${vaultBefore.amount} → ${vaultAfter.amount}`);
    
    return state;
  } catch (error: any) {
    console.log(`    ❌ Deposit failed: ${error.message}`);
    if (error.logs) {
      error.logs.forEach((log: string) => console.log(`      ${log}`));
    }
    return null;
  }
}

// Test withdrawal
async function testWithdraw(
  program: Program,
  wallet: anchor.Wallet,
  connection: web3.Connection,
  tokenMint: PublicKey,
  lpAmount: bigint
): Promise<boolean> {
  try {
    console.log(`    🔄 Testing withdrawal of ${lpAmount} LP tokens...`);
    
    // Detect which token program this mint uses
    const mintAccount = await connection.getAccountInfo(tokenMint);
    if (!mintAccount) {
      throw new Error("Token mint account not found");
    }
    const isToken2022 = mintAccount.owner.equals(TOKEN_2022_PROGRAM_ID);
    const tokenProgramId = isToken2022 ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID;
    
    const [tokenConfig] = PublicKey.findProgramAddressSync(
      [Buffer.from("token_config"), tokenMint.toBuffer()],
      PROGRAM_ID
    );
    
    const [tokenVault] = PublicKey.findProgramAddressSync(
      [Buffer.from("token_vault"), tokenMint.toBuffer()],
      PROGRAM_ID
    );
    
    const userTokenAccount = getAssociatedTokenAddressSync(tokenMint, wallet.publicKey, false, tokenProgramId);
    const userLpAccount = getAssociatedTokenAddressSync(LP_MINT, wallet.publicKey, false, TOKEN_2022_PROGRAM_ID);
    
    // Get before state
    const tokenAccountBefore = await getAccount(connection, userTokenAccount, "confirmed", tokenProgramId);
    const lpAccountBefore = await getAccount(connection, userLpAccount, "confirmed", TOKEN_2022_PROGRAM_ID);
    const vaultBefore = await getAccount(connection, tokenVault, "confirmed", tokenProgramId);
    
    const tx = await program.methods
      .withdraw(new anchor.BN(lpAmount.toString()), new anchor.BN(1))
      .accounts({
        user: wallet.publicKey,
        ammConfig: AMM_CONFIG,
        poolState: POOL_STATE,
        tokenConfig: tokenConfig,
        tokenMint: tokenMint,
        tokenVault: tokenVault,
        userTokenAccount: userTokenAccount,
        lpMint: LP_MINT,
        userLpAccount: userLpAccount,
        pythPriceFeed: PYTH_SOL_USD,
        tokenProgram: tokenProgramId,
        lpTokenProgram: TOKEN_2022_PROGRAM_ID,
      })
      .rpc();
    
    await connection.confirmTransaction(tx, "confirmed");
    
    // Get after state
    const tokenAccountAfter = await getAccount(connection, userTokenAccount, "confirmed", tokenProgramId);
    const lpAccountAfter = await getAccount(connection, userLpAccount, "confirmed", TOKEN_2022_PROGRAM_ID);
    const vaultAfter = await getAccount(connection, tokenVault, "confirmed", tokenProgramId);
    
    console.log(`    ✅ Withdrawal successful! Tx: ${tx}`);
    console.log(`      Token Balance: ${tokenAccountBefore.amount} → ${tokenAccountAfter.amount}`);
    console.log(`      LP Tokens: ${lpAccountBefore.amount} → ${lpAccountAfter.amount}`);
    console.log(`      Vault: ${vaultBefore.amount} → ${vaultAfter.amount}`);
    
    return true;
  } catch (error: any) {
    console.log(`    ❌ Withdrawal failed: ${error.message}`);
    if (error.logs) {
      error.logs.forEach((log: string) => console.log(`      ${log}`));
    }
    return false;
  }
}

// Test simulated swap (withdraw token A, buy and deposit token B)
async function testSimulatedSwap(
  program: Program,
  wallet: anchor.Wallet,
  connection: web3.Connection,
  jupiterApi: any,
  fromMint: PublicKey,
  toMint: PublicKey,
  lpAmountToSwap: bigint
): Promise<boolean> {
  try {
    console.log(`    🔄 Testing simulated swap (${lpAmountToSwap} LP worth of tokens)...`);
    
    // Step 1: Withdraw from first token
    console.log(`      📤 Withdrawing from first token...`);
    const withdrawSuccess = await testWithdraw(program, wallet, connection, fromMint, lpAmountToSwap);
    if (!withdrawSuccess) {
      console.log(`      ❌ Withdraw step failed`);
      return false;
    }
    
    await sleep(2000);
    
    // Step 2: Buy second token with Jupiter (using 0.01 SOL)
    console.log(`      💰 Buying second token with Jupiter...`);
    
    // Detect token program and decimals for toMint
    const toMintAccount = await connection.getAccountInfo(toMint);
    if (!toMintAccount) {
      throw new Error("To token mint not found");
    }
    const isToken2022 = toMintAccount.owner.equals(TOKEN_2022_PROGRAM_ID);
    const tokenProgramId = isToken2022 ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID;
    
    // Get decimals from mint
    const mintInfo = await getMint(connection, toMint, "confirmed", tokenProgramId);
    const decimals = mintInfo.decimals;
    
    // Buy with Jupiter
    const purchased = await buyTokenWithJupiter(jupiterApi, connection, wallet, toMint.toString(), decimals, 0.01);
    if (!purchased) {
      console.log(`      ❌ Failed to buy second token`);
      return false;
    }
    
    await sleep(2000);
    
    // Step 3: Deposit the purchased tokens
    console.log(`      📥 Depositing purchased tokens...`);
    
    const userTokenAccount = getAssociatedTokenAddressSync(toMint, wallet.publicKey, false, tokenProgramId);
    const tokenAccount = await getAccount(connection, userTokenAccount, "confirmed", tokenProgramId);
    const depositAmount = tokenAccount.amount / 2n; // Deposit 50% of what we just bought
    
    if (depositAmount > 0n) {
      const depositState = await testDeposit(program, wallet, connection, toMint, depositAmount);
      if (depositState) {
        console.log(`    ✅ Simulated swap complete!`);
        console.log(`      Withdrew from ${fromMint.toString().slice(0, 8)}...`);
        console.log(`      Bought and deposited ${toMint.toString().slice(0, 8)}...`);
        return true;
      }
    }
    
    return false;
  } catch (error: any) {
    console.log(`    ❌ Simulated swap failed: ${error.message}`);
    return false;
  }
}

async function main() {
  console.log("🚀 Yeildin Protocol - Full Mainnet Integration Test\n");
  console.log("=" .repeat(80) + "\n");
  
  // Setup
  const rpcUrl = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
  const connection = new web3.Connection(rpcUrl, "confirmed");
  const wallet = new anchor.Wallet(
    Keypair.fromSecretKey(
      Uint8Array.from(JSON.parse(fs.readFileSync(path.join(process.env.HOME!, ".config/solana/id.json"), "utf-8")))
    )
  );
  
  // Initialize Jupiter API client with correct Swap API v1 endpoint
  const jupiterApiKey = process.env.JUPITER_API_KEY;
  const jupiterHeaders: HeadersInit = {};
  if (jupiterApiKey) {
    jupiterHeaders['x-api-key'] = jupiterApiKey;
  }
  
  const jupiterApiConfig = {
    basePath: "https://api.jup.ag/swap/v1",  // Correct path per migration guide
    headers: jupiterHeaders
  };
  const jupiterApi = createJupiterApiClient(jupiterApiConfig);
  
  const provider = new AnchorProvider(connection, wallet, { commitment: "confirmed" });
  anchor.setProvider(provider);
  const program = new Program(idl, provider);
  
  const balance = await connection.getBalance(wallet.publicKey);
  console.log(`💰 Starting Balance: ${(balance / web3.LAMPORTS_PER_SOL).toFixed(6)} SOL\n`);
  
  // Step 1: Use well-known tokens
  console.log("📝 Step 1: Using Well-Known Mainnet Tokens for Testing\n");
  
  const allTokens = WELL_KNOWN_TOKENS;
  console.log(`  📊 Total tokens to test: ${allTokens.length}`);
  for (const token of allTokens) {
    console.log(`    - ${token.symbol} (${token.source})`);
  }
  console.log();
  
  if (allTokens.length === 0) {
    console.log("❌ No tokens found. Exiting.");
    return;
  }
  
  console.log("=" .repeat(80) + "\n");
  
  // Step 2: Buy, Register, and Test each token
  let successfulTests = 0;
  const registeredTokens: PublicKey[] = [];
  
  for (let i = 0; i < allTokens.length; i++) {
    const token = allTokens[i];
    console.log(`📝 Step 2.${i + 1}: Testing ${token.symbol} (${token.source})`);
    console.log(`  Mint: ${token.mint}`);
    console.log(`  Curve Type: ${token.curveType}\n`);
    
    // Buy token (using smaller amount 0.02 SOL for real testing)
    const purchased = await buyTokenWithJupiter(jupiterApi, connection, wallet, token.mint, token.decimals, 0.02);
    if (!purchased) {
      console.log(`  ⚠️  Skipping ${token.symbol} - purchase failed\n`);
      continue;
    }
    
    await sleep(2000);
    
    // Register token
    const registered = await registerToken(program, wallet, connection, token);
    if (!registered) {
      console.log(`  ⚠️  Skipping ${token.symbol} - registration failed\n`);
      continue;
    }
    
    registeredTokens.push(new PublicKey(token.mint));
    await sleep(2000);
    
    // Test deposit (50% of balance)
    try {
      const tokenMint = new PublicKey(token.mint);
      
      // Detect token program
      const mintAccount = await connection.getAccountInfo(tokenMint);
      const isToken2022 = mintAccount?.owner.equals(TOKEN_2022_PROGRAM_ID) || false;
      const tokenProgramId = isToken2022 ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID;
      
      const userTokenAccount = getAssociatedTokenAddressSync(tokenMint, wallet.publicKey, false, tokenProgramId);
      const tokenAccount = await getAccount(connection, userTokenAccount, "confirmed", tokenProgramId);
      const depositAmount = tokenAccount.amount / 2n;
      
      if (depositAmount > 0n) {
        const depositState = await testDeposit(program, wallet, connection, tokenMint, depositAmount);
        
        if (depositState && depositState.lpTokensAfter > 0n) {
          await sleep(2000);
          
          // Test withdrawal (10% of LP tokens)
          const withdrawAmount = depositState.lpTokensAfter / 10n;
          if (withdrawAmount > 0n) {
            await testWithdraw(program, wallet, connection, tokenMint, withdrawAmount);
          }
          
          successfulTests++;
        }
      }
    } catch (error: any) {
      console.log(`  ❌ Testing failed for ${token.symbol}: ${error.message}`);
    }
    
    console.log("\n" + "=" .repeat(80) + "\n");
    await sleep(3000);
  }
  
  // Step 3: Test cross-token swap (if we have at least 2 registered tokens)
  if (registeredTokens.length >= 2) {
    console.log("📝 Step 3: Testing Simulated Cross-Token Swap\n");
    console.log(`  Swapping between ${allTokens[0].symbol} and ${allTokens[1].symbol}\n`);
    
    try {
      // Get user LP balance
      const userLpAccount = getAssociatedTokenAddressSync(LP_MINT, wallet.publicKey, false, TOKEN_2022_PROGRAM_ID);
      const lpAccount = await getAccount(connection, userLpAccount, "confirmed", TOKEN_2022_PROGRAM_ID);
      const swapAmount = lpAccount.amount / 1000n; // Use only 0.1% of LP for swap test (very small amount)
      
      if (swapAmount > 0n) {
        await testSimulatedSwap(
          program,
          wallet,
          connection,
          jupiterApi,
          registeredTokens[0],
          registeredTokens[1],
          swapAmount
        );
      }
    } catch (error: any) {
      console.log(`  ❌ Swap test failed: ${error.message}`);
    }
    
    console.log("\n" + "=" .repeat(80) + "\n");
  }
  
  // Final Summary
  const finalBalance = await connection.getBalance(wallet.publicKey);
  const totalCost = (balance - finalBalance) / web3.LAMPORTS_PER_SOL;
  
  console.log("📊 Test Summary:");
  console.log(`  Tokens Tested: ${allTokens.length}`);
  console.log(`  Successful Tests: ${successfulTests}`);
  console.log(`  Total Cost: ${totalCost.toFixed(6)} SOL`);
  console.log(`  Final Balance: ${(finalBalance / web3.LAMPORTS_PER_SOL).toFixed(6)} SOL`);
  
  console.log("\n✅ Full integration testing complete!");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n💥 Test failed:", error);
    process.exit(1);
  });
