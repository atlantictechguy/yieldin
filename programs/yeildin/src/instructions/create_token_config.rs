//! Create Token Config Instruction
//!
//! Permissionless instruction to register a new token with the Yeildin Protocol.
//! Creates a SupportedTokenConfig PDA for the token.

use crate::error::YeildinError;
use crate::state::{AmmConfig, SupportedTokenConfig, UnifiedPoolState};
use anchor_lang::prelude::*;
use anchor_spl::token_2022::Token2022;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

/// Curve type for bonding curve origin
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CurveType {
    /// Pump.fun bonding curve
    Pump = 0,
    /// Raydium Launch Lab
    Raydium = 1,
    /// Meteora DBC
    Meteora = 2,
}

impl CurveType {
    pub fn from_u8(value: u8) -> Option<Self> {
        match value {
            0 => Some(CurveType::Pump),
            1 => Some(CurveType::Raydium),
            2 => Some(CurveType::Meteora),
            _ => None,
        }
    }
}

/// Create token configuration (permissionless)
#[derive(Accounts)]
pub struct CreateTokenConfig<'info> {
    /// The user creating the token config (pays for account creation)
    #[account(mut)]
    pub payer: Signer<'info>,

    /// AMM Configuration (for fee collection)
    pub amm_config: AccountLoader<'info, AmmConfig>,

    /// Unified Pool State
    #[account(
        mut,
        constraint = pool_state.load()?.amm_config == amm_config.key() @ YeildinError::InvalidPoolState,
    )]
    pub pool_state: AccountLoader<'info, UnifiedPoolState>,

    /// Token mint to add support for
    pub token_mint: InterfaceAccount<'info, Mint>,

    /// Token configuration PDA
    #[account(
        init,
        seeds = [
            SupportedTokenConfig::SEED_PREFIX,
            token_mint.key().as_ref(),
        ],
        bump,
        payer = payer,
        space = 8 + SupportedTokenConfig::LEN,
    )]
    pub token_config: AccountLoader<'info, SupportedTokenConfig>,

    /// Token vault (PDA) - will hold deposited tokens
    #[account(
        init,
        seeds = [
            UnifiedPoolState::VAULT_SEED_PREFIX,
            token_mint.key().as_ref(),
        ],
        bump,
        payer = payer,
        token::mint = token_mint,
        token::authority = token_vault,
    )]
    pub token_vault: InterfaceAccount<'info, TokenAccount>,

    /// Bonding curve configuration account
    /// CHECK: Address is stored but not validated on-chain
    pub curve_config: AccountInfo<'info>,

    /// Pyth price feed for quote currency (e.g., SOL/USD)
    /// CHECK: Validated during price operations
    pub quote_pyth_price_feed: AccountInfo<'info>,

    /// Token program for the token mint
    pub token_program: Interface<'info, TokenInterface>,

    /// Token-2022 program (if needed)
    pub token_2022_program: Program<'info, Token2022>,

    /// System program
    pub system_program: Program<'info, System>,

    /// Rent sysvar
    pub rent: Sysvar<'info, Rent>,
}

/// Handler for create_token_config instruction
pub fn handler(ctx: Context<CreateTokenConfig>, curve_type: u8) -> Result<()> {
    // Validate curve type
    let curve = CurveType::from_u8(curve_type)
        .ok_or(YeildinError::InvalidCurveType)?;

    let clock = Clock::get()?;
    let token_mint = &ctx.accounts.token_mint;

    // Initialize the token configuration PDA
    {
        let mut token_config = ctx.accounts.token_config.load_init()?;
        token_config.initialize(
            ctx.bumps.token_config,
            ctx.accounts.pool_state.key(),
            token_mint.key(),
            ctx.accounts.token_vault.key(),
            curve_type,
            ctx.accounts.curve_config.key(),
            ctx.accounts.quote_pyth_price_feed.key(),
            token_mint.decimals,
            clock.unix_timestamp,
        );
    }

    // Token vault is automatically initialized by Anchor with init constraint
    // No manual initialization needed

    // Increment the token registration counter
    {
        let mut pool_state = ctx.accounts.pool_state.load_mut()?;
        pool_state.increment_token_count();
    }

    msg!("Token config created: {}", token_mint.key());
    msg!("Vault: {}", ctx.accounts.token_vault.key());
    msg!("Curve type: {:?}", curve);
    msg!("Total tokens registered: {}", ctx.accounts.pool_state.load()?.total_tokens_registered);

    Ok(())
}
