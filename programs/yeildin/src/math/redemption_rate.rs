//! Redemption Rate Module
//!
//! Calculates and manages the redemption rate for LP tokens.
//! The redemption rate determines the value of LP tokens in terms of underlying assets.

use crate::error::YeildinError;
use crate::math::PRECISION;
use crate::state::UnifiedPoolState;
use anchor_lang::prelude::*;

/// Initial redemption rate (1.0 with 6 decimal precision)
pub const INITIAL_REDEMPTION_RATE: u128 = PRECISION;

/// Get the current redemption rate from pool state
///
/// Formula: RedemptionRate = InternalVirtualLPSupply / LPSupply
///
/// Returns the rate with PRECISION decimals
pub fn get_redemption_rate(pool_state: &UnifiedPoolState) -> Result<u128> {
    if pool_state.lp_supply == 0 {
        // If no LP tokens exist, return initial rate
        return Ok(INITIAL_REDEMPTION_RATE);
    }

    let internal_supply = pool_state.internal_virtual_lp_supply;
    let lp_supply = pool_state.lp_supply as u128;

    // Calculate rate: (internal_supply * PRECISION) / lp_supply
    internal_supply
        .checked_mul(PRECISION)
        .and_then(|v| v.checked_div(lp_supply))
        .ok_or_else(|| error!(YeildinError::MathOverflow))
}

/// Calculate the amount of LP tokens to mint for a given USD deposit value
///
/// Formula: LPTokens = DepositValueUSD / RedemptionRate
pub fn calculate_lp_tokens_to_mint(
    net_deposit_value_usd: u128,
    redemption_rate: u128,
) -> Result<u64> {
    if redemption_rate == 0 {
        return Err(error!(YeildinError::DivisionByZero));
    }

    // LP tokens = (net_value * PRECISION) / redemption_rate
    let lp_tokens = net_deposit_value_usd
        .checked_mul(PRECISION)
        .and_then(|v| v.checked_div(redemption_rate))
        .ok_or_else(|| error!(YeildinError::MathOverflow))?;

    // Convert to u64 (LP token amount)
    lp_tokens
        .try_into()
        .map_err(|_| error!(YeildinError::MathOverflow))
}

/// Calculate the USD value of LP tokens being redeemed
///
/// Formula: WithdrawalValueUSD = LPTokensBurned * RedemptionRate
pub fn calculate_withdrawal_value_usd(
    lp_tokens_burned: u64,
    redemption_rate: u128,
) -> Result<u128> {
    let lp_amount = lp_tokens_burned as u128;

    // Value = (lp_tokens * redemption_rate) / PRECISION
    lp_amount
        .checked_mul(redemption_rate)
        .and_then(|v| v.checked_div(PRECISION))
        .ok_or_else(|| error!(YeildinError::MathOverflow))
}

/// Update internal virtual LP supply on deposit
///
/// The full deposit value (including fee) is added to increase the redemption rate
pub fn update_on_deposit(
    pool_state: &mut UnifiedPoolState,
    deposit_value_usd: u128,
    lp_tokens_minted: u64,
) -> Result<()> {
    // Add deposit value to internal supply
    pool_state.internal_virtual_lp_supply = pool_state
        .internal_virtual_lp_supply
        .checked_add(deposit_value_usd)
        .ok_or_else(|| error!(YeildinError::MathOverflow))?;

    // Increase LP supply
    pool_state.lp_supply = pool_state
        .lp_supply
        .checked_add(lp_tokens_minted)
        .ok_or_else(|| error!(YeildinError::LPSupplyOverflow))?;

    Ok(())
}

/// Update internal virtual LP supply on withdrawal
///
/// The withdrawal value is subtracted, but fees remain to increase redemption rate
pub fn update_on_withdrawal(
    pool_state: &mut UnifiedPoolState,
    withdrawal_value_usd: u128,
    fee_value_usd: u128,
    lp_tokens_burned: u64,
) -> Result<()> {
    // Subtract withdrawal value but keep the fee portion
    // Net reduction = withdrawal_value - fee_value
    let net_reduction = withdrawal_value_usd
        .checked_sub(fee_value_usd)
        .ok_or_else(|| error!(YeildinError::MathUnderflow))?;

    pool_state.internal_virtual_lp_supply = pool_state
        .internal_virtual_lp_supply
        .checked_sub(net_reduction)
        .ok_or_else(|| error!(YeildinError::MathUnderflow))?;

    // Decrease LP supply
    pool_state.lp_supply = pool_state
        .lp_supply
        .checked_sub(lp_tokens_burned)
        .ok_or_else(|| error!(YeildinError::InsufficientLPBalance))?;

    Ok(())
}

/// Update internal virtual LP supply on swap
///
/// Only the fee is added to increase the redemption rate
pub fn update_on_swap(pool_state: &mut UnifiedPoolState, fee_value_usd: u128) -> Result<()> {
    pool_state.internal_virtual_lp_supply = pool_state
        .internal_virtual_lp_supply
        .checked_add(fee_value_usd)
        .ok_or_else(|| error!(YeildinError::MathOverflow))?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_initial_redemption_rate() {
        let pool_state = UnifiedPoolState {
            lp_supply: 0,
            internal_virtual_lp_supply: 0,
            ..Default::default()
        };
        
        let rate = get_redemption_rate(&pool_state).unwrap();
        assert_eq!(rate, INITIAL_REDEMPTION_RATE);
    }

    #[test]
    fn test_redemption_rate_calculation() {
        let pool_state = UnifiedPoolState {
            lp_supply: 1_000_000, // 1 LP token (with 6 decimals)
            internal_virtual_lp_supply: 2_000_000, // $2 value (with 6 decimals)
            ..Default::default()
        };
        
        let rate = get_redemption_rate(&pool_state).unwrap();
        // Rate should be 2.0 (2_000_000 / 1_000_000)
        assert_eq!(rate, 2_000_000);
    }

    #[test]
    fn test_lp_tokens_to_mint() {
        // Deposit $100, rate is 2.0
        let deposit_value = 100_000_000u128; // $100
        let rate = 2_000_000u128; // 2.0
        
        let lp_tokens = calculate_lp_tokens_to_mint(deposit_value, rate).unwrap();
        // Should mint 50 LP tokens (100 / 2)
        assert_eq!(lp_tokens, 50_000_000);
    }

    #[test]
    fn test_withdrawal_value() {
        // Burn 50 LP tokens, rate is 2.0
        let lp_burned = 50_000_000u64; // 50 LP tokens
        let rate = 2_000_000u128; // 2.0
        
        let value = calculate_withdrawal_value_usd(lp_burned, rate).unwrap();
        // Should get $100 (50 * 2)
        assert_eq!(value, 100_000_000);
    }
}
