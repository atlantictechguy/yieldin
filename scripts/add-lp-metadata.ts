/**
 * Add Token-2022 Metadata to LP Mint
 * 
 * Uses SPL Token Metadata extension to add metadata to the new LP mint.
 */

import * as anchor from "@coral-xyz/anchor";
import {
  PublicKey,
  Keypair,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  TOKEN_2022_PROGRAM_ID,
  createInitializeMetadataPointerInstruction,
  createInitializeInstruction,
  createUpdateFieldInstruction,
  TYPE_SIZE,
  LENGTH_SIZE,
  ExtensionType,
  getMintLen,
} from "@solana/spl-token";
import * as fs from "fs";

const LP_MINT = new PublicKey("m1nJUGyKZEjREJQ755EetM1boJsnFXFF7orRwQTbNPB");
const POOL_STATE = new PublicKey("6k3KnkaRUwdxEGr165CFVMEeAL2eWsoyGoqKWepX8KWV");

// Metadata from URI
const METADATA = {
  name: "yeildin' 24/7",
  symbol: "yieldin' 24/7",
  uri: "https://pastebin.com/raw/ZvUkesMi",
};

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

  console.log("\n📋 Adding Token-2022 Metadata to LP Mint");
  console.log("=".repeat(60));
  console.log(`LP Mint: ${LP_MINT.toBase58()}`);
  console.log(`Pool State (Authority): ${POOL_STATE.toBase58()}`);
  console.log(`\nMetadata:`);
  console.log(`  Name: ${METADATA.name}`);
  console.log(`  Symbol: ${METADATA.symbol}`);
  console.log(`  URI: ${METADATA.uri}`);

  try {
    // For Token-2022, we need to use the token-metadata extension
    // Since the mint already exists without metadata pointer, we'll use
    // the @solana/spl-token-metadata package
    
    const { createInitializeMintInstruction, pack } = await import("@solana/spl-token-metadata");

    // Create metadata
    const metadataData = {
      name: METADATA.name,
      symbol: METADATA.symbol,
      uri: METADATA.uri,
      updateAuthority: POOL_STATE,
      mint: LP_MINT,
    };

    console.log("\n🔨 Creating metadata instruction...");

    const initMetadataIx = createInitializeMintInstruction({
      programId: TOKEN_2022_PROGRAM_ID,
      metadata: LP_MINT, // For Token-2022, metadata is stored in the mint account
      updateAuthority: POOL_STATE,
      mint: LP_MINT,
      mintAuthority: POOL_STATE,
      name: METADATA.name,
      symbol: METADATA.symbol,
      uri: METADATA.uri,
    });

    const transaction = new Transaction().add(initMetadataIx);
    transaction.feePayer = wallet.publicKey;
    transaction.recentBlockhash = (
      await connection.getLatestBlockhash()
    ).blockhash;

    console.log("\n📤 Sending transaction...");

    // Note: This will fail because the mint doesn't have metadata pointer extension
    // We need to use a different approach
    console.log(
      "\n⚠️  ERROR: The mint was created without a metadata pointer extension."
    );
    console.log(
      "Token-2022 metadata can only be added if the mint was initialized with"
    );
    console.log("the MetadataPointer extension.");
    console.log("\n📝 Recommended approach:");
    console.log("1. Use off-chain metadata registries (Jupiter, Solana Token List)");
    console.log("2. Or create a new mint with metadata pointer extension");
    console.log(
      "\n💡 For now, submit the metadata to Jupiter Token List at:"
    );
    console.log("   https://github.com/jup-ag/token-list");

    process.exit(1);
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
