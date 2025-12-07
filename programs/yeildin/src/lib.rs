//! Yeildin Protocol - Unified Single Pool AMM for Meme Coins
//!
//! This program implements a unified liquidity pool that aggregates meme coins
//! from multiple launch platforms (Pump.fun, Raydium Launch Lab, Meteora DBC)
//! into a single, yield-generating liquidity pool.

use anchor_lang::prelude::*;

pub mod error;
pub mod instructions;
pub mod math;
pub mod state;

use instructions::*;

// Program security audit information
#[cfg(not(feature = "no-entrypoint"))]
solana_security_txt::security_txt! {
    name: "Yeildin Protocol",
    project_url: "https://github.com/atlantictechguy/yeildin",
    contacts: "email:https://x.com/STACCoverflow",
    policy: "https://github.com/atlantictechguy/yeildin/blob/main/SECURITY.md",
    preferred_languages: "en",
    source_code: "https://github.com/atlantictechguy/yeildin"
}

declare_id!("8DVcjWUSBobmb4b3wdEksb9jwoxfUC55nzkky3u8s4qW");

#[program]
pub mod yeildin {
    use super::*;

    /// Initialize the protocol with AMM configuration and unified pool state.
    /// This instruction can only be called once to create the singleton accounts.
    ///
    /// # Arguments
    /// * `ctx` - The context containing all required accounts
    /// * `index` - Configuration index (for future multi-config support)
    /// * `base_fee_rate` - Base fee rate in basis points of basis points
    /// * `protocol_fee_rate` - Percentage of fees going to protocol
    /// * `fund_fee_rate` - Percentage of fees going to fund
    /// * `create_pool_fee` - Fee to add new tokens to the pool
    pub fn initialize_protocol(
        ctx: Context<InitializeProtocol>,
        index: u16,
        base_fee_rate: u64,
        protocol_fee_rate: u64,
        fund_fee_rate: u64,
        create_pool_fee: u64,
    ) -> Result<()> {
        instructions::initialize::handler(
            ctx,
            index,
            base_fee_rate,
            protocol_fee_rate,
            fund_fee_rate,
            create_pool_fee,
        )
    }

    /// Update AMM configuration parameters.
    /// Only the protocol owner can call this instruction.
    ///
    /// # Arguments
    /// * `ctx` - The context containing the AMM config account
    /// * `param` - The parameter to update (0: owner, 1: protocol_fee, etc.)
    /// * `value` - The new value for the parameter
    pub fn update_amm_config(
        ctx: Context<UpdateAmmConfig>,
        param: u8,
        value: u64,
    ) -> Result<()> {
        instructions::admin::update_config_handler(ctx, param, value)
    }

    /// Update the unified pool status flags.
    /// Can pause/resume deposits, withdrawals, and swaps.
    ///
    /// # Arguments
    /// * `ctx` - The context containing pool state
    /// * `status` - Bitwise status flags
    pub fn update_pool_status(ctx: Context<UpdatePoolStatus>, status: u8) -> Result<()> {
        instructions::admin::update_status_handler(ctx, status)
    }

    /// Reset the fee multiplier back to 1x (ADMIN ONLY).
    /// Emergency function to reset fees after extreme growth or when
    /// redeploying with updated fee logic.
    ///
    /// # Arguments
    /// * `ctx` - The context containing pool state and clock
    pub fn reset_fee_multiplier(ctx: Context<ResetFeeMultiplier>) -> Result<()> {
        instructions::admin::reset_fee_multiplier_handler(ctx)
    }

    /// Replace the LP mint with a new Token-2022 mint (ADMIN ONLY).
    /// Updates the pool to use a pre-created Token-2022 mint with
    /// metadata and transfer fee extensions.
    ///
    /// The new mint should have:
    /// - Metadata extension (name, symbol, URI)
    /// - Transfer fee extension (4 basis points)
    /// - All authorities transferred to pool_state PDA
    ///
    /// # Arguments
    /// * `ctx` - The context containing pool state and new mint account
    pub fn replace_lp_mint(
        ctx: Context<ReplaceLpMint>,
    ) -> Result<()> {
        instructions::admin::replace_lp_mint_handler(ctx)
    }

    /// Create configuration for a new token (PERMISSIONLESS).
    /// Anyone can add a token to the protocol by creating its config PDA.
    /// Creates the token config PDA and initializes the vault.
    ///
    /// # Arguments
    /// * `ctx` - The context containing all required accounts
    /// * `curve_type` - Type of bonding curve (0: Pump, 1: Raydium, 2: Meteora)
    pub fn create_token_config(ctx: Context<CreateTokenConfig>, curve_type: u8) -> Result<()> {
        instructions::create_token_config::handler(ctx, curve_type)
    }

    /// Deposit meme coins into the unified pool and receive LP tokens.
    /// The amount of LP tokens minted is based on the floor price valuation
    /// and the current redemption rate.
    ///
    /// # Arguments
    /// * `ctx` - The context containing all required accounts
    /// * `amount` - Amount of tokens to deposit
    /// * `min_lp_tokens` - Minimum LP tokens to receive (slippage protection)
    pub fn deposit(ctx: Context<Deposit>, amount: u64, min_lp_tokens: u64) -> Result<()> {
        instructions::deposit::handler(ctx, amount, min_lp_tokens)
    }

    /// Withdraw assets from the unified pool by burning LP tokens.
    /// Returns a proportional share of the underlying assets.
    ///
    /// # Arguments
    /// * `ctx` - The context containing all required accounts
    /// * `lp_amount` - Amount of LP tokens to burn
    /// * `min_amount_out` - Minimum tokens to receive (slippage protection)
    pub fn withdraw(ctx: Context<Withdraw>, lp_amount: u64, min_amount_out: u64) -> Result<()> {
        instructions::withdraw::handler(ctx, lp_amount, min_amount_out)
    }
}
