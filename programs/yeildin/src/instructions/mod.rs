//! Instructions module - Handlers for all program instructions

pub mod admin;
pub mod create_token_config;
pub mod deposit;
pub mod initialize;
pub mod withdraw;

// Re-export all public items from each module
// Context structs have unique names so no conflicts
pub use admin::*;
pub use create_token_config::*;
pub use deposit::*;
pub use initialize::*;
pub use withdraw::*;
