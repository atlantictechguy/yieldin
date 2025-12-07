# LP Mint Replacement - Admin Function

## Overview

The `replace_lp_mint` admin function creates a new Token-2022 LP mint with built-in extensions and updates the protocol to use it.

## Features

### Token-2022 Extensions

1. **Transfer Fee (4 basis points)**
   - 0.04% fee on every LP token transfer
   - Protocol (pool_state PDA) controls fee configuration
   - Protocol can withdraw collected fees
   - No maximum fee cap

2. **Metadata Pointer**
   - Enables Token-2022 native metadata
   - Self-referential (metadata stored in mint account)
   - Protocol controls metadata updates

### Authority Structure

All authorities are held by the `pool_state` PDA:
- **Mint Authority**: Can mint new LP tokens
- **Freeze Authority**: Can freeze accounts (if needed)
- **Transfer Fee Config Authority**: Can update fee parameters
- **Withdraw Withheld Authority**: Can collect transfer fees
- **Metadata Pointer Authority**: Can update metadata

## Usage

### Prerequisites

- Must be protocol owner
- Have sufficient SOL for rent (~0.01 SOL)
- Understand migration implications

### Execution

```bash
npx ts-node scripts/replace-lp-mint.ts
```

### Parameters

```typescript
name: string    // Token name (e.g., "yeildin' 24/7")
symbol: string  // Token symbol (e.g., "yieldin' 24/7")
uri: string     // Metadata URI (e.g., "https://pastebin.com/raw/ZvUkesMi")
```

## Technical Details

### PDA Derivation

```
New LP Mint: ["lp_mint_v2"] (seed)
Old LP Mint: ["lp_mint"] (seed)
```

### Account Structure

```
ReplaceLpMint {
  owner: Signer            // Protocol owner
  amm_config: AMM Config   // For owner verification
  pool_state: Pool State   // To update lp_mint field
  new_lp_mint: Mint        // New Token-2022 mint (to be created)
  token_program: Token2022 // Token-2022 program
  system_program: System   // For account creation
  rent: Rent               // For rent calculation
}
```

### Extension Initialization Order

1. Create account with calculated size
2. Initialize `TransferFeeConfig` extension
3. Initialize `MetadataPointer` extension
4. Initialize mint (standard Token-2022)
5. Update `pool_state.lp_mint` field

### Space Calculation

```rust
let extensions = vec![
    ExtensionType::TransferFeeConfig,
    ExtensionType::MetadataPointer,
];
let mint_size = ExtensionType::try_calculate_account_len::<Mint>(&extensions)?;
// Result: ~250 bytes (base mint + extensions)
```

## Migration Considerations

### ⚠️ **CRITICAL: This does NOT migrate existing LP tokens**

- Old LP tokens remain valid but orphaned
- New deposits/withdrawals use new mint
- Users with old LP tokens need manual migration
- Consider implementing LP token swap mechanism

### Recommended Migration Path

1. **Announce Migration**
   - Give users 30-day notice
   - Explain benefits (transfer fees, native metadata)
   - Provide migration tool

2. **Deploy New Mint**
   - Run `replace_lp_mint` instruction
   - Verify new mint created correctly
   - Test deposits/withdrawals with new mint

3. **Enable Migration Tool**
   - Create swap program: old LP → new LP (1:1 ratio)
   - Burn old LP, mint new LP
   - Track migration progress

4. **Sunset Old Mint**
   - After migration period, disable old mint
   - Provide final window for stragglers
   - Close old mint authority

## Transfer Fee Economics

### Fee Rate: 4 basis points (0.04%)

**Examples:**
- Transfer 1,000 LP → 0.4 LP fee (999.6 LP received)
- Transfer 100,000 LP → 40 LP fee (99,960 LP received)
- Transfer 1,000,000 LP → 400 LP fee (999,600 LP received)

### Revenue Model

- Fees accumulate in LP token accounts
- Protocol can harvest withheld fees
- Use `harvest_withheld_tokens_to_mint` instruction
- Direct to protocol treasury or burn

### Fee Management

Update fee rate (admin only):
```typescript
// Lower to 2 basis points
await setTransferFee(
  connection,
  payer,
  newLpMint,
  poolState, // authority
  [],        // multiSigners
  2,         // feeBasisPoints
  BigInt(Number.MAX_SAFE_INTEGER) // maximumFee
);
```

## Metadata Integration

### Token-2022 Native Metadata

After creating the mint, add metadata:

```typescript
import { createInitializeInstruction, pack } from '@solana/spl-token-metadata';

const metadata = {
  name: "yeildin' 24/7",
  symbol: "yieldin' 24/7",
  uri: "https://pastebin.com/raw/ZvUkesMi",
  // Token-2022 supports on-chain metadata
};

// Initialize metadata (requires metadata pointer)
const ix = createInitializeInstruction({
  programId: TOKEN_2022_PROGRAM_ID,
  mint: newLpMint,
  metadata: newLpMint, // self-referential
  name: metadata.name,
  symbol: metadata.symbol,
  uri: metadata.uri,
  mintAuthority: poolState,
  updateAuthority: poolState,
});
```

### Metadata URI Format

```json
{
  "name": "yeildin' 24/7",
  "symbol": "yieldin' 24/7",
  "description": "Unified LP token for the Yeildin Protocol - a single-pool AMM aggregating meme coins from multiple launch platforms on Solana.",
  "image": "https://unavatar.io/github/atlantictechguy",
  "external_url": "https://github.com/atlantictechguy/yeildin",
  "attributes": [],
  "properties": {
    "files": [
      {
        "uri": "https://unavatar.io/github/atlantictechguy",
        "type": "image/png"
      }
    ],
    "category": "currency"
  }
}
```

## Security Considerations

1. **Owner-Only**: Only protocol owner can execute
2. **Immutable Extensions**: Transfer fee and metadata pointer cannot be removed after creation
3. **Authority Retention**: Protocol retains all authorities (good for control, ensure proper key management)
4. **No Reverts**: Once executed, old LP mint is orphaned (irreversible)
5. **Fee Extraction**: Protocol can extract transfer fees (ensure transparent usage)

## Testing

```bash
# Build program
anchor build

# Deploy to mainnet
anchor deploy --provider.cluster mainnet

# Run replacement script
npx ts-node scripts/replace-lp-mint.ts
```

### Verification Checklist

- [ ] New mint created at expected PDA
- [ ] Transfer fee extension initialized (4 bp)
- [ ] Metadata pointer extension initialized
- [ ] Pool state updated with new mint
- [ ] Deposits work with new mint
- [ ] Withdrawals work with new mint
- [ ] Transfer fees collected correctly
- [ ] Metadata displays in wallets

## Future Enhancements

1. **Automatic Migration**
   - Build LP swap mechanism into protocol
   - Allow users to migrate 1:1 seamlessly

2. **Fee Distribution**
   - Allocate transfer fees to protocol/fund
   - Auto-distribute to LPs (staking rewards)

3. **Dynamic Fee Rates**
   - Adjust based on market conditions
   - Incentivize long-term holding

4. **NFT Integration**
   - LP positions as NFTs
   - Visualize holdings with unique art

## References

- [SPL Token-2022 Extensions](https://spl.solana.com/token-2022/extensions)
- [Transfer Fee Extension](https://spl.solana.com/token-2022/extensions#transfer-fees)
- [Metadata Pointer](https://spl.solana.com/token-2022/extensions#metadata-pointer)
- [Token Metadata Standard](https://docs.metaplex.com/programs/token-metadata/)
