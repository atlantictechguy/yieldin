//! Deposit Instruction
//!
//! Deposits meme coins into the unified pool and mints LP tokens.

use crate::error::YeildinError;
use crate::math::{
    dynamic_fees::{update_and_get_fee, ActionType},
    redemption_rate::{calculate_lp_tokens_to_mint, get_redemption_rate, update_on_deposit},
    PRECISION,
};
use crate::state::{AmmConfig, SupportedTokenConfig, UnifiedPoolState};
use anchor_lang::prelude::*;
use anchor_spl::token_2022::{self, MintTo, Token2022};
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

/// Deposit tokens into the unified pool
#[derive(Accounts)]
pub struct Deposit<'info> {
    /// User depositing tokens
    #[account(mut)]
    pub user: Signer<'info>,

    /// AMM Configuration
    #[account(
        constraint = !amm_config.load()?.disable_protocol @ YeildinError::ProtocolDisabled,
    )]
    pub amm_config: AccountLoader<'info, AmmConfig>,

    /// Unified Pool State
    #[account(
        mut,
        constraint = pool_state.load()?.amm_config == amm_config.key() @ YeildinError::InvalidPoolState,
        constraint = pool_state.load()?.deposits_enabled() @ YeildinError::DepositsDisabled,
    )]
    pub pool_state: AccountLoader<'info, UnifiedPoolState>,

    /// Token configuration PDA
    #[account(
        seeds = [
            SupportedTokenConfig::SEED_PREFIX,
            token_mint.key().as_ref(),
        ],
        bump = token_config.load()?.bump,
        constraint = token_config.load()?.pool_state == pool_state.key() @ YeildinError::InvalidTokenConfig,
        constraint = token_config.load()?.is_active() @ YeildinError::TokenNotActive,
    )]
    pub token_config: AccountLoader<'info, SupportedTokenConfig>,

    /// Token mint being deposited
    pub token_mint: InterfaceAccount<'info, Mint>,

    /// User's token account (source)
    #[account(
        mut,
        constraint = user_token_account.mint == token_mint.key() @ YeildinError::InvalidTokenAccount,
        constraint = user_token_account.owner == user.key() @ YeildinError::InvalidTokenAccount,
    )]
    pub user_token_account: InterfaceAccount<'info, TokenAccount>,

    /// Pool token vault (destination)
    #[account(
        mut,
        constraint = token_vault.key() == token_config.load()?.vault @ YeildinError::InvalidVault,
        constraint = token_vault.mint == token_mint.key() @ YeildinError::InvalidTokenAccount,
    )]
    pub token_vault: InterfaceAccount<'info, TokenAccount>,

    /// LP token mint
    #[account(
        mut,
        constraint = lp_mint.key() == pool_state.load()?.lp_mint @ YeildinError::InvalidLPMint,
    )]
    pub lp_mint: InterfaceAccount<'info, Mint>,

    /// User's LP token account
    #[account(
        mut,
        constraint = user_lp_account.mint == lp_mint.key() @ YeildinError::InvalidTokenAccount,
        constraint = user_lp_account.owner == user.key() @ YeildinError::InvalidTokenAccount,
    )]
    pub user_lp_account: InterfaceAccount<'info, TokenAccount>,

    /// Pyth price feed for quote currency (e.g., SOL/USD)
    /// CHECK: Validated during price operations
    pub pyth_price_feed: AccountInfo<'info>,

    /// Token program for source token
    pub token_program: Interface<'info, TokenInterface>,

    /// Token-2022 program for LP token
    pub lp_token_program: Program<'info, Token2022>,
}

/// Handler for deposit instruction
pub fn handler(ctx: Context<Deposit>, amount: u64, min_lp_tokens: u64) -> Result<()> {
    require!(amount > 0, YeildinError::ZeroAmount);

    let clock = Clock::get()?;

    // Get token decimals from token_config
    let token_decimals = {
        let token_config = ctx.accounts.token_config.load()?;
        token_config.decimals
    };

    // Get base fee rate from config
    let base_fee_rate = {
        let amm_config = ctx.accounts.amm_config.load()?;
        amm_config.base_fee_rate
    };

    // Calculate deposit value in USD
    // For now, we'll use a simplified calculation
    // In production, this would use the curve convergence engine and Pyth oracle
    let deposit_value_usd = calculate_deposit_value_usd(amount, token_decimals)?;

    // Calculate and apply dynamic fee
    let fee_amount = {
        let mut pool_state = ctx.accounts.pool_state.load_mut()?;
        update_and_get_fee(
            &mut pool_state,
            base_fee_rate,
            deposit_value_usd,
            ActionType::Deposit,
            clock.unix_timestamp,
        )?
    };

    // Calculate net deposit value
    let net_deposit_value = deposit_value_usd
        .checked_sub(fee_amount)
        .ok_or(YeildinError::MathUnderflow)?;

    // Get current redemption rate and calculate LP tokens to mint
    let (redemption_rate, lp_tokens_to_mint) = {
        let pool_state = ctx.accounts.pool_state.load()?;
        let rate = get_redemption_rate(&pool_state)?;
        let lp_tokens = calculate_lp_tokens_to_mint(net_deposit_value, rate)?;
        (rate, lp_tokens)
    };

    // Check slippage
    require!(
        lp_tokens_to_mint >= min_lp_tokens,
        YeildinError::SlippageExceeded
    );

    // Transfer tokens from user to vault
    transfer_tokens(
        &ctx.accounts.user_token_account.to_account_info(),
        &ctx.accounts.token_vault.to_account_info(),
        &ctx.accounts.user.to_account_info(),
        &ctx.accounts.token_mint,
        &ctx.accounts.token_program,
        amount,
    )?;

    // Mint LP tokens to user
    mint_lp_tokens(
        &ctx.accounts.lp_mint.to_account_info(),
        &ctx.accounts.user_lp_account.to_account_info(),
        &ctx.accounts.pool_state.to_account_info(),
        &ctx.accounts.lp_token_program,
        lp_tokens_to_mint,
        ctx.accounts.pool_state.load()?.bump,
    )?;

    // Update pool state
    {
        let mut pool_state = ctx.accounts.pool_state.load_mut()?;
        update_on_deposit(&mut pool_state, deposit_value_usd, lp_tokens_to_mint)?;
    }

    msg!("Deposit successful");
    msg!("Deposited: {} tokens", amount);
    msg!("Fee: {} USD", fee_amount);
    msg!("Minted: {} LP tokens", lp_tokens_to_mint);
    msg!("Redemption rate: {}", redemption_rate);

    Ok(())
}

/// Calculate deposit value in USD
/// 
/// # WARNING: TESTING ONLY
/// This is a simplified pricing function for development and testing.
/// In production, this MUST be replaced with the full curve convergence engine
/// that calculates floor prices using the conditional valuation model.
/// 
/// Production implementation should:
/// 1. Load the token's bonding curve config
/// 2. Calculate migration percentage
/// 3. Use constant product or bonding curve floor based on threshold
/// 4. Convert to USD using Pyth oracle
fn calculate_deposit_value_usd(amount: u64, decimals: u8) -> Result<u128> {
    // TODO: Replace with curve convergence engine for production
    // See math/curve_convergence.rs for the full implementation
    #[cfg(feature = "mainnet")]
    compile_error!("Production deployment detected but simplified pricing is still in use. Implement proper curve convergence.");
    
    // Simplified: 1 token = $1 (for testing/devnet only)
    let decimal_factor = 10u128.pow(decimals as u32);
    let value = (amount as u128)
        .checked_mul(PRECISION)
        .and_then(|v| v.checked_div(decimal_factor))
        .ok_or(YeildinError::MathOverflow)?;
    
    Ok(value)
}

/// Transfer tokens between accounts
fn transfer_tokens<'info>(
    from: &AccountInfo<'info>,
    to: &AccountInfo<'info>,
    authority: &AccountInfo<'info>,
    mint: &InterfaceAccount<'info, Mint>,
    token_program: &Interface<'info, TokenInterface>,
    amount: u64,
) -> Result<()> {
    let cpi_accounts = anchor_spl::token_interface::TransferChecked {
        from: from.clone(),
        to: to.clone(),
        authority: authority.clone(),
        mint: mint.to_account_info(),
    };
    
    let cpi_program = token_program.to_account_info();
    let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
    
    anchor_spl::token_interface::transfer_checked(cpi_ctx, amount, mint.decimals)?;
    
    Ok(())
}

/// Mint LP tokens to user
fn mint_lp_tokens<'info>(
    mint: &AccountInfo<'info>,
    to: &AccountInfo<'info>,
    authority: &AccountInfo<'info>,
    token_program: &Program<'info, Token2022>,
    amount: u64,
    bump: u8,
) -> Result<()> {
    let seeds = &[UnifiedPoolState::SEED_PREFIX, &[bump]];
    let signer_seeds = &[&seeds[..]];

    let cpi_accounts = MintTo {
        mint: mint.clone(),
        to: to.clone(),
        authority: authority.clone(),
    };
    
    let cpi_program = token_program.to_account_info();
    let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer_seeds);
    
    token_2022::mint_to(cpi_ctx, amount)?;
    
    Ok(())
}
