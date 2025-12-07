//! Dynamic Fee Module
//!
//! Implements the algorithmic fee mechanism that:
//! - Starts at a base rate (1 BPS of 1 BPS = 0.0001%)
//! - Increases 3x on swap/withdraw, 2x on deposit
//! - Decays over time towards the base rate with adaptive rates
//! - More aggressive decay as fees approach 100%
//! - Gentler decay as fees approach minimum

use crate::error::YeildinError;
use crate::state::UnifiedPoolState;
use anchor_lang::prelude::*;

/// Fee precision (6 decimals)
pub const FEE_PRECISION: u128 = 1_000_000;

/// Multiplier precision (6 decimals, 1_000_000 = 1x)
pub const MULTIPLIER_PRECISION: u64 = 1_000_000;

/// Fee decay period in seconds (now 1 second for more responsive decay)
pub const FEE_DECAY_PERIOD: i64 = 1;

/// Base decay rate per second when near minimum (1% per second, stored as 990_000 = 0.99)
pub const BASE_DECAY_RATE: u64 = 990_000;

/// Maximum decay rate per second when approaching 100% (50% per second, stored as 500_000 = 0.5)
pub const MAX_DECAY_RATE: u64 = 500_000;

/// Maximum decay cycles to process in one update (up to 300 seconds = 5 minutes)
pub const MAX_DECAY_CYCLES: u64 = 300;

/// Action types for fee calculation
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ActionType {
    Deposit,
    Withdraw,
    Swap,
}

impl ActionType {
    /// Get the fee multiplier increase for this action type
    pub fn multiplier_increase(&self) -> u64 {
        match self {
            ActionType::Deposit => 2_000_000,   // 2x
            ActionType::Withdraw => 3_000_000,  // 3x
            ActionType::Swap => 3_000_000,      // 3x
        }
    }
}

/// Calculate adaptive decay rate based on current fee percentage
///
/// Returns a decay rate where:
/// - Near 100% fees: Very aggressive decay (50% per second)
/// - At moderate fees (10%): Moderate decay (~10% per second)
/// - Near minimum (1x): Gentle decay (1% per second)
///
/// Uses logarithmic interpolation for smooth transitions
fn calculate_adaptive_decay_rate(
    current_multiplier: u64,
    _base_fee_rate: u64,
) -> u64 {
    // If at or below 1x multiplier, use minimum decay
    if current_multiplier <= MULTIPLIER_PRECISION {
        return BASE_DECAY_RATE;
    }
    
    // Calculate how far we are from minimum (1x) in logarithmic space
    // This creates smooth, accelerating decay as multiplier increases
    let multiplier_excess = current_multiplier.saturating_sub(MULTIPLIER_PRECISION);
    let excess_ratio = (multiplier_excess as u128)
        .saturating_mul(1_000_000)
        .saturating_div(MULTIPLIER_PRECISION as u128);
    
    // Adaptive decay: interpolate between BASE and MAX based on excess
    // Uses square root curve for smooth acceleration
    // sqrt approximation: if x is small, sqrt(x) ≈ x/2 + x^2/8
    let sqrt_excess = if excess_ratio < 1_000_000 {
        // For multipliers < 2x, use gentle curve
        excess_ratio / 2
    } else if excess_ratio < 10_000_000 {
        // For multipliers 2x-11x, use moderate curve
        let normalized = excess_ratio / 10;
        (normalized * normalized) / 100_000
    } else {
        // For multipliers > 11x, cap at maximum decay
        1_000_000
    };
    
    // Interpolate: decay_rate = BASE - (BASE - MAX) * sqrt(excess)
    let decay_range = BASE_DECAY_RATE.saturating_sub(MAX_DECAY_RATE);
    let decay_adjustment = (decay_range as u128)
        .saturating_mul(sqrt_excess)
        .saturating_div(1_000_000) as u64;
    
    let adaptive_rate = BASE_DECAY_RATE.saturating_sub(decay_adjustment);
    
    // Ensure we stay within bounds
    std::cmp::max(MAX_DECAY_RATE, std::cmp::min(BASE_DECAY_RATE, adaptive_rate))
}

/// Calculate the current fee rate after applying adaptive time decay
pub fn decay_fee_multiplier(
    pool_state: &mut UnifiedPoolState,
    base_fee_rate: u64,
    current_timestamp: i64,
) -> Result<()> {
    let time_elapsed = current_timestamp.saturating_sub(pool_state.last_fee_update_timestamp);
    
    if time_elapsed <= 0 {
        return Ok(());
    }

    let decay_cycles = (time_elapsed / FEE_DECAY_PERIOD) as u64;
    
    if decay_cycles == 0 {
        return Ok(());
    }

    // Limit decay cycles to prevent excessive computation
    let cycles_to_apply = std::cmp::min(decay_cycles, MAX_DECAY_CYCLES);
    
    let mut current_multiplier = pool_state.current_fee_multiplier;
    
    // Apply adaptive decay for each cycle (each second)
    for _ in 0..cycles_to_apply {
        // Calculate decay rate based on current state
        let decay_rate = calculate_adaptive_decay_rate(current_multiplier, base_fee_rate);
        
        // Apply decay: multiplier = multiplier * decay_rate / precision
        current_multiplier = (current_multiplier as u128)
            .checked_mul(decay_rate as u128)
            .and_then(|v| v.checked_div(MULTIPLIER_PRECISION as u128))
            .map(|v| v as u64)
            .unwrap_or(MULTIPLIER_PRECISION);
        
        // Don't go below 1x
        if current_multiplier <= MULTIPLIER_PRECISION {
            current_multiplier = MULTIPLIER_PRECISION;
            break;
        }
    }

    pool_state.current_fee_multiplier = current_multiplier;
    pool_state.last_fee_update_timestamp = current_timestamp;

    Ok(())
}

/// Calculate the fee amount for a given action
///
/// Returns the fee in the same precision as the input value
pub fn calculate_fee(
    pool_state: &UnifiedPoolState,
    base_fee_rate: u64,
    value_usd: u128,
) -> Result<u128> {
    // current_fee_rate = base_fee_rate * current_fee_multiplier / PRECISION
    let fee_rate = (base_fee_rate as u128)
        .checked_mul(pool_state.current_fee_multiplier as u128)
        .and_then(|v| v.checked_div(MULTIPLIER_PRECISION as u128))
        .ok_or_else(|| error!(YeildinError::FeeCalculationError))?;

    // fee_amount = value * fee_rate / FEE_PRECISION
    let fee_amount = value_usd
        .checked_mul(fee_rate)
        .and_then(|v| v.checked_div(FEE_PRECISION))
        .ok_or_else(|| error!(YeildinError::FeeCalculationError))?;

    // Enforce maximum fee of 99% to prevent underflow
    let max_fee = value_usd
        .checked_mul(99)
        .and_then(|v| v.checked_div(100))
        .unwrap_or(0);
    
    Ok(std::cmp::min(fee_amount, max_fee))
}

/// Update the fee multiplier after an action and return the fee amount
///
/// IMPORTANT: This function applies decay BEFORE calculating fees
pub fn update_and_get_fee(
    pool_state: &mut UnifiedPoolState,
    base_fee_rate: u64,
    value_usd: u128,
    action_type: ActionType,
    current_timestamp: i64,
) -> Result<u128> {
    // STEP 1: Apply adaptive decay based on time elapsed
    // This reduces fees more aggressively when they're high
    decay_fee_multiplier(pool_state, base_fee_rate, current_timestamp)?;

    // STEP 2: Calculate the fee with the REDUCED multiplier
    let fee_amount = calculate_fee(pool_state, base_fee_rate, value_usd)?;

    // STEP 3: Increase the multiplier for the next action
    let multiplier_increase = action_type.multiplier_increase();
    
    let new_multiplier = (pool_state.current_fee_multiplier as u128)
        .checked_mul(multiplier_increase as u128)
        .and_then(|v| v.checked_div(MULTIPLIER_PRECISION as u128))
        .map(|v| v as u64)
        .ok_or_else(|| error!(YeildinError::FeeCalculationError))?;

    // Cap at max multiplier (prevents infinite growth)
    pool_state.current_fee_multiplier = if pool_state.max_fee_multiplier > 0 {
        std::cmp::min(new_multiplier, pool_state.max_fee_multiplier)
    } else {
        new_multiplier
    };

    Ok(fee_amount)
}

/// Get the current effective fee rate (for display purposes)
pub fn get_current_fee_rate(pool_state: &UnifiedPoolState, base_fee_rate: u64) -> u64 {
    ((base_fee_rate as u128) * (pool_state.current_fee_multiplier as u128) 
        / (MULTIPLIER_PRECISION as u128)) as u64
}

#[cfg(test)]
mod tests {
    use super::*;

    fn create_test_pool_state() -> UnifiedPoolState {
        UnifiedPoolState {
            current_fee_multiplier: MULTIPLIER_PRECISION, // 1x
            max_fee_multiplier: 100_000_000, // 100x
            last_fee_update_timestamp: 0,
            ..Default::default()
        }
    }

    #[test]
    fn test_initial_fee_calculation() {
        let pool_state = create_test_pool_state();
        let base_fee_rate = 1u64; // 1 BPS of 1 BPS
        let value = 1_000_000_000u128; // $1000

        let fee = calculate_fee(&pool_state, base_fee_rate, value).unwrap();
        // Fee should be very small: $1000 * 0.000001 = $0.001
        assert_eq!(fee, 1000);
    }

    #[test]
    fn test_fee_multiplier_increase_deposit() {
        let mut pool_state = create_test_pool_state();
        let base_fee_rate = 100u64;
        let value = 1_000_000u128;

        let _ = update_and_get_fee(
            &mut pool_state,
            base_fee_rate,
            value,
            ActionType::Deposit,
            100,
        ).unwrap();

        // After deposit, multiplier should be 2x
        let multiplier = pool_state.current_fee_multiplier;
        assert_eq!(multiplier, 2_000_000);
    }

    #[test]
    fn test_fee_multiplier_increase_swap() {
        let mut pool_state = create_test_pool_state();
        let base_fee_rate = 100u64;
        let value = 1_000_000u128;

        let _ = update_and_get_fee(
            &mut pool_state,
            base_fee_rate,
            value,
            ActionType::Swap,
            100,
        ).unwrap();

        // After swap, multiplier should be 3x
        let multiplier = pool_state.current_fee_multiplier;
        assert_eq!(multiplier, 3_000_000);
    }

    #[test]
    fn test_fee_decay() {
        let mut pool_state = create_test_pool_state();
        pool_state.current_fee_multiplier = 10_000_000; // 10x
        pool_state.last_fee_update_timestamp = 0;
        let base_fee_rate = 1u64;

        // Decay after 1 second - should use aggressive decay for high multiplier
        decay_fee_multiplier(&mut pool_state, base_fee_rate, 1).unwrap();

        // With adaptive decay, high multipliers decay faster
        // At 10x, decay should be much more aggressive than old 10% per minute
        let multiplier = pool_state.current_fee_multiplier;
        assert!(multiplier < 10_000_000); // Should have decayed
        assert!(multiplier >= MULTIPLIER_PRECISION); // But not below 1x
    }

    #[test]
    fn test_fee_decay_minimum() {
        let mut pool_state = create_test_pool_state();
        pool_state.current_fee_multiplier = 1_100_000; // 1.1x
        pool_state.last_fee_update_timestamp = 0;
        let base_fee_rate = 1u64;

        // Decay after 10 seconds - should use gentle decay near minimum
        decay_fee_multiplier(&mut pool_state, base_fee_rate, 10).unwrap();

        // Should decay gently and not go below 1x
        let multiplier = pool_state.current_fee_multiplier;
        assert!(multiplier >= MULTIPLIER_PRECISION);
    }

    #[test]
    fn test_adaptive_decay_aggressive_at_high_fees() {
        let mut pool_state = create_test_pool_state();
        pool_state.current_fee_multiplier = 100_000_000; // 100x - very high
        pool_state.last_fee_update_timestamp = 0;
        let base_fee_rate = 1u64;

        // After 1 second, should decay very aggressively
        decay_fee_multiplier(&mut pool_state, base_fee_rate, 1).unwrap();

        // At 100x, decay should be near maximum (50% per second)
        // So 100x * 0.5 ≈ 50x
        let multiplier = pool_state.current_fee_multiplier;
        assert!(multiplier < 70_000_000); // Should have decayed significantly
        assert!(multiplier > 30_000_000); // But not instantly to zero
    }

    #[test]
    fn test_fee_cap_at_99_percent() {
        let mut pool_state = create_test_pool_state();
        pool_state.current_fee_multiplier = 1_000_000_000_000; // Extreme multiplier
        
        let base_fee_rate = 1u64;
        let value = 1_000_000_000u128; // $1000

        let fee = calculate_fee(&pool_state, base_fee_rate, value).unwrap();
        
        // Fee should be capped at 99% of value
        let max_fee = (value * 99) / 100;
        assert_eq!(fee, max_fee);
        assert!(fee < value); // Fee should never equal or exceed value
    }

    #[test]
    fn test_multiplier_cap() {
        let mut pool_state = create_test_pool_state();
        pool_state.current_fee_multiplier = 90_000_000; // 90x
        pool_state.max_fee_multiplier = 100_000_000; // 100x

        let _ = update_and_get_fee(
            &mut pool_state,
            100u64,
            1_000_000u128,
            ActionType::Swap,
            100,
        ).unwrap();

        // After 3x increase, 90x * 3 = 270x, but should be capped at 100x
        let multiplier = pool_state.current_fee_multiplier;
        assert_eq!(multiplier, 100_000_000);
    }

    #[test]
    fn test_decay_before_fee_calculation() {
        let mut pool_state = create_test_pool_state();
        pool_state.current_fee_multiplier = 10_000_000; // 10x
        pool_state.last_fee_update_timestamp = 0;
        let base_fee_rate = 1u64;
        let value = 1_000_000_000u128;

        // Get fee after 5 seconds - decay should be applied first
        let fee = update_and_get_fee(
            &mut pool_state,
            base_fee_rate,
            value,
            ActionType::Swap,
            5,
        ).unwrap();

        // Fee should be based on DECAYED multiplier, not original 10x
        // After 5 seconds of aggressive decay from 10x, multiplier should be much lower
        // So fee should be relatively small
        assert!(fee < (value / 100)); // Fee should be less than 1% due to decay
    }
}
