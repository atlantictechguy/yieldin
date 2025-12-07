import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Keypair, PublicKey, SystemProgram, SYSVAR_RENT_PUBKEY } from "@solana/web3.js";
import { 
  TOKEN_2022_PROGRAM_ID, 
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { expect } from "chai";

// Constants for testing
export const PROGRAM_ID = new PublicKey("8DVcjWUSBobmb4b3wdEksb9jwoxfUC55nzkky3u8s4qW");

// Mainnet LP Mint with Token-2022, metadata, and 4bp transfer fee
export const MAINNET_LP_MINT = new PublicKey("DSRoJ2n128oY7L5amNM1bDak3eP1Q1YHJUVbJoNR93Zq");

// PDA Seeds
export const AMM_CONFIG_SEED = Buffer.from("amm_config");
export const UNIFIED_POOL_SEED = Buffer.from("unified_pool");
export const LP_MINT_SEED = Buffer.from("lp_mint");
export const TOKEN_VAULT_SEED = Buffer.from("token_vault");
export const OBSERVATION_SEED = Buffer.from("observation");

// Fee constants
export const BASE_FEE_RATE = 1; // 1 BPS of 1 BPS
export const PROTOCOL_FEE_RATE = 1000; // 10%
export const FUND_FEE_RATE = 500; // 5%
export const CREATE_POOL_FEE = 1_000_000; // 0.001 SOL

// Helper function to derive AMM Config PDA
export function getAmmConfigPDA(index: number = 0): [PublicKey, number] {
  const indexBuffer = Buffer.alloc(2);
  indexBuffer.writeUInt16LE(index);
  return PublicKey.findProgramAddressSync(
    [AMM_CONFIG_SEED, indexBuffer],
    PROGRAM_ID
  );
}

// Helper function to derive Unified Pool PDA
export function getUnifiedPoolPDA(): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [UNIFIED_POOL_SEED],
    PROGRAM_ID
  );
}

// Helper function to derive LP Mint PDA
export function getLpMintPDA(): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [LP_MINT_SEED],
    PROGRAM_ID
  );
}

// Helper function to derive Token Vault PDA
export function getTokenVaultPDA(poolState: PublicKey, tokenMint: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [TOKEN_VAULT_SEED, poolState.toBuffer(), tokenMint.toBuffer()],
    PROGRAM_ID
  );
}

// Helper function to derive Observation PDA
export function getObservationPDA(tokenMint: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [OBSERVATION_SEED, tokenMint.toBuffer()],
    PROGRAM_ID
  );
}

// Helper function to create test token mint
export async function createTestMint(
  provider: anchor.AnchorProvider,
  decimals: number = 6
): Promise<Keypair> {
  const mint = Keypair.generate();
  // In actual tests, this would create the mint using SPL Token
  return mint;
}

// Helper function to airdrop SOL
export async function airdrop(
  connection: anchor.web3.Connection,
  address: PublicKey,
  amount: number = 1_000_000_000 // 1 SOL
): Promise<string> {
  const signature = await connection.requestAirdrop(address, amount);
  await connection.confirmTransaction(signature);
  return signature;
}

// Helper function to sleep
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Test configuration interface
export interface TestConfig {
  provider: anchor.AnchorProvider;
  ammConfig: PublicKey;
  poolState: PublicKey;
  lpMint: PublicKey;
  authority: Keypair;
}

// Setup test environment
export async function setupTestEnvironment(
  provider: anchor.AnchorProvider
): Promise<TestConfig> {
  const authority = Keypair.generate();
  
  // Airdrop SOL to authority
  await airdrop(provider.connection, authority.publicKey);

  const [ammConfig] = getAmmConfigPDA(0);
  const [poolState] = getUnifiedPoolPDA();
  const [lpMint] = getLpMintPDA();

  return {
    provider,
    ammConfig,
    poolState,
    lpMint,
    authority,
  };
}

// Assertion helpers
export function assertApproximately(
  actual: number,
  expected: number,
  tolerance: number = 0.01,
  message?: string
): void {
  const diff = Math.abs(actual - expected);
  const percentDiff = diff / expected;
  expect(percentDiff).to.be.lessThan(
    tolerance,
    message || `Expected ${actual} to be approximately ${expected} (within ${tolerance * 100}%)`
  );
}

// BigInt comparison helper
export function bnToNumber(bn: anchor.BN): number {
  return bn.toNumber();
}

export function numberToBn(num: number): anchor.BN {
  return new anchor.BN(num);
}
