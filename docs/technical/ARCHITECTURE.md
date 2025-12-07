# Yeildin Protocol Architecture

## Overview

Yeildin Protocol is a Solana-based DeFi protocol featuring a unified liquidity pool with convergent curve pricing. This document outlines the architectural decisions, particularly the separation between on-chain program logic and client-side convenience functions.

## Table of Contents

1. [Core Architecture](#core-architecture)
2. [On-Chain vs Client-Side](#on-chain-vs-client-side)
3. [Solana Constraints](#solana-constraints)
4. [Smart Contract Structure](#smart-contract-structure)
5. [Client SDK](#client-sdk)
6. [Usage Examples](#usage-examples)

---

## Core Architecture

### Design Principles

1. **Minimal On-Chain Logic**: Keep smart contracts focused on atomic operations
2. **Client-Side Orchestration**: Complex multi-step operations handled off-chain
3. **Gas Efficiency**: Reduce compute units by avoiding unnecessary on-chain calculations
4. **Composability**: Provide simple primitives that clients can compose

### Architecture Layers

```
┌─────────────────────────────────────────────┐
│           Frontend Applications             │
│   (Web UI, Mobile Apps, Trading Bots)       │
└─────────────────┬───────────────────────────┘
                  │
┌─────────────────▼───────────────────────────┐
│          Client-Side SDK (TypeScript)       │
│  - Magic Operations (convenience functions) │
│  - Route Calculation                        │
│  - Price Aggregation                        │
│  - Slippage Protection                      │
└─────────────────┬───────────────────────────┘
                  │
┌─────────────────▼───────────────────────────┐
│      On-Chain Program (Rust/Anchor)         │
│  - Deposit (atomic)                         │
│  - Withdraw (atomic)                        │
│  - Add Token Support (atomic)               │
│  - Initialize Pool (atomic)                 │
│  - Update Config (atomic)                   │
└─────────────────────────────────────────────┘
```

---

## On-Chain vs Client-Side

### Critical Architectural Decision

**Problem Identified**: Initial implementation incorrectly placed "Magic" convenience functions (`magic_swap`, `magic_add_liquidity`) as on-chain Solana program instructions.

**Why This Was Wrong**:
- Magic functions require complex routing logic
- They need to query external DEX prices
- They may compose multiple transactions
- They exceed Solana's compute unit budget (200,000 max)
- They violate account limits (32 accounts per transaction)
- They require Cross-Program Invocation (CPI) to external programs

**Solution**: Move Magic functions to client-side TypeScript SDK

### What Belongs On-Chain

**Atomic Operations Only**:
- `deposit`: Add liquidity to pool, mint LP tokens
- `withdraw`: Remove liquidity from pool, burn LP tokens
- `add_token_support`: Admin operation to whitelist new tokens
- `initialize_protocol`: One-time pool setup
- `update_amm_config`: Admin parameter updates
- `update_pool_status`: Pause/unpause functionality

**Characteristics**:
- Single, indivisible operation
- No external dependencies
- Deterministic gas costs
- No complex routing logic
- Direct state mutations only

### What Belongs Client-Side

**Convenience/Magic Functions**:
- `magicSwap`: Intelligent swap routing with DEX integration
- `magicAddLiquidity`: Simplified deposit with auto-calculations
- `magicRemoveLiquidity`: Simplified withdrawal with slippage protection
- `queryTokenPrice`: Price aggregation from multiple sources
- `estimateSwapOutput`: Pre-transaction simulation

**Characteristics**:
- Compose multiple on-chain calls
- Query external data sources
- Perform complex calculations
- Handle routing and path-finding
- Provide user-friendly abstractions

---

## Solana Constraints

Understanding Solana's limitations is crucial to proper architecture:

### Compute Unit Limits

- **Maximum**: 200,000 compute units (CU) per transaction
- **Typical Usage**: Simple transfers ~5,000 CU, complex DeFi ~150,000 CU
- **Impact**: Cannot perform extensive loops, complex math, or multi-hop routing on-chain

### Account Limits

- **Maximum**: 32 accounts per transaction
- **Impact**: Cannot route through many pools or tokens in a single transaction

### Cross-Program Invocation (CPI)

- **Depth Limit**: 4 levels of nested CPI calls
- **Account Propagation**: CPIs must pass accounts down the call stack
- **Impact**: Complex interactions with multiple DEXs become impractical

### Transaction Size

- **Maximum**: 1232 bytes per transaction
- **Impact**: Limited instruction data and number of accounts

### Why Magic Functions Failed These Constraints

```rust
// This CANNOT work on-chain:
pub fn magic_swap(ctx: Context<MagicSwap>, amount_in: u64) -> Result<()> {
    // ❌ Query external DEX prices (requires CPI to multiple programs)
    let jupiter_price = query_jupiter()?;
    let raydium_price = query_raydium()?;
    
    // ❌ Complex routing logic (exceeds compute units)
    let best_route = find_optimal_path(&prices, max_hops)?;
    
    // ❌ Execute multi-hop swap (exceeds account limit)
    for hop in best_route.hops {
        execute_swap_on_dex(&hop)?;  // Each CPI adds accounts
    }
    
    Ok(())
}
```

**Why It Fails**:
1. Each external price query is a CPI (compute cost + account cost)
2. Routing algorithm uses loops and comparisons (compute cost)
3. Multi-hop execution requires many accounts (exceeds 32 limit)
4. Total compute easily exceeds 200,000 CU

---

## Smart Contract Structure

### Program Entry Points

Located in `programs/yeildin/src/lib.rs`:

```rust
use anchor_lang::prelude::*;

#[program]
pub mod yeildin {
    use super::*;

    /// Initialize the protocol and pool
    pub fn initialize_protocol(ctx: Context<InitializeProtocol>) -> Result<()> {
        instructions::initialize::handler(ctx)
    }

    /// Add a new token to the pool
    pub fn add_token_support(
        ctx: Context<AddToken>,
        token_config: TokenConfig
    ) -> Result<()> {
        instructions::add_token::handler(ctx, token_config)
    }

    /// Deposit tokens into pool, receive LP tokens
    pub fn deposit(
        ctx: Context<Deposit>,
        amount: u64,
        min_lp_amount: u64
    ) -> Result<()> {
        instructions::deposit::handler(ctx, amount, min_lp_amount)
    }

    /// Withdraw tokens from pool, burn LP tokens
    pub fn withdraw(
        ctx: Context<Withdraw>,
        lp_amount: u64,
        min_token_amount: u64
    ) -> Result<()> {
        instructions::withdraw::handler(ctx, lp_amount, min_token_amount)
    }

    /// Update AMM configuration (admin only)
    pub fn update_amm_config(
        ctx: Context<UpdateAmmConfig>,
        new_config: AmmConfig
    ) -> Result<()> {
        instructions::admin::update_config_handler(ctx, new_config)
    }

    /// Update pool status (pause/unpause)
    pub fn update_pool_status(
        ctx: Context<UpdatePoolStatus>,
        new_status: PoolStatus
    ) -> Result<()> {
        instructions::admin::update_status_handler(ctx, new_status)
    }
}
```

### State Accounts

Located in `programs/yeildin/src/state/`:

#### UnifiedPoolState
```rust
#[account(zero_copy)]
pub struct UnifiedPoolState {
    pub authority: Pubkey,
    pub supported_tokens: [TokenData; MAX_SUPPORTED_TOKENS],
    pub token_count: u16,
    pub total_lp_supply: u64,
    pub protocol_fees_collected: u64,
    pub pool_status: PoolStatus,
    pub last_update_timestamp: i64,
    pub bump: u8,
}
```

- Uses `zero_copy` to avoid stack size limits
- Holds up to 32 tokens (`MAX_SUPPORTED_TOKENS`)
- Tracks total liquidity and fees

#### AmmConfig
```rust
#[account]
pub struct AmmConfig {
    pub target_price_authority: Pubkey,
    pub fee_tier_swap: u16,
    pub fee_tier_deposit: u16,
    pub fee_tier_withdraw: u16,
    pub floor_price_weight: u64,
    pub market_price_weight: u64,
    pub convergence_speed: u64,
}
```

- Configures pricing and fee parameters
- Admin-controlled via `update_amm_config`

### Math Modules

Located in `programs/yeildin/src/math/`:

- **curve_convergence.rs**: Price calculation using floor + market convergence
- **dynamic_fees.rs**: Fee calculation based on pool state
- **redemption_rate.rs**: LP token valuation

---

## Client SDK

### Location

`/sdk/magic-operations.ts` - TypeScript module for client-side operations

### Key Functions

#### magicSwap
```typescript
async function magicSwap(
  connection: Connection,
  program: Program,
  provider: Provider,
  params: MagicSwapParams
): Promise<string>
```

**Flow**:
1. Query pool state to check token support
2. Determine optimal route (internal pool, external DEX, or hybrid)
3. Calculate expected output and verify slippage
4. Execute swap via composed transactions
5. Return transaction signature

**Why Client-Side**:
- Queries multiple data sources (Jupiter, Raydium, pool state)
- Performs route optimization with unlimited compute
- Can split execution across multiple transactions if needed
- No account limit constraints

#### magicAddLiquidity
```typescript
async function magicAddLiquidity(
  connection: Connection,
  program: Program,
  provider: Provider,
  params: MagicLiquidityParams
): Promise<{ signature: string; lpTokensReceived: BN }>
```

**Flow**:
1. Verify token is supported in pool
2. Create associated token accounts if needed
3. Call on-chain `deposit` instruction
4. Return results with human-readable LP token amount

**Why Client-Side**:
- Convenience wrapper with input validation
- Automatic account creation
- Friendly error messages
- Query final balance and return structured result

#### magicRemoveLiquidity
```typescript
async function magicRemoveLiquidity(
  connection: Connection,
  program: Program,
  provider: Provider,
  lpAmount: BN,
  tokenMint: PublicKey,
  minAmountOut: BN
): Promise<string>
```

**Flow**:
1. Calculate expected token output from LP burn
2. Call on-chain `withdraw` instruction
3. Handle proportional distribution

---

## Usage Examples

### Example 1: Simple Deposit (On-Chain Only)

```typescript
import { Program, BN } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";

// Direct call to on-chain instruction
const amount = new BN(1_000_000); // 1 token (6 decimals)
const minLpTokens = new BN(900_000); // Accept 10% slippage

const signature = await program.methods
  .deposit(amount, minLpTokens)
  .accounts({
    pool: poolPubkey,
    userTokenAccount: userTokenAccountPubkey,
    poolTokenAccount: poolTokenAccountPubkey,
    lpTokenMint: lpTokenMintPubkey,
    userLpAccount: userLpAccountPubkey,
    authority: provider.wallet.publicKey,
    tokenProgram: TOKEN_PROGRAM_ID,
  })
  .rpc();
```

**Use Case**: You know exactly which token to deposit, no routing needed

### Example 2: Magic Liquidity (Client SDK)

```typescript
import { magicAddLiquidity } from "./sdk/magic-operations";

// SDK handles all complexity
const result = await magicAddLiquidity(
  connection,
  program,
  provider,
  {
    tokenMint: new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"), // USDC
    amount: new BN(1_000_000),
    minLpTokens: new BN(900_000),
  }
);

console.log(`Transaction: ${result.signature}`);
console.log(`LP Tokens Received: ${result.lpTokensReceived.toString()}`);
```

**Use Case**: Simplified interface with automatic validation and account creation

### Example 3: Complex Swap (Client SDK Only)

```typescript
import { magicSwap } from "./sdk/magic-operations";

// Swap 1 SOL for USDC, finding best route
const signature = await magicSwap(
  connection,
  program,
  provider,
  {
    inputMint: NATIVE_MINT, // Wrapped SOL
    outputMint: new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"), // USDC
    amountIn: new BN(1_000_000_000), // 1 SOL
    minAmountOut: new BN(150_000_000), // Minimum 150 USDC (slippage protection)
    maxHops: 3,
  }
);
```

**Flow**:
1. SDK queries: Is SOL in pool? Is USDC in pool?
2. SDK queries: Jupiter price, Raydium price, pool internal price
3. SDK determines best route: SOL → (external DEX) → USDC → (pool deposit)
4. SDK executes multi-step:
   - Transaction 1: Swap SOL to USDC on external DEX
   - Transaction 2: Deposit USDC to Yeildin pool
5. Returns final signature

**Use Case**: User wants "best execution" without manually routing - IMPOSSIBLE TO DO ON-CHAIN

### Example 4: Price Query (Helper Function)

```typescript
import { queryTokenPrice } from "./sdk/magic-operations";

const price = await queryTokenPrice(
  connection,
  new PublicKey("So11111111111111111111111111111111111111112") // SOL
);

console.log(`SOL Price: $${price.priceUsd} (source: ${price.source})`);
```

**Output**:
```
SOL Price: $98.50 (source: pyth-oracle)
```

---

## Refactoring History

### What Was Removed

**Deleted File**: `programs/yeildin/src/instructions/swap.rs`
- Contained on-chain `magic_swap` instruction (INCORRECT)

**Modified Files**:
- `programs/yeildin/src/instructions/mod.rs`: Removed swap module
- `programs/yeildin/src/lib.rs`: Removed `magic_swap` entry point

### What Was Added

**New Directory**: `/sdk/`
- Contains TypeScript client-side SDK

**New File**: `sdk/magic-operations.ts`
- Implements Magic functions correctly (client-side)
- Provides convenience wrappers around core instructions
- Handles complex routing and price queries

### Rationale

The refactoring addresses a fundamental architecture violation:
- **Before**: Magic functions were on-chain instructions
- **Problem**: Violated Solana compute/account/CPI limits
- **After**: Magic functions are client-side TypeScript
- **Benefit**: Unlimited complexity, better UX, proper separation of concerns

---

## Testing Strategy

### On-Chain Tests
Located in `/tests/`:
- `initialize.test.ts`: Pool initialization
- `deposit.test.ts`: Liquidity deposits
- `withdraw.test.ts`: Liquidity withdrawals
- `fees.test.ts`: Fee calculations

**Focus**: Atomic operations, state transitions, error conditions

### Client SDK Tests
To be added in `/sdk/__tests__/`:
- `magic-operations.test.ts`: Magic function behavior
- `routing.test.ts`: Route calculation accuracy
- `integration.test.ts`: End-to-end flows

**Focus**: Routing logic, price aggregation, multi-step orchestration

---

## Deployment Considerations

### On-Chain Program
- Deploy once to Solana (devnet, mainnet-beta)
- Upgradeable via Anchor's upgrade authority
- Minimal changes expected (atomic operations are stable)

### Client SDK
- Published to npm as `@yeildin/sdk`
- Frequent updates expected (new features, routing optimizations)
- No blockchain deployment needed

### Version Compatibility
- SDK versioned independently of on-chain program
- SDK can support multiple program versions
- Breaking changes only if instruction signatures change

---

## Future Enhancements

### Potential On-Chain Additions
- Internal swap instruction (if both tokens in pool)
  - Would be atomic: check balances → update reserves → emit event
  - Still simpler than magic_swap (no routing, no external queries)
  
### Potential SDK Additions
- `magicRebalance`: Automatically rebalance portfolio across pools
- `magicYieldFarm`: Deposit and stake LP tokens in one call
- `magicZap`: Deposit single asset, SDK converts to proportional multi-asset
- Integration with additional DEX aggregators (1inch, Orca)

---

## Conclusion

The Yeildin Protocol architecture follows Solana best practices:
- **On-chain**: Simple, atomic, gas-efficient operations
- **Client-side**: Complex orchestration, routing, convenience functions
- **Separation**: Clear boundary between what belongs where

This design provides:
- ✅ Maximum flexibility for clients
- ✅ Minimal on-chain costs
- ✅ Composability with other protocols
- ✅ Future-proof extensibility

**Key Takeaway**: Not everything should be on-chain. Client-side SDKs are not a limitation—they're a feature that enables better UX and lower costs.
