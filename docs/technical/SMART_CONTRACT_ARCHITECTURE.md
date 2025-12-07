# Yeildin Protocol: Single Pool Smart Contract Architecture

**Version**: 1.0  
**Date**: December 4, 2025  
**Author**: Manus AI
**Status**: Draft

---

## 1. Introduction

### 1.1. Purpose

This document outlines the smart contract architecture for the **Yeildin Protocol's Single Pool Unified Approach**. It provides a detailed blueprint for the on-chain program, including its modular structure, state management, instruction set, and core logic. This architecture is designed to be robust, efficient, and secure, drawing inspiration from the battle-tested patterns of the Raydium Constant Product (CP) Swap program while adapting them for a multi-asset, single-pool model.

### 1.2. Architectural Goals

- **Modularity**: The program is divided into logical modules (state, instructions, math, constraints) to enhance readability, maintainability, and testability.
- **Efficiency**: State accounts utilize `zero_copy` deserialization to minimize compute unit consumption. All calculations are optimized for on-chain execution.
- **Security**: The design incorporates strict account validation, checked arithmetic, and robust security gates to mitigate common DeFi vulnerabilities.
- **Extensibility**: The architecture is designed to be extensible, allowing for the future addition of new token types, fee structures, or features with minimal refactoring.

---

## 2. Program Structure

The Yeildin program will be developed using the Anchor framework and organized into the following directory structure:

```
yeildin_program/
├── programs/
│   └── yeildin/
│       ├── src/
│       │   ├── lib.rs                  # Main program entrypoint and instruction dispatcher
│       │   ├── state/                  # Account state definitions
│       │   │   ├── unified_pool.rs
│       │   │   ├── amm_config.rs
│       │   │   └── observation.rs
│       │   ├── instructions/           # Instruction handlers and account contexts
│       │   │   ├── initialize_protocol.rs
│       │   │   ├── add_token_support.rs
│       │   │   ├── deposit.rs
│       │   │   ├── withdraw.rs
│       │   │   └── magic_swap.rs
│       │   ├── math/                   # Core mathematical logic
│       │   │   ├── curve_convergence.rs
│       │   │   ├── redemption_rate.rs
│       │   │   └── dynamic_fees.rs
│       │   ├── constraints/            # Security validation logic
│       │   │   ├── authority_checks.rs
│       │   │   └── pyth_validation.rs
│       │   └── error.rs                # Custom error codes
│       └── Cargo.toml
└── Anchor.toml
```

---

## 3. State Accounts

State management is critical for efficiency and security. All primary state accounts will use `#[account(zero_copy(unsafe))]` to avoid costly deserialization on every access.

### 3.1. `AmmConfig`

A singleton PDA that stores the global configuration for the entire protocol. This is analogous to the `AmmConfig` in the Raydium CP Swap program.

**PDA Seed**: `["amm_config".as_bytes()]`

```rust
#[account(zero_copy(unsafe))]
#[repr(C, packed)]
pub struct AmmConfig {
    pub bump: u8,
    pub index: u16, // For future use, if multiple configs are needed
    pub owner: Pubkey, // The administrative authority
    pub protocol_owner: Pubkey, // Address for collecting protocol fees
    pub fund_owner: Pubkey, // Address for collecting fund fees

    // Fee Rates (denominated in 10^-6, i.e., basis points)
    pub base_fee_rate: u64, // 1 BPS of 1 BPS, i.e., 0.0001%
    pub protocol_fee_rate: u64, // Percentage of the swap fee
    pub fund_fee_rate: u64, // Percentage of the swap fee

    pub create_pool_fee: u64, // Fee to add a new token to the protocol
    pub disable_protocol: bool, // Master switch to pause all activity
}
```

### 3.2. `UnifiedPoolState`

The central singleton PDA that holds the state of the unified liquidity pool.

**PDA Seed**: `["unified_pool".as_bytes()]`

```rust
#[account(zero_copy(unsafe))]
#[repr(C, packed)]
pub struct UnifiedPoolState {
    pub amm_config: Pubkey, // Link to the global config
    pub lp_mint: Pubkey, // The mint of the YEILDIN LP token
    pub lp_supply: u64, // Total circulating supply of the LP token

    // Core Value Tracking
    pub internal_virtual_lp_supply: u128, // USD-denominated value + accumulated fees

    // Token Registry & Vaults
    pub supported_tokens: [SupportedToken; 32], // Max 32 tokens initially
    pub supported_token_count: u8,

    // Dynamic Fee State
    pub last_fee_update_timestamp: u64,
    pub current_fee_multiplier: u64, // Current fee multiplier (starts at 1x)
    pub max_fee_multiplier: u64, // e.g., 100x

    // Status Flags (bitwise)
    // 0: Deposits enabled/disabled
    // 1: Withdrawals enabled/disabled
    // 2: Swaps enabled/disabled
    pub status: u8,
}

#[zero_copy(unsafe)]
#[repr(C, packed)]
pub struct SupportedToken {
    pub mint: Pubkey, // The token's mint address
    pub vault: Pubkey, // The PDA vault holding this token
    pub curve_type: u8, // 0: Pump, 1: Raydium, 2: Meteora
    pub curve_config: Pubkey, // Address of the token's original bonding curve config
    pub pyth_price_feed: Pubkey, // The Pyth oracle account for this token
}
```

### 3.3. `ObservationState`

For each supported token, a dedicated `ObservationState` PDA will be created to store price history, enabling TWAP calculations. This mirrors the Raydium CP Swap oracle design.

**PDA Seed**: `["observation".as_bytes(), token_mint.as_ref()]`

```rust
#[account(zero_copy(unsafe))]
#[repr(C, packed)]
pub struct ObservationState {
    pub initialized: bool,
    pub pool_id: Pubkey, // The UnifiedPoolState address
    pub token_mint: Pubkey, // The token this oracle is for
    pub observation_index: u16, // Current index in the circular buffer
    pub observations: [Observation; 100], // Circular buffer of 100 observations
    pub last_update_timestamp: u64,
}

#[zero_copy(unsafe)]
#[repr(C, packed)]
pub struct Observation {
    pub block_timestamp: u64,
    // Cumulative USD price, stored in a high-precision fixed-point format (e.g., Q64.64)
    pub cumulative_price_usd_x64: u128,
}
```

---

## 4. Instruction Set

This section defines the public instructions that the Yeildin program will expose. The design will minimize administrative functions to reduce complexity and attack surface, as requested.

### 4.1. Administrative Instructions

- **`initialize_protocol(ctx, config)`**: Creates the `AmmConfig` and `UnifiedPoolState` singleton accounts. Can only be called once.
- **`update_amm_config(ctx, new_config)`**: Allows the protocol owner to update non-critical parameters. Fee-related parameters are updated algorithmically.
- **`update_pool_status(ctx, status)`**: Allows the owner to pause or resume deposits, withdrawals, or swaps.
- **`add_token_support(ctx, token_info)`**: Adds a new meme coin to the `UnifiedPoolState`, creating its vault and oracle PDAs. Requires validation of mint authority and Pyth feed.

### 4.2. User-Facing Instructions

- **`deposit(ctx, deposit_amount)`**: A user deposits a supported meme coin and receives YEILDIN LP tokens.
    - **Accounts**: `owner`, `UnifiedPoolState`, `AmmConfig`, `user_token_account`, `token_vault_pda`, `lp_mint`, `user_lp_token_account`, `pyth_price_feed`.
- **`withdraw(ctx, lp_amount)`**: A user burns YEILDIN LP tokens and receives a proportional share of the underlying assets.
    - **Accounts**: `owner`, `UnifiedPoolState`, `AmmConfig`, `user_lp_token_account`, `lp_mint`, and all `token_vault_pda` and `user_token_account` pairs.
- **`magic_swap(ctx, input_token_mint, output_token_mint, input_amount, min_output_amount)`**: Swaps one meme coin for another within the unified pool. This instruction is expected to be bundled in a Jito transaction for the full `shit_token -> SOL -> juicy_token` experience.
    - **Accounts**: `user`, `UnifiedPoolState`, `AmmConfig`, `input_token_vault`, `output_token_vault`, `input_pyth_feed`, `output_pyth_feed`, `observation_input`, `observation_output`.

---

## 5. Core Modules (Internal Logic)

### 5.1. Curve Convergence Engine (`math/curve_convergence.rs`)

This is the most critical and complex module. It implements a conditional valuation model to calculate the floor price of any supported token.

- It first calculates the token's **migration percentage** by deserializing external curve and token mint configurations. 
- If `migration_percentage < 50%`, it uses the **post-migration constant product formula** (`floor_price = k / our_balance^2`).
- If `migration_percentage >= 50%`, it uses the **bottom-most price from the original bonding curve**.

This ensures the most conservative valuation is always used. The final price is then converted to USD using Pyth.

- **`get_floor_price_usd(ctx, token_mint, our_balance)`**: The main entrypoint for this module.
    1.  **Load External Curve Config**: Loads the `SupportedToken` struct for the given `token_mint` from `UnifiedPoolState`.
    2.  **Calculate Migration Percentage**: Using `declare_program!`, deserialize the external curve configuration and, if necessary, the token's SPL Mint account.
        - For **Pump.fun**: `migration_percentage` is hardcoded to 21%.
        - For **Raydium**: `migration_percentage = pool_state.total_base_sell / token_mint.supply`.
        - For **Meteora**: `migration_percentage = pool_state.real_base_sell / config.pre_migration_token_supply`.
    3.  **Conditional Valuation Logic**:
        - **If `migration_percentage < 50%`**:
            a.  Determine the post-migration state (migrated token and quote amounts).
            b.  Calculate the constant product invariant `k`.
            c.  Calculate the floor price in the quote currency: `price_in_quote = k / (our_balance ^ 2)`.
        - **If `migration_percentage >= 50%`**:
            a.  Calculate the floor price by determining the bottom-most price on the token's original bonding curve.
    4.  **Convert to USD**: Load the appropriate Pyth price feed for the quote currency (e.g., SOL/USD) and convert the calculated `price_in_quote` to USD.
    5.  Return the final `floor_price_usd`.

### 5.2. Algorithmic Fee Module (`math/algorithmic_fees.rs`)

- **`update_and_get_fee(ctx, action_type, amount_usd)`**: Calculates the fee for an action and updates the fee multiplier for the next action.
    1.  **Decay Fees**: First, decay the `current_fee_multiplier` based on the time elapsed since `last_fee_update_timestamp`.
        - `TimeElapsed = CurrentTimestamp - last_fee_update_timestamp`
        - `DecayCycles = TimeElapsed / DECAY_PERIOD`
        - `current_fee_multiplier *= (DECAY_FACTOR ^ DecayCycles)`
    2.  **Calculate Current Fee**: 
        - `current_fee_rate = base_fee_rate * current_fee_multiplier`
        - `fee_amount = amount_usd * current_fee_rate`
    3.  **Increase Multiplier for Next Action**:
        - If `action_type` is Swap or Withdraw, `current_fee_multiplier *= 3`.
        - If `action_type` is Deposit, `current_fee_multiplier *= 2`.
        - Cap the multiplier at `max_fee_multiplier`.
    4.  Update `last_fee_update_timestamp` and `current_fee_multiplier` in the `UnifiedPoolState`.
    5.  Return `fee_amount`.

### 5.3. Redemption Rate Module (`math/redemption_rate.rs`)

- **`get_redemption_rate(pool_state)`**: Calculates the current redemption rate.
    - Returns `pool_state.internal_virtual_lp_supply / pool_state.lp_supply`.
- **`update_on_deposit(pool_state, deposit_value_usd, fee_value_usd)`**:
    - `pool_state.internal_virtual_lp_supply += (deposit_value_usd + fee_value_usd)`.
- **`update_on_withdraw(pool_state, withdraw_value_usd, fee_value_usd)`**:
    - `pool_state.internal_virtual_lp_supply -= (withdraw_value_usd - fee_value_usd)`.

### 5.4. Oracle Module (`instructions/` contexts and `constraints/`)

- **TWAP Calculation**: The `ObservationState` will be updated on every `magic_swap`. A helper function `get_twap(observation_state, time_period)` can be implemented to calculate the time-weighted average price over a given duration by querying the stored cumulative prices.
- **Pyth Validation**: A reusable constraint function `is_valid_pyth_feed(account_info, staleness_threshold)` will be used in all instructions that require price data.

---

## 6. Security and Constraints

- **Account Validation**: Every instruction context will use Anchor's constraint system (`#[account(constraints = ...)]`) to validate all incoming accounts. This includes checking ownership, mint addresses, and PDA seeds.
- **Mint Authority Gate**: The `add_token_support` instruction will perform a critical off-chain check (or an on-chain read if possible) of the token's original bonding curve configuration to ensure mint authority was revoked. This is a primary defense against value extraction attacks.
- **Oracle Safety**: All price-sensitive operations are gated by Pyth price feed validation. If a feed is stale or unavailable, the transaction will fail.
- **Arithmetic Safety**: All mathematical operations will use `checked_` variants to prevent overflows and underflows, returning an error instead.
- **Re-entrancy Guards**: While Solana's single-threaded model mitigates traditional re-entrancy, the program will follow a strict checks-effects-interactions pattern to prevent logical re-entrancy bugs.

---

## 7. Document History

| Version | Date | Author | Changes |
| --- | --- | --- | --- |
| 1.0 | Dec 4, 2025 | Manus AI | Initial draft of the smart contract architecture. |
