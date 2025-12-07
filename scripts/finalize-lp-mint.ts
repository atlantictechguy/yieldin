import * as anchor from "@coral-xyz/anchor";
import { Connection, PublicKey, Keypair, SystemProgram } from "@solana/web3.js";
import { 
  TOKEN_2022_PROGRAM_ID,
  setAuthority,
  AuthorityType,
} from "@solana/spl-token";
import * as fs from "fs";

// Constants
const PROGRAM_ID = new PublicKey("8DVcjWUSBobmb4b3wdEksb9jwoxfUC55nzkky3u8s4qW");
const AMM_CONFIG = new PublicKey("FPb6S3fj4J2PQ95H46YS2gV5pZT3k9TQBfUZ3Fz2YdZ3");
const NEW_LP_MINT = new PublicKey("DSRoJ2n128oY7L5amNM1bDak3eP1Q1YHJUVbJoNR93Zq");

async function main() {
  const connection = new Connection("https://api.mainnet-beta.solana.com", "confirmed");
  
  // Load wallet
  const keypairPath = process.env.HOME + "/.config/solana/id.json";
  const keypairData = JSON.parse(fs.readFileSync(keypairPath, "utf-8"));
  const wallet = Keypair.fromSecretKey(new Uint8Array(keypairData));
  
  console.log("Wallet:", wallet.publicKey.toBase58());
  console.log("New LP Mint:", NEW_LP_MINT.toBase58());

  // Derive pool state PDA
  const [poolState] = PublicKey.findProgramAddressSync(
    [Buffer.from("pool_state"), AMM_CONFIG.toBuffer()],
    PROGRAM_ID
  );
  
  console.log("\n🔐 Transferring authorities to pool state:", poolState.toBase58());

  try {
    // 1. Transfer mint authority
    console.log("\n1️⃣ Transferring mint authority...");
    const mintAuthSig = await setAuthority(
      connection,
      wallet,
      NEW_LP_MINT,
      wallet.publicKey,
      AuthorityType.MintTokens,
      poolState,
      [],
      undefined,
      TOKEN_2022_PROGRAM_ID
    );
    console.log("✅ Mint authority transferred:", mintAuthSig);

    // 2. Transfer transfer fee config authority
    console.log("\n2️⃣ Transferring transfer fee config authority...");
    const feeConfigSig = await setAuthority(
      connection,
      wallet,
      NEW_LP_MINT,
      wallet.publicKey,
      AuthorityType.TransferFeeConfig,
      poolState,
      [],
      undefined,
      TOKEN_2022_PROGRAM_ID
    );
    console.log("✅ Transfer fee config authority transferred:", feeConfigSig);

    // 3. Transfer withdraw withheld authority
    console.log("\n3️⃣ Transferring withdraw withheld authority...");
    const withdrawSig = await setAuthority(
      connection,
      wallet,
      NEW_LP_MINT,
      wallet.publicKey,
      AuthorityType.WithheldWithdraw,
      poolState,
      [],
      undefined,
      TOKEN_2022_PROGRAM_ID
    );
    console.log("✅ Withdraw withheld authority transferred:", withdrawSig);

    // 4. Transfer metadata update authority (using permanent delegate authority type)
    console.log("\n4️⃣ Transferring metadata update authority...");
    const metadataSig = await setAuthority(
      connection,
      wallet,
      NEW_LP_MINT,
      wallet.publicKey,
      AuthorityType.PermanentDelegate,
      poolState,
      [],
      undefined,
      TOKEN_2022_PROGRAM_ID
    );
    console.log("✅ Metadata authority transferred:", metadataSig);

    console.log("\n✅ All authorities successfully transferred to pool state PDA!");
    
    // Verify final state
    console.log("\n📊 Verifying final state...");
    console.log("Run: spl-token display", NEW_LP_MINT.toBase58());

  } catch (error) {
    console.error("\n❌ Error:", error);
    throw error;
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
