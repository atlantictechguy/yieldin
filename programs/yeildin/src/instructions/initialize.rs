//! Initialize Protocol Instruction
//!
//! Creates the singleton AMM config and unified pool state accounts.

use crate::state::{pool_status, AmmConfig, UnifiedPoolState};
use anchor_lang::prelude::*;
use anchor_spl::token_2022::Token2022;
use anchor_spl::token_interface::Mint;
use anchor_spl::metadata::{
    create_metadata_accounts_v3,
    CreateMetadataAccountsV3,
    Metadata as MetadataAccount,
};
use mpl_token_metadata::types::DataV2;

/// Initialize the protocol with configuration and pool state
#[derive(Accounts)]
#[instruction(index: u16)]
pub struct InitializeProtocol<'info> {
    /// The authority initializing the protocol (becomes owner)
    #[account(mut)]
    pub authority: Signer<'info>,

    /// AMM Configuration account (singleton PDA)
    #[account(
        init,
        seeds = [AmmConfig::SEED_PREFIX, &index.to_le_bytes()],
        bump,
        payer = authority,
        space = 8 + AmmConfig::LEN,
    )]
    pub amm_config: AccountLoader<'info, AmmConfig>,

    /// Unified Pool State account (singleton PDA)
    #[account(
        init,
        seeds = [UnifiedPoolState::SEED_PREFIX],
        bump,
        payer = authority,
        space = 8 + UnifiedPoolState::LEN,
    )]
    pub pool_state: AccountLoader<'info, UnifiedPoolState>,

    /// LP Token mint (Token-2022 with transfer fee)
    #[account(
        init,
        seeds = [UnifiedPoolState::LP_MINT_SEED_PREFIX],
        bump,
        payer = authority,
        mint::decimals = 6,
        mint::authority = pool_state,
        mint::token_program = token_program,
    )]
    pub lp_mint: InterfaceAccount<'info, Mint>,

    /// Metadata account for LP token
    /// CHECK: This account is initialized by the Metadata program
    #[account(mut)]
    pub metadata: UncheckedAccount<'info>,

    /// Metadata program
    pub metadata_program: Program<'info, MetadataAccount>,

    /// Token-2022 Program for LP token with transfer fees
    pub token_program: Program<'info, Token2022>,

    /// System program for account creation
    pub system_program: Program<'info, System>,

    /// Rent sysvar
    pub rent: Sysvar<'info, Rent>,
}

/// Handler for initialize_protocol instruction
pub fn handler(
    ctx: Context<InitializeProtocol>,
    index: u16,
    base_fee_rate: u64,
    protocol_fee_rate: u64,
    fund_fee_rate: u64,
    create_pool_fee: u64,
) -> Result<()> {
    let authority = ctx.accounts.authority.key();
    let clock = Clock::get()?;
    
    // Initialize AMM Config
    {
        let mut amm_config = ctx.accounts.amm_config.load_init()?;
        let bump = ctx.bumps.amm_config;
        
        amm_config.initialize(
            bump,
            index,
            authority,
            base_fee_rate,
            protocol_fee_rate,
            fund_fee_rate,
            create_pool_fee,
        );
    }

    // Initialize Unified Pool State
    {
        let mut pool_state = ctx.accounts.pool_state.load_init()?;
        let bump = ctx.bumps.pool_state;
        
        pool_state.initialize(
            bump,
            ctx.accounts.amm_config.key(),
            ctx.accounts.lp_mint.key(),
            UnifiedPoolState::DEFAULT_MAX_FEE_MULTIPLIER,
            pool_status::ALL_ENABLED,
            clock.unix_timestamp,
        );
    }

    // Create LP Token Metadata
    let pool_state_key = ctx.accounts.pool_state.key();
    let pool_bump = ctx.bumps.pool_state;
    let pool_seeds = &[
        UnifiedPoolState::SEED_PREFIX,
        &[pool_bump],
    ];
    let signer_seeds = &[&pool_seeds[..]];

    create_metadata_accounts_v3(
        CpiContext::new_with_signer(
            ctx.accounts.metadata_program.to_account_info(),
            CreateMetadataAccountsV3 {
                metadata: ctx.accounts.metadata.to_account_info(),
                mint: ctx.accounts.lp_mint.to_account_info(),
                mint_authority: ctx.accounts.pool_state.to_account_info(),
                payer: ctx.accounts.authority.to_account_info(),
                update_authority: ctx.accounts.pool_state.to_account_info(),
                system_program: ctx.accounts.system_program.to_account_info(),
                rent: ctx.accounts.rent.to_account_info(),
            },
            signer_seeds,
        ),
        DataV2 {
            name: "yeildin' 24/7".to_string(),
            symbol: "yieldin' 24/7".to_string(),
            uri: "https://pastebin.com/raw/ZvUkesMi".to_string(),
            seller_fee_basis_points: 0,
            creators: None,
            collection: None,
            uses: None,
        },
        true,  // is_mutable
        true,  // update_authority_is_signer
        None,  // collection_details
    )?;

    msg!("Yeildin Protocol initialized successfully");
    msg!("AMM Config: {}", ctx.accounts.amm_config.key());
    msg!("Pool State: {}", ctx.accounts.pool_state.key());
    msg!("LP Mint: {}", ctx.accounts.lp_mint.key());
    msg!("LP Metadata: {}", ctx.accounts.metadata.key());

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_default_values() {
        assert_eq!(UnifiedPoolState::INITIAL_FEE_MULTIPLIER, 1_000_000);
        assert_eq!(UnifiedPoolState::DEFAULT_MAX_FEE_MULTIPLIER, 100_000_000);
    }
}
