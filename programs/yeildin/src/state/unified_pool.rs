//! Unified Pool State account
//!
//! This is the central account holding all state for the unified liquidity pool.
//! It manages LP token supply and dynamic fee state.
//! Token-specific data is now stored in individual SupportedTokenConfig PDAs.

use anchor_lang::prelude::*;

/// Unified Pool State - the central state account for the protocol
#[account(zero_copy)]
#[repr(C)]
#[derive(Debug)]
pub struct UnifiedPoolState {
    /// Bump seed for PDA derivation
    pub bump: u8,
    /// Padding for alignment
    pub _padding1: [u8; 7],
    /// Reference to the AMM config account
    pub amm_config: Pubkey,
    /// The mint address of the YEILDIN LP token
    pub lp_mint: Pubkey,

    /// Total circulating supply of the LP token
    pub lp_supply: u64,

    /// Total USD-denominated value plus accumulated fees (scaled by 10^6)
    pub internal_virtual_lp_supply: u128,

    /// Total number of tokens ever registered (for stats/tracking)
    pub total_tokens_registered: u64,

    /// Timestamp of last fee update
    pub last_fee_update_timestamp: i64,
    /// Current fee multiplier (starts at 1x, stored as fixed-point with 6 decimals)
    pub current_fee_multiplier: u64,
    /// Maximum fee multiplier (e.g., 100x)
    pub max_fee_multiplier: u64,

    /// Status flags (bitwise: deposits, withdrawals, swaps)
    pub status: u8,
    /// Padding for alignment
    pub _padding3: [u8; 7],

    /// Protocol creation timestamp
    pub created_at: i64,

    /// Reserved for future use
    pub _reserved: [u64; 16],
}

impl UnifiedPoolState {
    /// Size of the UnifiedPoolState account in bytes
    pub const LEN: usize = 1                                              // bump
        + 7                                                                // _padding1
        + 32                                                               // amm_config
        + 32                                                               // lp_mint
        + 8                                                                // lp_supply
        + 16                                                               // internal_virtual_lp_supply
        + 8                                                                // total_tokens_registered
        + 8                                                                // last_fee_update_timestamp
        + 8                                                                // current_fee_multiplier
        + 8                                                                // max_fee_multiplier
        + 1                                                                // status
        + 7                                                                // _padding2
        + 8                                                                // created_at
        + (16 * 8);                                                        // _reserved

    /// PDA seed prefix
    pub const SEED_PREFIX: &'static [u8] = b"unified_pool";

    /// Token vault PDA seed prefix
    pub const VAULT_SEED_PREFIX: &'static [u8] = b"token_vault";

    /// LP mint PDA seed prefix
    pub const LP_MINT_SEED_PREFIX: &'static [u8] = b"lp_mint";

    /// Initial fee multiplier (1x, stored with 6 decimal precision)
    pub const INITIAL_FEE_MULTIPLIER: u64 = 1_000_000;

    /// Default max fee multiplier (100x)
    pub const DEFAULT_MAX_FEE_MULTIPLIER: u64 = 100_000_000;

    /// Initialize the unified pool state
    pub fn initialize(
        &mut self,
        bump: u8,
        amm_config: Pubkey,
        lp_mint: Pubkey,
        max_fee_multiplier: u64,
        status: u8,
        created_at: i64,
    ) {
        self.bump = bump;
        self._padding1 = [0u8; 7];
        self.amm_config = amm_config;
        self.lp_mint = lp_mint;
        self.lp_supply = 0;
        self.internal_virtual_lp_supply = 0;
        self.total_tokens_registered = 0;
        self.last_fee_update_timestamp = created_at;
        self.current_fee_multiplier = Self::INITIAL_FEE_MULTIPLIER;
        self.max_fee_multiplier = max_fee_multiplier;
        self.status = status;
        self._padding1 = [0u8; 7];
        self.created_at = created_at;
        self._reserved = [0u64; 16];
    }

    /// Check if deposits are enabled
    pub fn deposits_enabled(&self) -> bool {
        self.status & crate::state::pool_status::DEPOSITS_ENABLED != 0
    }

    /// Check if withdrawals are enabled
    pub fn withdrawals_enabled(&self) -> bool {
        self.status & crate::state::pool_status::WITHDRAWALS_ENABLED != 0
    }

    /// Check if swaps are enabled
    pub fn swaps_enabled(&self) -> bool {
        self.status & crate::state::pool_status::SWAPS_ENABLED != 0
    }

    /// Increment the token registration counter
    pub fn increment_token_count(&mut self) {
        self.total_tokens_registered = self.total_tokens_registered.saturating_add(1);
    }
}

// Note: Pod and Zeroable are automatically implemented by #[account(zero_copy(unsafe))]

// Default implementation for testing
impl Default for UnifiedPoolState {
    fn default() -> Self {
        // Use unsafe zero initialization to avoid stack overflow
        // This is safe because:
        // 1. All fields are repr(C, packed) POD types
        // 2. Zero is a valid value for all our field types
        // 3. We immediately fix up non-zero defaults
        let mut state: Self = unsafe { std::mem::zeroed() };
        
        // Set non-zero defaults
        state.current_fee_multiplier = Self::INITIAL_FEE_MULTIPLIER;
        state.max_fee_multiplier = Self::DEFAULT_MAX_FEE_MULTIPLIER;
        
        state
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_unified_pool_state_size() {
        // With proper alignment padding, no token array
        let expected_size = 1 + 7 + 32 + 32 + 8 + 16 + 8
            + 8 + 8 + 8 + 1 + 7 + 8 + (16 * 8);
        assert_eq!(
            std::mem::size_of::<UnifiedPoolState>(),
            expected_size,
            "UnifiedPoolState size mismatch"
        );
    }
}
