# 🛠️ Yeildin Protocol - Development Guide

This guide covers everything you need to set up, build, test, and develop the Yeildin Protocol.

---

## 📋 Table of Contents

1. [Environment Setup](#environment-setup)
2. [Project Structure](#project-structure)
3. [Building the Project](#building-the-project)
4. [Running Tests](#running-tests)
5. [Local Development](#local-development)
6. [Debugging](#debugging)
7. [Common Issues](#common-issues)

---

## Environment Setup

### Prerequisites

#### 1. Install Rust

```bash
# Install Rust using rustup
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Set the default toolchain
rustup default 1.91.1

# Verify installation
rustc --version
cargo --version
```

#### 2. Install Solana CLI

```bash
# Install Solana CLI tools
sh -c "$(curl -sSfL https://release.anza.xyz/stable/install)"

# Verify installation
solana --version

# Generate a new keypair (if you don't have one)
solana-keygen new

# Set to localhost for development
solana config set --url localhost
```

#### 3. Install Anchor Framework

```bash
# Install Anchor Version Manager (avm)
cargo install --git https://github.com/coral-xyz/anchor avm --locked --force

# Install Anchor
avm install 0.31.1
avm use 0.31.1

# Verify installation
anchor --version
```

#### 4. Install Node.js and Yarn

```bash
# Install Node.js (using nvm recommended)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
nvm install 18
nvm use 18

# Install Yarn
npm install -g yarn

# Verify installation
node --version
yarn --version
```

### Environment Variables

```bash
# Copy the example environment file
cp .env.example .env

# Edit .env with your values
# SOLANA_RPC_URL - Your RPC endpoint
# JUPITER_API_KEY - Optional Jupiter API key
```

---

## Project Structure

```
yeildin/
├── programs/
│   └── yeildin/
│       └── src/
│           ├── lib.rs                 # Program entrypoint
│           ├── state/                 # Account state definitions
│           │   ├── unified_pool.rs    # Pool state
│           │   ├── amm_config.rs      # Protocol config
│           │   └── supported_token_config.rs
│           ├── instructions/          # Instruction handlers
│           │   ├── initialize.rs      # Protocol initialization
│           │   ├── admin.rs           # Admin functions
│           │   ├── deposit.rs         # Deposit tokens
│           │   ├── withdraw.rs        # Withdraw tokens
│           │   └── create_token_config.rs
│           ├── math/                  # Mathematical logic
│           │   ├── curve_convergence.rs
│           │   ├── redemption_rate.rs
│           │   └── dynamic_fees.rs
│           └── error.rs               # Custom error codes
├── tests/                             # TypeScript test suite
│   ├── initialize.test.ts
│   ├── deposit.test.ts
│   ├── withdraw.test.ts
│   └── utils/
├── scripts/                           # Deployment and admin scripts
│   ├── mainnet-init.ts
│   ├── check-pool-state.ts
│   └── ...
├── docs/                              # Documentation
│   ├── overview/
│   ├── technical/
│   ├── development/
│   └── deployment/
├── metadata/                          # LP token metadata
├── Anchor.toml                        # Anchor configuration
├── Cargo.toml                         # Rust dependencies
└── package.json                       # Node.js dependencies
```

---

## Building the Project

### Initial Setup

```bash
# Clone the repository
git clone https://github.com/atlantictechguy/yeildin.git
cd yeildin

# Install JavaScript dependencies
yarn install
```

### Build Commands

#### Standard Build (for localnet/devnet)

```bash
# Build the Solana program
anchor build

# This creates:
# - target/deploy/yeildin.so (program binary)
# - target/idl/yeildin.json (interface definition)
# - target/types/yeildin.ts (TypeScript types)
```

#### Build with Feature Flags

```bash
# Build for devnet
anchor build -- --features devnet

# Build for mainnet
anchor build -- --features mainnet
```

**Note**: The mainnet build includes compile-time checks that prevent deployment with simplified pricing functions.

#### Verify Build

```bash
# Check the program keypair
solana address -k target/deploy/yeildin-keypair.json

# Verify the program hash (after deployment)
anchor verify <PROGRAM_ID>
```

### Rust Unit Tests

```bash
# Run Rust unit tests
cargo test --lib

# Run with specific features
cargo test --lib --features devnet

# Run with output
cargo test --lib -- --nocapture
```

---

## Running Tests

### Full Test Suite

```bash
# Run all tests with local validator
anchor test

# This will:
# 1. Start a local Solana validator
# 2. Build and deploy the program
# 3. Run all TypeScript tests
# 4. Shut down the validator
```

### Specific Test Files

```bash
# Run a single test file
yarn run ts-mocha -p ./tsconfig.json tests/initialize.test.ts

# Run with longer timeout
yarn run ts-mocha -p ./tsconfig.json -t 1000000 tests/deposit.test.ts
```

### Test with Local Deployment

```bash
# Start local validator in separate terminal
solana-test-validator

# Deploy program
anchor deploy

# Run tests without redeploying
anchor test --skip-deploy
```

### Verbose Testing

```bash
# Run with Rust logs
RUST_LOG=debug anchor test

# Run with verbose Anchor logs
ANCHOR_LOG=debug anchor test
```

### Test Coverage

All tests should pass before submitting PRs:

```
✓ Initialize Protocol (4 tests)
✓ Deposit Tests (9 tests)
✓ Withdraw Tests (6 tests)
✓ Dynamic Fee Mechanism (25 tests)
✓ Redemption Rate (9 tests)
✓ Magic Swap (11 tests)

Total: 64 tests
```

See [TESTING.md](./TESTING.md) for detailed testing documentation.

---

## Local Development

### Start Local Development Environment

```bash
# Terminal 1: Start local validator
solana-test-validator

# Terminal 2: Build and deploy
anchor build
anchor deploy

# Terminal 3: Run your development script
ts-node scripts/your-dev-script.ts
```

### Watch Mode (for rapid iteration)

```bash
# In one terminal, watch for Rust changes
cargo watch -x "build --manifest-path programs/yeildin/Cargo.toml"

# In another, watch for TypeScript changes
yarn run tsc --watch
```

### Working with Program Logs

```bash
# View program logs
solana logs

# View specific program logs
solana logs <PROGRAM_ID>

# View logs with filter
solana logs | grep "YourPattern"
```

---

## Debugging

### Debugging Rust Programs

#### Using msg! Macro

```rust
use anchor_lang::prelude::*;

pub fn deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
    msg!("Deposit called with amount: {}", amount);
    
    // Your logic here
    
    msg!("Deposit completed successfully");
    Ok(())
}
```

#### Debugging Tests

```bash
# Run with Rust backtrace
RUST_BACKTRACE=1 anchor test

# Run with full backtrace
RUST_BACKTRACE=full anchor test
```

### Debugging TypeScript Tests

```typescript
// Add console logs
console.log("Pool state:", poolState);
console.log("User balance:", userBalance.toString());

// Use debugger (with ts-node)
debugger; // Add breakpoint

// Pretty print BN values
import { BN } from "@coral-xyz/anchor";
console.log("Amount:", new BN(amount).toString());
```

### Common Debug Commands

```bash
# Check account info
solana account <ADDRESS>

# Check program info
solana program show <PROGRAM_ID>

# Check token account
spl-token account-info <TOKEN_ADDRESS>

# Check token balance
spl-token balance <MINT_ADDRESS>
```

---

## Common Issues

### Issue: "Program failed to complete"

**Cause**: Usually compute budget exceeded or account validation failure.

**Solution**:
```bash
# Check logs for specific error
solana logs

# Increase compute budget in code
use anchor_lang::solana_program::compute_budget::ComputeBudgetInstruction;

let compute_ix = ComputeBudgetInstruction::set_compute_unit_limit(300_000);
```

### Issue: "Account does not exist"

**Cause**: Trying to access account that hasn't been initialized.

**Solution**:
- Verify account is initialized before use
- Check PDA derivation is correct
- Ensure account is funded

### Issue: "Transport error"

**Cause**: RPC endpoint issues or network problems.

**Solution**:
```bash
# Check RPC health
curl -X POST -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}' http://localhost:8899

# Try different RPC
solana config set --url https://api.devnet.solana.com
```

### Issue: Build fails with "anchor not found"

**Cause**: Anchor not installed or not in PATH.

**Solution**:
```bash
# Reinstall Anchor
avm install 0.31.1
avm use 0.31.1

# Check PATH
echo $PATH | grep .avm
```

### Issue: Tests timeout

**Cause**: Tests taking too long, validator not responding.

**Solution**:
```bash
# Increase timeout in test
yarn run ts-mocha -p ./tsconfig.json -t 1000000 tests/your-test.ts

# Check validator is running
solana cluster-version
```

---

## Best Practices

### Development Workflow

1. **Branch off main**: `git checkout -b feature/my-feature`
2. **Make small commits**: Commit frequently with clear messages
3. **Test as you go**: Run tests after each change
4. **Update docs**: Keep documentation in sync with code
5. **Run full test suite**: Before pushing, run `anchor test`

### Code Quality

```bash
# Format Rust code
cargo fmt

# Lint Rust code
cargo clippy

# Format TypeScript code
yarn lint:fix
```

### Security Checks

Before committing:

```bash
# Verify no sensitive files
git status --ignored

# Check for secrets
git diff | grep -i "key\|secret\|password"

# Verify gitignore
git check-ignore -v <filename>
```

---

## Additional Resources

### Documentation
- [Anchor Book](https://book.anchor-lang.com/)
- [Solana Cookbook](https://solanacookbook.com/)
- [Solana Program Library](https://spl.solana.com/)

### Tools
- [Solana Explorer](https://explorer.solana.com/)
- [Anchor VSCode Extension](https://marketplace.visualstudio.com/items?itemName=project-serum.anchor)

### Community
- [Solana Discord](https://discord.gg/solana)
- [Anchor Discord](https://discord.gg/anchor)

---

## Getting Help

If you're stuck:

1. Check this guide and other docs in `/docs`
2. Search existing GitHub issues
3. Ask in GitHub Discussions
4. Join community Discord (coming soon)

---

*Last Updated: December 6, 2025*
