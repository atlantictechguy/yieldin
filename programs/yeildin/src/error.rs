//! Custom error codes for the Yeildin Protocol

use anchor_lang::prelude::*;

#[error_code]
pub enum YeildinError {
    // General Errors (6000-6009)
    #[msg("Invalid operation")]
    InvalidOperation,

    #[msg("Math overflow")]
    MathOverflow,

    #[msg("Math underflow")]
    MathUnderflow,

    #[msg("Division by zero")]
    DivisionByZero,

    // Access Control Errors (6010-6019)
    #[msg("Unauthorized access")]
    Unauthorized,

    #[msg("Invalid owner")]
    InvalidOwner,

    #[msg("Invalid authority")]
    InvalidAuthority,

    // Protocol State Errors (6020-6039)
    #[msg("Protocol is disabled")]
    ProtocolDisabled,

    #[msg("Deposits are disabled")]
    DepositsDisabled,

    #[msg("Withdrawals are disabled")]
    WithdrawalsDisabled,

    #[msg("Swaps are disabled")]
    SwapsDisabled,

    #[msg("Pool already initialized")]
    PoolAlreadyInitialized,

    #[msg("Invalid pool state")]
    InvalidPoolState,

    // Token Errors (6040-6059)
    #[msg("Token not supported")]
    TokenNotSupported,

    #[msg("Token already supported")]
    TokenAlreadySupported,

    #[msg("Max supported tokens reached")]
    MaxTokensReached,

    #[msg("Token has retained mint authority")]
    RetainedMintAuthority,

    #[msg("Invalid token mint")]
    InvalidTokenMint,

    #[msg("Invalid mint")]
    InvalidMint,

    #[msg("Invalid token account")]
    InvalidTokenAccount,

    #[msg("Invalid vault")]
    InvalidVault,

    #[msg("Insufficient token balance")]
    InsufficientBalance,

    // Amount Errors (6060-6079)
    #[msg("Amount too small")]
    AmountTooSmall,

    #[msg("Amount too large")]
    AmountTooLarge,

    #[msg("Zero amount not allowed")]
    ZeroAmount,

    #[msg("Slippage exceeded")]
    SlippageExceeded,

    #[msg("Invalid amount")]
    InvalidAmount,

    // LP Token Errors (6080-6099)
    #[msg("Insufficient LP token balance")]
    InsufficientLPBalance,

    #[msg("Invalid LP mint")]
    InvalidLPMint,

    #[msg("LP supply overflow")]
    LPSupplyOverflow,

    // Oracle Errors (6100-6119)
    #[msg("Oracle price is stale")]
    StalePriceData,

    #[msg("Invalid oracle account")]
    InvalidOracleAccount,

    #[msg("Oracle price unavailable")]
    OraclePriceUnavailable,

    #[msg("Invalid price feed")]
    InvalidPriceFeed,

    // Fee Errors (6120-6139)
    #[msg("Fee calculation error")]
    FeeCalculationError,

    #[msg("Fee exceeds maximum")]
    FeeExceedsMaximum,

    #[msg("Invalid fee rate")]
    InvalidFeeRate,

    // Curve Errors (6140-6159)
    #[msg("Invalid curve type")]
    InvalidCurveType,

    #[msg("Invalid curve configuration")]
    InvalidCurveConfig,

    #[msg("Curve convergence error")]
    CurveConvergenceError,

    // Account Errors (6160-6179)
    #[msg("Invalid PDA")]
    InvalidPDA,

    #[msg("Account not initialized")]
    AccountNotInitialized,

    #[msg("Invalid account data")]
    InvalidAccountData,

    // Observation Errors (6180-6199)
    #[msg("Observation state not initialized")]
    ObservationNotInitialized,

    #[msg("Invalid observation update")]
    InvalidObservationUpdate,

    // Token Config Errors (6200-6219)
    #[msg("Token config already exists")]
    TokenConfigAlreadyExists,

    #[msg("Token config not found")]
    TokenConfigNotFound,

    #[msg("Invalid token config")]
    InvalidTokenConfig,

    #[msg("Token is not active")]
    TokenNotActive,
}
