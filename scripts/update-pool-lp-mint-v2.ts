import * as anchor from "@coral-xyz/anchor";
import { Connection, PublicKey, Keypair, Transaction, TransactionInstruction } from "@solana/web3.js";
import * as fs from "fs";

const PROGRAM_ID = new PublicKey("8DVcjWUSBobmb4b3wdEksb9jwoxfUC55nzkky3u8s4qW");
const AMM_CONFIG = new PublicKey("FPb6S3fj4J2PQ95H46YS2gV5pZT3k9TQBfUZ3Fz2YdZ3");
const NEW_LP_MINT = new PublicKey("DSRoJ2n128oY7L5amNM1bDak3eP1Q1YHJUVbJoNR93Zq");

async function main() {
  const connection = new Connection("https://api.mainnet-beta.solana.com", "confirmed");
  
  const keypairPath = process.env.HOME + "/.config/solana/id.json";
  const keypairData = JSON.parse(fs.readFileSync(keypairPath, "utf-8"));
  const wallet = Keypair.fromSecretKey(new Uint8Array(keypairData));

  const [poolState] = PublicKey.findProgramAddressSync(
    [Buffer.from("unified_pool")],
    PROGRAM_ID
  );

  console.log("🔧 Updating Pool State LP Mint (Simplified)");
  console.log("Program:", PROGRAM_ID.toBase58());
  console.log("AMM Config:", AMM_CONFIG.toBase58());
  console.log("Pool State:", poolState.toBase58());
  console.log("New LP Mint:", NEW_LP_MINT.toBase58());
  console.log("Wallet:", wallet.publicKey.toBase58());

  // Check if AMM config exists
  try {
    const ammConfigInfo = await connection.getAccountInfo(AMM_CONFIG);
    if (!ammConfigInfo) {
      console.log("\n⚠️  AMM Config does not exist. You need to initialize the protocol first.");
      console.log("Run: anchor run initialize (or create an initialize script)");
      return;
    }
  } catch (error) {
    console.error("\n❌ Error checking AMM config:", error);
    return;
  }

  // Build instruction to call replace_lp_mint (simplified - no parameters)
  // Get discriminator from IDL or calculate: anchor uses first 8 bytes of sha256("global:replace_lp_mint")
  const discriminator = Buffer.from([43, 129, 21, 6, 216, 169, 59, 55]);
  
  const instruction = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: wallet.publicKey, isSigner: true, isWritable: true },
      { pubkey: AMM_CONFIG, isSigner: false, isWritable: false },
      { pubkey: poolState, isSigner: false, isWritable: true },
      { pubkey: NEW_LP_MINT, isSigner: false, isWritable: false },
    ],
    data: discriminator, // No parameters needed anymore
  });

  console.log("\n📝 Sending transaction...");
  const tx = new Transaction().add(instruction);
  
  try {
    const signature = await anchor.web3.sendAndConfirmTransaction(
      connection,
      tx,
      [wallet],
      { commitment: "confirmed" }
    );
    
    console.log("\n✅ Transaction signature:", signature);
    console.log("✅ LP mint successfully updated in pool state!");
    console.log("\n📊 New LP Mint Details:");
    console.log("  Address:", NEW_LP_MINT.toBase58());
    console.log("  Name: yeildin' 24/7");
    console.log("  Symbol: yieldin' 24/7");
    console.log("  Transfer Fee: 4 basis points (0.04%)");
    console.log("  All authorities: Pool State PDA");
    
  } catch (error: any) {
    if (error.logs) {
      console.error("\n❌ Transaction failed:");
      console.error("Logs:", error.logs.join("\n"));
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
