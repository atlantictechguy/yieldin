//! Math module - Core mathematical functions for the Yeildin Protocol

pub mod curve_convergence;
pub mod dynamic_fees;
pub mod redemption_rate;

pub use curve_convergence::*;
pub use dynamic_fees::*;
pub use redemption_rate::*;

/// Precision for fixed-point calculations (6 decimals)
pub const PRECISION: u128 = 1_000_000;

/// Basis points denominator (10000 = 100%)
pub const BPS_DENOMINATOR: u64 = 10_000;

/// USD precision (6 decimals)
pub const USD_PRECISION: u128 = 1_000_000;

/// Checked multiplication for u128 with overflow protection
pub fn checked_mul_u128(a: u128, b: u128) -> Option<u128> {
    a.checked_mul(b)
}

/// Checked division for u128 with zero check
pub fn checked_div_u128(a: u128, b: u128) -> Option<u128> {
    if b == 0 {
        None
    } else {
        a.checked_div(b)
    }
}

/// Ceiling division - rounds up instead of down
pub fn ceil_div_u128(a: u128, b: u128) -> Option<u128> {
    if b == 0 {
        None
    } else {
        Some(a.checked_add(b.checked_sub(1)?)?.checked_div(b)?)
    }
}

/// Calculate percentage (value * percentage / BPS_DENOMINATOR)
pub fn calculate_percentage(value: u64, percentage_bps: u64) -> Option<u64> {
    (value as u128)
        .checked_mul(percentage_bps as u128)?
        .checked_div(BPS_DENOMINATOR as u128)?
        .try_into()
        .ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_checked_mul_overflow() {
        assert!(checked_mul_u128(u128::MAX, 2).is_none());
        assert_eq!(checked_mul_u128(100, 200), Some(20000));
    }

    #[test]
    fn test_checked_div_zero() {
        assert!(checked_div_u128(100, 0).is_none());
        assert_eq!(checked_div_u128(100, 5), Some(20));
    }

    #[test]
    fn test_ceil_div() {
        assert_eq!(ceil_div_u128(10, 3), Some(4)); // 10/3 = 3.33.. -> 4
        assert_eq!(ceil_div_u128(9, 3), Some(3));  // 9/3 = 3 -> 3
        assert!(ceil_div_u128(10, 0).is_none());
    }

    #[test]
    fn test_calculate_percentage() {
        // 10% of 1000 = 100
        assert_eq!(calculate_percentage(1000, 1000), Some(100));
        // 50% of 1000 = 500
        assert_eq!(calculate_percentage(1000, 5000), Some(500));
        // 100% of 1000 = 1000
        assert_eq!(calculate_percentage(1000, 10000), Some(1000));
    }
}
