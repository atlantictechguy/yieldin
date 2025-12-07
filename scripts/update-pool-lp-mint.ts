import * as anchor from "@coral-xyz/anchor";
import { Connection, PublicKey, Keypair, Transaction, TransactionInstruction } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import * as fs from "fs";

const PROGRAM_ID = new PublicKey("8DVcjWUSBobmb4b3wdEksb9jwoxfUC55nzkky3u8s4qW");
const AMM_CONFIG = new PublicKey("FPb6S3fj4J2PQ95H46YS2gV5pZT3k9TQBfUZ3Fz2YdZ3");
const OLD_LP_MINT = new PublicKey("m1nJUGyKZEjREJQ755EetM1boJsnFXFF7orRwQTbNPB");
const NEW_LP_MINT = new PublicKey("DSRoJ2n128oY7L5amNM1bDak3eP1Q1YHJUVbJoNR93Zq");

async function main() {
  const connection = new Connection("https://api.mainnet-beta.solana.com", "confirmed");
  
  const keypairPath = process.env.HOME + "/.config/solana/id.json";
  const keypairData = JSON.parse(fs.readFileSync(keypairPath, "utf-8"));
  const wallet = Keypair.fromSecretKey(new Uint8Array(keypairData));

  const [poolState] = PublicKey.findProgramAddressSync(
    [Buffer.from("pool_state"), AMM_CONFIG.toBuffer()],
    PROGRAM_ID
  );

  const [newLpMintPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("lp_mint_v2")],
    PROGRAM_ID
  );

  console.log("🔧 Updating Pool State LP Mint");
  console.log("Program:", PROGRAM_ID.toBase58());
  console.log("AMM Config:", AMM_CONFIG.toBase58());
  console.log("Pool State:", poolState.toBase58());
  console.log("Old LP Mint:", OLD_LP_MINT.toBase58());
  console.log("New LP Mint:", NEW_LP_MINT.toBase58());
  console.log("New LP Mint PDA:", newLpMintPda.toBase58());

  // Build instruction to call replace_lp_mint
  // Discriminator for replace_lp_mint: [43, 129, 21, 6, 216, 169, 59, 55]
  const discriminator = Buffer.from([43, 129, 21, 6, 216, 169, 59, 55]);
  
  // Encode name, symbol, uri (even though handler doesn't use them currently)
  const name = "yeildin' 24/7";
  const symbol = "yieldin' 24/7";
  const uri = "https://pastebin.com/raw/ZvUkesMi";
  
  function encodeString(str: string): Buffer {
    const buf = Buffer.from(str, 'utf-8');
    const len = Buffer.alloc(4);
    len.writeUInt32LE(buf.length, 0);
    return Buffer.concat([len, buf]);
  }
  
  const instructionData = Buffer.concat([
    discriminator,
    encodeString(name),
    encodeString(symbol),
    encodeString(uri)
  ]);

  const instruction = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: wallet.publicKey, isSigner: true, isWritable: true },
      { pubkey: AMM_CONFIG, isSigner: false, isWritable: false },
      { pubkey: poolState, isSigner: false, isWritable: true },
      { pubkey: newLpMintPda, isSigner: false, isWritable: true },
      { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: anchor.web3.SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: anchor.web3.SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
    ],
    data: instructionData,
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
