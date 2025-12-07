//! Withdraw Instruction
//!
//! Burns LP tokens and returns a proportional share of underlying assets.

use crate::error::YeildinError;
use crate::math::{
    dynamic_fees::{update_and_get_fee, ActionType},
    redemption_rate::{calculate_withdrawal_value_usd, get_redemption_rate, update_on_withdrawal},
    PRECISION,
};
use crate::state::{AmmConfig, SupportedTokenConfig, UnifiedPoolState};
use anchor_lang::prelude::*;
use anchor_spl::token_2022::{self, Burn, Token2022};
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

/// Withdraw tokens from the unified pool
#[derive(Accounts)]
pub struct Withdraw<'info> {
    /// User withdrawing tokens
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
        constraint = pool_state.load()?.withdrawals_enabled() @ YeildinError::WithdrawalsDisabled,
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

    /// Token mint to withdraw
    pub token_mint: InterfaceAccount<'info, Mint>,

    /// User's token account (destination)
    #[account(
        mut,
        constraint = user_token_account.mint == token_mint.key() @ YeildinError::InvalidTokenAccount,
        constraint = user_token_account.owner == user.key() @ YeildinError::InvalidTokenAccount,
    )]
    pub user_token_account: InterfaceAccount<'info, TokenAccount>,

    /// Pool token vault (source)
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

    /// User's LP token account (to burn from)
    #[account(
        mut,
        constraint = user_lp_account.mint == lp_mint.key() @ YeildinError::InvalidTokenAccount,
        constraint = user_lp_account.owner == user.key() @ YeildinError::InvalidTokenAccount,
    )]
    pub user_lp_account: InterfaceAccount<'info, TokenAccount>,

    /// Pyth price feed for quote currency
    /// CHECK: Validated during price operations
    pub pyth_price_feed: AccountInfo<'info>,

    /// Token program for destination token
    pub token_program: Interface<'info, TokenInterface>,

    /// Token-2022 program for LP token
    pub lp_token_program: Program<'info, Token2022>,
}

/// Handler for withdraw instruction
pub fn handler(ctx: Context<Withdraw>, lp_amount: u64, min_token_amount: u64) -> Result<()> {
    require!(lp_amount > 0, YeildinError::ZeroAmount);

    let clock = Clock::get()?;

    // Verify user has enough LP tokens
    require!(
        ctx.accounts.user_lp_account.amount >= lp_amount,
        YeildinError::InsufficientLPBalance
    );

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

    // Get current redemption rate and calculate withdrawal value
    let (redemption_rate, withdrawal_value_usd) = {
        let pool_state = ctx.accounts.pool_state.load()?;
        let rate = get_redemption_rate(&pool_state)?;
        let value = calculate_withdrawal_value_usd(lp_amount, rate)?;
        (rate, value)
    };

    // Calculate tokens to return BEFORE fee (full redemption amount)
    let gross_tokens = calculate_tokens_from_usd(withdrawal_value_usd, token_decimals)?;

    // Burn LP tokens from user FIRST (commit the withdrawal)
    burn_lp_tokens(
        &ctx.accounts.lp_mint.to_account_info(),
        &ctx.accounts.user_lp_account.to_account_info(),
        &ctx.accounts.user.to_account_info(),
        &ctx.accounts.lp_token_program,
        lp_amount,
    )?;

    // Calculate and apply dynamic fee AFTER burning LP
    let fee_amount = {
        let mut pool_state = ctx.accounts.pool_state.load_mut()?;
        update_and_get_fee(
            &mut pool_state,
            base_fee_rate,
            withdrawal_value_usd,
            ActionType::Withdraw,
            clock.unix_timestamp,
        )?
    };

    // Calculate fee in tokens (fee_amount is in USD with PRECISION)
    let fee_tokens = calculate_tokens_from_usd(fee_amount, token_decimals)?;

    // Calculate net tokens to return (gross - fee)
    let tokens_to_return = gross_tokens
        .checked_sub(fee_tokens)
        .ok_or(YeildinError::MathUnderflow)?;

    // Check slippage
    require!(
        tokens_to_return >= min_token_amount,
        YeildinError::SlippageExceeded
    );

    // Verify vault has sufficient balance
    require!(
        ctx.accounts.token_vault.amount >= tokens_to_return,
        YeildinError::InsufficientBalance
    );

    // Transfer tokens from vault to user
    transfer_tokens_from_vault(
        &ctx.accounts.token_vault.to_account_info(),
        &ctx.accounts.user_token_account.to_account_info(),
        &ctx.accounts.token_vault.to_account_info(), // vault is its own authority
        &ctx.accounts.token_mint,
        &ctx.accounts.token_program,
        tokens_to_return,
        ctx.accounts.token_mint.key(),
    )?;

    // Update pool state
    {
        let mut pool_state = ctx.accounts.pool_state.load_mut()?;
        update_on_withdrawal(&mut pool_state, withdrawal_value_usd, fee_amount, lp_amount)?;
    }

    msg!("Withdrawal successful");
    msg!("Burned: {} LP tokens", lp_amount);
    msg!("Gross tokens: {}", gross_tokens);
    msg!("Fee: {} tokens (${} USD)", fee_tokens, fee_amount);
    msg!("Net returned: {} tokens", tokens_to_return);
    msg!("Redemption rate: {}", redemption_rate);

    Ok(())
}

/// Calculate tokens from USD value
/// 
/// # WARNING: TESTING ONLY
/// This is a simplified function for development and testing.
/// In production, this MUST use the proper floor price from curve convergence.
fn calculate_tokens_from_usd(value_usd: u128, decimals: u8) -> Result<u64> {
    // TODO: Replace with curve convergence engine for production
    #[cfg(feature = "mainnet")]
    compile_error!("Production deployment detected but simplified pricing is still in use.");
    
    let decimal_factor = 10u128.pow(decimals as u32);
    let tokens = value_usd
        .checked_mul(decimal_factor)
        .and_then(|v| v.checked_div(PRECISION))
        .ok_or(YeildinError::MathOverflow)?;
    
    tokens.try_into().map_err(|_| error!(YeildinError::MathOverflow))
}

/// Burn LP tokens from user
fn burn_lp_tokens<'info>(
    mint: &AccountInfo<'info>,
    from: &AccountInfo<'info>,
    authority: &AccountInfo<'info>,
    token_program: &Program<'info, Token2022>,
    amount: u64,
) -> Result<()> {
    let cpi_accounts = Burn {
        mint: mint.clone(),
        from: from.clone(),
        authority: authority.clone(),
    };
    
    let cpi_program = token_program.to_account_info();
    let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
    
    token_2022::burn(cpi_ctx, amount)?;
    
    Ok(())
}

/// Transfer tokens from vault (PDA) to user
fn transfer_tokens_from_vault<'info>(
    from: &AccountInfo<'info>,
    to: &AccountInfo<'info>,
    authority: &AccountInfo<'info>,
    mint: &InterfaceAccount<'info, Mint>,
    token_program: &Interface<'info, TokenInterface>,
    amount: u64,
    mint_key: Pubkey,
) -> Result<()> {
    // Vault seeds: [b"token_vault", token_mint]
    let bump = {
        let (vault_pda, bump) = Pubkey::find_program_address(
            &[UnifiedPoolState::VAULT_SEED_PREFIX, mint_key.as_ref()],
            &crate::ID,
        );
        require!(vault_pda == authority.key(), YeildinError::InvalidVault);
        bump
    };
    
    let seeds = &[UnifiedPoolState::VAULT_SEED_PREFIX, mint_key.as_ref(), &[bump]];
    let signer_seeds = &[&seeds[..]];

    let cpi_accounts = anchor_spl::token_interface::TransferChecked {
        from: from.clone(),
        to: to.clone(),
        authority: authority.clone(),
        mint: mint.to_account_info(),
    };
    
    let cpi_program = token_program.to_account_info();
    let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer_seeds);
    
    anchor_spl::token_interface::transfer_checked(cpi_ctx, amount, mint.decimals)?;
    
    Ok(())
}
