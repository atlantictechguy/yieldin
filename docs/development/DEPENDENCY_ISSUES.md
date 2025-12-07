# Yeildin Protocol - Dependency Issues & Solutions

## Build Environment Setup (December 5, 2025)

This document tracks all dependency issues encountered during the build process and their resolutions.

---

## Summary of Changes

### Critical Version Updates
- **Solana CLI**: Upgraded from 2.1.0 to 3.1.2
- **Anchor.toml**: Updated `solana_version` from "2.1.0" to "3.1.2"
- **Rust**: Upgraded from system rust 1.75.0 to 1.91.1 via rustup

---

## Dependency Issues Encountered

### 1. Node.js/NPM Not Installed
**Problem**: Node.js and npm were not available on the system.

**Error**:
```
Command 'npm' not found, but can be installed with:
sudo apt install npm
```

**Solution**: 
```bash
sudo apt update && sudo apt install -y nodejs npm
```

**Result**: Installed Node.js v18.19.1 and npm 9.2.0

---

### 2. Rust Version Conflict with indexmap
**Problem**: The Solana 2.1.0 tools shipped with rustc 1.79.0-dev, but the latest `indexmap` crate (v2.12.1) requires rustc 1.82 or newer.

**Error**:
```
error: rustc 1.79.0-dev is not supported by the following package:
indexmap@2.12.1 requires rustc 1.82
```

**Root Cause**: Dependency chain:
- `borsh v1.6.0` → requires newer `indexmap`
- `solana-program v2.3.0` → requires `borsh ^1.5.5`
- Anchor 0.31.1 → requires compatible Solana SDK

**Failed Attempts**:
1. Downgrading `borsh` to 1.5.1 - blocked by solana-program requirements
2. Adding Cargo patch section - incorrect syntax for same-source patches
3. Using Solana 2.1.0, 2.1.8, 3.0.13 - all shipped with rustc 1.79.0-dev

**Solution**: 
Upgraded to Solana CLI 3.1.2 which includes rustc 1.81.0 that supports indexmap 2.12.1:
```bash
sh -c "$(curl -sSfL https://release.anza.xyz/v3.1.2/install)"
```

**Updated Configuration** (`Anchor.toml`):
```toml
[toolchain]
anchor_version = "0.31.1"
solana_version = "3.1.2"  # Changed from "2.1.0"
```

---

### 3. Anchor CLI Not Installed
**Problem**: Anchor build tools were not available.

**Error**:
```
Command 'anchor' not found
```

**Solution**: Installed Anchor Version Manager (avm) and Anchor 0.31.1:
```bash
# Install rustup first for newer Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source "$HOME/.cargo/env"

# Install avm
cargo install --git https://github.com/coral-xyz/anchor avm --locked --force

# Install and activate Anchor 0.31.1
avm install 0.31.1
avm use 0.31.1
```

---

### 4. IDL Generation Failures
**Problem**: Anchor IDL build fails with trait implementation errors for zero-copy types.

**Error**:
```
error[E0599]: no function or associated item named `get_full_path` found for struct `observation::Observation`
error[E0599]: no function or associated item named `create_type` found for struct `observation::Observation`
error[E0599]: no function or associated item named `insert_types` found for struct `observation::Observation`
```

**Affected Structs**:
- `state::observation::Observation` (with `#[account(zero_copy(unsafe))]`)
- `state::unified_pool::SupportedToken` (with `#[account(zero_copy(unsafe))]`)

**Root Cause**: The `IdlBuild` trait methods are not automatically implemented for zero-copy account types in Anchor 0.31.1.

**Workaround**: Build without IDL generation:
```bash
anchor build --no-idl
```

**Status**: ⚠️ **NEEDS FIX** - This prevents proper IDL generation for client libraries. Consider either:
1. Implementing `IdlBuild` trait manually for zero-copy types
2. Using regular `#[account]` instead of `#[account(zero_copy(unsafe))]` if possible
3. Upgrading to newer Anchor version if available

---

### 5. Stack Size Warnings
**Problem**: Two functions exceed Solana's 4096-byte stack frame limit.

**Warnings**:
```
Error: Function _ZN89_$LT$yeildin..state..unified_pool..UnifiedPoolState$u20$as$u20$core..default..Default$GT$7default17h89a1a34fc5ac8897E 
Stack offset of 4216 exceeded max offset of 4096 by 120 bytes

Error: Function _ZN131_$LT$yeildin..instructions..swap..MagicSwap$u20$as$u20$anchor_lang..Accounts$LT$yeildin..instructions..swap..MagicSwapBumps$GT$$GT$12try_accounts17h0d08f53163213e24E 
Stack offset of 4104 exceeded max offset of 4096 by 8 bytes
```

**Affected Code**:
1. `UnifiedPoolState::default()` - exceeds by 120 bytes
2. `MagicSwap::try_accounts()` - exceeds by 8 bytes

**Impact**: ⚠️ **MEDIUM PRIORITY** - May cause undefined behavior during execution

**Recommended Fixes**:
1. **UnifiedPoolState**: Consider using heap allocation or Box<> for large arrays
2. **MagicSwap**: Reduce local variable sizes or split into smaller functions
3. Use `#[inline(never)]` to prevent inlining of large functions

---

### 6. Deprecated Token Transfer Functions
**Problem**: Using deprecated `transfer()` function instead of `transfer_checked()`.

**Warnings**:
```
warning: use of deprecated function `anchor_spl::token_2022::transfer`: 
please use `transfer_checked` or `transfer_checked_with_fee` instead
```

**Affected Files**:
- `src/instructions/deposit.rs:218`
- `src/instructions/swap.rs:273`
- `src/instructions/swap.rs:299`
- `src/instructions/withdraw.rs:245`

**Recommended Fix**: Replace all instances of:
```rust
anchor_spl::token_interface::transfer(cpi_ctx, amount)?;
```

With:
```rust
anchor_spl::token_interface::transfer_checked(cpi_ctx, amount, decimals)?;
```

**Status**: ⚠️ **LOW PRIORITY** - Works but should be updated for best practices

---

### 7. Unused Imports
**Problem**: Several unused imports causing warnings.

**Warnings**:
```
warning: unused import: `Transfer` in deposit.rs:13
warning: unused import: `crate::error::YeildinError` in initialize.rs:5
warning: unused import: `self` in initialize.rs:8
warning: unused import: `TokenAccount` in initialize.rs:9
```

**Recommended Fix**: Remove unused imports to clean up codebase.

---

### 8. Ambiguous Glob Re-exports
**Problem**: Multiple modules export items with the same name.

**Warning**:
```
warning: ambiguous glob re-exports
--> src/instructions/mod.rs:11:9
pub use add_token::*;  // exports `handler`
pub use withdraw::*;   // also exports `handler`
```

**Recommended Fix**: Use explicit exports instead of glob patterns, or rename handler functions to be unique.

---

### 9. NPM Dependency Warnings
**Problem**: Some npm packages require Node.js 20+ but we're using 18.19.1.

**Warnings**:
```
npm WARN EBADENGINE Unsupported engine {
  package: '@solana/codecs-core@2.3.0',
  required: { node: '>=20.18.0' },
  current: { node: 'v18.19.1', npm: '9.2.0' }
}
```

**Status**: ⚠️ **INFORMATIONAL** - Packages work despite warning. Consider upgrading to Node.js 20+ in production.

**Deprecated Packages**:
- `@pythnetwork/price-service-client@1.9.1` → Use `@pythnetwork/hermes-client` instead
- Various glob/rimraf packages → Upgrade to v4+ versions

---

## Build Artifacts

### Successfully Built
- **Program Binary**: `target/deploy/yeildin.so` (432 KB)
- **Program Keypair**: `target/deploy/yeildin-keypair.json`
- **Program ID**: `YELDpBFfRmKZQCqgzjvnS3KXZEmhAhZSVkiQMGdKJce`

### Not Generated
- **IDL File**: Failed to generate due to zero-copy trait issues

---

## Environment Configuration

### Required Tools
```bash
# System packages
nodejs v18.19.1+
npm 9.2.0+

# Rust toolchain
rustc 1.91.1+
cargo (latest stable)

# Solana tools
solana-cli 3.1.2+
anchor-cli 0.31.1

# Version managers
rustup (for Rust management)
avm (for Anchor version management)
```

### Environment Variables
```bash
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"
export PATH="$HOME/.cargo/bin:$PATH"
```

---

## Testing Status

### Local Build: ✅ Success
```bash
anchor build --no-idl
```

### Devnet Deployment: ⏸️ Blocked
- Requires ~3.08 SOL for deployment
- Current balance: 2 SOL (airdrop rate limited)

### Test Execution: ⏸️ Blocked
- Requires IDL generation or workaround
- Can run with manual test execution

---

## Action Items

### High Priority
1. ✅ Fix Solana version compatibility (COMPLETED - upgraded to 3.1.2)
2. ⚠️ Resolve IDL generation for zero-copy types
3. ⚠️ Fix stack size issues in UnifiedPoolState and MagicSwap

### Medium Priority
4. Update deprecated token transfer functions to `transfer_checked()`
5. Clean up unused imports
6. Resolve ambiguous glob re-exports

### Low Priority
7. Upgrade Node.js to v20+ for full package support
8. Update deprecated npm packages
9. Consider upgrading Anchor to newer version if available

---

## References

- [Anchor Framework Documentation](https://www.anchor-lang.com/)
- [Solana Documentation](https://docs.solana.com/)
- [Anza Release Notes](https://github.com/anza-xyz/agave/releases)
- [Rust Version Requirements](https://doc.rust-lang.org/cargo/reference/manifest.html#the-rust-version-field)

---

**Last Updated**: December 5, 2025
**Build Status**: ✅ Compiles Successfully (with warnings)
**Deployment Status**: ⏸️ Ready (awaiting devnet SOL)
