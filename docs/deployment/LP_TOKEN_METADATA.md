# LP Token Metadata - Status and Options

## Current State

**LP Mint**: `HjQuyKTnkYM9eeLwpmoEUNomaMEfzAhbFtMipkTeNieX`

**Status**: ❌ Created WITHOUT Token-2022 metadata extension

The LP token mint was created before Token-2022 metadata extensions were added to the protocol. Token-2022 metadata is **immutable** and can only be set during mint creation.

## Target Metadata

```json
{
  "name": "yeildin' 24/7",
  "symbol": "yieldin' 24/7",
  "description": "Unified LP token for the Yeildin Protocol - a single-pool AMM aggregating meme coins from multiple launch platforms on Solana. Earn passive yield from dynamic fee collection.",
  "image": "https://unavatar.io/github/atlantictechguy",
  "extensions": {
    "website": "https://github.com/atlantictechguy/yeildin",
    "github": "https://github.com/atlantictechguy/yeildin"
  }
}
```

**Metadata URI**: https://pastebin.com/raw/ZvUkesMi

## Options to Add Metadata

### Option 1: Off-Chain Registries (Recommended)

Submit the LP token to popular Solana token registries:

#### Jupiter Token List
1. Go to: https://station.jup.ag/guides/general/get-your-token-onto-jupiter
2. Submit PR to: https://github.com/jup-ag/token-list
3. Add entry:
```json
{
  "address": "HjQuyKTnkYM9eeLwpmoEUNomaMEfzAhbFtMipkTeNieX",
  "chainId": 101,
  "name": "yeildin' 24/7",
  "symbol": "yieldin' 24/7",
  "decimals": 6,
  "logoURI": "https://unavatar.io/github/atlantictechguy",
  "tags": ["lp-token", "defi"],
  "extensions": {
    "website": "https://github.com/atlantictechguy/yeildin",
    "github": "https://github.com/atlantictechguy/yeildin"
  }
}
```

#### Solana Token Registry
1. Go to: https://github.com/solana-labs/token-list
2. Add logo to: `assets/mainnet/HjQuyKTnkYM9eeLwpmoEUNomaMEfzAhbFtMipkTeNieX/logo.png`
3. Add metadata to: `src/tokens/solana.tokenlist.json`

#### Solscan
1. Contact: https://solscan.io/
2. Or use their form to submit token info

### Option 2: Create New Mint with Metadata (Complex)

**Steps**:
1. Modify initialize instruction to include Token-2022 metadata extension
2. Create new LP mint with metadata
3. Migrate all LP tokens from old mint to new mint
4. Update all vaults and accounts to use new mint
5. Close old LP mint

**Pros**: On-chain, immutable metadata
**Cons**: Requires protocol reinitialization, complex migration, costs SOL

### Option 3: Use Metaplex (Not Recommended for Token-2022)

Token-2022 doesn't use Metaplex metadata program. This option is not compatible.

## Recommendation

Use **Option 1** - Submit to off-chain registries:

1. **Jupiter** - Most wallets and DEXs use Jupiter's token list
2. **Solana Token Registry** - Used by Solana Foundation tools
3. **Solscan** - Popular explorer, good for visibility

This approach:
- ✅ No on-chain changes needed
- ✅ Works with existing LP mint
- ✅ Free (just time for PR review)
- ✅ Widely adopted
- ✅ Can be done immediately

## Implementation Checklist

- [ ] Prepare logo image (256x256 PNG recommended)
- [ ] Upload logo to stable URL or GitHub
- [ ] Fork Jupiter token-list repo
- [ ] Add token entry to appropriate chain file
- [ ] Submit pull request with metadata
- [ ] Monitor PR for review/approval
- [ ] Verify token appears in Jupiter API
- [ ] Test in wallets (Phantom, Solflare)
- [ ] Submit to Solscan if needed

## Files

- **Metadata JSON**: See `metadata/lp-token-metadata.json` in repository
- **Check Script**: `scripts/update-lp-metadata.ts`
- **Logo**: Update with your project logo URL

## Notes

- Token is already live and functional on mainnet
- Metadata is only for display purposes (wallets, explorers)
- Protocol functionality is not affected by lack of metadata
- Off-chain metadata is the standard approach for existing tokens
