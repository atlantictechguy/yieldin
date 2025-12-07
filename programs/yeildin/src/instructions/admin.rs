//! Admin Instructions
//!
//! Administrative functions for protocol management.

use crate::error::YeildinError;
use crate::state::{AmmConfig, UnifiedPoolState};
use anchor_lang::prelude::*;

/// Update AMM Config parameters
#[derive(Accounts)]
pub struct UpdateAmmConfig<'info> {
    /// The protocol owner
    pub owner: Signer<'info>,

    /// AMM Configuration account
    #[account(
        mut,
        has_one = owner @ YeildinError::InvalidOwner,
    )]
    pub amm_config: AccountLoader<'info, AmmConfig>,
}

/// Update Pool Status (pause/resume operations)
#[derive(Accounts)]
pub struct UpdatePoolStatus<'info> {
    /// The protocol owner
    pub owner: Signer<'info>,

    /// AMM Configuration account (for owner check)
    #[account(
        has_one = owner @ YeildinError::InvalidOwner,
    )]
    pub amm_config: AccountLoader<'info, AmmConfig>,

    /// Unified Pool State
    #[account(
        mut,
        constraint = pool_state.load()?.amm_config == amm_config.key() @ YeildinError::InvalidPoolState,
    )]
    pub pool_state: AccountLoader<'info, UnifiedPoolState>,
}

/// Replace LP Mint with new Token-2022 mint with metadata and transfer fee
#[derive(Accounts)]
pub struct ReplaceLpMint<'info> {
    /// The protocol owner
    #[account(mut)]
    pub owner: Signer<'info>,

    /// AMM Configuration account (for owner check)
    #[account(
        has_one = owner @ YeildinError::InvalidOwner,
    )]
    pub amm_config: AccountLoader<'info, AmmConfig>,

    /// Unified Pool State to update
    #[account(
        mut,
        constraint = pool_state.load()?.amm_config == amm_config.key() @ YeildinError::InvalidPoolState,
    )]
    pub pool_state: AccountLoader<'info, UnifiedPoolState>,

    /// New LP Token mint (Token-2022 with metadata and transfer fee)
    /// This should be a pre-created Token-2022 mint with:
    /// - Metadata extension
    /// - Transfer fee extension (4 bp)
    /// - All authorities transferred to pool_state PDA
    /// CHECK: We verify this is owned by Token-2022 program
    #[account(
        constraint = new_lp_mint.owner == &spl_token_2022::ID @ YeildinError::InvalidMint,
    )]
    pub new_lp_mint: UncheckedAccount<'info>,
}

/// Reset Fee Multiplier (emergency admin function)
#[derive(Accounts)]
pub struct ResetFeeMultiplier<'info> {
    /// The protocol owner
    pub owner: Signer<'info>,

    /// AMM Configuration account (for owner check)
    #[account(
        has_one = owner @ YeildinError::InvalidOwner,
    )]
    pub amm_config: AccountLoader<'info, AmmConfig>,

    /// Unified Pool State
    #[account(
        mut,
        constraint = pool_state.load()?.amm_config == amm_config.key() @ YeildinError::InvalidPoolState,
    )]
    pub pool_state: AccountLoader<'info, UnifiedPoolState>,

    /// Clock for timestamp
    pub clock: Sysvar<'info, Clock>,
}

/// Config parameter types for update
pub enum ConfigParam {
    Owner = 0,
    ProtocolOwner = 1,
    FundOwner = 2,
    BaseFeeRate = 3,
    ProtocolFeeRate = 4,
    FundFeeRate = 5,
    CreatePoolFee = 6,
    DisableProtocol = 7,
}

impl ConfigParam {
    pub fn from_u8(value: u8) -> Option<Self> {
        match value {
            0 => Some(ConfigParam::Owner),
            1 => Some(ConfigParam::ProtocolOwner),
            2 => Some(ConfigParam::FundOwner),
            3 => Some(ConfigParam::BaseFeeRate),
            4 => Some(ConfigParam::ProtocolFeeRate),
            5 => Some(ConfigParam::FundFeeRate),
            6 => Some(ConfigParam::CreatePoolFee),
            7 => Some(ConfigParam::DisableProtocol),
            _ => None,
        }
    }
}

/// Handler for update_amm_config instruction
pub fn update_config_handler(
    ctx: Context<UpdateAmmConfig>,
    param: u8,
    value: u64,
) -> Result<()> {
    let mut amm_config = ctx.accounts.amm_config.load_mut()?;
    
    let config_param = ConfigParam::from_u8(param)
        .ok_or(YeildinError::InvalidOperation)?;

    match config_param {
        ConfigParam::BaseFeeRate => {
            amm_config.base_fee_rate = value;
            msg!("Updated base_fee_rate to {}", value);
        }
        ConfigParam::ProtocolFeeRate => {
            amm_config.protocol_fee_rate = value;
            msg!("Updated protocol_fee_rate to {}", value);
        }
        ConfigParam::FundFeeRate => {
            amm_config.fund_fee_rate = value;
            msg!("Updated fund_fee_rate to {}", value);
        }
        ConfigParam::CreatePoolFee => {
            amm_config.create_pool_fee = value;
            msg!("Updated create_pool_fee to {}", value);
        }
        ConfigParam::DisableProtocol => {
            amm_config.disable_protocol = value != 0;
            msg!("Updated disable_protocol to {}", value != 0);
        }
        // Address updates would require Pubkey conversion
        ConfigParam::Owner | ConfigParam::ProtocolOwner | ConfigParam::FundOwner => {
            return Err(error!(YeildinError::InvalidOperation));
        }
    }

    Ok(())
}

/// Handler for update_pool_status instruction
pub fn update_status_handler(ctx: Context<UpdatePoolStatus>, status: u8) -> Result<()> {
    let mut pool_state = ctx.accounts.pool_state.load_mut()?;
    
    let old_status = pool_state.status;
    pool_state.status = status;

    msg!("Pool status updated from {} to {}", old_status, status);

    Ok(())
}

/// Handler for reset_fee_multiplier instruction
/// 
/// This is an emergency admin function to reset the fee multiplier back to 1x.
/// Use this when fees have grown too high due to rapid activity or when
/// redeploying with updated fee logic.
pub fn reset_fee_multiplier_handler(ctx: Context<ResetFeeMultiplier>) -> Result<()> {
    let mut pool_state = ctx.accounts.pool_state.load_mut()?;
    let clock = &ctx.accounts.clock;
    
    let old_multiplier = pool_state.current_fee_multiplier;
    
    // Reset to 1x (MULTIPLIER_PRECISION = 1_000_000)
    pool_state.current_fee_multiplier = 1_000_000;
    
    // Update timestamp to current time
    pool_state.last_fee_update_timestamp = clock.unix_timestamp;

    msg!(
        "Fee multiplier reset from {}x to 1x by admin at timestamp {}",
        old_multiplier as f64 / 1_000_000.0,
        clock.unix_timestamp
    );

    Ok(())
}

/// Handler for replace_lp_mint instruction
/// 
/// Updates the pool state to use a new Token-2022 LP mint.
/// 
/// The new mint should be pre-created with:
/// - Token-2022 program
/// - Metadata extension (name, symbol, URI)
/// - Transfer fee extension (4 basis points)
/// - All authorities (mint, transfer fee config, withdraw withheld) set to pool_state PDA
/// 
/// This is an admin-only function that allows upgrading the LP token.
pub fn replace_lp_mint_handler(
    ctx: Context<ReplaceLpMint>,
) -> Result<()> {
    let mut pool_state = ctx.accounts.pool_state.load_mut()?;
    
    let old_lp_mint = pool_state.lp_mint;
    let new_lp_mint = ctx.accounts.new_lp_mint.key();
    
    // Update pool state with new LP mint
    pool_state.lp_mint = new_lp_mint;
    
    msg!("LP mint replaced successfully");
    msg!("Old LP Mint: {}", old_lp_mint);
    msg!("New LP Mint: {}", new_lp_mint);
    msg!("Note: Ensure all authorities on the new mint are set to pool_state PDA");
    
    Ok(())
}
