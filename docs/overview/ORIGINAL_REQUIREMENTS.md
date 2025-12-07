# Original Prompt Requirements for Yeildin Protocol

**Date**: December 4, 2025  
**Purpose**: Extract and organize all specific requirements from the original transcribed document (`poolsincrypto.txt`)

---

## 1. Core Architecture (Single Pool Approach)

- **[SR-1]** Build a single AMM pool PDA that ties all meme coin curves together under one roof.
- **[SR-2]** Create one giant, yielding, stable++ token (the Unified LP Token).
- **[SR-3]** The pool should be seeded on a provided curve configuration account.
- **[SR-4]** The pool PDA should be seeded on the provided curve config account.
- **[SR-5]** The program should be constrained to be owned by one of the Pump.fun, Raydium LaunchLab, or Meteora DBC program IDs (hardcoded via lazy static public keys).

## 2. LP Token (YEILDIN)

- **[SR-6]** The LP token should be a Token-2022 mint.
- **[SR-7]** The LP token should have metadata.
- **[SR-8]** The LP token should have Token-2022 transfer fees: 3 basis points with no max fee.
- **[SR-9]** The dev should have all authorities over the LP token mint.
- **[SR-10]** The LP token should have the same number of decimals as the underlying meme coin.
- **[SR-11]** The amount of LP tokens minted should be equivalent to the amount of meme coins deposited, adjusted by the redemption rate.

## 3. Redemption Rate

- **[SR-12]** The redemption rate is `internal_virtual_supply / total_supply`.
- **[SR-13]** All earned fees are added to the `internal_virtual_lp_supply`, which increases the burn rate and decreases the mint rate.

## 4. Deposit & Withdrawal

- **[SR-14]** Deposit and withdraw instructions should only take one meme coin at a time.
- **[SR-15]** `1 meme = 1 meme` - the value is determined by the curve convergence engine, not direct price.
- **[SR-16]** Withdrawals should give back one meme coin, with the amount determined by the number of LP tokens burned and the redemption rate.

## 5. Dynamic Fee Structure

- **[SR-17]** Implement deposit, withdrawal, and swap fees.
- **[SR-18]** Initial fee should be 1 BPS of 1 BPS (0.0001%).
- **[SR-19]** Fees increase by 3x on every swap or withdrawal action.
- **[SR-20]** Fees increase by 2x on every deposit action.
- **[SR-21]** All fees reduce by Y% every X number of seconds.
- **[SR-22]** The rate of fee change (increase/decrease) depends on how close fees are to their maximum:
  - As fees approach maximum, changes are more frequent and effective.
  - As fees approach minimum, changes are less frequent and less effective.

## 6. Magic Swap & Jito Integration

- **[SR-23]** Implement "Magic Swap" and "Magic Liquidity" buttons.
- **[SR-24]** A Magic Swap is a round trip of `shit_token -> SOL -> juicy_token`.
- **[SR-25]** The entire flow must be executed in a single Jito bundle to ensure atomicity.
- **[SR-26]** The Jito bundle should include a tip of 1/10,000 SOL.
- **[SR-27]** The flow involves:
  1. User buys a shit token with SOL.
  2. User trades the shit token for a juicy token on the Yeildin program.
  3. User dumps the juicy token for SOL.
- **[SR-28]** A deposit of a shit token and a withdrawal of a juicy token in the same transaction should also include the Jito tip.

## 7. Admin & Housekeeping

- **[SR-29]** Remove extra admin functions like `claim_fund_fee`, `claim_protocol_fee`.
- **[SR-30]** Remove `create_fee_account`, `observation_account` if they are relics.
- **[SR-31]** The `create_pool` function should be callable only by the creator.
- **[SR-32]** Implement functions to update LP token metadata.

## 8. Off-Chain & Frontend

- **[SR-33]** Do not use Jupiter on devnet; use Raydium v2 swap router instead.
- **[SR-34]** Use a community-made Pump.fun SDK from NPM if available.
- **[SR-35]** For production, use a short TTL (10s) cache for Jupiter quotes, proxied through a paid service.
- **[SR-36]** The UI should have tabs for deposit and withdrawal.
- **[SR-37]** Each page should have two magic buttons in the hero section.
- **[SR-38]** The landing page should show a random AMM pool with stats (redemption rate, fees, curve info).
- **[SR-39]** The UI needs a `create_pool` interface that also updates LP metadata in the same Jito bundle.
- **[SR-40]** The `create_pool` interface should take the Solana standard token metadata and save it to a blob storage service, along with the image the metadata points to.

---

## 9. Missed Requirements Analysis

- **Token-2022 Transfer Fees**: The current spec does not explicitly include the 3 BPS transfer fee on the LP token.
- **Dynamic Fee Algorithm**: The current spec has a dynamic fee module, but it does not match the specific `3x/2x increase` and `Y% decay` logic.
- **Jito Bundle for Magic Swap**: The current spec mentions a Jito bundler interface but does not detail the `shit_token -> SOL -> juicy_token` round trip.
- **Admin Function Removal**: The current spec does not explicitly state which admin functions to remove.
- **Frontend/Off-Chain**: The current spec is focused on the on-chain program and does not cover the detailed frontend and off-chain requirements.
