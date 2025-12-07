# Yeildin Protocol: Single Pool Technical Specification

**Version**: 1.1  
**Date**: December 6, 2025  
**Author**: Manus AI
**Status**: Production - Mainnet Deployed

---

## 1. Introduction

### 1.1. Purpose

This document provides the detailed technical specifications for the **Yeildin Protocol**, focusing exclusively on the **Single Pool Unified Approach with Dynamic Token Registry (v1.1)**. It defines the system's functional and non-functional requirements, core components, feature set, and external dependencies. This specification serves as the foundational document for architects, developers, and QA engineers to design, build, and test the protocol.

**Key Changes in v1.1:**
- Removed fixed 32-token array limitation
- Implemented unlimited PDA-based token registration
- Added Token-2022 program compatibility
- Removed TWAP/observation features for IDL compatibility
- Adopted Anchor declarative init constraints
- Integrated Jupiter Swap API for token acquisition

### 1.2. Scope

The scope of this document is limited to the on-chain program and its direct interactions. It covers the smart contract architecture, mathematical models, and security constraints required to implement a single, unified liquidity pool that aggregates multiple meme coins from various Solana launch platforms. The user interface (UI) and off-chain services are considered out of scope for this specification but are referenced where their requirements impact the on-chain design.

### 1.3. Glossary

| Term | Definition |
| --- | --- |
| **AMM** | Automated Market Maker. A type of decentralized exchange (DEX) protocol that relies on a mathematical formula to price assets. |
| **Bonding Curve** | A mathematical curve that defines the relationship between the price and supply of a token. |
| **CP** | Constant Product. Refers to the `x * y = k` formula used in many AMMs. |
| **Curve Convergence** | The process of normalizing multiple, disparate bonding curves to a single, common value system (e.g., USD). |
| **DBC** | Dynamic Bonding Curve. A customizable bonding curve protocol by Meteora. |
| **IDL** | Interface Definition Language. A JSON file that describes a Solana program's public interface. |
| **Jito Bundle** | A set of transactions executed atomically and sequentially by a Jito validator, providing MEV protection. |
| **LP Token** | Liquidity Provider Token. A token that represents a user's share of a liquidity pool. |
| **MEV** | Maximal Extractable Value. The maximum value that can be extracted from block production in excess of the standard block reward and gas fees. |
| **PDA** | Program Derived Address. An address derived from a program ID and a set of seeds, which can be controlled by the program. |
| **Pyth** | A first-party financial oracle network that delivers real-time market data to smart contracts. |
| **Redemption Rate** | The rate at which an LP token can be redeemed for the underlying assets in the pool. Calculated as `Internal Virtual LP Supply / Total LP Supply`. |
| **SPL Token** | Standard Program Library Token. The standard token program on Solana. |
| **SPL Token 2022** | An extension of the standard SPL Token program on Solana, offering features like transfer fees and on-chain metadata. |
| **Token Registry** | PDA-based system for permissionless token registration (v1.1). Each token gets its own config PDA and vault PDA. |
| **Unified LP Token** | A single LP token (YEILDIN) that represents a share in the entire multi-asset liquidity pool. |

---

## 2. System Overview

The Yeildin Single Pool Protocol is a novel AMM built on the Solana blockchain. It is designed to function as a meta-protocol, aggregating meme coins from disparate launch platforms (Pump.fun, Raydium Launch Lab, Meteora DBC) into a single, unified liquidity pool. 

**Architecture Version 1.1** introduces unlimited token capacity through PDA-based registration. The protocol no longer uses fixed-size arrays, enabling permissionless token registration and eliminating the 32-token limitation of v1.0.

Users deposit any of the supported meme coins into the pool and receive a **Unified LP Token (YEILDIN)**. The value of this LP token is determined by a dynamic redemption rate, which increases over time as the protocol collects fees from trading activity. This creates a passive yield-generating mechanism for LPs.

The core innovation lies in the **Curve Convergence Engine**, which implements a conservative, post-migration valuation model. Instead of relying on direct oracles for meme coin prices, the engine deduces the floor value of each token by analyzing its original bonding curve configuration. It calculates the token's price as if all other holders were to sell their tokens into the post-migration constant product AMM. This floor price, denominated in the curve's quote token (e.g., SOL), is then converted to a common USD baseline using the **Pyth Network oracle**.

**Token Compatibility:** The protocol supports both standard SPL Token and Token-2022 programs. The client SDK automatically detects the correct token program by querying the mint's owner before constructing transactions.

**External Integration:** Token acquisition for testing and liquidity provision leverages the **Jupiter Swap API v1**, providing access to the deepest liquidity across Solana DEXs.

---

## 3. Core Components

| Component | Description |
| --- | --- |
| **Unified AMM Pool** | The central contract holding all deposited meme coin assets. It manages the minting and burning of the Unified LP Token. |
| **Dynamic Token Registry (v1.1)** | PDA-based permissionless system for unlimited token registration. Each token gets:<br>- `token_config` PDA (stores curve type, config data)<br>- `token_vault` PDA (holds deposited tokens)<br>Replaces fixed 32-token array from v1.0. |
| **Curve Convergence Engine** | An on-chain module responsible for reading and deserializing external bonding curve configurations. It implements a conditional valuation model:<br>- Calculates the token's **migration percentage** (migrated tokens / total supply).<br>- If migration percentage is **< 50%**, uses **post-migration constant product formula**.<br>- If migration percentage is **>= 50%**, uses **bottom-most price of original bonding curve**.<br>- Converts floor price to normalized USD baseline using Pyth. |
| **Dynamic Fee Module** | A sophisticated fee mechanism that adjusts deposit, withdrawal, and swap fees based on protocol activity. The fee algorithm is as follows:<br>- **Initial Fee**: 1 BPS of 1 BPS (0.0001%).<br>- **Fee Increases**: Fees increase by 3x on every swap/withdrawal and 2x on every deposit.<br>- **Fee Decay**: All fees reduce by a variable percentage (Y%) every X seconds, with the rate of change dependent on proximity to the maximum fee.<br>All collected fees are funneled into the pool's virtual liquidity to generate yield. |
| **LP Token (YEILDIN)** | A single, SPL Token 2022-compliant token representing a user's proportional share of the entire pool. It includes a **3 basis point transfer fee** with no maximum. Its value is governed by a dynamic redemption rate. |
| **Oracle Integration Layer** | A dedicated module for interacting with the Pyth Network. It is used exclusively for converting major quote tokens (like SOL and USDC) to USD. It handles price feed validation and staleness checks. |
| **Token Program Compatibility** | Client-side detection of SPL Token vs Token-2022. The SDK queries the mint account owner and automatically uses the correct token program for all operations (deposits, withdrawals, ATA creation). |
| **Security & Constraint Module** | A set of on-chain validation checks that enforce critical security policies, such as rejecting tokens with retained mint authority and validating all external account inputs. Uses Anchor declarative constraints (init, seeds, bump) for safer initialization. |

---

## 4. Feature Requirements

### 4.1. Multi-Platform Token Ingestion
- **FR-1.1**: The protocol MUST support the deposit of meme coins originating from Pump.fun.
- **FR-1.2**: The protocol MUST support the deposit of meme coins originating from Raydium Launch Lab.
- **FR-1.3**: The protocol MUST support the deposit of meme coins originating from Meteora DBC.

### 4.2. Unified LP Token
- **FR-2.1**: The protocol shall issue a single, unified LP token, named YEILDIN, for all liquidity provisions.
- **FR-2.2**: The YEILDIN token MUST be compliant with the SPL Token 2022 standard.
- **FR-2.3**: The YEILDIN token shall have 6 decimal places.
- **FR-2.4**: The YEILDIN token mint MUST include the Token-2022 **transfer fee extension**.
- **FR-2.5**: The transfer fee MUST be set to **3 basis points** with no maximum fee.
- **FR-2.6**: The development team MUST retain all authorities over the LP token mint for future upgrades.
- **FR-2.4**: The value of the YEILDIN token MUST be determined by a dynamic redemption rate that starts at 1.0 and evolves based on fee accumulation.

### 4.3. Oracle-Driven Valuation
- **FR-3.1**: The protocol MUST use the Pyth Network as the exclusive source for converting major quote tokens (e.g., SOL, USDC) to a common USD value.
- **FR-3.2**: The protocol MUST NOT rely on direct Pyth price feeds for individual meme coins.
- **FR-3.3**: All transactions involving quote token conversion MUST be constrained to use a valid and recent Pyth price feed account.
- **FR-3.4**: The protocol MUST implement a staleness check for Pyth price feeds, rejecting transactions if the price data is older than a configurable threshold (default: 10 seconds).

### 4.4. Curve Convergence & Conditional Valuation
- **FR-4.1**: The protocol MUST implement a Curve Convergence Engine with a conditional valuation model based on a token's **migration percentage**.
- **FR-4.2**: The engine MUST be able to deserialize and interpret the on-chain bonding curve and token mint configurations for tokens from Pump.fun, Raydium Launch Lab, and Meteora DBC to calculate this migration percentage.
- **FR-4.3**: If the migration percentage is **less than 50%**, the valuation MUST use the post-migration constant product formula, where the floor price is `k / (our_balance ^ 2)`.
- **FR-4.4**: If the migration percentage is **greater than or equal to 50%**, the valuation MUST use the bottom-most price from the token's original bonding curve.
- **FR-4.5**: The core valuation principle is to always use the most conservative (lowest) possible floor price based on the token's distribution mechanics.
- **FR-4.6**: For Raydium LaunchLab tokens, the engine MUST read the `total_supply` from the token's SPL Mint account to accurately calculate the migration percentage.

### 4.5. Dynamic Fee Mechanism
- **FR-5.1**: The protocol MUST implement three fee types: Deposit Fee, Withdrawal Fee, and Swap Fee.
- **FR-5.2**: All fees MUST start at a base rate of 1 BPS of 1 BPS (0.0001%).
- **FR-5.3**: Fees MUST increase by 3x on every swap or withdrawal action.
- **FR-5.4**: Fees MUST increase by 2x on every deposit action.
- **FR-5.5**: All fees MUST decay by a variable percentage (Y%) every X seconds. The rate of decay MUST be more frequent and effective as fees approach their maximum, and less frequent and effective as they approach their minimum.

### 4.6. Magic Swap & Jito Integration
- **FR-6.1**: The protocol MUST provide an off-chain interface for constructing and submitting atomic "Magic Swaps" to the Jito network.
- **FR-6.2**: A Magic Swap MUST execute a `shit_token -> SOL -> juicy_token` round trip within a single Jito bundle.
- **FR-6.3**: The Jito bundle MUST include a **1/10,000 SOL tip** for the validator.
- **FR-6.4**: A transaction combining a deposit and a withdrawal MUST also be submitted as a Jito bundle with the same tip.

### 4.7. Security Gates
- **FR-7.1**: The protocol MUST reject any token from being added to the pool if its underlying configuration allows the creator or protocol to retain mint authority.
- **FR-7.2**: All external accounts passed into instructions MUST be strictly validated to prevent account substitution attacks.

---

## 5. Technical Requirements

### 5.1. On-Chain Environment
- **TR-1.1**: **Blockchain**: Solana (Mainnet-beta)
- **TR-1.2**: **Framework**: Anchor v0.31.0 or later
- **TR-1.3**: **Rust Version**: 1.81.0 or later

### 5.2. Token Standards
- **TR-2.1**: The protocol MUST support the deposit and withdrawal of tokens compliant with both the standard **SPL Token** program and the **SPL Token 2022** program.
- **TR-2.2**: The Unified LP Token (YEILDIN) MUST be an SPL Token 2022 mint to support potential future extensions like transfer fees or on-chain metadata.

### 5.3. Performance and Efficiency
- **TR-3.1**: State accounts, particularly the main pool state, MUST use `zero_copy` deserialization for maximum compute efficiency, following the pattern of the Raydium CP Swap program.
- **TR-3.2**: All on-chain calculations must use `u128` for intermediate arithmetic to prevent overflow and use checked arithmetic functions (`checked_add`, `checked_mul`, etc.).

### 5.4. External Dependencies
- **TR-4.1**: **Pyth Network**: The protocol will have a hard dependency on the Pyth Network for price data.
- **TR-4.2**: **Jito Network**: The "Magic Swap" feature will have a dependency on the Jito block engine for atomic bundle execution.
- **TR-4.3**: **External Protocols (for data parsing)**: The on-chain program must be able to correctly parse the account structures of Pump.fun, Raydium Launch Lab, and Meteora DBC to perform curve convergence calculations.

---

## 6. Data Models (High-Level)

### 6.1. `UnifiedPoolState`
This account represents the central state of the entire protocol. It is a singleton account.

- **AMM Configuration**: A reference to the `AmmConfig` account that governs fees and protocol ownership.
- **LP Mint**: The public key of the unified YEILDIN LP token mint.
- **LP Supply**: The total circulating supply of the YEILDIN LP token.
- **Internal Virtual LP Supply**: The total USD-denominated value locked in the protocol, plus all accumulated fees. Used to calculate the redemption rate.
- **Token Registry**: A dynamic list or array of all supported meme coin mints.
- **Token Vaults**: A corresponding list of PDAs that hold the deposited tokens.
- **Status Flags**: Bitwise flags to enable/disable deposits, withdrawals, and swaps for the entire protocol.
- **Fee State**: Current levels of dynamic fees and last decay timestamp.

### 6.2. `AmmConfig`
This account, inspired by Raydium's CP Swap, stores the global configuration for the protocol.

- **Owner**: The administrative authority for the protocol.
- **Fee Rates**: Base rates for trade, protocol, and fund fees.
- **Fee Owners**: Addresses for collecting protocol and fund fees.
- **Create Pool Fee**: Fee for adding a new token to the protocol.

### 6.3. `ObservationState`
For each token pair in the unified pool, an `ObservationState` account (similar to Raydium's) will be maintained to store historical price data for TWAP calculations.

- **Observation Buffer**: A circular buffer of `Observation` structs.
- **Observation Struct**: Contains `block_timestamp` and `cumulative_price` (in Q32.32 format).
- **Update Logic**: Updated on every swap, at most once per second.

---

## 7. Document History

| Version | Date | Author | Changes |
| --- | --- | --- | --- |
| 1.0 | Dec 4, 2025 | Manus AI | Initial draft of the technical specification. |
