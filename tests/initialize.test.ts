import * as anchor from "@coral-xyz/anchor";
import { Keypair, PublicKey, SystemProgram, SYSVAR_RENT_PUBKEY } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import { expect } from "chai";
import {
  getAmmConfigPDA,
  getUnifiedPoolPDA,
  getLpMintPDA,
  BASE_FEE_RATE,
  PROTOCOL_FEE_RATE,
  FUND_FEE_RATE,
  CREATE_POOL_FEE,
} from "./utils/helpers";

describe("Initialize Protocol", () => {
  // Skip provider-dependent tests if no provider is configured
  const provider = process.env.ANCHOR_PROVIDER_URL 
    ? anchor.AnchorProvider.env() 
    : null;
  
  if (provider) {
    anchor.setProvider(provider);
  }
  
  let ammConfig: PublicKey;
  let poolState: PublicKey;
  let lpMint: PublicKey;

  before(async () => {
    // Get PDA addresses
    [ammConfig] = getAmmConfigPDA(0);
    [poolState] = getUnifiedPoolPDA();
    [lpMint] = getLpMintPDA();
  });

  it("should derive correct PDA addresses", () => {
    // Verify PDAs are valid
    expect(PublicKey.isOnCurve(ammConfig.toBuffer())).to.be.false;
    expect(PublicKey.isOnCurve(poolState.toBuffer())).to.be.false;
    expect(PublicKey.isOnCurve(lpMint.toBuffer())).to.be.false;
  });

  it("should have valid configuration constants", () => {
    expect(BASE_FEE_RATE).to.equal(1);
    expect(PROTOCOL_FEE_RATE).to.equal(1000);
    expect(FUND_FEE_RATE).to.equal(500);
    expect(CREATE_POOL_FEE).to.equal(1_000_000);
  });

  // Note: The following tests require the program to be deployed
  // They are commented out but serve as templates for actual integration tests

  /*
  it("should initialize the protocol successfully", async () => {
    const tx = await program.methods
      .initializeProtocol(
        0, // index
        new anchor.BN(BASE_FEE_RATE),
        new anchor.BN(PROTOCOL_FEE_RATE),
        new anchor.BN(FUND_FEE_RATE),
        new anchor.BN(CREATE_POOL_FEE)
      )
      .accounts({
        authority: authority.publicKey,
        ammConfig: ammConfig,
        poolState: poolState,
        lpMint: lpMint,
        tokenProgram: TOKEN_2022_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        rent: SYSVAR_RENT_PUBKEY,
      })
      .signers([authority])
      .rpc();

    console.log("Initialize transaction signature:", tx);

    // Verify AMM Config
    const ammConfigAccount = await program.account.ammConfig.fetch(ammConfig);
    expect(ammConfigAccount.owner.toString()).to.equal(authority.publicKey.toString());
    expect(ammConfigAccount.baseFeeRate.toNumber()).to.equal(BASE_FEE_RATE);

    // Verify Pool State
    const poolStateAccount = await program.account.unifiedPoolState.fetch(poolState);
    expect(poolStateAccount.ammConfig.toString()).to.equal(ammConfig.toString());
    expect(poolStateAccount.lpMint.toString()).to.equal(lpMint.toString());
    expect(poolStateAccount.lpSupply.toNumber()).to.equal(0);
  });

  it("should fail when called twice", async () => {
    try {
      await program.methods
        .initializeProtocol(
          0,
          new anchor.BN(BASE_FEE_RATE),
          new anchor.BN(PROTOCOL_FEE_RATE),
          new anchor.BN(FUND_FEE_RATE),
          new anchor.BN(CREATE_POOL_FEE)
        )
        .accounts({
          authority: authority.publicKey,
          ammConfig: ammConfig,
          poolState: poolState,
          lpMint: lpMint,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
          rent: SYSVAR_RENT_PUBKEY,
        })
        .signers([authority])
        .rpc();

      expect.fail("Should have thrown an error");
    } catch (error: any) {
      // Expect account already initialized error
      expect(error.message).to.include("already in use");
    }
  });

  it("should create LP mint with Token-2022", async () => {
    // Verify LP mint is Token-2022
    const mintInfo = await provider.connection.getAccountInfo(lpMint);
    expect(mintInfo?.owner.toString()).to.equal(TOKEN_2022_PROGRAM_ID.toString());
  });
  */
});

describe("Initialize Protocol - Unit Tests", () => {
  it("should calculate correct PDA bumps", () => {
    const [_, ammBump] = getAmmConfigPDA(0);
    const [__, poolBump] = getUnifiedPoolPDA();
    const [___, lpBump] = getLpMintPDA();

    // Bumps should be valid (0-255)
    expect(ammBump).to.be.greaterThanOrEqual(0);
    expect(ammBump).to.be.lessThanOrEqual(255);
    expect(poolBump).to.be.greaterThanOrEqual(0);
    expect(poolBump).to.be.lessThanOrEqual(255);
    expect(lpBump).to.be.greaterThanOrEqual(0);
    expect(lpBump).to.be.lessThanOrEqual(255);
  });

  it("should derive different PDAs for different config indices", () => {
    const [ammConfig0] = getAmmConfigPDA(0);
    const [ammConfig1] = getAmmConfigPDA(1);
    const [ammConfig2] = getAmmConfigPDA(2);

    expect(ammConfig0.toString()).to.not.equal(ammConfig1.toString());
    expect(ammConfig1.toString()).to.not.equal(ammConfig2.toString());
    expect(ammConfig0.toString()).to.not.equal(ammConfig2.toString());
  });
});
