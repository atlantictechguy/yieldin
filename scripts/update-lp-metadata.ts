/**
 * Update LP Token Metadata (Token-2022)
 * 
 * Checks and displays metadata for the YEILDIN LP token using Token-2022
 */

import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { 
  TOKEN_2022_PROGRAM_ID,
  getMint,
  getMetadataPointerState,
  getTokenMetadata,
} from "@solana/spl-token";
import fs from "fs";
import path from "path";
import fetch from "node-fetch";

const addressesPath = path.join(__dirname, "../.mainnet-accounts/addresses.json");
const addresses = JSON.parse(fs.readFileSync(addressesPath, "utf-8"));

const LP_MINT = new PublicKey(addresses.lpMint);
const METADATA_URI = "https://pastebin.com/raw/ZvUkesMi";

async function main() {
  console.log("🔧 LP Token Metadata Info (Token-2022)\n");
  console.log("=".repeat(80) + "\n");

  const connection = new Connection("https://api.mainnet-beta.solana.com", "confirmed");

  console.log("📋 Configuration:");
  console.log(`  LP Mint: ${LP_MINT.toString()}`);
  console.log(`  Target Metadata URI: ${METADATA_URI}`);
  console.log();

  // Fetch target metadata from URI
  console.log("📥 Fetching target metadata from URI...");
  const response = await fetch(METADATA_URI);
  const targetMetadata = await response.json();
  
  console.log("  Name:", targetMetadata.name);
  console.log("  Symbol:", targetMetadata.symbol);
  console.log("  Description:", targetMetadata.description);
  console.log();

  // Check current mint state
  console.log("🔍 Checking current LP token state...");
  const mintInfo = await getMint(connection, LP_MINT, "confirmed", TOKEN_2022_PROGRAM_ID);
  console.log(`  Decimals: ${mintInfo.decimals}`);
  console.log(`  Supply: ${mintInfo.supply}`);
  console.log(`  Mint Authority: ${mintInfo.mintAuthority?.toString() || "None"}`);
  console.log();

  // Check if metadata pointer exists
  try {
    const metadataPointer = getMetadataPointerState(mintInfo);
    if (metadataPointer) {
      console.log("📍 Metadata Pointer:");
      console.log(`  Authority: ${metadataPointer.authority?.toString() || "None"}`);
      console.log(`  Metadata Address: ${metadataPointer.metadataAddress?.toString() || "None"}`);
      console.log();

      // Try to read existing metadata
      if (metadataPointer.metadataAddress) {
        try {
          const existingMetadata = await getTokenMetadata(connection, LP_MINT, "confirmed", TOKEN_2022_PROGRAM_ID);
          if (existingMetadata) {
            console.log("📝 Current On-Chain Metadata:");
            console.log(`  Name: ${existingMetadata.name || "N/A"}`);
            console.log(`  Symbol: ${existingMetadata.symbol || "N/A"}`);
            console.log(`  URI: ${existingMetadata.uri || "N/A"}`);
            
            if (existingMetadata.name === targetMetadata.name &&
                existingMetadata.symbol === targetMetadata.symbol &&
                existingMetadata.uri === METADATA_URI) {
              console.log("\n✅ Metadata matches target!");
            } else {
              console.log("\n⚠️  Metadata differs from target");
            }
            console.log();
          }
        } catch (e: any) {
          console.log("  ⚠️  Could not read metadata:", e.message);
          console.log();
        }
      }
    } else {
      throw new Error("No metadata pointer");
    }
  } catch (e) {
    console.log("❌ No metadata pointer extension found");
    console.log("\nℹ️  This LP token was created WITHOUT Token-2022 metadata extension.");
    console.log("ℹ️  Token-2022 metadata MUST be added during mint creation.");
    console.log("\nTo add metadata to this token:");
    console.log("  Option 1: Use off-chain metadata (Jupiter, Solscan)");
    console.log("  Option 2: Create new mint with metadata extension");
    console.log("  Option 3: Update token on registry services");
    console.log();
  }
  
  console.log("📄 Target Metadata JSON:");
  console.log(JSON.stringify(targetMetadata, null, 2));
  console.log();
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
