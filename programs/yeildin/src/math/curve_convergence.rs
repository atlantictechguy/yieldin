//! Curve Convergence Module
//!
//! Implements the conditional valuation model that calculates floor prices
//! for tokens based on their migration percentage and bonding curve type.

use crate::error::YeildinError;
use crate::math::PRECISION;
use crate::state::CurveType;
use anchor_lang::prelude::*;

/// Threshold for migration percentage (50% = 500_000 with 6 decimal precision)
pub const MIGRATION_THRESHOLD: u128 = 500_000;

/// Migration percentage precision (6 decimals)
pub const MIGRATION_PRECISION: u128 = 1_000_000;

/// Pump.fun default migration percentage (21% = 210_000)
pub const PUMPFUN_DEFAULT_MIGRATION: u128 = 210_000;

/// Result of floor price calculation
#[derive(Clone, Debug)]
pub struct FloorPriceResult {
    /// Floor price in USD (with USD_PRECISION)
    pub price_usd: u128,
    /// Migration percentage used in calculation
    pub migration_percentage: u128,
    /// Valuation method used
    pub valuation_method: ValuationMethod,
}

/// Valuation method used for floor price
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ValuationMethod {
    /// Post-migration constant product formula
    ConstantProduct,
    /// Original bonding curve bottom price
    BondingCurveFloor,
}

/// Calculate floor price using post-migration constant product formula
///
/// Formula: floor_price = k / (our_balance^2)
/// where k = token_reserve * quote_reserve
///
/// This gives the worst-case price assuming we're the last to sell
pub fn calculate_constant_product_floor(
    our_balance: u64,
    total_token_reserve: u64,
    total_quote_reserve: u64,
    quote_price_usd: u128,
) -> Result<u128> {
    if our_balance == 0 {
        return Ok(0);
    }

    // k = token_reserve * quote_reserve
    let k = (total_token_reserve as u128)
        .checked_mul(total_quote_reserve as u128)
        .ok_or_else(|| error!(YeildinError::MathOverflow))?;

    let our_balance_squared = (our_balance as u128)
        .checked_mul(our_balance as u128)
        .ok_or_else(|| error!(YeildinError::MathOverflow))?;

    if our_balance_squared == 0 {
        return Err(error!(YeildinError::DivisionByZero));
    }

    // price_in_quote = k / our_balance^2
    let price_in_quote = k
        .checked_mul(PRECISION)
        .and_then(|v| v.checked_div(our_balance_squared))
        .ok_or_else(|| error!(YeildinError::MathOverflow))?;

    // Convert to USD: price_usd = price_in_quote * quote_price_usd / PRECISION
    let price_usd = price_in_quote
        .checked_mul(quote_price_usd)
        .and_then(|v| v.checked_div(PRECISION))
        .ok_or_else(|| error!(YeildinError::MathOverflow))?;

    Ok(price_usd)
}

/// Calculate floor price using bonding curve floor
///
/// Uses the bottom-most price from the original bonding curve
pub fn calculate_bonding_curve_floor(
    initial_token_supply: u64,
    initial_quote_amount: u64,
    bonding_curve_slope: u128, // Price increase per token (scaled)
    quote_price_usd: u128,
) -> Result<u128> {
    // The floor price is the price at the beginning of the bonding curve
    // floor_price_quote = initial_quote / initial_supply
    let floor_price_quote = if initial_token_supply > 0 {
        (initial_quote_amount as u128)
            .checked_mul(PRECISION)
            .and_then(|v| v.checked_div(initial_token_supply as u128))
            .ok_or_else(|| error!(YeildinError::MathOverflow))?
    } else {
        // If no initial supply, use the slope as the floor
        bonding_curve_slope
    };

    // Convert to USD
    let price_usd = floor_price_quote
        .checked_mul(quote_price_usd)
        .and_then(|v| v.checked_div(PRECISION))
        .ok_or_else(|| error!(YeildinError::MathOverflow))?;

    Ok(price_usd)
}

/// Calculate migration percentage for a token
///
/// For Pump.fun: Returns hardcoded 21%
/// For Raydium: total_base_sell / token_mint.supply
/// For Meteora: real_base_sell / pre_migration_token_supply
pub fn calculate_migration_percentage(
    curve_type: CurveType,
    total_sold: u64,
    total_supply: u64,
) -> Result<u128> {
    match curve_type {
        CurveType::PumpFun => {
            // Pump.fun has a fixed migration percentage of ~21%
            Ok(PUMPFUN_DEFAULT_MIGRATION)
        }
        CurveType::Raydium | CurveType::Meteora => {
            if total_supply == 0 {
                return Err(error!(YeildinError::DivisionByZero));
            }

            // migration_percentage = total_sold / total_supply * MIGRATION_PRECISION
            let percentage = (total_sold as u128)
                .checked_mul(MIGRATION_PRECISION)
                .and_then(|v| v.checked_div(total_supply as u128))
                .ok_or_else(|| error!(YeildinError::MathOverflow))?;

            Ok(percentage)
        }
    }
}

/// Get floor price for a token using the conditional valuation model
///
/// If migration_percentage < 50%: Use constant product formula
/// If migration_percentage >= 50%: Use bonding curve floor
pub fn get_floor_price_usd(
    curve_type: CurveType,
    our_balance: u64,
    total_sold: u64,
    total_supply: u64,
    token_reserve: u64,
    quote_reserve: u64,
    initial_token_supply: u64,
    initial_quote_amount: u64,
    bonding_curve_slope: u128,
    quote_price_usd: u128,
) -> Result<FloorPriceResult> {
    let migration_percentage = calculate_migration_percentage(
        curve_type,
        total_sold,
        total_supply,
    )?;

    let (price_usd, valuation_method) = if migration_percentage < MIGRATION_THRESHOLD {
        // Use constant product (post-migration) valuation
        let price = calculate_constant_product_floor(
            our_balance,
            token_reserve,
            quote_reserve,
            quote_price_usd,
        )?;
        (price, ValuationMethod::ConstantProduct)
    } else {
        // Use bonding curve floor valuation
        let price = calculate_bonding_curve_floor(
            initial_token_supply,
            initial_quote_amount,
            bonding_curve_slope,
            quote_price_usd,
        )?;
        (price, ValuationMethod::BondingCurveFloor)
    };

    Ok(FloorPriceResult {
        price_usd,
        migration_percentage,
        valuation_method,
    })
}

/// Calculate the total USD value of a token amount
pub fn calculate_token_value_usd(amount: u64, price_usd: u128) -> Result<u128> {
    (amount as u128)
        .checked_mul(price_usd)
        .and_then(|v| v.checked_div(PRECISION))
        .ok_or_else(|| error!(YeildinError::MathOverflow))
}

/// Calculate token amount from USD value
pub fn calculate_token_amount_from_usd(value_usd: u128, price_usd: u128) -> Result<u64> {
    if price_usd == 0 {
        return Err(error!(YeildinError::DivisionByZero));
    }

    let amount = value_usd
        .checked_mul(PRECISION)
        .and_then(|v| v.checked_div(price_usd))
        .ok_or_else(|| error!(YeildinError::MathOverflow))?;

    amount
        .try_into()
        .map_err(|_| error!(YeildinError::MathOverflow))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_constant_product_floor() {
        let our_balance = 100_000u64;
        let token_reserve = 1_000_000u64;
        let quote_reserve = 10_000u64; // 10 SOL
        let sol_price_usd = 100_000_000u128; // $100

        let price = calculate_constant_product_floor(
            our_balance,
            token_reserve,
            quote_reserve,
            sol_price_usd,
        ).unwrap();

        // k = 1_000_000 * 10_000 = 10_000_000_000
        // price_in_sol = 10_000_000_000 / (100_000^2) = 1
        // price_usd = 1 * $100 = $100
        assert!(price > 0);
    }

    #[test]
    fn test_migration_percentage_pumpfun() {
        let percentage = calculate_migration_percentage(
            CurveType::PumpFun,
            0,
            1_000_000,
        ).unwrap();

        assert_eq!(percentage, PUMPFUN_DEFAULT_MIGRATION);
    }

    #[test]
    fn test_migration_percentage_raydium() {
        let total_sold = 500_000u64;
        let total_supply = 1_000_000u64;

        let percentage = calculate_migration_percentage(
            CurveType::Raydium,
            total_sold,
            total_supply,
        ).unwrap();

        // 500_000 / 1_000_000 = 50%
        assert_eq!(percentage, 500_000);
    }

    #[test]
    fn test_conditional_valuation_low_migration() {
        let result = get_floor_price_usd(
            CurveType::Raydium,
            100_000,      // our_balance
            100_000,      // total_sold (10%)
            1_000_000,    // total_supply
            1_000_000,    // token_reserve
            10_000,       // quote_reserve
            1_000_000,    // initial_token_supply
            1_000,        // initial_quote_amount
            1_000,        // bonding_curve_slope
            100_000_000,  // quote_price_usd ($100)
        ).unwrap();

        // 10% < 50%, should use constant product
        assert_eq!(result.valuation_method, ValuationMethod::ConstantProduct);
        assert!(result.migration_percentage < MIGRATION_THRESHOLD);
    }

    #[test]
    fn test_conditional_valuation_high_migration() {
        let result = get_floor_price_usd(
            CurveType::Raydium,
            100_000,      // our_balance
            600_000,      // total_sold (60%)
            1_000_000,    // total_supply
            1_000_000,    // token_reserve
            10_000,       // quote_reserve
            1_000_000,    // initial_token_supply
            1_000,        // initial_quote_amount
            1_000,        // bonding_curve_slope
            100_000_000,  // quote_price_usd ($100)
        ).unwrap();

        // 60% >= 50%, should use bonding curve floor
        assert_eq!(result.valuation_method, ValuationMethod::BondingCurveFloor);
        assert!(result.migration_percentage >= MIGRATION_THRESHOLD);
    }

    #[test]
    fn test_token_value_calculation() {
        let amount = 1_000_000u64;
        let price_usd = 1_000_000u128; // $1 with 6 decimals

        let value = calculate_token_value_usd(amount, price_usd).unwrap();
        assert_eq!(value, 1_000_000); // $1
    }
}
