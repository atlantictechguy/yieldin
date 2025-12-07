//! State module - Account state definitions for the Yeildin Protocol

pub mod amm_config;
pub mod supported_token_config;
pub mod unified_pool;

pub use amm_config::*;
pub use supported_token_config::*;
pub use unified_pool::*;

/// Status flags for the unified pool
pub mod pool_status {
    /// Deposits are enabled
    pub const DEPOSITS_ENABLED: u8 = 0b00000001;
    /// Withdrawals are enabled
    pub const WITHDRAWALS_ENABLED: u8 = 0b00000010;
    /// Swaps are enabled
    pub const SWAPS_ENABLED: u8 = 0b00000100;
    /// All operations enabled
    pub const ALL_ENABLED: u8 = DEPOSITS_ENABLED | WITHDRAWALS_ENABLED | SWAPS_ENABLED;
}

/// Curve types for supported bonding curves
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CurveType {
    /// Pump.fun bonding curve
    PumpFun = 0,
    /// Raydium Launch Lab
    Raydium = 1,
    /// Meteora Dynamic Bonding Curve
    Meteora = 2,
}

impl CurveType {
    pub fn from_u8(value: u8) -> Option<Self> {
        match value {
            0 => Some(CurveType::PumpFun),
            1 => Some(CurveType::Raydium),
            2 => Some(CurveType::Meteora),
            _ => None,
        }
    }
}
