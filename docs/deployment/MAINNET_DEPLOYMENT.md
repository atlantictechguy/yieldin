# Yeildin Protocol - Mainnet Deployment

## Deployment Information

**Network:** Solana Mainnet  
**RPC:** https://rpc.ny.shyft.to  
**Initial Deployment:** December 5, 2025  
**Latest Update:** December 6, 2025 (create_token_config Anchor init constraints)  
**Status:** ✅ **LIVE, INITIALIZED, AND TESTED**

### Program Details
- **Program ID:** `8DVcjWUSBobmb4b3wdEksb9jwoxfUC55nzkky3u8s4qW`
- **Authority:** `A7a6VHgeAEo9NUjptfj2uj8FbY8pb3LUCM1Nk8U7vHdH`
- **Program Size:** 388 KB (396,616 bytes)
- **Program Rent:** 2.76165144 SOL
- **Initial Deployment Cost:** ~2.76 SOL
- **Deploy Signature:** `2K4FQKmQ3s1dbE9Noa5CZP2iB5gjR7AFnhB5V6agGSN6N1W4fp1ipYx6EFtpaZZcSFrWNmGpWmJuUJWt7VLXaJDC`
- **Latest Redeploy:** `3Bs43wXqbAcKeKpXa3dNfNtkhooGyi5jh4FYSpFpiS4n7RZawi71RURtZqm9qnWfLyvFG2ZLpgLEchht5jSbCVEg`

### Protocol Accounts (✅ Initialized)

#### AMM Config
- **Address:** `3Z7XtXCMsRuokvPSPcYpBJ9dztzBDqZvgkfqXu1Er2hy`
- **Config Index:** 0 (SINGLETON - DO NOT CREATE ANOTHER)
- **Size:** 275 bytes
- **Base Fee Rate:** 300,000 (0.03%)
- **Protocol Fee Rate:** 100,000 (0.01%)
- **Fund Fee Rate:** 200,000 (0.02%)
- **Create Pool Fee:** 1 SOL
- **Init Cost:** 0.007111 SOL
- **Init Tx:** `4FALLjbwLZzVLJBLA4cY9tyhjCaBkqeVAUGzwPBSZdHkXoznvv9Jq6Cr5MtCqPtvMHAkfEdxm7RJNwBg6WQtE1y6`

#### Pool State
- **Address:** `6k3KnkaRUwdxEGr165CFVMEeAL2eWsoyGoqKWepX8KWV`
- **Size:** 280 bytes
- **Rent:** 0.002840 SOL
- **Status:** All features enabled (deposits, withdrawals, swaps)
- **Token Count:** 0 (ready for token registration)

#### LP Token Mint
- **Address:** `HjQuyKTnkYM9eeLwpmoEUNomaMEfzAhbFtMipkTeNieX`
- **Decimals:** 6
- **Supply:** 0
- **Mint Authority:** Pool State PDA
- **Token Program:** Token-2022 (with extensions)
- **Metadata URI:** MTURI (placeholder)

### Architecture
- **Version:** v1.1 - Dynamic Token Registry
- **Token Support:** Unlimited (PDA-based, permissionless)
- **Token Compatibility:** 
  - ✅ SPL Token Program (TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA)
  - ✅ Token-2022 Program (TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb)
  - Automatic program detection in client SDK
- **IDL Generated:** ✅ 30KB JSON
- **IDL Account:** `GPCTyYUbSFrNJBJos9zmFTsFGHsGi6MpKHDaYVZzKV7m` ✅ Published
- **Initialization Method:** Anchor declarative init constraints (no manual CPI calls)

### External Integrations
- **Jupiter Swap API:** v1.0 (https://api.jup.ag/swap/v1)
- **API Key:** Use environment variable `JUPITER_API_KEY` (optional, for enhanced rate limits)
- **Quote Endpoint:** /quote
- **Swap Endpoint:** /swap
- **Status:** ✅ Tested and working

### Testing Results

#### Token Registration (✅ Successful)
- **Test Token:** A9E2AopuG56LWYiXsvGLLTcLjUjQ539PY6k5Fhfepump (Pump.fun PUMP)
- **Token Program:** Token-2022
- **Registration Tx:** 66TXdaLGQVN925WgpeNcVm9SLcRv6tXk1cWeFeSBU2muTbea7r6G6eKLpD8pnPofngb5WLww4cL1FGV6GhrVdMCz
- **Jupiter Purchase:** 765.158211 tokens for 0.02 SOL
- **Purchase Tx:** 3mfLLF8MJzm7tWMTfgishxYb8ZNk6679316atZGVyCSPokNUYzoMMpZJm7xDTwg2tY9hSY8FdRrtAFm5qXKUSHQv
- **Program Detection:** Automatic (Token-2022 detected from mint owner)
- **Cost:** 0.024668 SOL total (purchase + gas)

#### Deposit Testing (Pending)
- Status: Implementation complete, ready to test
- Token-2022 support: ✅ Integrated

#### Withdrawal Testing (Pending)
- Status: Implementation complete, ready to test  
- Token-2022 support: ✅ Integrated

#### Swap Testing (Pending)
- Status: Implementation needed

### Explorer Links
- **Program:** https://solscan.io/account/8DVcjWUSBobmb4b3wdEksb9jwoxfUC55nzkky3u8s4qW
- **Deploy Tx:** https://solscan.io/tx/2K4FQKmQ3s1dbE9Noa5CZP2iB5gjR7AFnhB5V6agGSN6N1W4fp1ipYx6EFtpaZZcSFrWNmGpWmJuUJWt7VLXaJDC
- **Init Tx:** https://solscan.io/tx/4FALLjbwLZzVLJBLA4cY9tyhjCaBkqeVAUGzwPBSZdHkXoznvv9Jq6Cr5MtCqPtvMHAkfEdxm7RJNwBg6WQtE1y6
- **AMM Config:** https://solscan.io/account/3Z7XtXCMsRuokvPSPcYpBJ9dztzBDqZvgkfqXu1Er2hy
- **Pool State:** https://solscan.io/account/6k3KnkaRUwdxEGr165CFVMEeAL2eWsoyGoqKWepX8KWV
- **LP Mint:** https://solscan.io/account/HjQuyKTnkYM9eeLwpmoEUNomaMEfzAhbFtMipkTeNieX

### Instructions Available
1. ✅ `initialize_protocol` - Initialize AMM config and pool state (COMPLETED)
2. ✅ `create_token_config` - Register new token (permissionless, Token-2022 compatible, TESTED)
3. ✅ `deposit` - Deposit tokens for LP tokens (implementation complete, ready to test)
4. ✅ `withdraw` - Burn LP tokens to withdraw (implementation complete, ready to test)
5. `swap` - Token-to-token swaps (implementation needed)
6. `update_amm_config` - Update protocol parameters (admin)
7. `update_pool_status` - Enable/disable features (admin)

### Initialization Costs
- Program Deployment: 2.76 SOL
- Protocol Init: 0.007111 SOL
- Redeployments: ~0.01 SOL (multiple updates)
- Testing: ~0.05 SOL (Jupiter swaps + gas)
- **Total Spent:** ~2.83 SOL
- **Remaining Balance:** ~4.96 SOL

### Next Steps
1. ✅ ~~Initialize protocol (create AMM config and pool state)~~
2. ✅ ~~Register test token with Token-2022 support~~
3. Test deposits with registered token
4. Test withdrawals
5. Implement and test swap functionality
6. Test with multiple tokens simultaneously
7. Verify fee calculations across operations
8. Update LP token metadata from "MTURI" placeholder

---

**⚠️ Security Notice:**
- Program upgrade authority: Authority keypair
- Config index 0 is SINGLETON - never create another config
- Token-2022 mints are fully supported and auto-detected
- Client SDK automatically detects correct token program
- Always test with small amounts first
- Verify all transactions before signing
- Keep authority keypair secure
- Current test wallet: ~4.96 SOL remaining

**📊 Technical Notes:**
- TWAP/observation features removed for IDL compatibility
- Vault initialization uses Anchor init constraints (declarative)
- No manual CPI calls for token account creation
- Token program detection happens client-side via mint owner query
- Jupiter integration tested and working with API v1 endpoints
