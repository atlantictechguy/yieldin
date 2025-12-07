//! Supported Token Configuration Account
//!
//! Each token in the Yeildin Protocol has its own PDA configuration account.
//! This enables unlimited token support and permissionless token registration.

use anchor_lang::prelude::*;

/// Configuration for a supported token in the unified pool
/// Each token has its own PDA account, making the system permissionless and scalable
#[account(zero_copy)]
#[repr(C)]
#[derive(Debug)]
pub struct SupportedTokenConfig {
    /// Bump seed for PDA derivation
    pub bump: u8,
    
    /// Token decimals
    pub decimals: u8,
    
    /// Is this token active (0 = false, 1 = true)
    pub is_active: u8,
    
    /// Type of bonding curve (0: Pump, 1: Raydium, 2: Meteora)
    pub curve_type: u8,
    
    /// Padding for alignment to 8-byte boundary
    pub _padding1: [u8; 4],
    
    /// Timestamp when this token was added
    pub created_at: i64,
    
    /// The UnifiedPoolState this token belongs to
    pub pool_state: Pubkey,
    
    /// The token's mint address
    pub mint: Pubkey,
    
    /// The PDA vault holding this token
    pub vault: Pubkey,
    
    /// Address of the token's original bonding curve config
    pub curve_config: Pubkey,
    
    /// The Pyth oracle account for the QUOTE currency (e.g., SOL/USD)
    pub quote_pyth_price_feed: Pubkey,
    
    /// Reserved for future use
    pub _reserved: [u64; 8],
}

impl SupportedTokenConfig {
    /// Size of the SupportedTokenConfig account in bytes
    pub const LEN: usize = 1       // bump
        + 1                         // decimals
        + 1                         // is_active
        + 1                         // curve_type
        + 4                         // _padding1
        + 8                         // created_at
        + 32                        // pool_state
        + 32                        // mint
        + 32                        // vault
        + 32                        // curve_config
        + 32                        // quote_pyth_price_feed
        + (8 * 8);                  // _reserved

    /// PDA seed prefix for token config accounts
    pub const SEED_PREFIX: &'static [u8] = b"token_config";

    /// Initialize the token configuration
    pub fn initialize(
        &mut self,
        bump: u8,
        pool_state: Pubkey,
        mint: Pubkey,
        vault: Pubkey,
        curve_type: u8,
        curve_config: Pubkey,
        quote_pyth_price_feed: Pubkey,
        decimals: u8,
        created_at: i64,
    ) {
        self.bump = bump;
        self.decimals = decimals;
        self.is_active = 1;
        self.curve_type = curve_type;
        self._padding1 = [0u8; 4];
        self.created_at = created_at;
        self.pool_state = pool_state;
        self.mint = mint;
        self.vault = vault;
        self.curve_config = curve_config;
        self.quote_pyth_price_feed = quote_pyth_price_feed;
        self._reserved = [0u64; 8];
    }

    /// Check if the token is active
    pub fn is_active(&self) -> bool {
        self.is_active != 0
    }

    /// Deactivate the token
    pub fn deactivate(&mut self) {
        self.is_active = 0;
    }

    /// Reactivate the token
    pub fn reactivate(&mut self) {
        self.is_active = 1;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_supported_token_config_size() {
        assert_eq!(
            std::mem::size_of::<SupportedTokenConfig>(),
            SupportedTokenConfig::LEN,
            "SupportedTokenConfig size mismatch"
        );
    }
}
