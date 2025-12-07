# Yeildin Protocol: Single Pool Implementation Guide & Formulas

**Version**: 1.0  
**Date**: December 4, 2025  
**Author**: Manus AI
**Status**: Draft

---

## 1. Introduction

### 1.1. Purpose

This document provides a detailed implementation guide for the **Yeildin Protocol's Single Pool Unified Approach**. It contains the core mathematical formulas, algorithms, and pseudocode required to build the on-chain program. This guide is intended for developers and serves as a practical companion to the Technical Specification and Smart Contract Architecture documents.

### 1.2. Core Principles

- **USD as the Numeraire**: All value within the protocol is normalized to a common USD baseline using the Pyth oracle. This simplifies swaps and value tracking.
- **Fee-Driven Yield**: The protocol's yield is generated exclusively from fees, which are reinvested into the pool's virtual liquidity, increasing the value of the Unified LP Token over time.
- **Arithmetic Precision**: All calculations involving value must be performed using high-precision fixed-point arithmetic (`u128`) to prevent rounding errors and preserve value.

---

## 2. Core Formulas & Algorithms

This section details the mathematical foundation of the Yeildin protocol.

### 2.1. Redemption Rate Calculation

The redemption rate determines the value of the Unified LP Token (YEILDIN) and is the primary mechanism for delivering yield to LPs.

**Formula:**

```
RedemptionRate = InternalVirtualLPSupply / LPSupply
```

| Variable | Type | Description |
| --- | --- | --- |
| `RedemptionRate` | `u128` (Fixed-point) | The value of 1 YEILDIN LP token in terms of the underlying assets. Starts at 1.0. |
| `InternalVirtualLPSupply` | `u128` (Fixed-point) | The total USD-denominated value of all assets in the pool, plus all accumulated fees. |
| `LPSupply` | `u64` | The total circulating supply of the YEILDIN LP token. |

**Implementation (Pseudocode):**

```rust
fn get_redemption_rate(pool_state: &UnifiedPoolState) -> u128 {
    if pool_state.lp_supply == 0 {
        return 1_000_000; // Return 1.0 in 6 decimal fixed-point
    }
    // Assuming both are stored in a common fixed-point format
    pool_state.internal_virtual_lp_supply.checked_div(pool_state.lp_supply as u128).unwrap()
}
```

### 2.2. Deposit Flow

When a user deposits a supported meme coin, the protocol calculates the floor USD value of the deposit using the conditional valuation model, mints a corresponding amount of YEILDIN LP tokens, and updates the pool's state.

**Algorithm:**

1.  **Get Deposit Value**: Calculate the floor price of the deposited token using the conditional valuation model. Note that `our_balance` is the balance *before* the current deposit.
    `FloorPriceUSD = get_floor_price_usd(ctx, deposited_token_mint, our_current_balance_of_token)`
    `DepositValueUSD = AmountDeposited * FloorPriceUSD`
2.  **Calculate Deposit Fee**: Calculate the dynamic deposit fee based on the current protocol state.
    `DepositFeeUSD = calculate_dynamic_fee(DepositValueUSD, FeeType::Deposit)`
3.  **Calculate Net Deposit Value**: Subtract the fee from the deposit value.
    `NetDepositValueUSD = DepositValueUSD - DepositFeeUSD`
4.  **Calculate LP Tokens to Mint**: Determine the number of LP tokens to mint based on the current redemption rate.
    `LPTokensToMint = NetDepositValueUSD / RedemptionRate`
5.  **Update Pool State**:
    -   Increase `LPSupply` by `LPTokensToMint`.
    -   Increase `InternalVirtualLPSupply` by `DepositValueUSD` (note: the full value is added, as the fee is part of the virtual supply).
    -   Transfer the deposited tokens to the corresponding vault PDA.
6.  **Mint LP Tokens**: Mint `LPTokensToMint` to the user's account.

**Implementation (Pseudocode):**

```rust
fn deposit(ctx: Context<Deposit>, amount_deposited: u64) -> Result<()> {
    let pool_state = &mut ctx.accounts.pool_state.load_mut()?;

    // 1. Get Deposit Value
    let floor_price_usd = get_floor_price_usd(ctx, pool_state.deposited_token_mint, pool_state.get_balance(deposited_token_mint))?;
    let deposit_value_usd = (amount_deposited as u128).checked_mul(floor_price_usd).unwrap();

    // 2. Calculate Deposit Fee
    let deposit_fee_usd = update_and_get_fee(pool_state, deposit_value_usd, ActionType::Deposit)?;

    // 3. Calculate Net Deposit Value
    let net_deposit_value_usd = deposit_value_usd.checked_sub(deposit_fee_usd).unwrap();

    // 4. Calculate LP Tokens to Mint
    let redemption_rate = get_redemption_rate(pool_state)?;
    let lp_tokens_to_mint = net_deposit_value_usd.checked_div(redemption_rate).unwrap();

    // 5. Update Pool State
    pool_state.lp_supply = pool_state.lp_supply.checked_add(lp_tokens_to_mint as u64).unwrap();
    pool_state.internal_virtual_lp_supply = pool_state.internal_virtual_lp_supply.checked_add(deposit_value_usd).unwrap();

    // 6. Transfer tokens and mint LP tokens...
    // ... (SPL token transfer and mint logic, including Token-2022 transfer fee logic)

    Ok(())
}
```

### 2.3. Withdrawal Flow

When a user burns YEILDIN LP tokens, they receive a proportional share of the underlying assets.

**Algorithm:**

1.  **Get Withdrawal Value**: Calculate the USD value of the LP tokens being burned.
    `WithdrawalValueUSD = LPTokensBurned * RedemptionRate`
2.  **Calculate Withdrawal Fee**: Calculate the dynamic withdrawal fee.
    `WithdrawalFeeUSD = calculate_dynamic_fee(WithdrawalValueUSD, FeeType::Withdrawal)`
3.  **Calculate Net Withdrawal Value**: Subtract the fee.
    `NetWithdrawalValueUSD = WithdrawalValueUSD - WithdrawalFeeUSD`
4.  **Determine Proportional Asset Amounts**: Calculate the amount of each underlying token to withdraw based on its proportion of the total pool value.
    -   For each token `i` in the pool:
        `Token_i_Amount = (NetWithdrawalValueUSD * (TotalValue_i_USD / TotalPoolValueUSD)) / PythPrice_i_USD`
5.  **Update Pool State**:
    -   Decrease `LPSupply` by `LPTokensBurned`.
    -   Decrease `InternalVirtualLPSupply` by `WithdrawalValueUSD`.
    -   Transfer the calculated token amounts from the vaults to the user.
6.  **Burn LP Tokens**: Burn `LPTokensBurned` from the user's account.

**Implementation (Pseudocode):**

```rust
fn withdraw(ctx: Context<Withdraw>, lp_tokens_to_burn: u64) -> Result<()> {
    let pool_state = &mut ctx.accounts.pool_state.load_mut()?;
    let redemption_rate = get_redemption_rate(pool_state)?;

    // 1. Get Withdrawal Value
    let withdrawal_value_usd = (lp_tokens_to_burn as u128).checked_mul(redemption_rate).unwrap();

    // 2. Calculate Withdrawal Fee
    let withdrawal_fee_usd = calculate_dynamic_fee(pool_state, withdrawal_value_usd, FeeType::Withdrawal)?;

    // 3. Calculate Net Withdrawal Value
    let net_withdrawal_value_usd = withdrawal_value_usd.checked_sub(withdrawal_fee_usd).unwrap();

    // 4. Determine Proportional Asset Amounts
    // This is a complex loop requiring multiple oracle calls and calculations.
    // It must be implemented carefully to stay within compute limits.
    // ...

    // 5. Update Pool State
    pool_state.lp_supply = pool_state.lp_supply.checked_sub(lp_tokens_to_burn).unwrap();
    pool_state.internal_virtual_lp_supply = pool_state.internal_virtual_lp_supply.checked_sub(withdrawal_value_usd).unwrap();

    // 6. Transfer tokens and burn LP tokens...
    // ... (SPL token transfer and burn logic)

    Ok(())
}
```

### 2.4. Magic Swap Flow

A swap is valued by calculating the floor price of the input token and using that USD value to determine the equivalent amount of the output token, also based on its floor price.

**Algorithm:**

1.  **Get Input Value**: Calculate the floor price of the input token based on our current holdings.
    `InputFloorPriceUSD = get_floor_price_usd(ctx, input_token_mint, our_current_balance_of_input_token)`
    `InputValueUSD = InputAmount * InputFloorPriceUSD`
2.  **Calculate Swap Fee**: Calculate the dynamic swap fee.
    `SwapFeeUSD = calculate_dynamic_fee(InputValueUSD, FeeType::Swap)`
3.  **Calculate Net Input Value**: Subtract the fee.
    `NetInputValueUSD = InputValueUSD - SwapFeeUSD`
4.  **Calculate Output Amount**: Calculate the floor price of the output token based on our current holdings to determine the final amount.
    `OutputFloorPriceUSD = get_floor_price_usd(ctx, output_token_mint, our_current_balance_of_output_token)`
    `OutputAmount = NetInputValueUSD / OutputFloorPriceUSD`
5.  **Slippage Check**: Ensure `OutputAmount >= MinimumAmountOut`.
6.  **Update Pool State**:
    -   The `LPSupply` remains unchanged.
    -   The `InternalVirtualLPSupply` is increased by `SwapFeeUSD`.
    -   Transfer `InputAmount` from the user to the input token vault.
    -   Transfer `OutputAmount` from the output token vault to the user.
7.  **Update Oracles**: Update the `ObservationState` for both the input and output tokens.

**Implementation (Pseudocode):**

```rust
fn magic_swap(ctx: Context<MagicSwap>, input_amount: u64, min_output_amount: u64) -> Result<()> {
    let pool_state = &mut ctx.accounts.pool_state.load_mut()?;

    // 1. Get Input Value
    let input_floor_price_usd = get_floor_price_usd(ctx, ctx.accounts.input_token_mint.key(), pool_state.get_balance(ctx.accounts.input_token_mint.key()))?;
    let input_value_usd = (input_amount as u128).checked_mul(input_floor_price_usd).unwrap();

    // 2. Calculate Swap Fee
    let swap_fee_usd = update_and_get_fee(pool_state, input_value_usd, ActionType::Swap)?;

    // 3. Calculate Net Input Value
    let net_input_value_usd = input_value_usd.checked_sub(swap_fee_usd).unwrap();

    // 4. Calculate Output Amount
    let output_floor_price_usd = get_floor_price_usd(ctx, ctx.accounts.output_token_mint.key(), pool_state.get_balance(ctx.accounts.output_token_mint.key()))?;
    let output_amount = net_input_value_usd.checked_div(output_floor_price_usd).unwrap();

    // 5. Slippage Check
    require!(output_amount >= min_output_amount as u128, ErrorCode::SlippageExceeded);

    // 6. Update Pool State
    pool_state.internal_virtual_lp_supply = pool_state.internal_virtual_lp_supply.checked_add(swap_fee_usd).unwrap();

    // ... (Token transfers)

    // 7. Update Oracles
    // ... (Oracle update logic)

    Ok(())
}
```

### 2.5. Algorithmic Fee Calculation

Fees are designed to be algorithmic, increasing with every action and decaying over time.

**Algorithm:**

1.  **Decay Multiplier**: First, decay the `current_fee_multiplier` based on the time elapsed since the last action.
    `TimeElapsed = CurrentTimestamp - last_fee_update_timestamp`
    `DecayCycles = TimeElapsed / DECAY_PERIOD`
    If `DecayCycles > 0`:
    `current_fee_multiplier *= (DECAY_FACTOR ^ DecayCycles)`
2.  **Calculate Current Fee**: Apply the current multiplier to the base fee rate.
    `CurrentFeeRate = BaseFeeRate * current_fee_multiplier`
    `FeeAmount = ValueUSD * CurrentFeeRate`
3.  **Increase Multiplier for Next Action**: After calculating the current fee, increase the multiplier for the *next* transaction.
    - If `action_type` is Swap or Withdraw: `current_fee_multiplier *= 3`
    - If `action_type` is Deposit: `current_fee_multiplier *= 2`
    - Cap the multiplier at `max_fee_multiplier`.
4.  **Update State**: Update `last_fee_update_timestamp` and `current_fee_multiplier` in the `UnifiedPoolState`.

**Implementation (Pseudocode):**

```rust
fn update_and_get_fee(pool_state: &mut UnifiedPoolState, value_usd: u128, action_type: ActionType) -> Result<u128> {
    // 1. Decay Multiplier
    decay_fee_multiplier(pool_state)?;

    // 2. Calculate Current Fee
    let base_fee_rate = pool_state.config.base_fee_rate;
    let current_fee_rate = base_fee_rate.checked_mul(pool_state.current_fee_multiplier).unwrap();
    let fee_amount = value_usd.checked_mul(current_fee_rate).unwrap().checked_div(FEE_DENOMINATOR).unwrap();

    // 3. Increase Multiplier for Next Action
    let mut next_multiplier = pool_state.current_fee_multiplier;
    match action_type {
        ActionType::Swap | ActionType::Withdraw => {
            next_multiplier = next_multiplier.checked_mul(3).unwrap();
        }
        ActionType::Deposit => {
            next_multiplier = next_multiplier.checked_mul(2).unwrap();
        }
    }
    pool_state.current_fee_multiplier = std::cmp::min(next_multiplier, pool_state.config.max_fee_multiplier);

    // 4. Update State
    pool_state.last_fee_update_timestamp = Clock::get()?.unix_timestamp as u64;

    Ok(fee_amount)
}
```

---

## 3. Jito Bundle Integration (Magic Swap)

The full "Magic Swap" experience (`shit_token -> SOL -> juicy_token`) is orchestrated by an off-chain agent and submitted as a single Jito bundle. The on-chain `magic_swap` instruction is only one part of this flow.

**Bundle Structure:**
1.  **Instruction 1**: `Swap` on an external DEX (e.g., Raydium) to buy `shit_token` with SOL.
2.  **Instruction 2**: `deposit` `shit_token` into the Yeildin protocol.
3.  **Instruction 3**: `withdraw` `juicy_token` from the Yeildin protocol.
4.  **Instruction 4**: `Swap` on an external DEX to sell `juicy_token` for SOL.
5.  **Instruction 5**: A final instruction to send a **1/10,000 SOL tip** to the Jito validator.

This entire sequence must be bundled and submitted to a Jito RPC endpoint to ensure atomic, all-or-nothing execution.

---

## 4. Document History

| Version | Date | Author | Changes |
| --- | --- | --- | --- |
| 1.0 | Dec 4, 2025 | Manus AI | Initial draft of the implementation guide and formulas. |
