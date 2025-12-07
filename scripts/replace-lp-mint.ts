/**
 * Replace LP Mint - Admin Function
 * 
 * Creates a new Token-2022 LP mint with:
 * - Metadata pointer extension (for Token-2022 native metadata)
 * - 4 basis points (0.04%) transfer fee
 * - Protocol retains all fee authorities
 * 
 * Then updates the pool state to use the new mint.
 */

import * as anchor from "@coral-xyz/anchor";
import { Program, BN, AnchorProvider } from "@coral-xyz/anchor";
import { Yeildin } from "../target/types/yeildin";
import {
  PublicKey,
  Keypair,
  SystemProgram,
  SYSVAR_RENT_PUBKEY,
  TransactionInstruction,
} from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import * as fs from "fs";
import * as idl from "../target/idl/yeildin.json";

const PROGRAM_ID = new PublicKey(
  "8DVcjWUSBobmb4b3wdEksb9jwoxfUC55nzkky3u8s4qW"
);

async function main() {
  // Setup provider
  const connection = new anchor.web3.Connection(
    "https://api.mainnet-beta.solana.com",
    "confirmed"
  );

  const walletPath = process.env.HOME + "/.config/solana/id.json";
  const walletKeypair = Keypair.fromSecretKey(
    Buffer.from(JSON.parse(fs.readFileSync(walletPath, "utf-8")))
  );

  const wallet = new anchor.Wallet(walletKeypair);
  const provider = new anchor.AnchorProvider(connection, wallet, {
    commitment: "confirmed",
  });
  anchor.setProvider(provider);

  // Load program from IDL
  const program = new Program(idl as anchor.Idl, provider);

  // Derive PDAs
  const [ammConfig] = PublicKey.findProgramAddressSync(
    [Buffer.from("amm_config"), Buffer.from([0, 0])], // index 0
    PROGRAM_ID
  );

  const [poolState] = PublicKey.findProgramAddressSync(
    [Buffer.from("unified_pool")],
    PROGRAM_ID
  );

  const [newLpMint] = PublicKey.findProgramAddressSync(
    [Buffer.from("lp_mint_v2")],
    PROGRAM_ID
  );

  console.log("\n🔄 Replacing LP Mint");
  console.log("=".repeat(60));
  console.log(`Program ID: ${PROGRAM_ID.toBase58()}`);
  console.log(`AMM Config: ${ammConfig.toBase58()}`);
  console.log(`Pool State: ${poolState.toBase58()}`);
  console.log(`New LP Mint: ${newLpMint.toBase58()}`);
  console.log(`Owner: ${wallet.publicKey.toBase58()}`);

  // Metadata
  const name = "yeildin' 24/7";
  const symbol = "yieldin' 24/7";
  const uri = "https://pastebin.com/raw/ZvUkesMi";

  console.log(`\n📋 Metadata:`);
  console.log(`  Name: ${name}`);
  console.log(`  Symbol: ${symbol}`);
  console.log(`  URI: ${uri}`);

  // Check current LP mint
  //@ts-ignore
  const poolData = await program.account.unifiedPoolState.fetch(poolState);
  console.log(`\n📍 Current LP Mint: ${poolData.lpMint.toBase58()}`);

  // Confirm action
  console.log(`\n⚠️  This will create a new LP mint with:`);
  console.log(`  - 4 basis points (0.04%) transfer fee`);
  console.log(`  - Metadata pointer extension`);
  console.log(`  - Pool state authority as all fee authorities`);
  console.log(`\n⚠️  WARNING: This does NOT migrate existing LP tokens!`);
  console.log(`  New deposits/withdrawals will use the new mint.`);
  console.log(`  Old LP tokens will become orphaned.`);

  // Execute the instruction
  try {
    console.log(`\n🔨 Sending transaction...`);

    // Build instruction data manually
    const discriminator = Buffer.from([43, 129, 21, 6, 216, 169, 59, 55]);
    const nameBuffer = Buffer.from(name);
    const nameLengthBuffer = Buffer.alloc(4);
    nameLengthBuffer.writeUInt32LE(nameBuffer.length, 0);
    
    const symbolBuffer = Buffer.from(symbol);
    const symbolLengthBuffer = Buffer.alloc(4);
    symbolLengthBuffer.writeUInt32LE(symbolBuffer.length, 0);
    
    const uriBuffer = Buffer.from(uri);
    const uriLengthBuffer = Buffer.alloc(4);
    uriLengthBuffer.writeUInt32LE(uriBuffer.length, 0);
    
    const data = Buffer.concat([
      discriminator,
      nameLengthBuffer,
      nameBuffer,
      symbolLengthBuffer,
      symbolBuffer,
      uriLengthBuffer,
      uriBuffer,
    ]);

    const instruction = new TransactionInstruction({
      keys: [
        { pubkey: wallet.publicKey, isSigner: true, isWritable: true },
        { pubkey: ammConfig, isSigner: false, isWritable: false },
        { pubkey: poolState, isSigner: false, isWritable: true },
        { pubkey: newLpMint, isSigner: false, isWritable: true },
        { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
      ],
      programId: PROGRAM_ID,
      data,
    });

    const tx = await provider.sendAndConfirm(
      new anchor.web3.Transaction().add(instruction)
    );

    console.log(`✅ Transaction signature: ${tx}`);

    // Wait for confirmation
    await connection.confirmTransaction(tx, "confirmed");

    // Verify the change
    //@ts-ignore
    const updatedPoolData = await program.account.unifiedPoolState.fetch(
      poolState
    );
    console.log(`\n✅ LP mint successfully replaced!`);
    console.log(`  Old: ${poolData.lpMint.toBase58()}`);
    console.log(`  New: ${updatedPoolData.lpMint.toBase58()}`);
    console.log(`\n📊 New LP Mint Details:`);
    console.log(`  Address: ${newLpMint.toBase58()}`);
    console.log(`  Program: Token-2022`);
    console.log(`  Transfer Fee: 4 basis points (0.04%)`);
    console.log(`  Fee Authority: ${poolState.toBase58()}`);
    console.log(`  Withdraw Authority: ${poolState.toBase58()}`);
    console.log(`  Metadata Pointer Authority: ${poolState.toBase58()}`);

    console.log(`\n🔗 View on Solscan:`);
    console.log(`  https://solscan.io/tx/${tx}`);
    console.log(`  https://solscan.io/token/${newLpMint.toBase58()}`);
  } catch (error: any) {
    console.error(`\n❌ Error:`, error.message);
    if (error.logs) {
      console.error("\nProgram Logs:");
      error.logs.forEach((log: string) => console.error(log));
    }
    throw error;
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
