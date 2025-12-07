//! AMM Configuration account state
//!
//! This account stores the global configuration for the protocol,
//! including fee rates, owner addresses, and protocol settings.

use anchor_lang::prelude::*;

/// AMM Configuration account - stores global protocol settings
/// Uses zero_copy for efficient on-chain access
#[account(zero_copy(unsafe))]
#[repr(C, packed)]
#[derive(Debug)]
pub struct AmmConfig {
    /// Bump seed for PDA derivation
    pub bump: u8,
    /// Configuration index (for future multi-config support)
    pub index: u16,
    /// Protocol administrative authority
    pub owner: Pubkey,
    /// Address for collecting protocol fees
    pub protocol_owner: Pubkey,
    /// Address for collecting fund fees
    pub fund_owner: Pubkey,

    /// Base fee rate in basis points of basis points (1 BPS of 1 BPS = 0.0001%)
    pub base_fee_rate: u64,
    /// Percentage of trade fee going to protocol (basis points)
    pub protocol_fee_rate: u64,
    /// Percentage of trade fee going to fund (basis points)
    pub fund_fee_rate: u64,

    /// Fee required to add a new token to the pool
    pub create_pool_fee: u64,

    /// Master switch to disable all protocol activity
    pub disable_protocol: bool,

    /// Reserved for future use
    pub _padding: [u8; 7],
    /// Reserved for future use
    pub _reserved: [u64; 16],
}

impl AmmConfig {
    /// Size of the AmmConfig account in bytes
    pub const LEN: usize = 1 + 2 + 32 + 32 + 32 + 8 + 8 + 8 + 8 + 1 + 7 + (16 * 8);

    /// PDA seed prefix
    pub const SEED_PREFIX: &'static [u8] = b"amm_config";

    /// Initialize the AMM config with the given parameters
    pub fn initialize(
        &mut self,
        bump: u8,
        index: u16,
        owner: Pubkey,
        base_fee_rate: u64,
        protocol_fee_rate: u64,
        fund_fee_rate: u64,
        create_pool_fee: u64,
    ) {
        self.bump = bump;
        self.index = index;
        self.owner = owner;
        self.protocol_owner = owner;
        self.fund_owner = owner;
        self.base_fee_rate = base_fee_rate;
        self.protocol_fee_rate = protocol_fee_rate;
        self.fund_fee_rate = fund_fee_rate;
        self.create_pool_fee = create_pool_fee;
        self.disable_protocol = false;
        self._padding = [0u8; 7];
        self._reserved = [0u64; 16];
    }

    /// Check if the protocol is enabled
    pub fn is_enabled(&self) -> bool {
        !self.disable_protocol
    }
}

// Note: Pod and Zeroable are automatically implemented by #[account(zero_copy(unsafe))]

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_amm_config_size() {
        // Verify the account size calculation is correct
        assert_eq!(
            std::mem::size_of::<AmmConfig>(),
            AmmConfig::LEN,
            "AmmConfig size mismatch"
        );
    }
}
