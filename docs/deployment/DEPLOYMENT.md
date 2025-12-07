# Yeildin Protocol - Deployment Guide

## Overview

This document provides comprehensive deployment instructions for the Yeildin Protocol, including devnet testing procedures and the mainnet migration checklist.

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Wallet Key Setup](#wallet-key-setup)
3. [Required APIs and Resources](#required-apis-and-resources)
4. [Devnet Deployment](#devnet-deployment)
5. [Devnet Testing Checklist](#devnet-testing-checklist)
6. [Mainnet Migration Checklist](#mainnet-migration-checklist)
7. [Post-Deployment Verification](#post-deployment-verification)

---

## Prerequisites

### Development Environment

- [x] Rust 1.81.0 or later installed
- [x] Solana CLI 2.1.0 or later installed
- [x] Anchor 0.31.0 or later installed
- [x] Node.js 18+ and Yarn installed
- [x] All dependencies installed (`yarn install`)

### Build Verification

- [x] `anchor build` completes successfully
- [x] `anchor test` passes all tests locally
- [x] Program IDL generated in `target/idl/`

---

## Wallet Key Setup

### Required Keypairs

| Keypair | Purpose | Security Level |
|---------|---------|----------------|
| **Deploy Authority** | Program deployment | HIGH - Store securely |
| **Upgrade Authority** | Program upgrades | HIGH - Multi-sig recommended |
| **Protocol Owner** | AMM config administration | HIGH - Multi-sig recommended |
| **Fee Receiver** | Collecting protocol fees | MEDIUM - Monitored wallet |
| **LP Token Authority** | LP token mint authority | HIGH - PDA or multi-sig |

### Generating Keypairs

```bash
# Generate deploy keypair (KEEP SECURE!)
solana-keygen new -o deploy-keypair.json

# Generate protocol owner keypair
solana-keygen new -o protocol-owner-keypair.json

# Generate fee receiver keypair
solana-keygen new -o fee-receiver-keypair.json
```

### Security Best Practices

1. **NEVER commit keypairs to version control**
2. Use hardware wallets for mainnet authorities
3. Consider multi-signature setups for critical operations
4. Store backups in secure, offline locations
5. Use environment variables or secrets management for CI/CD

---

## Required APIs and Resources

### RPC Endpoints

#### Devnet

| Provider | Endpoint | Rate Limit | Cost |
|----------|----------|------------|------|
| **Solana** | `https://api.devnet.solana.com` | 40 req/10s | Free |
| **Helius** | `https://devnet.helius-rpc.com/?api-key=<KEY>` | Higher | Free tier |
| **Alchemy** | `https://solana-devnet.g.alchemy.com/v2/<KEY>` | Higher | Free tier |

#### Mainnet

| Provider | Endpoint | Rate Limit | Estimated Cost |
|----------|----------|------------|----------------|
| **Solana** | `https://api.mainnet-beta.solana.com` | 40 req/10s | Free (limited) |
| **Helius** | `https://mainnet.helius-rpc.com/?api-key=<KEY>` | Varies | $0-$499+/mo |
| **QuickNode** | Custom | Varies | $9-$299+/mo |
| **Triton** | Custom | Varies | Contact sales |

### Oracle Integration (Pyth)

| Network | Program ID | Price Feed Examples |
|---------|------------|---------------------|
| **Devnet** | `gSbePebfvPy7tRqimPoVecS2UsBvYv46ynrzWocc92s` | SOL/USD, BTC/USD, ETH/USD |
| **Mainnet** | `FsJ3A3u2vn5cTVofAjvy6y5kwABJAqYWpe4975bi2epH` | All production feeds |

**Common Price Feed IDs:**

| Asset | Devnet Feed ID | Mainnet Feed ID |
|-------|----------------|-----------------|
| SOL/USD | `J83w4HKfqxwcq3BEMMkPFSppX3gqekLyLJBexebFVkix` | `H6ARHf6YXhGYeQfUzQNGk6rDNnLBQKrenN712K4AQJEG` |
| USDC/USD | `Gnt27xtC473ZT2Mw5u8wZ68Z3gULkSTb5DuxJy7eJotD` | `Gnt27xtC473ZT2Mw5u8wZ68Z3gULkSTb5DuxJy7eJotD` |

### Jito Integration (Mainnet Only)

| Service | Endpoint | Purpose |
|---------|----------|---------|
| **Block Engine** | `https://mainnet.block-engine.jito.wtf` | Bundle submission |
| **Bundle API** | Port 443 (gRPC) | High-priority transactions |
| **Searcher API** | Port 443 (gRPC) | MEV protection |

**Jito Tip Accounts (rotate between these):**
```
96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5
HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe
Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY
ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49
```

### External Program IDs

| Program | Devnet | Mainnet |
|---------|--------|---------|
| **Token Program** | `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` | Same |
| **Token-2022** | `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` | Same |
| **Associated Token** | `ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL` | Same |
| **System Program** | `11111111111111111111111111111111` | Same |
| **Rent** | `SysvarRent111111111111111111111111111111111` | Same |

---

## Devnet Deployment

### Step 1: Configure Environment

```bash
# Set Solana config for devnet
solana config set --url devnet
solana config set --keypair ~/.config/solana/id.json

# Verify configuration
solana config get

# Airdrop SOL for deployment
solana airdrop 5
solana balance
```

### Step 2: Build for Devnet

```bash
# Clean previous builds
anchor clean

# Build with devnet feature
anchor build -- --features devnet

# Note the program ID
solana address -k target/deploy/yeildin-keypair.json
```

### Step 3: Update Anchor.toml

Update `Anchor.toml` with your program ID:

```toml
[programs.devnet]
yeildin = "YOUR_PROGRAM_ID_HERE"

[provider]
cluster = "devnet"
wallet = "~/.config/solana/id.json"
```

### Step 4: Deploy

```bash
# Deploy to devnet
anchor deploy --provider.cluster devnet

# Verify deployment
solana program show <PROGRAM_ID>
```

### Step 5: Initialize Protocol

```bash
# Run initialization script
npx ts-node scripts/initialize.ts --network devnet
```

---

## Devnet Testing Checklist

### Functional Testing

- [ ] **Protocol Initialization**
  - [ ] `initialize_protocol` creates AmmConfig successfully
  - [ ] `initialize_protocol` creates UnifiedPoolState successfully
  - [ ] LP token mint created with correct parameters
  - [ ] Transfer fee extension configured (3 BPS)

- [ ] **Token Support**
  - [ ] `add_token_support` adds new token to registry
  - [ ] Vault PDA created correctly
  - [ ] Observation state initialized
  - [ ] Rejects tokens with retained mint authority

- [ ] **Deposits**
  - [ ] User can deposit supported meme coins
  - [ ] Correct amount of LP tokens minted
  - [ ] Redemption rate updates correctly
  - [ ] Dynamic fee applied correctly
  - [ ] Internal virtual LP supply increases

- [ ] **Withdrawals**
  - [ ] User can burn LP tokens
  - [ ] Proportional assets returned
  - [ ] Withdrawal fee applied correctly
  - [ ] LP supply decreases correctly

- [ ] **Magic Swap**
  - [ ] Swap between supported tokens works
  - [ ] Slippage protection enforced
  - [ ] Swap fee collected correctly
  - [ ] Observation state updated

- [ ] **Fee Mechanism**
  - [ ] Fees increase by 3x on swap/withdraw
  - [ ] Fees increase by 2x on deposit
  - [ ] Fee decay works correctly over time
  - [ ] Max fee cap enforced

### Integration Testing

- [ ] **Pyth Oracle**
  - [ ] Price feeds load correctly
  - [ ] Staleness check works
  - [ ] USD conversion accurate

- [ ] **External Programs**
  - [ ] Pump.fun curve parsing works
  - [ ] Raydium config parsing works
  - [ ] Meteora DBC parsing works

- [ ] **Jito Bundles (Simulate)**
  - [ ] Bundle construction works
  - [ ] Tip instruction included
  - [ ] Atomicity verified

### Security Testing

- [ ] **Access Control**
  - [ ] Only owner can update config
  - [ ] Only owner can pause protocol
  - [ ] Unauthorized calls rejected

- [ ] **Input Validation**
  - [ ] Invalid accounts rejected
  - [ ] Overflow protection works
  - [ ] Underflow protection works

- [ ] **Edge Cases**
  - [ ] Zero amount deposits rejected
  - [ ] Zero amount withdrawals rejected
  - [ ] Empty pool handling

### Performance Testing

- [ ] **Compute Units**
  - [ ] All instructions under 200k CU
  - [ ] Complex swaps under 400k CU

- [ ] **Account Size**
  - [ ] State accounts fit within limits
  - [ ] 32 token support verified

---

## Mainnet Migration Checklist

### Pre-Deployment

- [ ] **Code Review**
  - [ ] Internal code review completed
  - [ ] External audit scheduled/completed
  - [ ] All critical issues resolved
  - [ ] Non-critical issues documented

- [ ] **Testing**
  - [ ] All devnet tests passing
  - [ ] Integration tests passing
  - [ ] Security tests passing
  - [ ] Load testing completed

- [ ] **Documentation**
  - [ ] README updated
  - [ ] API documentation complete
  - [ ] Deployment guide finalized

### Security Preparation

- [ ] **Key Management**
  - [ ] Multi-sig wallets configured
  - [ ] Hardware wallets for authorities
  - [ ] Backup procedures documented
  - [ ] Recovery procedures tested

- [ ] **Program Security**
  - [ ] Upgrade authority secured
  - [ ] Consider making immutable after testing
  - [ ] Security monitoring configured

### Deployment

- [ ] **Build**
  - [ ] Clean build from fresh clone
  - [ ] Verify deterministic build
  - [ ] Build hash documented

- [ ] **Deploy**
  ```bash
  # Configure for mainnet
  solana config set --url mainnet-beta
  solana config set --keypair path/to/deploy-authority.json
  
  # Build for mainnet
  anchor build
  
  # Deploy
  anchor deploy --provider.cluster mainnet-beta
  ```

- [ ] **Verification**
  - [ ] Program ID matches expected
  - [ ] Program account verified
  - [ ] IDL published (if applicable)

### Post-Deployment

- [ ] **Initialize**
  - [ ] Protocol initialized with correct parameters
  - [ ] Fee rates configured
  - [ ] Owner addresses set

- [ ] **Testing**
  - [ ] Small test transaction successful
  - [ ] All instruction paths verified
  - [ ] Fee collection working

- [ ] **Monitoring**
  - [ ] Transaction monitoring active
  - [ ] Error alerting configured
  - [ ] Balance monitoring active

### Launch

- [ ] **Gradual Rollout**
  - [ ] Announce launch date
  - [ ] Start with limited liquidity
  - [ ] Monitor for issues
  - [ ] Gradual capacity increase

- [ ] **Documentation**
  - [ ] User documentation published
  - [ ] Integration guides available
  - [ ] Support channels active

---

## Post-Deployment Verification

### Health Checks

```bash
# Check program status
solana program show <PROGRAM_ID>

# Check account balances
solana balance <FEE_RECEIVER>

# Verify program is executable
solana program dump <PROGRAM_ID> dump.so
```

### Monitoring Commands

```bash
# Watch for program logs
solana logs <PROGRAM_ID>

# Check recent transactions
solana transaction-history <PROGRAM_ID>
```

### Rollback Procedure

If critical issues are discovered:

1. **Pause Protocol**
   ```bash
   # Execute pause instruction
   npx ts-node scripts/pause-protocol.ts
   ```

2. **Assess Damage**
   - Document affected transactions
   - Calculate any losses
   - Identify root cause

3. **Fix and Upgrade**
   ```bash
   # Build fix
   anchor build
   
   # Deploy upgrade
   anchor upgrade <PROGRAM_ID> --program-keypair target/deploy/yeildin-keypair.json
   ```

4. **Resume Operations**
   ```bash
   # Execute resume instruction
   npx ts-node scripts/resume-protocol.ts
   ```

---

## Emergency Contacts

| Role | Contact | Responsibility |
|------|---------|----------------|
| **Lead Developer** | TBD | Technical issues |
| **Security Lead** | TBD | Security incidents |
| **Operations** | TBD | Infrastructure |

---

## Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | Dec 4, 2025 | Yeildin Team | Initial deployment guide |
