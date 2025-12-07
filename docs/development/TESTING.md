# Yeildin Protocol - Testing Guide

## Overview

This document provides comprehensive testing instructions for the Yeildin Protocol, including required resources, test setup, and detailed test procedures.

---

## Table of Contents

1. [Testing Environment Setup](#testing-environment-setup)
2. [Required Testing Resources](#required-testing-resources)
3. [Test Categories](#test-categories)
4. [Running Tests](#running-tests)
5. [Test Coverage](#test-coverage)
6. [Continuous Integration](#continuous-integration)

---

## Testing Environment Setup

### Local Validator Setup

```bash
# Start local validator with required programs
solana-test-validator \
  --bpf-program TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA spl_token.so \
  --bpf-program TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb spl_token_2022.so \
  --clone-upgradeable-program FsJ3A3u2vn5cTVofAjvy6y5kwABJAqYWpe4975bi2epH \
  --url devnet \
  --reset
```

### Environment Variables

Create a `.env.test` file (do NOT commit):

```bash
# RPC Configuration
SOLANA_RPC_URL=http://localhost:8899
SOLANA_WS_URL=ws://localhost:8900

# Test Wallet Path
WALLET_PATH=~/.config/solana/id.json

# Feature Flags
ENABLE_VERBOSE_LOGS=true
TEST_TIMEOUT=60000

# External Program Addresses (for mainnet fork testing)
PUMP_FUN_PROGRAM_ID=6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P
RAYDIUM_CP_PROGRAM_ID=CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C
PYTH_PROGRAM_ID=FsJ3A3u2vn5cTVofAjvy6y5kwABJAqYWpe4975bi2epH
```

---

## Required Testing Resources

### RPC Endpoints

| Purpose | Endpoint | Rate Limit |
|---------|----------|------------|
| Local Testing | `http://localhost:8899` | Unlimited |
| Devnet Integration | `https://api.devnet.solana.com` | 40/10s |
| Mainnet Fork | Helius/QuickNode | Varies |

### Test Wallets

| Wallet | Purpose | Funding Required |
|--------|---------|------------------|
| **Deployer** | Program deployment | 5 SOL (devnet) |
| **Admin** | Protocol administration | 1 SOL |
| **User1** | Standard operations | 2 SOL |
| **User2** | Multi-user testing | 2 SOL |
| **Attacker** | Security testing | 1 SOL |

### Generate Test Wallets

```bash
# Generate test wallets
mkdir -p test-wallets
solana-keygen new -o test-wallets/deployer.json --no-bip39-passphrase
solana-keygen new -o test-wallets/admin.json --no-bip39-passphrase
solana-keygen new -o test-wallets/user1.json --no-bip39-passphrase
solana-keygen new -o test-wallets/user2.json --no-bip39-passphrase
solana-keygen new -o test-wallets/attacker.json --no-bip39-passphrase
```

### Test Tokens

| Token | Decimals | Purpose |
|-------|----------|---------|
| **MockSOL** | 9 | Quote token simulation |
| **MockMeme1** | 6 | Meme coin simulation |
| **MockMeme2** | 6 | Multi-token testing |
| **MockMeme3** | 9 | Different decimals testing |

### External APIs

| Service | Purpose | Cost |
|---------|---------|------|
| **Pyth Mock** | Price feed simulation | Free |
| **Jito (devnet)** | Bundle testing | Free |

---

## Test Categories

### 1. Unit Tests (Rust)

Location: `programs/yeildin/src/` (inline tests)

```rust
#[cfg(test)]
mod tests {
    // Math tests
    // State serialization tests
    // Utility function tests
}
```

**Coverage Areas:**
- Redemption rate calculations
- Dynamic fee calculations
- Curve convergence math
- Fixed-point arithmetic
- State serialization/deserialization

### 2. Integration Tests (TypeScript)

Location: `tests/`

| Test File | Purpose |
|-----------|---------|
| `initialize.test.ts` | Protocol initialization |
| `deposit.test.ts` | Deposit operations |
| `withdraw.test.ts` | Withdrawal operations |
| `swap.test.ts` | Magic swap operations |
| `fees.test.ts` | Dynamic fee mechanism |
| `oracle.test.ts` | Pyth oracle integration |
| `security.test.ts` | Security edge cases |

### 3. End-to-End Tests

Location: `tests/e2e/`

| Test File | Purpose |
|-----------|---------|
| `full-flow.test.ts` | Complete user journey |
| `magic-swap-bundle.test.ts` | Jito bundle testing |
| `multi-user.test.ts` | Concurrent operations |

### 4. Property-Based Tests

Location: `programs/yeildin/src/` (using `proptest`)

**Properties to Verify:**
- LP tokens minted ≤ deposited value
- Total LP supply = sum of all user balances
- Redemption rate monotonically increases (fees only)
- Fee multiplier never exceeds maximum

### 5. Fuzz Tests

Location: `tests/fuzz/`

**Fuzz Targets:**
- Random deposit amounts
- Random withdrawal amounts
- Random swap combinations
- Malformed account inputs

---

## Running Tests

### Quick Start

```bash
# Install dependencies
yarn install

# Run all tests
anchor test

# Run tests without rebuilding
anchor test --skip-build

# Run specific test file
yarn run ts-mocha -p ./tsconfig.json -t 1000000 tests/initialize.test.ts
```

### Rust Unit Tests

```bash
# Run all Rust tests
cargo test --lib

# Run specific test module
cargo test --lib math::redemption_rate

# Run with output
cargo test --lib -- --nocapture

# Run property tests
cargo test --lib -- --test-threads=1
```

### Integration Tests

```bash
# Run with local validator (default)
anchor test

# Run against devnet
anchor test --provider.cluster devnet

# Run with verbose logging
RUST_LOG=debug anchor test
```

### Performance Tests

```bash
# Run compute unit benchmarks
yarn test:performance

# Profile specific instruction
yarn test:profile deposit
```

### Security Tests

```bash
# Run security-focused tests
yarn test:security

# Run fuzz tests (extended duration)
yarn test:fuzz --duration 3600
```

---

## Test Specifications

### Initialize Protocol Tests

```typescript
describe("Initialize Protocol", () => {
  it("creates AmmConfig with correct parameters", async () => {
    // Test AmmConfig creation
  });

  it("creates UnifiedPoolState singleton", async () => {
    // Test pool state initialization
  });

  it("mints LP token with Token-2022 and transfer fee", async () => {
    // Test LP token creation with 3 BPS transfer fee
  });

  it("fails when called twice", async () => {
    // Test idempotency
  });

  it("fails with invalid authority", async () => {
    // Test access control
  });
});
```

### Deposit Tests

```typescript
describe("Deposit", () => {
  it("mints correct LP tokens based on redemption rate", async () => {
    // Test LP minting calculation
  });

  it("applies dynamic deposit fee (2x multiplier)", async () => {
    // Test fee mechanism
  });

  it("updates internal virtual LP supply", async () => {
    // Test state updates
  });

  it("transfers tokens to vault PDA", async () => {
    // Test token transfer
  });

  it("fails with unsupported token", async () => {
    // Test validation
  });

  it("fails with zero amount", async () => {
    // Test edge case
  });

  it("handles Token-2022 tokens", async () => {
    // Test Token-2022 compatibility
  });
});
```

### Withdraw Tests

```typescript
describe("Withdraw", () => {
  it("burns correct LP tokens", async () => {
    // Test LP burning
  });

  it("applies dynamic withdrawal fee (3x multiplier)", async () => {
    // Test fee mechanism
  });

  it("returns proportional assets", async () => {
    // Test asset distribution
  });

  it("updates pool state correctly", async () => {
    // Test state updates
  });

  it("fails with insufficient LP balance", async () => {
    // Test validation
  });

  it("fails with zero amount", async () => {
    // Test edge case
  });
});
```

### Magic Swap Tests

```typescript
describe("Magic Swap", () => {
  it("swaps tokens using floor price valuation", async () => {
    // Test swap calculation
  });

  it("applies dynamic swap fee (3x multiplier)", async () => {
    // Test fee mechanism
  });

  it("enforces slippage protection", async () => {
    // Test slippage check
  });

  it("updates observation state", async () => {
    // Test oracle update
  });

  it("adds fee to internal virtual supply", async () => {
    // Test yield accrual
  });

  it("fails when output below minimum", async () => {
    // Test slippage protection
  });
});
```

### Dynamic Fee Tests

```typescript
describe("Dynamic Fee Mechanism", () => {
  it("starts at base fee rate (1 BPS of 1 BPS)", async () => {
    // Test initial fee
  });

  it("increases 3x on swap", async () => {
    // Test swap fee increase
  });

  it("increases 3x on withdraw", async () => {
    // Test withdraw fee increase
  });

  it("increases 2x on deposit", async () => {
    // Test deposit fee increase
  });

  it("decays over time", async () => {
    // Test fee decay
  });

  it("caps at maximum fee multiplier", async () => {
    // Test max fee
  });

  it("decay rate varies with proximity to max", async () => {
    // Test variable decay
  });
});
```

### Redemption Rate Tests

```typescript
describe("Redemption Rate", () => {
  it("starts at 1.0", async () => {
    // Test initial rate
  });

  it("increases when fees collected", async () => {
    // Test yield accrual
  });

  it("remains stable on proportional withdraw", async () => {
    // Test withdrawal effect
  });

  it("handles zero LP supply edge case", async () => {
    // Test edge case
  });
});
```

### Security Tests

```typescript
describe("Security", () => {
  it("rejects unauthorized config updates", async () => {
    // Test access control
  });

  it("rejects tokens with retained mint authority", async () => {
    // Test token validation
  });

  it("validates all account inputs", async () => {
    // Test account validation
  });

  it("prevents arithmetic overflow", async () => {
    // Test overflow protection
  });

  it("prevents arithmetic underflow", async () => {
    // Test underflow protection
  });

  it("rejects stale oracle prices", async () => {
    // Test oracle validation
  });

  it("prevents account substitution attacks", async () => {
    // Test PDA validation
  });
});
```

---

## Test Coverage

### Coverage Goals

| Category | Target | Current |
|----------|--------|---------|
| Line Coverage | 80% | TBD |
| Branch Coverage | 75% | TBD |
| Function Coverage | 90% | TBD |

### Generating Coverage Report

```bash
# Install coverage tools
cargo install cargo-tarpaulin

# Generate Rust coverage
cargo tarpaulin --out Html

# View report
open tarpaulin-report.html
```

---

## Continuous Integration

### GitHub Actions Workflow

```yaml
# .github/workflows/test.yml
name: Test

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Rust
        uses: actions-rs/toolchain@v1
        with:
          toolchain: 1.81.0
          
      - name: Setup Solana
        run: |
          sh -c "$(curl -sSfL https://release.anza.xyz/v2.1.0/install)"
          echo "$HOME/.local/share/solana/install/active_release/bin" >> $GITHUB_PATH
          
      - name: Setup Anchor
        run: |
          cargo install --git https://github.com/coral-xyz/anchor avm --locked --force
          avm install 0.31.0
          avm use 0.31.0
          
      - name: Install Dependencies
        run: yarn install
        
      - name: Build
        run: anchor build
        
      - name: Run Rust Tests
        run: cargo test --lib
        
      - name: Run Integration Tests
        run: anchor test
```

---

## Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| "Transaction too large" | Split into multiple transactions |
| "Insufficient compute units" | Increase CU limit in transaction |
| "Account not found" | Ensure accounts are created first |
| "Invalid program id" | Verify program deployment |
| "Blockhash not found" | Retry with fresh blockhash |

### Debug Commands

```bash
# View program logs
solana logs <PROGRAM_ID>

# Decode transaction
solana confirm -v <TX_SIGNATURE>

# Check account data
solana account <ACCOUNT_ADDRESS>
```

---

## Appendix: Test Data

### Sample Test Configurations

```typescript
// tests/utils/constants.ts
export const TEST_CONFIG = {
  baseFeeRate: 1, // 1 BPS of 1 BPS
  maxFeeMultiplier: 100,
  feeDecayPeriod: 60, // seconds
  feeDecayRate: 0.1, // 10%
  oracleStalenessThreshold: 10, // seconds
  lpTokenDecimals: 6,
  transferFeeBps: 3,
};
```

### Mock Price Feeds

```typescript
// tests/utils/mocks.ts
export const MOCK_PRICES = {
  SOL_USD: 100_00000000, // $100.00 (8 decimals)
  MEME1_SOL: 0_001000000, // 0.001 SOL (9 decimals)
  MEME2_SOL: 0_002000000, // 0.002 SOL (9 decimals)
};
```

---

## Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | Dec 4, 2025 | Yeildin Team | Initial testing guide |
